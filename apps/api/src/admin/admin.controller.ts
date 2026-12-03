import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiTags, ApiBearerAuth, ApiOperation } from "@nestjs/swagger";
import { AdminService } from "./admin.service";
import { AdminMessageDto, ResolveDisputeDto, ReviewKycDto, UpdateTicketStatusDto, UpdateUserRolesDto, UpdateUserStatusDto } from "./dto";
import { SettlementService } from "../settlement/settlement.service";
import { RequirePermissions } from "../common/decorators/permissions.decorator";
import { CurrentUser, type AuthUser } from "../common/decorators/current-user.decorator";

// Every route is gated by an ADMIN-tier permission (checked server-side by the
// PermissionsGuard). Frontend role checks are cosmetic only.
@ApiTags("admin")
@ApiBearerAuth()
@Controller("admin")
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly settlement: SettlementService,
  ) {}

  @Get("overview")
  @RequirePermissions("transaction:read:any")
  @ApiOperation({ summary: "Platform-wide counters, queues and recent activity" })
  overview() {
    return this.admin.overview();
  }

  // -------------------------------------------------------------------- users

  @Get("users")
  @RequirePermissions("user:manage")
  @ApiOperation({ summary: "List users (search by name/email, filter by status)" })
  listUsers(@Query("search") search?: string, @Query("status") status?: string) {
    return this.admin.listUsers({ search, status });
  }

  @Get("users/:id")
  @RequirePermissions("user:manage")
  @ApiOperation({ summary: "User detail with roles, verification and counts" })
  getUser(@Param("id") id: string) {
    return this.admin.getUser(id);
  }

  @Patch("users/:id/status")
  @RequirePermissions("user:manage")
  @ApiOperation({ summary: "Activate, restrict or deactivate a user" })
  setStatus(@Param("id") id: string, @Body() dto: UpdateUserStatusDto, @CurrentUser() user: AuthUser) {
    return this.admin.setUserStatus(user.id, id, dto);
  }

  @Patch("users/:id/roles")
  @RequirePermissions("role:manage")
  @ApiOperation({ summary: "Replace a user's role assignments" })
  setRoles(@Param("id") id: string, @Body() dto: UpdateUserRolesDto, @CurrentUser() user: AuthUser) {
    return this.admin.setUserRoles(user.id, id, dto);
  }

  // ------------------------------------------------------------- transactions

  @Get("transactions")
  @RequirePermissions("transaction:read:any")
  @ApiOperation({ summary: "List all transactions (filter by state, search)" })
  listTransactions(@Query("state") state?: string, @Query("search") search?: string) {
    return this.admin.listTransactions({ state, search });
  }

  // ---------------------------------------------------------------------- kyc

  @Get("kyc")
  @RequirePermissions("kyc:review")
  @ApiOperation({ summary: "List identity verifications awaiting review" })
  listKyc(@Query("status") status?: string) {
    return this.admin.listKyc({ status });
  }

  @Get("kyc/:id/document")
  @RequirePermissions("kyc:review")
  @ApiOperation({ summary: "Decrypt and return both sides of the uploaded document" })
  getKycDocument(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.admin.getKycDocument(user.id, id);
  }

  @Patch("kyc/:id")
  @RequirePermissions("kyc:review")
  @ApiOperation({ summary: "Approve or reject an identity verification" })
  reviewKyc(@Param("id") id: string, @Body() dto: ReviewKycDto, @CurrentUser() user: AuthUser) {
    return this.admin.reviewKyc(user.id, id, dto);
  }

  // --------------------------------------------------------- payouts / refunds

  @Get("payouts")
  @RequirePermissions("payout:approve")
  @ApiOperation({ summary: "List payouts (defaults to pending)" })
  listPayouts(@Query("status") status?: string) {
    return this.admin.listPayouts({ status });
  }

  @Post("payouts/:id/approve")
  @RequirePermissions("payout:approve")
  @ApiOperation({ summary: "Approve a pending payout and settle it to the seller's wallet" })
  approvePayout(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.settlement.approvePayout(id, user);
  }

  @Get("refunds")
  @RequirePermissions("refund:approve")
  @ApiOperation({ summary: "List refunds (defaults to pending)" })
  listRefunds(@Query("status") status?: string) {
    return this.admin.listRefunds({ status });
  }

  @Post("refunds/:id/approve")
  @RequirePermissions("refund:approve")
  @ApiOperation({ summary: "Approve a pending refund and settle it to the buyer's wallet" })
  approveRefund(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.settlement.approveRefund(id, user);
  }

  // ----------------------------------------------------------------- disputes

  @Get("disputes")
  @RequirePermissions("dispute:resolve")
  @ApiOperation({ summary: "List disputes (defaults to open ones)" })
  listDisputes(@Query("status") status?: string) {
    return this.admin.listDisputes({ status });
  }

  @Get("disputes/:id")
  @RequirePermissions("dispute:resolve")
  @ApiOperation({ summary: "Dispute detail with thread, parties and deliveries" })
  getDispute(@Param("id") id: string) {
    return this.admin.getDispute(id);
  }

  @Post("disputes/:id/messages")
  @RequirePermissions("dispute:message")
  @ApiOperation({ summary: "Reply on a dispute as the dispute team" })
  disputeMessage(@Param("id") id: string, @Body() dto: AdminMessageDto, @CurrentUser() user: AuthUser) {
    return this.admin.addDisputeMessage(user.id, id, dto.body);
  }

  @Post("disputes/:id/resolve")
  @RequirePermissions("dispute:resolve")
  @ApiOperation({ summary: "Decide a dispute (the resulting payout/refund needs another admin's approval)" })
  async resolveDispute(@Param("id") id: string, @Body() dto: ResolveDisputeDto, @CurrentUser() user: AuthUser) {
    await this.settlement.resolveDispute(id, user, dto.outcome, dto.rationale.trim());
    return this.admin.getDispute(id);
  }

  // ------------------------------------------------------------------ support

  @Get("support")
  @RequirePermissions("support:manage")
  @ApiOperation({ summary: "List support tickets (defaults to open/pending)" })
  listTickets(@Query("status") status?: string) {
    return this.admin.listTickets({ status });
  }

  @Get("support/:id")
  @RequirePermissions("support:manage")
  @ApiOperation({ summary: "Support ticket detail with its thread" })
  getTicket(@Param("id") id: string) {
    return this.admin.getTicket(id);
  }

  @Post("support/:id/messages")
  @RequirePermissions("support:manage")
  @ApiOperation({ summary: "Reply to a support ticket as support" })
  replyTicket(@Param("id") id: string, @Body() dto: AdminMessageDto, @CurrentUser() user: AuthUser) {
    return this.admin.replyTicket(user.id, id, dto.body);
  }

  @Patch("support/:id/status")
  @RequirePermissions("support:manage")
  @ApiOperation({ summary: "Change a support ticket's status" })
  setTicketStatus(@Param("id") id: string, @Body() dto: UpdateTicketStatusDto, @CurrentUser() user: AuthUser) {
    return this.admin.setTicketStatus(user.id, id, dto.status);
  }

  // -------------------------------------------------------------------- audit

  @Get("audit")
  @RequirePermissions("audit:read")
  @ApiOperation({ summary: "Recent audit-log entries" })
  listAudit(@Query("entityType") entityType?: string) {
    return this.admin.listAudit({ entityType });
  }
}
