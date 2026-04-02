import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { lookup as lookupMimeType } from 'mime-types';
import { Public } from '../../common/decorators/public.decorator';
import { SubmissionContentType } from '../../common/enums/app.enums';
import { ConfigsService } from '../configs/configs.service';
import { StorageService } from '../storage/storage.service';
import { UsersService } from '../users/users.service';
import { PublicSubmissionDto } from './dto/public-submission.dto';
import { SubmissionsService } from './submissions.service';

@Public()
@Controller('public')
export class PublicSubmissionsController {
  constructor(
    private readonly submissionsService: SubmissionsService,
    private readonly usersService: UsersService,
    private readonly configsService: ConfigsService,
    private readonly storageService: StorageService,
  ) {}

  @Get('bootstrap')
  async bootstrap() {
    const [tutorials, categories, aboutText, welcomeText, branding] =
      await Promise.all([
        this.configsService.getByKey('tutorials'),
        this.configsService.getByKey('public_categories'),
        this.configsService.getByKey('about_project'),
        this.configsService.getByKey('welcome_text'),
        this.configsService.getByKey('public_branding'),
      ]);

    return {
      tutorials: tutorials ?? [],
      categories: categories ?? [],
      aboutText: aboutText ?? '',
      welcomeText: welcomeText ?? '',
      branding: branding ?? {},
    };
  }

  @Get('assets/config/:token')
  async configAsset(
    @Param('token') token: string,
    @Res() response: Response,
  ) {
    const asset = await this.storageService.readConfigAssetBuffer(token);
    response.setHeader(
      'Content-Type',
      String(lookupMimeType(asset.fileName) || 'application/octet-stream'),
    );
    response.setHeader(
      'Content-Disposition',
      `inline; filename="${asset.fileName}"`,
    );
    response.send(asset.buffer);
  }

  @Post('submissions')
  @UseInterceptors(FileInterceptor('file'))
  async createSubmission(
    @Body() dto: PublicSubmissionDto,
    @UploadedFile()
    file?: {
      originalname: string;
      mimetype: string;
      buffer: Buffer;
    },
  ) {
    const user = await this.usersService.findOrCreatePublicContributor({
      displayName: dto.fullName ?? 'کاربر سایت',
      phone: dto.phone ?? null,
      metadata: {
        source: 'web',
      },
    });

    const submission = await this.submissionsService.createDraft(
      user.id,
      dto.contentType,
    );

    if (dto.eventDateText) {
      await this.submissionsService.setGuidedAnswer(
        submission.id,
        'eventDateText',
        dto.eventDateText,
      );
    }
    if (dto.city) {
      await this.submissionsService.setGuidedAnswer(
        submission.id,
        'city',
        dto.city,
      );
    }
    if (dto.eventDescription) {
      await this.submissionsService.setGuidedAnswer(
        submission.id,
        'eventDescription',
        dto.eventDescription,
      );
    }
    if (dto.interviewTarget) {
      await this.submissionsService.setInterviewTarget(
        submission.id,
        dto.interviewTarget,
      );
    }

    if (dto.contentType === SubmissionContentType.TEXT) {
      await this.submissionsService.attachTextContent(
        submission.id,
        dto.contentText ?? dto.eventDescription ?? '',
      );
    } else if (file) {
      await this.submissionsService.attachMediaBuffer(submission.id, user.id, {
        fileName: file.originalname,
        mimeType: file.mimetype,
        buffer: file.buffer,
      });
    }

    const finalized = await this.submissionsService.finalizeDraft(
      submission.id,
    );
    return {
      id: finalized.id,
      status: finalized.status,
      title: finalized.title,
    };
  }
}
