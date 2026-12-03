import { IsOptional, IsString, Matches, MaxLength, MinLength } from "class-validator";
import { Transform } from "class-transformer";

const SINGLE_LINE = /^[^\u0000-\u001f\u007f<>]*$/;
const AMOUNT = /^\d{1,9}(\.\d{1,2})?$/;
const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

export class FundWalletDto {
  // A positive naira amount, up to 2 decimal places, e.g. "5000" or "5000.50".
  @IsString()
  @Matches(AMOUNT, { message: "Enter a valid amount." })
  amount!: string;
}

/** A user's notice that they have sent (or are about to send) a bank transfer. */
export class CreateBankDepositDto {
  @IsString()
  @Matches(AMOUNT, { message: "Enter a valid amount." })
  amount!: string;

  // The name on the account the money is sent from, so finance can match it.
  @Transform(trim)
  @IsString()
  @MinLength(2, { message: "Enter the name on the account you’re sending from." })
  @MaxLength(120)
  @Matches(SINGLE_LINE, { message: "Sender name must be a single line of plain text." })
  senderName!: string;
}

export class BankAccountDto {
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  @Matches(SINGLE_LINE, { message: "Bank name must be a single line of plain text." })
  bankName!: string;

  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  @Matches(SINGLE_LINE, { message: "Account name must be a single line of plain text." })
  accountName!: string;

  @Transform(trim)
  @IsString()
  @Matches(/^\d{10}$/, { message: "Account number must be 10 digits." })
  accountNumber!: string;

  // Extra guidance shown under the account details (optional).
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  @Matches(/^[^\u0000-\u0009\u000b-\u001f\u007f<>]*$/, { message: "Instructions must be plain text." })
  instructions?: string;
}

export class ConfirmDepositDto {
  // The amount that actually arrived; defaults to what the user declared.
  @IsOptional()
  @IsString()
  @Matches(AMOUNT, { message: "Enter a valid amount." })
  amount?: string;
}

export class RejectDepositDto {
  @Transform(trim)
  @IsString()
  @MinLength(3, { message: "Give the user a reason." })
  @MaxLength(300)
  @Matches(SINGLE_LINE, { message: "Reason must be a single line of plain text." })
  reason!: string;
}
