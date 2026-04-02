import {
  Body,
  Controller,
  ForbiddenException,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { PERMISSIONS } from '../../common/constants/permissions';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { BotService } from './bot.service';

@Controller('bot')
export class BotController {
  constructor(
    private readonly botService: BotService,
    private readonly configService: ConfigService,
  ) {}

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions(PERMISSIONS.BOT_MANAGE)
  @Post('webhook/sync')
  syncWebhook() {
    return this.botService.syncWebhookConfig();
  }

  @Public()
  @Post('webhook/:secret')
  async handleWebhook(
    @Param('secret') secret: string,
    @Body() payload: Record<string, unknown>,
  ) {
    const expectedSecret = this.configService.get<string>('BOT_WEBHOOK_SECRET');
    if (expectedSecret && secret !== expectedSecret) {
      throw new ForbiddenException('Invalid webhook secret.');
    }

    await this.botService.handleIncomingWebhook(payload);
    return { ok: true };
  }
}
