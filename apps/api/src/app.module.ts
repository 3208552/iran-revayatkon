import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Module, forwardRef } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { envValidation } from './config/env.validation';
import {
  AdminLog,
  BotSession,
  Category,
  ConfigEntry,
  MediaFile,
  Submission,
  User,
} from './database/entities';
import { AppBootstrapService } from './app-bootstrap.service';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AdminLogsModule } from './modules/admin-logs/admin-logs.module';
import { AiModule } from './modules/ai/ai.module';
import { ArchiveModule } from './modules/archive/archive.module';
import { AuthModule } from './modules/auth/auth.module';
import { BotModule } from './modules/bot/bot.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { ConfigsModule } from './modules/configs/configs.module';
import { StorageModule } from './modules/storage/storage.module';
import { SubmissionsModule } from './modules/submissions/submissions.module';
import { UsersModule } from './modules/users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
      validate: envValidation,
    }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: 120,
      },
    ]),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const dbUrl = configService.get<string>('DB_URL');
        if (dbUrl) {
          return {
            type: 'postgres' as const,
            url: dbUrl,
            ssl:
              configService.get<string>('DB_SSL') === 'true'
                ? { rejectUnauthorized: false }
                : false,
            retryAttempts: 60,
            retryDelay: 5_000,
            synchronize:
              configService.get<string>('DB_SYNC', 'false') === 'true',
            autoLoadEntities: true,
            entities: [
              User,
              Submission,
              MediaFile,
              Category,
              ConfigEntry,
              AdminLog,
              BotSession,
            ],
          };
        }

        const sqljsLocation =
          configService.get<string>('SQLJS_LOCATION') ??
          join(process.cwd(), 'data', 'revayatbot.sqlite');
        mkdirSync(dirname(sqljsLocation), { recursive: true });
        return {
          type: 'sqljs' as const,
          location: sqljsLocation,
          autoSave: true,
          synchronize: true,
          autoLoadEntities: true,
          entities: [
            User,
            Submission,
            MediaFile,
            Category,
            ConfigEntry,
            AdminLog,
            BotSession,
          ],
        };
      },
    }),
    AuthModule,
    UsersModule,
    CategoriesModule,
    ConfigsModule,
    AdminLogsModule,
    StorageModule,
    AiModule,
    forwardRef(() => SubmissionsModule),
    forwardRef(() => BotModule),
    ArchiveModule,
  ],
  controllers: [AppController],
  providers: [AppService, AppBootstrapService],
})
export class AppModule {}
