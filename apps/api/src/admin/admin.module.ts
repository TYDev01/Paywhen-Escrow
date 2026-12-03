import { Module } from "@nestjs/common";
import { AdminService } from "./admin.service";
import { AdminController } from "./admin.controller";
import { SettlementModule } from "../settlement/settlement.module";

@Module({
  imports: [SettlementModule],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
