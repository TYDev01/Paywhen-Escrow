import { Body, Controller, Get, Param, Patch, Post } from "@nestjs/common";
import { ApiTags, ApiBearerAuth, ApiOperation } from "@nestjs/swagger";
import { AgreementsService } from "./agreements.service";
import { CreateAgreementDto, InviteDto, UpdateRequirementDto } from "./dto";
import { RequirePermissions } from "../common/decorators/permissions.decorator";
import { CurrentUser, type AuthUser } from "../common/decorators/current-user.decorator";
import { RequireGoodStanding } from "../common/decorators/account-standing.decorator";
import { Public } from "../common/decorators/public.decorator";
import { Throttle } from "@nestjs/throttler";

@ApiTags("agreements")
@ApiBearerAuth()
@Controller("agreements")
export class AgreementsController {
  constructor(private readonly agreements: AgreementsService) {}

  @Post()
  @RequirePermissions("agreement:create")
  @RequireGoodStanding()
  @ApiOperation({ summary: "Create an escrow agreement and its first version" })
  create(@Body() dto: CreateAgreementDto, @CurrentUser() user: AuthUser) {
    return this.agreements.create(dto, user);
  }

  @Post(":id/accept")
  @RequirePermissions("agreement:accept")
  @RequireGoodStanding()
  @ApiOperation({ summary: "Accept the current agreement terms" })
  accept(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.agreements.accept(id, user);
  }

  @Post("claim/:reference")
  @RequirePermissions("agreement:accept")
  @RequireGoodStanding()
  @ApiOperation({ summary: "Attach the caller as buyer to an open escrow by its payment ID" })
  claim(@Param("reference") reference: string, @CurrentUser() user: AuthUser) {
    return this.agreements.claim(reference, user);
  }

  @Public()
  @Get("deal/:reference")
  @ApiOperation({ summary: "Terms of a buyer-created deal, for the seller to review" })
  dealSummary(@Param("reference") reference: string) {
    return this.agreements.dealSummary(reference);
  }

  @Post("deal/:reference/accept")
  @RequirePermissions("agreement:accept")
  @RequireGoodStanding()
  @ApiOperation({ summary: "Join a buyer-created deal as its seller and accept the terms" })
  acceptAsSeller(@Param("reference") reference: string, @CurrentUser() user: AuthUser) {
    return this.agreements.acceptAsSeller(reference, user);
  }

  @Post(":reference/invite")
  @RequirePermissions("agreement:create")
  @RequireGoodStanding()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: "Invite the missing buyer or seller to an open escrow by email" })
  invite(@Param("reference") reference: string, @Body() dto: InviteDto, @CurrentUser() user: AuthUser) {
    return this.agreements.invite(reference, dto, user);
  }

  // Party authorization (seller-only) is enforced in the service.
  @Patch(":id/requirements/:requirementId")
  @ApiOperation({ summary: "Seller marks a product requirement MET / DECLINED / PENDING" })
  setRequirementStatus(
    @Param("id") id: string,
    @Param("requirementId") requirementId: string,
    @Body() dto: UpdateRequirementDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.agreements.setRequirementStatus(id, requirementId, dto, user);
  }
}
