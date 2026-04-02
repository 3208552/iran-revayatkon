import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
  Inject,
  forwardRef,
  UseInterceptors,
} from '@nestjs/common';
import { Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permissions';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { BaleApiService } from '../bot/bale-api.service';
import { FilterSubmissionsDto } from './dto/filter-submissions.dto';
import {
  ExpertCommentDto,
  RequestInfoDto,
  ReviewActionDto,
  UpdateSubmissionDto,
} from './dto/review-submission.dto';
import { SubmissionsService } from './submissions.service';
import { SubmissionsMediaCookieInterceptor } from '../auth/submissions-media-cookie.interceptor';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@UseInterceptors(SubmissionsMediaCookieInterceptor)
@Controller('admin/submissions')
export class SubmissionsController {
  constructor(
    private readonly submissionsService: SubmissionsService,
    @Inject(forwardRef(() => BaleApiService))
    private readonly baleApiService: BaleApiService,
  ) {}

  @Permissions(PERMISSIONS.ANALYTICS_READ)
  @Get('overview')
  overview() {
    return this.submissionsService.getOverview();
  }

  @Permissions(PERMISSIONS.ANALYTICS_READ)
  @Get('analytics')
  analytics(@Query() filters: FilterSubmissionsDto) {
    return this.submissionsService.getAnalytics(filters);
  }

  @Permissions(PERMISSIONS.SUBMISSIONS_READ)
  @Get()
  list(@Query() filters: FilterSubmissionsDto) {
    return this.submissionsService.listForAdmin(filters);
  }

  @Permissions(PERMISSIONS.SUBMISSIONS_READ)
  @Get(':submissionId/media/:mediaId')
  async media(
    @Param('submissionId') submissionId: string,
    @Param('mediaId') mediaId: string,
    @Res() response: Response,
  ) {
    const { mediaFile, buffer } = await this.submissionsService.readMediaBuffer(
      submissionId,
      mediaId,
    );
    response.setHeader('Content-Type', mediaFile.mimeType);
    response.setHeader(
      'Content-Disposition',
      `inline; filename="${mediaFile.originalName ?? 'media.bin'}"`,
    );
    response.send(buffer);
  }

  @Permissions(PERMISSIONS.SUBMISSIONS_READ)
  @Get(':id')
  detail(@Param('id') id: string) {
    return this.submissionsService.getByIdDetailed(id);
  }

  @Permissions(PERMISSIONS.SUBMISSIONS_REVIEW)
  @Patch(':id')
  update(
    @CurrentUser() currentUser: { id: string },
    @Param('id') id: string,
    @Body() dto: UpdateSubmissionDto,
  ) {
    return this.submissionsService.updateSubmission(currentUser.id, id, dto);
  }

  @Permissions(PERMISSIONS.SUBMISSIONS_PUBLISH)
  @Post(':id/approve')
  async approve(
    @CurrentUser() currentUser: { id: string },
    @Param('id') id: string,
    @Body() dto: ReviewActionDto,
  ) {
    const result = await this.submissionsService.approve(
      currentUser.id,
      id,
      dto,
    );
    const notification = await this.submissionsService.getStatusMessage(id);
    if (notification.baleUserId) {
      await this.baleApiService.sendMessage(
        notification.baleUserId,
        notification.message,
      );
    }
    return result;
  }

  @Permissions(PERMISSIONS.SUBMISSIONS_REVIEW)
  @Post(':id/reject')
  async reject(
    @CurrentUser() currentUser: { id: string },
    @Param('id') id: string,
    @Body() dto: ReviewActionDto,
  ) {
    const result = await this.submissionsService.reject(
      currentUser.id,
      id,
      dto,
    );
    const notification = await this.submissionsService.getStatusMessage(id);
    if (notification.baleUserId) {
      await this.baleApiService.sendMessage(
        notification.baleUserId,
        notification.message,
      );
    }
    return result;
  }

  @Permissions(PERMISSIONS.SUBMISSIONS_REQUEST_INFO)
  @Post(':id/request-info')
  async requestInfo(
    @CurrentUser() currentUser: { id: string },
    @Param('id') id: string,
    @Body() dto: RequestInfoDto,
  ) {
    const result = await this.submissionsService.requestMoreInfo(
      currentUser.id,
      id,
      dto,
    );
    const notification = await this.submissionsService.getStatusMessage(id);
    if (notification.baleUserId) {
      await this.baleApiService.sendMessage(
        notification.baleUserId,
        notification.message,
      );
    }
    return result;
  }

  @Permissions(PERMISSIONS.SUBMISSIONS_EXPERT_COMMENT)
  @Post(':id/expert-comment')
  addExpertComment(
    @CurrentUser() currentUser: { id: string },
    @Param('id') id: string,
    @Body() dto: ExpertCommentDto,
  ) {
    return this.submissionsService.addExpertComment(
      currentUser.id,
      id,
      dto.expertComment,
    );
  }
}
