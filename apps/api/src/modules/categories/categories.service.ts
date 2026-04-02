import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DEFAULT_CATEGORIES } from '../../common/constants/defaults';
import { Category } from '../../database/entities';
import { AdminLogsService } from '../admin-logs/admin-logs.service';
import { UpsertCategoryDto } from './dto/category.dto';

@Injectable()
export class CategoriesService {
  constructor(
    @InjectRepository(Category)
    private readonly categoriesRepository: Repository<Category>,
    private readonly adminLogsService: AdminLogsService,
  ) {}

  async ensureDefaultCategories() {
    const count = await this.categoriesRepository.count();
    if (count) {
      return;
    }

    await this.categoriesRepository.save(
      DEFAULT_CATEGORIES.map((category) =>
        this.categoriesRepository.create(category),
      ),
    );
  }

  async list() {
    return this.categoriesRepository.find({
      order: { order: 'ASC', createdAt: 'ASC' },
    });
  }

  async findByTitle(title: string) {
    return this.categoriesRepository.findOne({ where: { title } });
  }

  async upsert(
    actorId: string,
    id: string | undefined,
    dto: UpsertCategoryDto,
  ) {
    let entity = id
      ? await this.categoriesRepository.findOne({ where: { id } })
      : null;

    if (!entity) {
      entity = this.categoriesRepository.create();
    }

    entity.title = dto.title;
    entity.slug = dto.slug;
    entity.description = dto.description ?? null;
    entity.icon = dto.icon ?? null;
    entity.color = dto.color ?? null;
    entity.order = dto.order ?? 0;
    entity.isActive = dto.isActive ?? true;

    const category = await this.categoriesRepository.save(entity);
    await this.adminLogsService.logAction({
      actorId,
      action: id ? 'categories.update' : 'categories.create',
      entityType: 'category',
      entityId: category.id,
      payload: dto as unknown as Record<string, unknown>,
    });

    return category;
  }

  async remove(actorId: string, id: string) {
    const category = await this.categoriesRepository.findOne({ where: { id } });
    if (!category) {
      throw new NotFoundException('دسته‌بندی پیدا نشد.');
    }
    await this.categoriesRepository.remove(category);
    await this.adminLogsService.logAction({
      actorId,
      action: 'categories.delete',
      entityType: 'category',
      entityId: id,
    });
    return { success: true };
  }
}
