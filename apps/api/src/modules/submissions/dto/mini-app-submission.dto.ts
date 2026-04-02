import { Transform } from 'class-transformer';
import {
  IsArray,
  IsOptional,
  Matches,
  IsString,
  MinLength,
} from 'class-validator';

function normalizeIranianMobile(value: unknown) {
  if (typeof value !== 'string') {
    return value;
  }

  if (!value.trim()) {
    return undefined;
  }

  let normalized = value
    .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[^\d+]/g, '');

  if (normalized.startsWith('+98')) {
    normalized = `0${normalized.slice(3)}`;
  } else if (normalized.startsWith('0098')) {
    normalized = `0${normalized.slice(4)}`;
  } else if (normalized.startsWith('98')) {
    normalized = `0${normalized.slice(2)}`;
  }

  return normalized.replace(/\D/g, '').slice(0, 11);
}

export class MiniAppSubmissionDto {
  @IsOptional()
  @IsString()
  baleInitData?: string;

  @IsString()
  @MinLength(2)
  narratorName!: string;

  @IsString()
  @MinLength(8)
  eventDateText!: string;

  @IsString()
  eventDateGregorian!: string;

  @IsString()
  province!: string;

  @IsString()
  city!: string;

  @IsString()
  narrativeDomain!: string;

  @IsOptional()
  @IsString()
  narrativeDomainOther?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value : undefined))
  textNarrative?: string;

  @IsOptional()
  @Transform(({ value }) => normalizeIranianMobile(value))
  @Matches(/^09\d{9}$/, {
    message: 'شماره موبایل باید با ۰۹ شروع شود و ۱۱ رقمی باشد.',
  })
  phoneNumber?: string;

  @IsOptional()
  @IsString()
  imageCaptions?: string;

  @IsOptional()
  @IsArray()
  parsedImageCaptions?: string[];
}
