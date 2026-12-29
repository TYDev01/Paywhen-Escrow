import {
  ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength, ValidateIf,
} from "class-validator";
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

export class SendUserEmailDto {
  @IsIn(["SELECTED", "ALL"])
  audience!: "SELECTED" | "ALL";

  @ValidateIf((dto: SendUserEmailDto) => dto.audience === "SELECTED")
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  userIds?: string[];

  @IsString()
  @MaxLength(150)
  @Matches(/^(?=.*\S)[^\u0000-\u001f\u007f]+$/, { message: "Write a subject on a single line." })
  subject!: string;

  @IsString()
  @MaxLength(5000)
  @Matches(/\S/, { message: "Write a message." })
  message!: string;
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
