import { Controller, HttpCode, Param, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { SettlementService } from "./settlement.service";
import { RequirePermissions } from "../common/decorators/permissions.decorator";
import { CurrentUser, type AuthUser } from "../common/decorators/current-user.decorator";

// Party authorization (buyer-only release, who may cancel when) is enforced in the service.
@ApiTags("settlement")
@ApiBearerAuth()
@Controller("transactions")
export class SettlementController {
  constructor(private readonly settlement: SettlementService) {}

  @Post(":id/release")
  @HttpCode(200)
  @RequirePermissions("delivery:inspect")
  @ApiOperation({ summary: "Buyer releases the escrow to the seller (awaits admin approval)" })
  release(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.settlement.release(id, user);
  }

  @Post(":id/cancel")
  @HttpCode(200)
  @RequirePermissions("transaction:read:own")
  @ApiOperation({ summary: "Cancel before payment, or (seller) cancel and refund before shipping" })
  cancel(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.settlement.cancel(id, user);
  }
}
