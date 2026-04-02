import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permissions';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { CreateAdminDto, UpdateAdminDto } from './dto/manage-user.dto';
import { UsersService } from './users.service';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('admin/users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Permissions(PERMISSIONS.USERS_READ)
  @Get()
  listUsers(
    @CurrentUser() currentUser: { id: string },
    @Query('role') role?: string,
  ) {
    return this.usersService.listUsers(currentUser.id, role);
  }

  @Permissions(PERMISSIONS.USERS_WRITE)
  @Post()
  createAdmin(
    @CurrentUser() currentUser: { id: string },
    @Body() createAdminDto: CreateAdminDto,
  ) {
    return this.usersService.createAdmin(currentUser.id, createAdminDto);
  }

  @Permissions(PERMISSIONS.USERS_WRITE)
  @Patch(':id')
  updateAdmin(
    @CurrentUser() currentUser: { id: string },
    @Param('id') id: string,
    @Body() updateAdminDto: UpdateAdminDto,
  ) {
    return this.usersService.updateAdmin(currentUser.id, id, updateAdminDto);
  }

  @Permissions(PERMISSIONS.USERS_READ)
  @Get('permissions/catalog')
  permissionsCatalog() {
    return this.usersService.getPermissionCatalog();
  }

  @Permissions(PERMISSIONS.USERS_READ)
  @Get(':id/submissions')
  userSubmissions(
    @CurrentUser() currentUser: { id: string },
    @Param('id') id: string,
  ) {
    return this.usersService.getUserSubmissions(currentUser.id, id);
  }
}
