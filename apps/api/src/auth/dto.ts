import { Transform } from "class-transformer";
import { IsEmail, IsOptional, IsString, Matches, MinLength, MaxLength } from "class-validator";

const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim().toLowerCase() : value;

export class RegisterDto {
  @Transform(normalizeEmail)
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  // Single line: the name appears in emails sent to other people.
  @Matches(/^[^\u0000-\u001f\u007f<>]*$/, { message: "Name can’t contain line breaks or angle brackets" })
  displayName!: string;

  @IsString()
  @MinLength(10, { message: "Password must be at least 10 characters" })
  @MaxLength(200)
  password!: string;
}

export class LoginDto {
  @Transform(normalizeEmail)
  @IsEmail()
  email!: string;

  @IsString()
  @MaxLength(200)
  password!: string;
}

export class RefreshDto {
  // Normally sent as the HttpOnly cookie; the body field is accepted only so
  // sessions created before the cookie change can migrate once.
  @IsOptional()
  @IsString()
  @MaxLength(200)
  refreshToken?: string;
}

export class ChangePasswordDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  currentPassword!: string;

  @IsString()
  @MinLength(10, { message: "New password must be at least 10 characters" })
  @MaxLength(200)
  newPassword!: string;
}

export class TokenDto {
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  token!: string;
}

export class ForgotPasswordDto {
  @Transform(normalizeEmail)
  @IsEmail()
  email!: string;
}

export class ResetPasswordDto {
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  token!: string;

  @IsString()
  @MinLength(10, { message: "New password must be at least 10 characters" })
  @MaxLength(200)
  newPassword!: string;
}
