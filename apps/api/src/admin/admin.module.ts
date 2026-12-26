import { Module } from "@nestjs/common";
import { AdminService } from "./admin.service";
import { AccountDeletionService } from "./account-deletion.service";
import { AdminEmailService } from "./admin-email.service";
import { AdminController } from "./admin.controller";
import { LedgerModule } from "../ledger/ledger.module";
import { SettlementModule } from "../settlement/settlement.module";

@Module({
  imports: [SettlementModule, LedgerModule],
  controllers: [AdminController],
  providers: [AdminService, AccountDeletionService, AdminEmailService],
})
export class AdminModule {}
