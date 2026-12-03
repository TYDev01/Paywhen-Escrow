import { Body, Controller, Get, Post } from "@nestjs/common";
import { ApiTags, ApiBearerAuth, ApiOperation } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { WalletService } from "./wallet.service";
import { FundWalletDto } from "./dto";
import { CurrentUser, type AuthUser } from "../common/decorators/current-user.decorator";
import { RequireGoodStanding } from "../common/decorators/account-standing.decorator";

// A user can view and fund only their own wallet; authentication is enough.
@ApiTags("wallet")
@ApiBearerAuth()
@Controller("wallet")
export class WalletController {
  constructor(private readonly wallet: WalletService) {}

  @Get()
  @ApiOperation({ summary: "The caller's wallet balance, funding status and recent deposits" })
  get(@CurrentUser() user: AuthUser) {
    return this.wallet.getWallet(user.id);
  }

  @Post("fund")
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @RequireGoodStanding()
  @ApiOperation({ summary: "Add money to the caller's wallet" })
  fund(@Body() dto: FundWalletDto, @CurrentUser() user: AuthUser) {
    return this.wallet.fund(user.id, dto);
  }
}
