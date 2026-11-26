import { IsOptional, IsString, MaxLength, MinLength } from "class-validator";

export class SubmitDeliveryDto {
  // A carrier code from GET /deliveries/carriers (e.g. "DHL", "OTHER").
  @IsString()
  @MaxLength(32)
  carrier!: string;

  // Required when carrier is "OTHER".
  @IsOptional()
  @IsString()
  @MaxLength(80)
  carrierName?: string;

  @IsString()
  @MinLength(3, { message: "Enter the tracking number." })
  @MaxLength(100)
  trackingNumber!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
