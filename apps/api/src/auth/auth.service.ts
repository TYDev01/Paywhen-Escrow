import {
  BadRequestException,
  Injectable,
  ConflictException,
  HttpException,
  HttpStatus,
  UnauthorizedException,
  Logger,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import * as argon2 from "argon2";
import { randomBytes, createHash } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";
import { renderEmail, type EmailContent } from "../mail/templates";
import { MailService } from "../mail/mail.service";
import type { ChangePasswordDto, RegisterDto, LoginDto } from "./dto";
import { PASSWORD_CHANGED_ACTION, passwordVersion } from "./password-version";

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  refreshExpiresIn: number;
}

// Per-account brute-force protection (on top of per-IP rate limits).
const LOGIN_FAILED_ACTION = "auth.login_failed";
const MAX_FAILED_LOGINS = 10;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;

const VERIFY_EMAIL_PURPOSE = "verify-email";
const RESET_PASSWORD_PURPOSE = "reset-password";
const VERIFY_EMAIL_TTL_S = 24 * 60 * 60;
const RESET_PASSWORD_TTL_S = 30 * 60;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
  ) {}

  private hashToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }

  /** Emails are stored lower-case; lookups ignore case so older mixed-case rows still match. */
  private findByEmail(email: string) {
    return this.prisma.user.findFirst({
      where: { email: { equals: email.trim(), mode: "insensitive" } },
    });
  }

  private webUrl(path: string): string {
    const base =
      this.config.get<string>("WEB_APP_URL") ??
      ((this.config.get<string>("CORS_ORIGINS") ?? "http://localhost:3000").split(",")[0]?.trim() || "http://localhost:3000");
    return `${base.replace(/\/$/, "")}${path}`;
  }

  /** Secret for single-purpose emailed tokens (separate from access tokens). */
  private get purposeSecret(): string {
    return this.config.getOrThrow<string>("JWT_REFRESH_SECRET");
  }

  private async issueTokens(
    user: { id: string; email: string; passwordHash: string },
    meta: SessionMeta,
    previousSessionId?: string,
  ): Promise<IssuedTokens> {
    const accessTtl = this.config.getOrThrow<number>("JWT_ACCESS_TTL");
    const refreshTtl = this.config.getOrThrow<number>("JWT_REFRESH_TTL");
    const secret = this.config.getOrThrow<string>("JWT_ACCESS_SECRET");
    const refreshToken = randomBytes(48).toString("base64url");
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, email: user.email, credential: passwordVersion(user.passwordHash, secret) },
      { secret, expiresIn: accessTtl },
    );

    await this.prisma.$transaction(async (db) => {
      // Serialize session issuance with password updates.
      const [current] = await db.$queryRaw<{ passwordHash: string; status: string }[]>`
        SELECT "passwordHash", status::text AS status FROM "User" WHERE id = ${user.id} FOR UPDATE
      `;
      if (current?.passwordHash !== user.passwordHash) {
        throw new UnauthorizedException("Credentials changed. Sign in again.");
      }
      if (current.status === "DEACTIVATED") {
        throw new UnauthorizedException("Account unavailable");
      }
      if (previousSessionId) {
        const revoked = await db.session.updateMany({
          where: { id: previousSessionId, revokedAt: null, expiresAt: { gt: new Date() } },
          data: { revokedAt: new Date() },
        });
        if (!revoked.count) throw new UnauthorizedException("Invalid refresh token");
      }
      await db.session.create({
        data: {
          userId: user.id,
          refreshTokenHash: this.hashToken(refreshToken),
          userAgent: meta.userAgent?.slice(0, 255),
          ipAddress: meta.ipAddress,
          expiresAt: new Date(Date.now() + refreshTtl * 1000),
        },
      });
    });

    return { accessToken, refreshToken, expiresIn: accessTtl, refreshExpiresIn: refreshTtl };
  }

  async register(dto: RegisterDto, meta: SessionMeta): Promise<IssuedTokens> {
    const email = dto.email.trim().toLowerCase();
    if (await this.findByEmail(email)) {
      throw new ConflictException("An account with that email already exists");
    }
    const passwordHash = await argon2.hash(dto.password, { type: argon2.argon2id });

    let user;
    try {
      user = await this.prisma.user.create({
        data: {
          email,
          displayName: dto.displayName,
          passwordHash,
          profile: { create: {} },
          // Default role: a user can act as buyer and seller.
          roles: {
            create: [
              { role: { connectOrCreate: { where: { name: "BUYER" }, create: { name: "BUYER" } } } },
              { role: { connectOrCreate: { where: { name: "SELLER" }, create: { name: "SELLER" } } } },
            ],
          },
        },
      });
    } catch (err) {
      // A concurrent registration with the same email.
      if ((err as { code?: string }).code === "P2002") {
        throw new ConflictException("An account with that email already exists");
      }
      throw err;
    }

    this.logger.log(`Registered user ${user.id}`);
    await this.sendVerificationEmail(user, "welcome");
    return this.issueTokens(user, meta);
  }

  async login(dto: LoginDto, meta: SessionMeta): Promise<IssuedTokens> {
    const user = await this.findByEmail(dto.email);

    if (user) {
      const failures = await this.prisma.auditLog.count({
        where: {
          entityType: "User",
          entityId: user.id,
          action: LOGIN_FAILED_ACTION,
          createdAt: { gte: new Date(Date.now() - LOCKOUT_WINDOW_MS) },
        },
      });
      if (failures >= MAX_FAILED_LOGINS) {
        throw new HttpException(
          "Too many failed sign-in attempts. Wait 15 minutes or reset your password.",
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    // Constant-ish work regardless of user existence to resist enumeration.
    const hash = user?.passwordHash ?? "$argon2id$v=19$m=65536,t=3,p=4$0000000000000000$00000000000000000000000000000000";
    const ok = await argon2.verify(hash, dto.password).catch(() => false);
    if (user && !ok) {
      await this.prisma.auditLog.create({
        data: { entityType: "User", entityId: user.id, action: LOGIN_FAILED_ACTION, ipAddress: meta.ipAddress },
      });
    }
    if (!user || !ok || user.status === "DEACTIVATED") {
      throw new UnauthorizedException("That email and password don’t match. Check them and try again.");
    }
    return this.issueTokens(user, meta);
  }

  async refresh(refreshToken: string, meta: SessionMeta): Promise<IssuedTokens> {
    const tokenHash = this.hashToken(refreshToken);
    const session = await this.prisma.session.findUnique({
      where: { refreshTokenHash: tokenHash },
      include: { user: true },
    });
    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw new UnauthorizedException("Invalid refresh token");
    }
    if (session.user.status === "DEACTIVATED") {
      throw new UnauthorizedException("Account unavailable");
    }
    return this.issueTokens(session.user, meta, session.id);
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { passwordHash: true },
    });
    if (!(await argon2.verify(user.passwordHash, dto.currentPassword))) {
      throw new BadRequestException("Current password is incorrect.");
    }
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException("Choose a password different from your current password.");
    }
    await this.replacePassword(userId, user.passwordHash, dto.newPassword, false);
  }

  /** Swap the password hash, revoke every session and record the change. */
  private async replacePassword(userId: string, oldHash: string, newPassword: string, verifiesEmail: boolean) {
    const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });
    await this.prisma.$transaction(async (db) => {
      const updated = await db.user.updateMany({
        where: { id: userId, passwordHash: oldHash },
        data: { passwordHash, ...(verifiesEmail ? { emailVerified: true } : {}) },
      });
      if (!updated.count) throw new ConflictException("Your password has already changed. Sign in again.");
      await db.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await db.auditLog.create({
        data: { actorId: userId, entityType: "User", entityId: userId, action: PASSWORD_CHANGED_ACTION },
      });
    });
  }

  async logout(refreshToken: string): Promise<void> {
    const tokenHash = this.hashToken(refreshToken);
    await this.prisma.session.updateMany({
      where: { refreshTokenHash: tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  // ------------------------------------------------------- email verification

  /**
   * The signup email doubles as the welcome email (one email, not two): it
   * greets the user and carries the confirmation button. Resends are shorter.
   */
  private async sendVerificationEmail(
    user: { id: string; email: string; displayName: string },
    kind: "welcome" | "resend" = "resend",
  ) {
    const token = await this.jwt.signAsync(
      { sub: user.id, email: user.email.toLowerCase(), purpose: VERIFY_EMAIL_PURPOSE },
      { secret: this.purposeSecret, expiresIn: VERIFY_EMAIL_TTL_S },
    );
    const link = this.webUrl(`/verify-email?token=${encodeURIComponent(token)}`);
    const button = { label: "Confirm my email", url: link };
    const footnote = "This link expires in 24 hours. If you didn’t create an account, you can ignore this email.";
    const content: EmailContent =
      kind === "welcome"
        ? {
            preheader: "Confirm your email to start buying and selling safely.",
            heading: `Welcome, ${user.displayName}!`,
            paragraphs: [
              "Thanks for joining Pay When You See. Buy and sell with anyone, knowing the money only moves when the buyer is happy with what they got.",
              "First, confirm your email address. You’ll need to before you can create, fund or pay for an escrow.",
            ],
            button,
            steps: [
              { title: "Agree the deal", body: "Create an escrow with the item, price and inspection period, or open a payment link someone sent you." },
              { title: "The buyer pays into escrow", body: "We hold the money safely. The seller can see it’s there, so they can ship with confidence." },
              { title: "Inspect, then release", body: "The buyer checks the item. Once they’re satisfied, the seller gets paid. If something’s wrong, open a dispute." },
            ],
            footnote,
          }
        : {
            preheader: "Your new confirmation link is inside.",
            heading: "Confirm your email address",
            paragraphs: [
              `Hi ${user.displayName},`,
              "Here’s your new link. Confirm your email to start creating and paying for escrows.",
            ],
            button,
            footnote,
          };
    await this.mail.send({
      to: user.email,
      subject: kind === "welcome" ? "Welcome to Pay When You See: confirm your email" : "Confirm your email address",
      ...renderEmail(content),
    });
  }

  async resendVerification(userId: string): Promise<{ sent: boolean }> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.emailVerified) return { sent: false };
    await this.sendVerificationEmail(user);
    return { sent: true };
  }

  async verifyEmail(token: string): Promise<{ verified: true }> {
    let payload: { sub?: string; email?: string; purpose?: string };
    try {
      payload = await this.jwt.verifyAsync(token, { secret: this.purposeSecret });
    } catch {
      throw new BadRequestException("This verification link is invalid or has expired. Request a new one.");
    }
    if (payload.purpose !== VERIFY_EMAIL_PURPOSE || !payload.sub || !payload.email) {
      throw new BadRequestException("This verification link is invalid.");
    }
    const updated = await this.prisma.user.updateMany({
      where: { id: payload.sub, email: { equals: payload.email, mode: "insensitive" } },
      data: { emailVerified: true },
    });
    if (!updated.count) throw new BadRequestException("This verification link is invalid.");
    await this.prisma.auditLog.create({
      data: { actorId: payload.sub, entityType: "User", entityId: payload.sub, action: "account.email_verified" },
    });
    return { verified: true };
  }

  // ----------------------------------------------------------- password reset

  /** Always succeeds from the caller's view, so it can't be used to discover accounts. */
  async forgotPassword(email: string): Promise<void> {
    const user = await this.findByEmail(email);
    if (!user || user.status === "DEACTIVATED") return;
    // Bound to the current password hash: the link stops working once used.
    const token = await this.jwt.signAsync(
      { sub: user.id, purpose: RESET_PASSWORD_PURPOSE, credential: passwordVersion(user.passwordHash, this.purposeSecret) },
      { secret: this.purposeSecret, expiresIn: RESET_PASSWORD_TTL_S },
    );
    const link = this.webUrl(`/reset-password?token=${encodeURIComponent(token)}`);
    await this.mail.send({
      to: user.email,
      subject: "Reset your password",
      ...renderEmail({
        preheader: "Use this link to choose a new password.",
        heading: "Reset your password",
        paragraphs: [
          `Hi ${user.displayName},`,
          "Someone asked to reset the password for your account. Choose a new one with the button below.",
        ],
        button: { label: "Choose a new password", url: link },
        footnote: "This link expires in 30 minutes and works once. If you didn’t ask for this, ignore this email; your password stays the same.",
      }),
    });
    await this.prisma.auditLog.create({
      data: { entityType: "User", entityId: user.id, action: "account.password_reset_requested" },
    });
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    let payload: { sub?: string; purpose?: string; credential?: string };
    try {
      payload = await this.jwt.verifyAsync(token, { secret: this.purposeSecret });
    } catch {
      throw new BadRequestException("This reset link is invalid or has expired. Request a new one.");
    }
    if (payload.purpose !== RESET_PASSWORD_PURPOSE || !payload.sub || !payload.credential) {
      throw new BadRequestException("This reset link is invalid.");
    }
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || user.status === "DEACTIVATED" || payload.credential !== passwordVersion(user.passwordHash, this.purposeSecret)) {
      throw new BadRequestException("This reset link has already been used or is no longer valid.");
    }
    // Following the emailed link proves control of the mailbox.
    await this.replacePassword(user.id, user.passwordHash, newPassword, true);
  }
}

export interface SessionMeta {
  userAgent?: string;
  ipAddress?: string;
}
