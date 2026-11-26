import { Module } from "@nestjs/common";
import { LedgerModule } from "../ledger/ledger.module";
import { PayService } from "./pay.service";
import { PayController } from "./pay.controller";

@Module({
  imports: [LedgerModule],
  controllers: [PayController],
  providers: [PayService],
})
export class PayModule {}
