import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { PERMISSIONS } from '../../common/constants/permissions';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { UpsertCategoryDto } from './dto/category.dto';
import { CategoriesService } from './categories.service';

@Controller()
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Public()
  @Get('categories')
  listPublic() {
    return this.categoriesService.list();
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions(PERMISSIONS.CATEGORIES_READ)
  @Get('admin/categories')
  listAdmin() {
    return this.categoriesService.list();
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions(PERMISSIONS.CATEGORIES_WRITE)
  @Post('admin/categories')
  create(
    @CurrentUser() currentUser: { id: string },
    @Body() dto: UpsertCategoryDto,
  ) {
    return this.categoriesService.upsert(currentUser.id, undefined, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions(PERMISSIONS.CATEGORIES_WRITE)
  @Patch('admin/categories/:id')
  update(
    @CurrentUser() currentUser: { id: string },
    @Param('id') id: string,
    @Body() dto: UpsertCategoryDto,
  ) {
    return this.categoriesService.upsert(currentUser.id, id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions(PERMISSIONS.CATEGORIES_WRITE)
  @Delete('admin/categories/:id')
  remove(@CurrentUser() currentUser: { id: string }, @Param('id') id: string) {
    return this.categoriesService.remove(currentUser.id, id);
  }
}
