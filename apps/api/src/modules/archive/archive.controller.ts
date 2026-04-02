import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import { Response } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { FilterSubmissionsDto } from '../submissions/dto/filter-submissions.dto';
import { SubmissionsService } from '../submissions/submissions.service';

@Public()
@Controller('archive/submissions')
export class ArchiveController {
  constructor(private readonly submissionsService: SubmissionsService) {}

  @Get()
  list(@Query() filters: FilterSubmissionsDto) {
    return this.submissionsService.listPublished(filters);
  }

  @Get(':id')
  detail(@Param('id') id: string) {
    return this.submissionsService.getPublishedById(id);
  }

  @Get(':id/media/:mediaId')
  async media(
    @Param('id') id: string,
    @Param('mediaId') mediaId: string,
    @Res() response: Response,
  ) {
    const { mediaFile, buffer } =
      await this.submissionsService.readPublishedMediaBuffer(id, mediaId);

    response.setHeader('Content-Type', mediaFile.mimeType);
    response.setHeader(
      'Content-Disposition',
      `inline; filename="${mediaFile.originalName ?? 'media.bin'}"`,
    );
    response.send(buffer);
  }
}
