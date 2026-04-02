import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { extractJwtToken } from './auth-cookie';
import { UsersService } from '../users/users.service';

type JwtPayload = {
  sub: string;
};

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly usersService: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (request: Record<string, unknown>) => extractJwtToken(request),
      ]),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>(
        'JWT_SECRET',
        'change-me-in-production',
      ),
    });
  }

  async validate(payload: JwtPayload) {
    const user = await this.usersService.findById(payload.sub, true);

    if (!user || !user.isActive) {
      throw new UnauthorizedException('حساب کاربری معتبر نیست.');
    }

    return {
      id: user.id,
      login: user.login,
      role: user.role,
      permissions: user.permissions ?? [],
      displayName: user.displayName,
    };
  }
}
