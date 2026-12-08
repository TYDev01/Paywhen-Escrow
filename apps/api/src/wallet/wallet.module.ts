import { Module } from "@nestjs/common";
import { LedgerModule } from "../ledger/ledger.module";
import { PaymentsModule } from "../payments/payments.module";
import { WalletService } from "./wallet.service";
import { BankTransferService } from "./bank-transfer.service";
import { WalletController } from "./wallet.controller";
import { AdminFundingController } from "./admin-funding.controller";

@Module({
  imports: [LedgerModule, PaymentsModule],
  controllers: [WalletController, AdminFundingController],
  providers: [WalletService, BankTransferService],
  exports: [WalletService],
})
export class WalletModule {}
