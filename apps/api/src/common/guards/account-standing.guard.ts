import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ACCOUNT_STANDING_KEY } from "../decorators/account-standing.decorator";
import type { AuthUser } from "../decorators/current-user.decorator";

@Injectable()
export class AccountStandingGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<boolean>(ACCOUNT_STANDING_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!required) return true;

    const user = ctx.switchToHttp().getRequest().user as AuthUser | undefined;
    if (!user) throw new ForbiddenException("Not authenticated");
    if (user.status !== "ACTIVE") {
      throw new ForbiddenException("Your account is restricted, so this action is unavailable. Contact support.");
    }
    if (!user.emailVerified) {
      throw new ForbiddenException({
        statusCode: 403,
        error: "Forbidden",
        // Lets the web app show this as a reminder rather than a failure.
        code: "EMAIL_NOT_VERIFIED",
        message: "Verify your email address first. Check your inbox for the link, or resend it from your dashboard.",
      });
    }
    return true;
  }
}
