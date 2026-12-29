import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  TwoFactorService,
  type TwoFactorStatus,
} from '../../../application/two-factor/two-factor.service.js';
import { AllowWithoutTwoFactor } from '../decorators/allow-without-two-factor.decorator.js';
import { CurrentSessionId } from '../decorators/current-session-id.decorator.js';
import { CurrentUserId } from '../decorators/current-user-id.decorator.js';
import { DisableTwoFactorRequest } from '../dto/two-factor/disable-two-factor.request.js';
import { EnableTwoFactorRequest } from '../dto/two-factor/enable-two-factor.request.js';
import { SetUpTwoFactorRequest } from '../dto/two-factor/set-up-two-factor.request.js';
import { TwoFactorExceptionFilter } from '../filters/two-factor-exception.filter.js';
import { UsersExceptionFilter } from '../filters/users-exception.filter.js';
import { AccessTokenGuard } from '../guards/access-token.guard.js';

@Controller('auth/two-factor')
@Throttle({ default: { limit: 120, ttl: 60_000 } })
@UseGuards(AccessTokenGuard)
@AllowWithoutTwoFactor()
@UseFilters(UsersExceptionFilter, TwoFactorExceptionFilter)
export class TwoFactorController {
  constructor(private readonly twoFactor: TwoFactorService) {}

  @Get()
  status(@CurrentUserId() userId: string): Promise<TwoFactorStatus> {
    return this.twoFactor.status(userId);
  }

  @Post('setup')
  @Throttle({ default: { limit: 10 } })
  @HttpCode(200)
  setUp(
    @CurrentUserId() userId: string,
    @Body() body: SetUpTwoFactorRequest,
  ): Promise<{ secret: string; uri: string }> {
    return this.twoFactor.begin(userId, body.currentPassword);
  }

  @Post('enable')
  @Throttle({ default: { limit: 10 } })
  @HttpCode(200)
  async enable(
    @CurrentUserId() userId: string,
    @CurrentSessionId() sessionId: string,
    @Body() body: EnableTwoFactorRequest,
  ): Promise<{ recoveryCodes: string[] }> {
    return {
      recoveryCodes: await this.twoFactor.enable(userId, sessionId, body.code),
    };
  }

  @Post('disable')
  @Throttle({ default: { limit: 10 } })
  @HttpCode(204)
  disable(
    @CurrentUserId() userId: string,
    @Body() body: DisableTwoFactorRequest,
  ): Promise<void> {
    return this.twoFactor.disable(userId, body.currentPassword, body.code);
  }
}
