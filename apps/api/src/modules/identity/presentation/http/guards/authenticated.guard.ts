import { Inject, Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import type { Response } from 'express';
import { AccessTokenGuard } from './access-token.guard.js';

@Injectable()
export class AuthenticatedGuard implements CanActivate {
  constructor(
    @Inject(AccessTokenGuard) private readonly access: AccessTokenGuard,
  ) {}

  canActivate(context: ExecutionContext): Promise<boolean> {
    context
      .switchToHttp()
      .getResponse<Response>()
      .setHeader('Cache-Control', 'no-store');
    return this.access.canActivate(context);
  }
}
