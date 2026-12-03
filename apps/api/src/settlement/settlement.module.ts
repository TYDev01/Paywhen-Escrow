import { Module } from "@nestjs/common";
import { LedgerModule } from "../ledger/ledger.module";
import { SettlementService } from "./settlement.service";
import { SettlementController } from "./settlement.controller";

@Module({
  imports: [LedgerModule],
  controllers: [SettlementController],
  providers: [SettlementService],
  exports: [SettlementService],
})
export class SettlementModule {}
