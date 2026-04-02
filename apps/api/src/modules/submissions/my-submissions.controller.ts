import { Controller, Get, Param, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { SubmissionsService } from './submissions.service';

@UseGuards(JwtAuthGuard)
@Controller('v1/my-submissions')
export class MySubmissionsController {
  constructor(private readonly submissionsService: SubmissionsService) {}

  @Get()
  list(@CurrentUser() currentUser: { id: string }) {
    return this.submissionsService.listMine(currentUser.id);
  }

  @Get(':id')
  detail(
    @CurrentUser() currentUser: { id: string },
    @Param('id') id: string,
  ) {
    return this.submissionsService.getMineById(currentUser.id, id);
  }

  @Get(':id/media/:mediaId')
  async media(
    @CurrentUser() currentUser: { id: string },
    @Param('id') id: string,
    @Param('mediaId') mediaId: string,
    @Res() response: Response,
  ) {
    const { mediaFile, buffer } = await this.submissionsService.readMineMediaBuffer(
      currentUser.id,
      id,
      mediaId,
    );

    response.setHeader('Content-Type', mediaFile.mimeType);
    response.setHeader(
      'Content-Disposition',
      `inline; filename="${mediaFile.originalName ?? 'media.bin'}"`,
    );
    response.send(buffer);
  }
}
