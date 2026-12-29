import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { CurrentUserId } from '../../../../identity/contracts/identity.http.js';
import { CartService } from '../../../application/cart.service.js';
import { CartItemRequest } from '../dto/cart-item.request.js';
import { CartQuantityRequest } from '../dto/cart-quantity.request.js';
import { MergeCartRequest } from '../dto/merge-cart.request.js';
import { CartExceptionFilter } from '../filters/cart-exception.filter.js';
import { CartAuthenticatedGuard } from '../guards/cart-authenticated.guard.js';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Every route answers with the whole cart. */
@Controller('cart')
@UseGuards(CartAuthenticatedGuard)
@UseFilters(CartExceptionFilter)
export class CartController {
  constructor(private readonly carts: CartService) {}

  @Get()
  get(@CurrentUserId() userId: string) {
    return this.carts.get(userId);
  }

  @Post('items')
  @HttpCode(200)
  add(@CurrentUserId() userId: string, @Body() input: CartItemRequest) {
    return this.carts.add(userId, input);
  }

  @Patch('items/:variantId')
  setQuantity(
    @CurrentUserId() userId: string,
    @Param('variantId', uuid) variantId: string,
    @Body() input: CartQuantityRequest,
  ) {
    return this.carts.setQuantity(userId, variantId, input.quantity);
  }

  @Delete('items/:variantId')
  remove(
    @CurrentUserId() userId: string,
    @Param('variantId', uuid) variantId: string,
  ) {
    return this.carts.remove(userId, variantId);
  }

  @Post('merge')
  @HttpCode(200)
  merge(@CurrentUserId() userId: string, @Body() input: MergeCartRequest) {
    return this.carts.merge(userId, input.lines);
  }
}
