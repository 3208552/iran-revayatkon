import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Category, MediaFile, Submission, User } from '../../database/entities';
import { AdminLogsModule } from '../admin-logs/admin-logs.module';
import { AiModule } from '../ai/ai.module';
import { AuthModule } from '../auth/auth.module';
import { BotModule } from '../bot/bot.module';
import { CategoriesModule } from '../categories/categories.module';
import { ConfigsModule } from '../configs/configs.module';
import { StorageModule } from '../storage/storage.module';
import { UsersModule } from '../users/users.module';
import { PublicSubmissionsController } from './public-submissions.controller';
import { MiniAppController } from './mini-app.controller';
import { MySubmissionsController } from './my-submissions.controller';
import { SubmissionsController } from './submissions.controller';
import { SubmissionsService } from './submissions.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Submission, MediaFile, Category, User]),
    AuthModule,
    AiModule,
    StorageModule,
    CategoriesModule,
    ConfigsModule,
    UsersModule,
    AdminLogsModule,
    forwardRef(() => BotModule),
  ],
  controllers: [
    SubmissionsController,
    PublicSubmissionsController,
    MiniAppController,
    MySubmissionsController,
  ],
  providers: [SubmissionsService],
  exports: [SubmissionsService],
})
export class SubmissionsModule {}
