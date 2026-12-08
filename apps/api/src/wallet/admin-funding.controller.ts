import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from "@nestjs/common";
import { ApiTags, ApiBearerAuth, ApiOperation } from "@nestjs/swagger";
import { BankTransferService } from "./bank-transfer.service";
import { BankAccountDto, ConfirmDepositDto, RejectDepositDto } from "./dto";
import { RequirePermissions } from "../common/decorators/permissions.decorator";
import { CurrentUser, type AuthUser } from "../common/decorators/current-user.decorator";

// Admin side of manual bank-transfer funding.
@ApiTags("admin")
@ApiBearerAuth()
@Controller("admin")
export class AdminFundingController {
  constructor(private readonly bankTransfer: BankTransferService) {}

  @Get("settings/bank-account")
  @RequirePermissions("settings:manage")
  @ApiOperation({ summary: "The bank account users are told to pay into" })
  async getBankAccount() {
    return { bankAccount: await this.bankTransfer.getBankAccount() };
  }

  @Put("settings/bank-account")
  @RequirePermissions("settings:manage")
  @ApiOperation({ summary: "Set the bank account users pay into (shown to every user)" })
  async setBankAccount(@Body() dto: BankAccountDto, @CurrentUser() user: AuthUser) {
    return { bankAccount: await this.bankTransfer.setBankAccount(user, dto) };
  }

  @Get("deposits")
  @RequirePermissions("deposit:approve")
  @ApiOperation({ summary: "Bank-transfer deposits (defaults to those awaiting confirmation)" })
  listDeposits(@Query("status") status?: string) {
    return this.bankTransfer.listDeposits(status);
  }

  @Post("deposits/:id/confirm")
  @HttpCode(200)
  @RequirePermissions("deposit:approve")
  @ApiOperation({ summary: "Confirm the money arrived and credit the user's wallet" })
  async confirm(@Param("id", ParseUUIDPipe) id: string, @Body() dto: ConfirmDepositDto, @CurrentUser() user: AuthUser) {
    await this.bankTransfer.confirmDeposit(id, user, dto.amount);
    return { ok: true };
  }

  @Post("deposits/:id/reject")
  @HttpCode(200)
  @RequirePermissions("deposit:approve")
  @ApiOperation({ summary: "Reject a transfer that didn't arrive" })
  async reject(@Param("id", ParseUUIDPipe) id: string, @Body() dto: RejectDepositDto, @CurrentUser() user: AuthUser) {
    await this.bankTransfer.rejectDeposit(id, user, dto.reason);
    return { ok: true };
  }
}
