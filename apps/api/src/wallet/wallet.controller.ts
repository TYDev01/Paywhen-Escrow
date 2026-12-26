import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { ApiTags, ApiBearerAuth, ApiOperation } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { WalletService } from "./wallet.service";
import { BankTransferService } from "./bank-transfer.service";
import { CreateBankDepositDto, FundWalletDto } from "./dto";
import { CurrentUser, type AuthUser } from "../common/decorators/current-user.decorator";
import { RequireGoodStanding } from "../common/decorators/account-standing.decorator";
import { Idempotent } from "../common/idempotency/idempotency.interceptor";

// A user can view and fund only their own wallet; authentication is enough.
@ApiTags("wallet")
@ApiBearerAuth()
@Controller("wallet")
export class WalletController {
  constructor(
    private readonly wallet: WalletService,
    private readonly bankTransfer: BankTransferService,
  ) {}

  @Get()
  @ApiOperation({ summary: "The caller's wallet balance, how to fund it, and recent deposits" })
  get(@CurrentUser() user: AuthUser) {
    return this.wallet.getWallet(user.id);
  }

  @Post("fund")
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @RequireGoodStanding()
  @Idempotent()
  @ApiOperation({ summary: "Add test money to the caller's wallet (sandbox only)" })
  fund(@Body() dto: FundWalletDto, @CurrentUser() user: AuthUser) {
    return this.wallet.fund(user.id, dto);
  }

  @Post("deposits")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @RequireGoodStanding()
  @Idempotent()
  @ApiOperation({ summary: "Tell us about a bank transfer to the platform account; an admin confirms it" })
  async createDeposit(@Body() dto: CreateBankDepositDto, @CurrentUser() user: AuthUser) {
    const deposit = await this.bankTransfer.createDeposit(user.id, dto);
    return { reference: deposit.reference, wallet: await this.wallet.getWallet(user.id) };
  }

  @Post("deposits/:id/cancel")
  @HttpCode(200)
  @ApiOperation({ summary: "Withdraw a bank-transfer notice that hasn't been confirmed" })
  async cancelDeposit(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    await this.bankTransfer.cancelDeposit(user.id, id);
    return this.wallet.getWallet(user.id);
  }
}
