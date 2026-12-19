import { Controller, Get, Param, Post } from "@nestjs/common";
import { ApiTags, ApiOperation } from "@nestjs/swagger";
import { PayService } from "./pay.service";
import { Public } from "../common/decorators/public.decorator";
import { CurrentUser, type AuthUser } from "../common/decorators/current-user.decorator";
import { RequireGoodStanding } from "../common/decorators/account-standing.decorator";
import { RequirePermissions } from "../common/decorators/permissions.decorator";
import { Idempotent } from "../common/idempotency/idempotency.interceptor";

@ApiTags("pay")
@Controller("pay")
export class PayController {
  constructor(private readonly pay: PayService) {}

  @Public()
  @Get(":reference")
  @ApiOperation({ summary: "Public summary for an escrow payment link" })
  summary(@Param("reference") reference: string) {
    return this.pay.summary(reference);
  }

  @Post(":reference")
  @RequirePermissions("transaction:fund")
  @RequireGoodStanding()
  @Idempotent()
  @ApiOperation({ summary: "Claim (if open) and fund an escrow from the caller's wallet" })
  payEscrow(@Param("reference") reference: string, @CurrentUser() user: AuthUser) {
    return this.pay.pay(reference, user);
  }
}
