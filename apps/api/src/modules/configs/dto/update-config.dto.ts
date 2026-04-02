import { IsOptional, IsString } from 'class-validator';

export class UpdateConfigDto {
  @IsString()
  key!: string;

  @IsString()
  group!: string;

  @IsOptional()
  @IsString()
  description?: string;

  value!: unknown;
}
