import { Catch, HttpStatus } from '@nestjs/common';
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import {
  EmailAlreadyExistsError,
  GuessablePasswordError,
  InvalidFullNameError,
} from '../../../domain/errors/auth.errors.js';
import {
  EmptyProfileUpdateError,
  AccountChangedError,
  AdminRequiredError,
  IncorrectPasswordError,
  InvalidAccountInputError,
  LastAdminError,
  TooManyPasswordAttemptsError,
  UserNotFoundError,
  UserUnavailableError,
} from '../../../domain/errors/users.errors.js';

type UsersApplicationError =
  | EmailAlreadyExistsError
  | UserUnavailableError
  | EmptyProfileUpdateError
  | InvalidFullNameError
  | AccountChangedError
  | AdminRequiredError
  | IncorrectPasswordError
  | InvalidAccountInputError
  | LastAdminError
  | GuessablePasswordError
  | TooManyPasswordAttemptsError
  | UserNotFoundError;

@Catch(
  EmailAlreadyExistsError,
  UserUnavailableError,
  EmptyProfileUpdateError,
  InvalidFullNameError,
  AccountChangedError,
  AdminRequiredError,
  IncorrectPasswordError,
  InvalidAccountInputError,
  LastAdminError,
  GuessablePasswordError,
  TooManyPasswordAttemptsError,
  UserNotFoundError,
)
export class UsersExceptionFilter implements ExceptionFilter<UsersApplicationError> {
  constructor(private readonly httpAdapterHost: HttpAdapterHost) {}

  catch(exception: UsersApplicationError, host: ArgumentsHost): void {
    const { httpAdapter } = this.httpAdapterHost;
    const response = host.switchToHttp().getResponse();
    let statusCode = HttpStatus.BAD_REQUEST;
    let error = 'Bad Request';
    if (
      exception instanceof UserUnavailableError ||
      exception instanceof IncorrectPasswordError
    ) {
      statusCode = HttpStatus.UNAUTHORIZED;
      error = 'Unauthorized';
    } else if (exception instanceof AdminRequiredError) {
      statusCode = HttpStatus.FORBIDDEN;
      error = 'Forbidden';
    } else if (exception instanceof UserNotFoundError) {
      statusCode = HttpStatus.NOT_FOUND;
      error = 'Not Found';
    } else if (
      exception instanceof AccountChangedError ||
      exception instanceof EmailAlreadyExistsError ||
      exception instanceof LastAdminError
    ) {
      statusCode = HttpStatus.CONFLICT;
      error = 'Conflict';
    } else if (exception instanceof TooManyPasswordAttemptsError) {
      statusCode = HttpStatus.TOO_MANY_REQUESTS;
      error = 'Too Many Requests';
      httpAdapter.setHeader(
        response,
        'Retry-After',
        String(exception.retryAfterSeconds),
      );
    }

    httpAdapter.reply(
      response,
      {
        statusCode,
        message: exception.message,
        error,
        code: (exception as { code: string }).code,
      },
      statusCode,
    );
  }
}
