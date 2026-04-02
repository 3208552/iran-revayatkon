import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { UserRole } from '../../common/enums/app.enums';
import { UsersService } from '../users/users.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async ensureBootstrapAdmin() {
    await this.usersService.ensureBootstrapAdmins({
      login:
        this.configService.get<string>('SUPER_ADMIN_LOGIN') ??
        (this.configService.get<string>('NODE_ENV') !== 'production'
          ? 'superadmin'
          : undefined),
      password:
        this.configService.get<string>('SUPER_ADMIN_PASSWORD') ??
        (this.configService.get<string>('NODE_ENV') !== 'production'
          ? 'Revayat123!'
          : undefined),
      displayName:
        this.configService.get<string>('SUPER_ADMIN_NAME') ?? 'مدیر کل روایت‌ کن',
    });
  }

  async login(login: string, password: string) {
    const user = await this.usersService.findByLogin(login, true);

    if (!user?.passwordHash || !user.isActive) {
      throw new UnauthorizedException('اطلاعات ورود صحیح نیست.');
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('اطلاعات ورود صحیح نیست.');
    }

    if (![UserRole.ADMIN, UserRole.SUPER_ADMIN].includes(user.role)) {
      throw new UnauthorizedException('دسترسی ورود به داشبورد ندارید.');
    }

    const token = await this.jwtService.signAsync({
      sub: user.id,
      role: user.role,
    });

    return {
      accessToken: token,
      user: {
        id: user.id,
        login: user.login,
        displayName: user.displayName,
        role: user.role,
        permissions: user.permissions ?? [],
      },
    };
  }

  async issueAccessTokenForUser(userId: string) {
    const user = await this.usersService.findById(userId, true);
    if (!user || !user.isActive) {
      throw new UnauthorizedException('حساب کاربری معتبر نیست.');
    }

    return this.jwtService.signAsync({
      sub: user.id,
      role: user.role,
    });
  }

  async resolveUserFromAccessToken(token: string) {
    try {
      const payload = await this.jwtService.verifyAsync<{ sub: string }>(token);
      const user = await this.usersService.findById(payload.sub, true);
      if (!user || !user.isActive) {
        return null;
      }

      return user;
    } catch {
      return null;
    }
  }

  async me(userId: string) {
    const user = await this.usersService.findById(userId, true);
    if (!user) {
      throw new UnauthorizedException('کاربر یافت نشد.');
    }

    return {
      id: user.id,
      login: user.login,
      displayName: user.displayName,
      role: user.role,
      permissions: user.permissions ?? [],
    };
  }
}
