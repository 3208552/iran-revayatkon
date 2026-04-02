import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigEntry } from '../../database/entities';
import { AdminLogsModule } from '../admin-logs/admin-logs.module';
import { StorageModule } from '../storage/storage.module';
import { ConfigsController } from './configs.controller';
import { ConfigsService } from './configs.service';

@Module({
  imports: [TypeOrmModule.forFeature([ConfigEntry]), AdminLogsModule, StorageModule],
  controllers: [ConfigsController],
  providers: [ConfigsService],
  exports: [ConfigsService],
})
export class ConfigsModule {}
