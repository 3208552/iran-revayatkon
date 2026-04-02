import { IsIn, IsOptional, IsString, MinLength } from 'class-validator';
import { SubmissionContentType } from '../../../common/enums/app.enums';

export class PublicSubmissionDto {
  @IsOptional()
  @IsString()
  fullName?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsString()
  @IsIn([
    SubmissionContentType.TEXT,
    SubmissionContentType.VOICE,
    SubmissionContentType.VIDEO,
    SubmissionContentType.IMAGE,
  ])
  contentType!: SubmissionContentType;

  @IsOptional()
  @IsString()
  @MinLength(2)
  eventDateText?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  city?: string;

  @IsOptional()
  @IsString()
  eventDescription?: string;

  @IsOptional()
  @IsString()
  interviewTarget?: string;

  @IsOptional()
  @IsString()
  contentText?: string;
}
