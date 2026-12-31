import {
  ForbiddenException,
  HttpStatus,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import authConfig from '../../../../../config/auth.config.js';
import { TOKEN_ISSUER } from '../../../application/ports/token-issuer.js';
import type { TokenIssuer } from '../../../application/ports/token-issuer.js';
import { SESSION_REPOSITORY } from '../../../application/ports/session.repository.js';
import type { SessionRepository } from '../../../application/ports/session.repository.js';
import { isSessionActive } from '../../../domain/entities/auth-session.js';
import type { UserRole } from '../../../domain/types/user-role.type.js';
import { mustSetUpTwoFactor } from '../../../domain/policies/two-factor.policy.js';
import { WITHOUT_TWO_FACTOR } from '../decorators/allow-without-two-factor.decorator.js';

export interface AuthenticatedRequest extends Request {
  userId?: string;
  sessionId?: string;
  role?: UserRole;
}

@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    @Inject(TOKEN_ISSUER)
    private readonly tokenIssuer: TokenIssuer,
    @Inject(SESSION_REPOSITORY)
    private readonly sessionRepository: SessionRepository,
    @Inject(authConfig.KEY)
    private readonly config: ConfigType<typeof authConfig>,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    const match =
      typeof authorization === 'string'
        ? /^Bearer +(\S+)$/i.exec(authorization.trim())
        : null;

    if (!match) {
      throw new UnauthorizedException('Cần access token dạng Bearer');
    }

    const subject = await this.tokenIssuer.verifyAccessToken(match[1]);

    if (!subject) {
      throw new UnauthorizedException('Access token không hợp lệ hoặc đã hết hạn');
    }

    const found = await this.sessionRepository.find(
      subject.sessionId,
      subject.userId,
    );
    if (!found || !isSessionActive(found.session, found.account, new Date())) {
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ hoặc đã hết hạn');
    }

    const { role } = found.account;
    // Here and not in AdminRoleGuard: sellers' routes also let administrators act on any shop.
    if (
      mustSetUpTwoFactor(
        { role, twoFactorEnabled: found.twoFactorEnabled },
        this.config.adminTwoFactorRequired,
      ) &&
      !this.reflector.getAllAndOverride<boolean>(WITHOUT_TWO_FACTOR, [
        context.getHandler(),
        context.getClass(),
      ])
    ) {
      throw new ForbiddenException({
        statusCode: HttpStatus.FORBIDDEN,
        message: 'Tài khoản quản trị cần bật xác thực hai lớp trước',
        error: 'Forbidden',
        code: 'TWO_FACTOR_SETUP_REQUIRED',
      });
    }

    request.userId = subject.userId;
    request.sessionId = subject.sessionId;
    request.role = role;
    return true;
  }
}
