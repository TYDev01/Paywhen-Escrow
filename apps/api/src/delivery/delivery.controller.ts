import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import { ApiTags, ApiBearerAuth, ApiOperation } from "@nestjs/swagger";
import { DeliveryService } from "./delivery.service";
import { SubmitDeliveryDto } from "./dto";
import { RequirePermissions } from "../common/decorators/permissions.decorator";
import { CurrentUser, type AuthUser } from "../common/decorators/current-user.decorator";

@ApiTags("delivery")
@ApiBearerAuth()
@Controller()
export class DeliveryController {
  constructor(private readonly delivery: DeliveryService) {}

  @Get("deliveries/carriers")
  @ApiOperation({ summary: "List supported delivery companies" })
  carriers() {
    return this.delivery.carriers();
  }

  @Get("transactions/:id/delivery")
  @RequirePermissions("transaction:read:own")
  @ApiOperation({ summary: "Delivery/shipment details for a transaction" })
  get(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.delivery.getForTransaction(id, user.id);
  }

  @Post("transactions/:id/delivery")
  @RequirePermissions("delivery:submit")
  @ApiOperation({ summary: "Seller submits shipment tracking details" })
  submit(@Param("id") id: string, @Body() dto: SubmitDeliveryDto, @CurrentUser() user: AuthUser) {
    return this.delivery.submit(id, user.id, dto);
  }

  @Post("transactions/:id/delivery/confirm")
  @RequirePermissions("delivery:inspect")
  @ApiOperation({ summary: "Buyer confirms receipt of the item" })
  confirm(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.delivery.confirmReceipt(id, user.id);
  }
}
