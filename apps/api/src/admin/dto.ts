import { IsArray, IsIn, IsOptional, IsString, MaxLength, MinLength, ArrayUnique } from "class-validator";
import { ROLES } from "@escrow/core";

const USER_STATUSES = ["ACTIVE", "RESTRICTED", "DEACTIVATED"] as const;

export class UpdateUserStatusDto {
  @IsIn(USER_STATUSES)
  status!: (typeof USER_STATUSES)[number];
}

export class UpdateUserRolesDto {
  @IsArray()
  @ArrayUnique()
  @IsIn([...ROLES], { each: true })
  roles!: string[];
}

export class ReviewKycDto {
  @IsIn(["APPROVE", "REJECT"])
  decision!: "APPROVE" | "REJECT";

  // Level granted on approval (defaults to BASIC).
  @IsOptional()
  @IsIn(["BASIC", "ENHANCED"])
  level?: "BASIC" | "ENHANCED";

  // Required when rejecting: shown to the user as the reason.
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class AdminMessageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  body!: string;
}

export class ResolveDisputeDto {
  // Partial splits aren't supported: the whole held amount goes one way.
  @IsIn(["FULL_BUYER_REFUND", "FULL_SELLER_PAYOUT"])
  outcome!: "FULL_BUYER_REFUND" | "FULL_SELLER_PAYOUT";

  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  rationale!: string;
}

export class UpdateTicketStatusDto {
  @IsIn(["OPEN", "PENDING", "RESOLVED", "CLOSED"])
  status!: "OPEN" | "PENDING" | "RESOLVED" | "CLOSED";
}
