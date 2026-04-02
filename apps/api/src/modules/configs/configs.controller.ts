import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Put,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permissions';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { StorageService } from '../storage/storage.service';
import { UpdateConfigDto } from './dto/update-config.dto';
import { ConfigsService } from './configs.service';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('admin/configs')
export class ConfigsController {
  constructor(
    private readonly configsService: ConfigsService,
    private readonly storageService: StorageService,
  ) {}

  @Permissions(PERMISSIONS.CONFIGS_READ)
  @Get()
  list() {
    return this.configsService.listGrouped();
  }

  @Permissions(PERMISSIONS.CONFIGS_WRITE)
  @Put()
  upsert(
    @CurrentUser() currentUser: { id: string },
    @Body() items: UpdateConfigDto[],
  ) {
    return this.configsService.upsertMany(currentUser.id, items);
  }

  @Permissions(PERMISSIONS.CONFIGS_WRITE)
  @Post('assets')
  @UseInterceptors(FileInterceptor('file'))
  async uploadAsset(
    @Body('assetKey') assetKey: string,
    @UploadedFile()
    file?: {
      originalname: string;
      mimetype: string;
      buffer: Buffer;
    },
  ) {
    if (!file) {
      throw new BadRequestException('هیچ فایلی برای بارگذاری ارسال نشد.');
    }

    if (!file.mimetype?.startsWith('image/')) {
      throw new BadRequestException('فقط فایل تصویری برای این بخش مجاز است.');
    }

    return this.storageService.saveConfigAsset(
      assetKey,
      file.originalname,
      file.buffer,
      file.mimetype,
    );
  }
}
