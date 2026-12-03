import { Body, Controller, Post, Req, Res, HttpCode, UnauthorizedException } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { ConfigService } from "@nestjs/config";
import { Throttle } from "@nestjs/throttler";
import type { CookieOptions, Request, Response } from "express";
import { AuthService, type IssuedTokens } from "./auth.service";
import {
  RegisterDto, LoginDto, RefreshDto, ChangePasswordDto, TokenDto, ForgotPasswordDto, ResetPasswordDto,
} from "./dto";
import { CurrentUser, type AuthUser } from "../common/decorators/current-user.decorator";
import { Public } from "../common/decorators/public.decorator";

export const REFRESH_COOKIE = "escrow_rt";

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  private meta(req: Request) {
    return {
      userAgent: req.headers["user-agent"],
      ipAddress: req.ip,
    };
  }

  /** The refresh token lives only in an HttpOnly cookie, out of reach of page scripts. */
  private cookieOptions(): CookieOptions {
    const secureFlag = this.config.get<string>("COOKIE_SECURE");
    const sameSite = this.config.get<"lax" | "strict" | "none">("COOKIE_SAMESITE", "lax");
    return {
      httpOnly: true,
      secure: secureFlag ? secureFlag === "true" : sameSite === "none" || this.config.get("NODE_ENV") === "production",
      sameSite,
      path: `/${this.config.get<string>("API_GLOBAL_PREFIX", "api")}/auth`,
    };
  }

  private respond(res: Response, tokens: IssuedTokens) {
    res.cookie(REFRESH_COOKIE, tokens.refreshToken, { ...this.cookieOptions(), maxAge: tokens.refreshExpiresIn * 1000 });
    return { accessToken: tokens.accessToken, expiresIn: tokens.expiresIn };
  }

  private refreshTokenFrom(req: Request, dto: RefreshDto): string | undefined {
    const cookie = (req.cookies as Record<string, string> | undefined)?.[REFRESH_COOKIE];
    return cookie || dto.refreshToken || undefined;
  }

  @Public()
  @Post("register")
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: "Create a new account" })
  async register(@Body() dto: RegisterDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.register(dto, this.meta(req)));
  }

  @Public()
  @Post("login")
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: "Authenticate; sets the refresh cookie and returns an access token" })
  async login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.login(dto, this.meta(req)));
  }

  @Public()
  @Post("refresh")
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: "Rotate the refresh cookie for a new access token" })
  async refresh(@Body() dto: RefreshDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = this.refreshTokenFrom(req, dto);
    if (!token) throw new UnauthorizedException("Invalid refresh token");
    // On failure the cookie is left alone: a concurrent refresh from another tab
    // may have just replaced it, and clearing it here would end that session.
    return this.respond(res, await this.auth.refresh(token, this.meta(req)));
  }

  @Post("change-password")
  @HttpCode(204)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiBearerAuth()
  @ApiOperation({ summary: "Change the current user's password and revoke existing sessions" })
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.auth.changePassword(user.id, dto);
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
  }

  @Public()
  @Post("logout")
  @HttpCode(204)
  @ApiOperation({ summary: "Revoke the refresh session and clear its cookie" })
  async logout(@Body() dto: RefreshDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = this.refreshTokenFrom(req, dto);
    if (token) await this.auth.logout(token);
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
  }

  @Public()
  @Post("verify-email")
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: "Confirm an email address from the emailed link" })
  verifyEmail(@Body() dto: TokenDto) {
    return this.auth.verifyEmail(dto.token);
  }

  @Post("resend-verification")
  @HttpCode(200)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @ApiBearerAuth()
  @ApiOperation({ summary: "Email a new verification link to the current user" })
  resendVerification(@CurrentUser() user: AuthUser) {
    return this.auth.resendVerification(user.id);
  }

  @Public()
  @Post("forgot-password")
  @HttpCode(204)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @ApiOperation({ summary: "Email a password-reset link (always succeeds)" })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    await this.auth.forgotPassword(dto.email);
  }

  @Public()
  @Post("reset-password")
  @HttpCode(204)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: "Set a new password using an emailed reset link" })
  async resetPassword(@Body() dto: ResetPasswordDto, @Res({ passthrough: true }) res: Response) {
    await this.auth.resetPassword(dto.token, dto.newPassword);
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
  }
}
