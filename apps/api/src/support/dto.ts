import { IsString, IsIn, IsOptional, IsArray, ValidateNested, ArrayMaxSize, IsInt, Min, Max, MaxLength, MinLength } from "class-validator";
import { Type } from "class-transformer";

export const SUPPORT_CATEGORIES = ["PAYMENTS", "DISPUTES", "ACCOUNT", "VERIFICATION", "OTHER"] as const;
export const SUPPORT_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;

export class TicketAttachmentDto {
  @IsString() @MaxLength(260)
  fileName!: string;

  @IsIn(["image/jpeg", "image/png", "image/webp", "application/pdf"])
  contentType!: string;

  @IsInt() @Min(1) @Max(10 * 1024 * 1024)
  sizeBytes!: number;
}

export class CreateTicketDto {
  @IsString() @MinLength(3) @MaxLength(140)
  subject!: string;

  /** Department the ticket is routed to. */
  @IsIn(SUPPORT_CATEGORIES)
  category!: (typeof SUPPORT_CATEGORIES)[number];

  @IsOptional() @IsIn(SUPPORT_PRIORITIES)
  priority?: (typeof SUPPORT_PRIORITIES)[number];

  @IsOptional() @IsString() @MaxLength(80)
  relatedReference?: string;

  @IsString() @MinLength(10) @MaxLength(5000)
  message!: string;

  @IsOptional() @IsArray() @ArrayMaxSize(5)
  @ValidateNested({ each: true }) @Type(() => TicketAttachmentDto)
  attachments?: TicketAttachmentDto[];
}

export class TicketMessageDto {
  @IsString() @MinLength(1) @MaxLength(5000)
  body!: string;
}
