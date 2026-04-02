import { Module } from '@nestjs/common';
import { SubmissionsModule } from '../submissions/submissions.module';
import { ArchiveController } from './archive.controller';

@Module({
  imports: [SubmissionsModule],
  controllers: [ArchiveController],
})
export class ArchiveModule {}
