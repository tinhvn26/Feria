import { Catch, HttpStatus } from '@nestjs/common';
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import {
  CartFullError,
  CartItemNotFoundError,
  CartItemUnavailableError,
  CartValidationError,
} from '../../../domain/errors/cart.errors.js';

type CartHttpError =
  | CartFullError
  | CartItemNotFoundError
  | CartItemUnavailableError
  | CartValidationError;

const TITLES: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: 'Bad Request',
  [HttpStatus.NOT_FOUND]: 'Not Found',
  [HttpStatus.CONFLICT]: 'Conflict',
};

@Catch(
  CartFullError,
  CartItemNotFoundError,
  CartItemUnavailableError,
  CartValidationError,
)
export class CartExceptionFilter implements ExceptionFilter<CartHttpError> {
  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(error: CartHttpError, host: ArgumentsHost): void {
    const status =
      error instanceof CartValidationError
        ? HttpStatus.BAD_REQUEST
        : error instanceof CartItemNotFoundError
          ? HttpStatus.NOT_FOUND
          : HttpStatus.CONFLICT;
    this.adapterHost.httpAdapter.reply(
      host.switchToHttp().getResponse(),
      {
        statusCode: status,
        message: error.message,
        error: TITLES[status],
        code: error.code,
      },
      status,
    );
  }
}
