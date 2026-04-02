import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BotSession } from '../../database/entities';
import { ConfigsModule } from '../configs/configs.module';
import { SubmissionsModule } from '../submissions/submissions.module';
import { UsersModule } from '../users/users.module';
import { BaleApiService } from './bale-api.service';
import { BotController } from './bot.controller';
import { BotService } from './bot.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([BotSession]),
    UsersModule,
    ConfigsModule,
    forwardRef(() => SubmissionsModule),
  ],
  controllers: [BotController],
  providers: [BaleApiService, BotService],
  exports: [BaleApiService, BotService],
})
export class BotModule {}
