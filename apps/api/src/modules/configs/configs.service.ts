import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DEFAULT_DYNAMIC_CONFIGS } from '../../common/constants/defaults';
import { ConfigEntry } from '../../database/entities';
import { AdminLogsService } from '../admin-logs/admin-logs.service';
import { UpdateConfigDto } from './dto/update-config.dto';

@Injectable()
export class ConfigsService {
  constructor(
    @InjectRepository(ConfigEntry)
    private readonly configsRepository: Repository<ConfigEntry>,
    private readonly adminLogsService: AdminLogsService,
  ) {}

  async ensureDefaultConfigs() {
    const existingKeys = new Set(
      (await this.configsRepository.find()).map((config) => config.key),
    );

    const missing = DEFAULT_DYNAMIC_CONFIGS.filter(
      (config) => !existingKeys.has(config.key),
    );

    if (missing.length) {
      await this.configsRepository.save(
        missing.map((config) => this.configsRepository.create(config)),
      );
    }

    const botEntryMode = await this.configsRepository.findOne({
      where: { key: 'bot_entry_mode' },
    });
    if (!botEntryMode || botEntryMode.value !== 'miniapp-only') {
      await this.setSystemValue('bot_entry_mode', 'miniapp-only', 'bot');
    }

    const botLauncher = await this.configsRepository.findOne({
      where: { key: 'bot_launcher' },
    });
    const botLauncherValue =
      botLauncher && typeof botLauncher.value === 'object' && botLauncher.value
        ? (botLauncher.value as Record<string, unknown>)
        : null;
    if (botLauncherValue && typeof botLauncherValue.launchMode !== 'string') {
      await this.setSystemValue(
        'bot_launcher',
        {
          ...botLauncherValue,
          launchMode: 'browser',
        },
        'bot',
      );
    }
  }

  async listGrouped() {
    const items = await this.configsRepository.find({
      order: { group: 'ASC', key: 'ASC' },
    });

    return items.reduce<Record<string, ConfigEntry[]>>((accumulator, item) => {
      if (!accumulator[item.group]) {
        accumulator[item.group] = [];
      }
      accumulator[item.group].push(item);
      return accumulator;
    }, {});
  }

  async getByKey<T>(key: string): Promise<T | undefined> {
    const record = await this.configsRepository.findOne({ where: { key } });
    return record?.value as T | undefined;
  }

  async upsertMany(actorId: string, items: UpdateConfigDto[]) {
    const records = [];

    for (const item of items) {
      let entity = await this.configsRepository.findOne({
        where: { key: item.key },
      });

      if (!entity) {
        entity = this.configsRepository.create({
          key: item.key,
        });
      }

      entity.group = item.group;
      entity.description = item.description ?? null;
      entity.value = item.value;
      records.push(entity);
    }

    const saved = await this.configsRepository.save(records);
    await this.adminLogsService.logAction({
      actorId,
      action: 'configs.upsert_many',
      entityType: 'config',
      payload: {
        keys: items.map((item) => item.key),
      },
    });
    return saved;
  }

  async setSystemValue(key: string, value: unknown, group = 'system') {
    let entity = await this.configsRepository.findOne({ where: { key } });
    if (!entity) {
      entity = this.configsRepository.create({ key, group, value });
    } else {
      entity.value = value;
      entity.group = entity.group || group;
    }
    return this.configsRepository.save(entity);
  }
}
