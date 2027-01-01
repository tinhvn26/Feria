import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { AuthenticatedGuard } from '../../../../identity/contracts/identity.http.js';
import { CommissionService } from '../../../application/commission/commission.service.js';
import type { OrderActor } from '../../../application/ports/order-unit-of-work.js';
import { CurrentOrderActor } from '../decorators/order-actor.decorator.js';
import { OrderListQuery } from '../dto/orders/order-list.query.js';
import { OrdersExceptionFilter } from '../filters/orders-exception.filter.js';

@Controller('seller/shops/:shopId/commission')
@UseGuards(AuthenticatedGuard)
@UseFilters(OrdersExceptionFilter)
export class SellerCommissionController {
  constructor(private readonly commissions: CommissionService) {}

  @Get()
  list(
    @Param('shopId', new ParseUUIDPipe({ version: '4' })) shopId: string,
    @Query() query: OrderListQuery,
    @CurrentOrderActor() actor: OrderActor,
  ) {
    return this.commissions.list({ kind: 'shop', shopId }, query, actor);
  }
}
