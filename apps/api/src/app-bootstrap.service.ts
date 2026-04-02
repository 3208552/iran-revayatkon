import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { AuthService } from './modules/auth/auth.service';
import { BotService } from './modules/bot/bot.service';
import { CategoriesService } from './modules/categories/categories.service';
import { ConfigsService } from './modules/configs/configs.service';

@Injectable()
export class AppBootstrapService implements OnApplicationBootstrap {
  private readonly logger = new Logger(AppBootstrapService.name);

  constructor(
    private readonly configsService: ConfigsService,
    private readonly categoriesService: CategoriesService,
    private readonly authService: AuthService,
    private readonly botService: BotService,
  ) {}

  async onApplicationBootstrap() {
    await this.configsService.ensureDefaultConfigs();
    await this.categoriesService.ensureDefaultCategories();
    await this.authService.ensureBootstrapAdmin();
    await this.botService.initializeBotRuntime().catch((error) => {
      this.logger.warn(`bot bootstrap failed: ${String(error)}`);
    });
  }
}
