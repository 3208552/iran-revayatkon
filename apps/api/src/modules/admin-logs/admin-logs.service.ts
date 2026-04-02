import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AdminLog } from '../../database/entities';

type LogPayload = {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  payload?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
};

@Injectable()
export class AdminLogsService {
  constructor(
    @InjectRepository(AdminLog)
    private readonly adminLogsRepository: Repository<AdminLog>,
  ) {}

  async logAction(input: LogPayload) {
    await this.adminLogsRepository.save(
      this.adminLogsRepository.create({
        actorId: input.actorId ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        payload: input.payload ?? null,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
      }),
    );
  }
}
