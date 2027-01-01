import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { AuthenticatedGuard } from '../../../../identity/contracts/identity.http.js';
import { OrderFulfilmentService } from '../../../application/fulfilment/order-fulfilment.service.js';
import type { OrderActor } from '../../../application/ports/order-unit-of-work.js';
import { OrderSummaryService } from '../../../application/summary/order-summary.service.js';
import { CurrentOrderActor } from '../decorators/order-actor.decorator.js';
import { OrderListQuery } from '../dto/orders/order-list.query.js';
import { OrderReasonRequest } from '../dto/orders/order-reason.request.js';
import { OrderSummaryQuery } from '../dto/orders/order-summary.query.js';
import { OrderVersionRequest } from '../dto/orders/order-version.request.js';
import { OrdersExceptionFilter } from '../filters/orders-exception.filter.js';

const uuid = new ParseUUIDPipe({ version: '4' });
const shop = (shopId: string) => ({ kind: 'shop', shopId }) as const;

@Controller('seller/shops/:shopId/orders')
@UseGuards(AuthenticatedGuard)
@UseFilters(OrdersExceptionFilter)
export class SellerOrdersController {
  constructor(
    private readonly orders: OrderFulfilmentService,
    private readonly summaries: OrderSummaryService,
  ) {}

  @Get()
  list(
    @Param('shopId', uuid) shopId: string,
    @Query() query: OrderListQuery,
    @CurrentOrderActor() actor: OrderActor,
  ) {
    return this.orders.list(shop(shopId), actor, query);
  }

  @Get('summary')
  summary(
    @Param('shopId', uuid) shopId: string,
    @Query() query: OrderSummaryQuery,
    @CurrentOrderActor() actor: OrderActor,
  ) {
    return this.summaries.summary(shop(shopId), query.days, actor);
  }

  @Get(':id')
  get(
    @Param('shopId', uuid) shopId: string,
    @Param('id', uuid) id: string,
    @CurrentOrderActor() actor: OrderActor,
  ) {
    return this.orders.get(shop(shopId), id, actor);
  }

  @Post(':id/confirm')
  @HttpCode(200)
  confirm(
    @Param('shopId', uuid) shopId: string,
    @Param('id', uuid) id: string,
    @Body() input: OrderVersionRequest,
    @CurrentOrderActor() actor: OrderActor,
  ) {
    return this.orders.confirm(shop(shopId), id, input, actor);
  }

  @Post(':id/ship')
  @HttpCode(200)
  ship(
    @Param('shopId', uuid) shopId: string,
    @Param('id', uuid) id: string,
    @Body() input: OrderVersionRequest,
    @CurrentOrderActor() actor: OrderActor,
  ) {
    return this.orders.ship(shop(shopId), id, input, actor);
  }

  @Post(':id/deliver')
  @HttpCode(200)
  deliver(
    @Param('shopId', uuid) shopId: string,
    @Param('id', uuid) id: string,
    @Body() input: OrderVersionRequest,
    @CurrentOrderActor() actor: OrderActor,
  ) {
    return this.orders.deliver(shop(shopId), id, input, actor);
  }

  @Post(':id/return')
  @HttpCode(200)
  takeBack(
    @Param('shopId', uuid) shopId: string,
    @Param('id', uuid) id: string,
    @Body() input: OrderReasonRequest,
    @CurrentOrderActor() actor: OrderActor,
  ) {
    return this.orders.takeBack(shop(shopId), id, input, actor);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(
    @Param('shopId', uuid) shopId: string,
    @Param('id', uuid) id: string,
    @Body() input: OrderReasonRequest,
    @CurrentOrderActor() actor: OrderActor,
  ) {
    return this.orders.cancel(shop(shopId), id, input, actor);
  }
}
