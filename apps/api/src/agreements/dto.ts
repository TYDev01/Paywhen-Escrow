import {
  IsISO8601,
  Max,
  IsString,
  IsInt,
  IsOptional,
  IsArray,
  ValidateNested,
  ArrayMaxSize,
  MinLength,
  MaxLength,
  Min,
  IsIn,
  IsEmail,
  Matches,
} from "class-validator";
import { Transform, Type } from "class-transformer";

// Single-line text: no control characters (keeps titles out of email headers/subjects).
const SINGLE_LINE = /^[^\u0000-\u001f\u007f]*$/;
// NGN amount: up to 12 whole digits (₦999,999,999,999) and 2 decimals.
const AMOUNT = /^\d{1,12}(\.\d{1,2})?$/;
const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim().toLowerCase() : value;

export class MilestoneInputDto {
  @IsString() @MinLength(2) @MaxLength(120) @Matches(SINGLE_LINE, { message: "milestone title must be a single line" })
  title!: string;

  @Matches(AMOUNT, { message: "milestone amount must be a number with at most 2 decimals" })
  amount!: string;
}

export class RequirementInputDto {
  @IsString() @MinLength(2) @MaxLength(200)
  title!: string;

  @IsOptional() @IsString() @MaxLength(1000)
  detail?: string;
}

export class UpdateRequirementDto {
  @IsIn(["PENDING", "MET", "DECLINED"])
  status!: "PENDING" | "MET" | "DECLINED";
}

export class AgreementImageDto {
  @IsString() @MaxLength(260)
  fileName!: string;

  @IsIn(["image/png", "image/jpeg", "image/gif", "image/webp"])
  contentType!: string;

  @IsInt() @Min(1) @Max(5 * 1024 * 1024)
  sizeBytes!: number;
}

export class CreateAgreementDto {
  @IsString() @MinLength(3) @MaxLength(120) @Matches(SINGLE_LINE, { message: "title must be a single line" })
  title!: string;

  @IsOptional() @IsString() @MaxLength(5000)
  description?: string;

  @IsString() @MaxLength(60) @Matches(SINGLE_LINE, { message: "category must be a single line" })
  category!: string;

  /**
   * The counterparty's email. Optional: when omitted the escrow is "open" — the
   * creator is the seller and a buyer attaches later by paying the reference.
   */
  @IsOptional() @Transform(normalizeEmail) @IsEmail()
  counterpartyEmail?: string;

  /** Is the authenticated creator the BUYER or the SELLER? */
  @IsIn(["BUYER", "SELLER"])
  creatorRole!: "BUYER" | "SELLER";

  /** Amount as a decimal string, e.g. "150.00". Parsed with currency-safe math. */
  @Matches(AMOUNT, { message: "amount must be a number with at most 2 decimals" })
  amount!: string;

  // Only NGN escrows can be paid (wallet funding is NGN), so only NGN can be created.
  @IsIn(["NGN"], { message: "Only NGN escrows are supported right now" })
  currency!: "NGN";

  @IsIn(["BUYER", "SELLER", "SPLIT"])
  feePayer!: "BUYER" | "SELLER" | "SPLIT";

  @IsInt() @Min(1) @Max(720)
  inspectionPeriodHours!: number;

  /** SINGLE = one payment; MILESTONES = released in stages. */
  @IsOptional() @IsIn(["SINGLE", "MILESTONES"])
  payoutType?: "SINGLE" | "MILESTONES";

  /** Required when payoutType is MILESTONES; amounts must sum to `amount`. */
  @IsOptional() @IsArray() @ArrayMaxSize(20)
  @ValidateNested({ each: true }) @Type(() => MilestoneInputDto)
  milestones?: MilestoneInputDto[];

  /** Metadata for supporting images (bytes are not persisted without storage). */
  @IsOptional() @IsArray() @ArrayMaxSize(5)
  @ValidateNested({ each: true }) @Type(() => AgreementImageDto)
  images?: AgreementImageDto[];

  /**
   * The buyer's product requirements / desired features. Captured at creation
   * and shown to the seller as a checklist to tick off.
   */
  @IsOptional() @IsArray() @ArrayMaxSize(30)
  @ValidateNested({ each: true }) @Type(() => RequirementInputDto)
  requirements?: RequirementInputDto[];

  @IsOptional() @IsString() @MaxLength(2000)
  releaseConditions?: string;

  @IsOptional() @IsString() @MaxLength(2000)
  refundConditions?: string;

  @IsOptional() @IsISO8601({ strict: true })
  deliveryDeadline?: string; // ISO date
}

export class InviteDto {
  @Transform(normalizeEmail) @IsEmail()
  email!: string;
}
