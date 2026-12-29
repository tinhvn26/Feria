import { Catch, HttpStatus } from '@nestjs/common';
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import {
  InvalidTwoFactorCodeError,
  TooManyTwoFactorAttemptsError,
  TwoFactorAlreadyEnabledError,
  TwoFactorCodeRequiredError,
  TwoFactorNotAvailableError,
  TwoFactorNotSetUpError,
} from '../../../domain/errors/two-factor.errors.js';

type TwoFactorError =
  | InvalidTwoFactorCodeError
  | TooManyTwoFactorAttemptsError
  | TwoFactorAlreadyEnabledError
  | TwoFactorCodeRequiredError
  | TwoFactorNotAvailableError
  | TwoFactorNotSetUpError;

@Catch(
  InvalidTwoFactorCodeError,
  TooManyTwoFactorAttemptsError,
  TwoFactorAlreadyEnabledError,
  TwoFactorCodeRequiredError,
  TwoFactorNotAvailableError,
  TwoFactorNotSetUpError,
)
export class TwoFactorExceptionFilter implements ExceptionFilter<TwoFactorError> {
  constructor(private readonly httpAdapterHost: HttpAdapterHost) {}

  catch(exception: TwoFactorError, host: ArgumentsHost): void {
    const { httpAdapter } = this.httpAdapterHost;
    const response = host.switchToHttp().getResponse();
    let statusCode = HttpStatus.UNAUTHORIZED;
    let error = 'Unauthorized';

    if (exception instanceof TooManyTwoFactorAttemptsError) {
      statusCode = HttpStatus.TOO_MANY_REQUESTS;
      error = 'Too Many Requests';
      httpAdapter.setHeader(
        response,
        'Retry-After',
        String(exception.retryAfterSeconds),
      );
    } else if (exception instanceof TwoFactorNotAvailableError) {
      statusCode = HttpStatus.FORBIDDEN;
      error = 'Forbidden';
    } else if (
      exception instanceof TwoFactorAlreadyEnabledError ||
      exception instanceof TwoFactorNotSetUpError
    ) {
      statusCode = HttpStatus.CONFLICT;
      error = 'Conflict';
    }

    httpAdapter.reply(
      response,
      { statusCode, message: exception.message, error, code: exception.code },
      statusCode,
    );
  }
}
