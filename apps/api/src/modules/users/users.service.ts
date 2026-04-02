import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { DEFAULT_PERMISSION_CATALOG } from '../../common/constants/permissions';
import { UserRole } from '../../common/enums/app.enums';
import { User } from '../../database/entities';
import { AdminLogsService } from '../admin-logs/admin-logs.service';
import { CreateAdminDto, UpdateAdminDto } from './dto/manage-user.dto';

type BootstrapAdminInput = {
  login?: string;
  password?: string;
  displayName?: string;
};

type PublicContributorInput = {
  displayName?: string | null;
  phone?: string | null;
  metadata?: Record<string, unknown>;
};

type BaleProfile = {
  id: number | string;
  username?: string;
  first_name?: string;
  last_name?: string;
};

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly adminLogsService: AdminLogsService,
  ) {}

  private resolvePermissionsForRole(role: UserRole, permissions?: string[]) {
    if (role === UserRole.SUPER_ADMIN) {
      return ['*'];
    }

    if (role === UserRole.USER) {
      return [];
    }

    return Array.from(new Set(permissions ?? []));
  }

  private isHiddenAdminAccount(metadata?: Record<string, unknown> | null) {
    return metadata?.hiddenAdminAccount === true;
  }

  private assertVisibleToActor<T extends Pick<User, 'id' | 'metadata'>>(
    actorId: string,
    user: T | null,
  ): asserts user is T {
    if (!user || (this.isHiddenAdminAccount(user.metadata) && user.id !== actorId)) {
      throw new NotFoundException('کاربر موردنظر پیدا نشد.');
    }
  }

  async ensureBootstrapAdmins(input: BootstrapAdminInput) {
    if (!input.login || !input.password) {
      return;
    }

    const existing = await this.usersRepository.findOne({
      where: { login: input.login },
      select: {
        id: true,
        login: true,
        role: true,
      },
    });

    if (existing) {
      return;
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    await this.usersRepository.save(
      this.usersRepository.create({
        login: input.login,
        displayName: input.displayName ?? 'مدیر کل روایت‌کن',
        passwordHash,
        role: UserRole.SUPER_ADMIN,
        permissions: ['*'],
      }),
    );
  }

  async findById(id: string, includePassword = false) {
    return this.usersRepository.findOne({
      where: { id },
      select: includePassword
        ? {
            id: true,
            login: true,
            displayName: true,
            role: true,
            permissions: true,
            isActive: true,
            passwordHash: true,
            baleUserId: true,
            username: true,
            phone: true,
            lastSeenAt: true,
            createdAt: true,
            updatedAt: true,
            metadata: true,
          }
        : undefined,
    });
  }

  async findByLogin(login: string, includePassword = false) {
    return this.usersRepository.findOne({
      where: { login },
      select: includePassword
        ? {
            id: true,
            login: true,
            displayName: true,
            role: true,
            permissions: true,
            isActive: true,
            passwordHash: true,
            metadata: true,
          }
        : undefined,
    });
  }

  async findByBaleUserId(baleUserId: string) {
    return this.usersRepository.findOne({ where: { baleUserId } });
  }

  async touchFromBaleProfile(profile: BaleProfile) {
    const baleUserId = String(profile.id);
    const displayName =
      `${profile.first_name ?? ''} ${profile.last_name ?? ''}`.trim();

    let user = await this.findByBaleUserId(baleUserId);
    if (!user) {
      user = this.usersRepository.create({
        baleUserId,
        username: profile.username ?? null,
        displayName: displayName || profile.username || 'کاربر روایت',
        role: UserRole.USER,
        permissions: [],
        lastSeenAt: new Date().toISOString(),
      });
    } else {
      user.username = profile.username ?? user.username;
      user.displayName = displayName || user.displayName;
      user.lastSeenAt = new Date().toISOString();
    }

    return this.usersRepository.save(user);
  }

  async updatePhone(id: string, phone: string) {
    const user = await this.usersRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('کاربر موردنظر پیدا نشد.');
    }

    user.phone = phone;
    return this.usersRepository.save(user);
  }

  async findOrCreatePublicContributor(input: PublicContributorInput) {
    const normalizedPhone = input.phone?.trim() || null;

    if (normalizedPhone) {
      const existingByPhone = await this.usersRepository.findOne({
        where: {
          phone: normalizedPhone,
          role: UserRole.USER,
        },
      });
      if (existingByPhone) {
        existingByPhone.displayName =
          input.displayName?.trim() ||
          existingByPhone.displayName ||
          'کاربر سایت';
        existingByPhone.metadata = {
          ...(existingByPhone.metadata ?? {}),
          ...(input.metadata ?? {}),
        };
        return this.usersRepository.save(existingByPhone);
      }
    }

    const user = this.usersRepository.create({
      displayName: input.displayName?.trim() || 'کاربر سایت',
      phone: normalizedPhone,
      role: UserRole.USER,
      permissions: [],
      metadata: input.metadata ?? { source: 'web' },
      lastSeenAt: new Date().toISOString(),
    });

    return this.usersRepository.save(user);
  }

  async listUsers(actorId: string, role?: string) {
    const query = this.usersRepository
      .createQueryBuilder('user')
      .loadRelationCountAndMap('user.submissionsCount', 'user.submissions');

    query.where(
      `("user"."metadata" IS NULL OR "user"."metadata"::jsonb ->> 'hiddenAdminAccount' IS DISTINCT FROM 'true' OR "user"."id" = :actorId)`,
      { actorId },
    );

    if (role) {
      query.andWhere('user.role = :role', { role });
    }

    query.orderBy('user.createdAt', 'DESC');
    return query.getMany();
  }

  async getUserSubmissions(actorId: string, id: string) {
    const user = await this.usersRepository.findOne({
      where: { id },
      relations: {
        submissions: {
          category: true,
          mediaFiles: true,
        },
      },
    });

    this.assertVisibleToActor(actorId, user);

    return {
      user,
      submissions: [...(user.submissions ?? [])].sort(
        (left, right) => right.createdAt.getTime() - left.createdAt.getTime(),
      ),
    };
  }

  getPermissionCatalog() {
    return DEFAULT_PERMISSION_CATALOG;
  }

  async createAdmin(actorId: string, createAdminDto: CreateAdminDto) {
    const existing = await this.usersRepository.findOne({
      where: { login: createAdminDto.login },
    });

    if (existing) {
      throw new ConflictException('این نام کاربری قبلاً ثبت شده است.');
    }

    const passwordHash = await bcrypt.hash(createAdminDto.password, 10);
    const role = (createAdminDto.role as UserRole) ?? UserRole.ADMIN;
    const entity = this.usersRepository.create({
      login: createAdminDto.login,
      displayName: createAdminDto.displayName,
      passwordHash,
      role,
      permissions: this.resolvePermissionsForRole(
        role,
        createAdminDto.permissions,
      ),
    });

    const user = await this.usersRepository.save(entity);
    await this.adminLogsService.logAction({
      actorId,
      action: 'users.create_admin',
      entityType: 'user',
      entityId: user.id,
      payload: {
        role: user.role,
        permissions: user.permissions,
      },
    });

    return user;
  }

  async updateAdmin(
    actorId: string,
    id: string,
    updateAdminDto: UpdateAdminDto,
  ) {
    const user = await this.usersRepository.findOne({
      where: { id },
      select: {
        id: true,
        login: true,
        displayName: true,
        role: true,
        permissions: true,
        isActive: true,
        passwordHash: true,
        metadata: true,
      },
    });

    this.assertVisibleToActor(actorId, user);

    if (updateAdminDto.displayName !== undefined) {
      user.displayName = updateAdminDto.displayName;
    }
    if (updateAdminDto.role) {
      user.role = updateAdminDto.role;
    }
    if (updateAdminDto.permissions) {
      user.permissions = this.resolvePermissionsForRole(
        user.role,
        updateAdminDto.permissions,
      );
    }
    if (!updateAdminDto.permissions && updateAdminDto.role) {
      user.permissions = this.resolvePermissionsForRole(
        user.role,
        user.permissions ?? undefined,
      );
    }
    if (updateAdminDto.isActive !== undefined) {
      user.isActive = updateAdminDto.isActive;
    }
    if (updateAdminDto.password) {
      user.passwordHash = await bcrypt.hash(updateAdminDto.password, 10);
    }

    const updated = await this.usersRepository.save(user);
    await this.adminLogsService.logAction({
      actorId,
      action: 'users.update_admin',
      entityType: 'user',
      entityId: updated.id,
      payload: {
        role: updated.role,
        permissions: updated.permissions,
        isActive: updated.isActive,
      },
    });

    return updated;
  }
}
