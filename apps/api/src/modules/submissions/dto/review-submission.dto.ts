import { IsOptional, IsString, MinLength } from 'class-validator';

export class UpdateSubmissionDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  summary?: string;

  @IsOptional()
  @IsString()
  contentText?: string;

  @IsOptional()
  @IsString()
  reviewNotes?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  expertComment?: string;
}

export class ReviewActionDto {
  @IsOptional()
  @IsString()
  reviewNotes?: string;
}

export class RequestInfoDto {
  @IsString()
  @MinLength(8)
  message!: string;
}

export class ExpertCommentDto {
  @IsString()
  @MinLength(4)
  expertComment!: string;
}
