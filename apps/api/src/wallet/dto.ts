import { IsString, Matches } from "class-validator";

export class FundWalletDto {
  // A positive naira amount, up to 2 decimal places, e.g. "5000" or "5000.50".
  @IsString()
  @Matches(/^\d{1,9}(\.\d{1,2})?$/, { message: "Enter a valid amount." })
  amount!: string;
}
