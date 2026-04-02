import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminLog } from '../../database/entities';
import { AdminLogsService } from './admin-logs.service';

@Module({
  imports: [TypeOrmModule.forFeature([AdminLog])],
  providers: [AdminLogsService],
  exports: [AdminLogsService],
})
export class AdminLogsModule {}
