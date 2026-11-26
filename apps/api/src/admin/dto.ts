import { IsArray, IsIn, IsOptional, IsString, MaxLength, ArrayUnique } from "class-validator";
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
