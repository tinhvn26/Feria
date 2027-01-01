import {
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
import {
  AdminRoleGuard,
  AuthenticatedGuard,
} from '../../../../identity/contracts/identity.http.js';
import { CommissionService } from '../../../application/commission/commission.service.js';
import type { OrderActor } from '../../../application/ports/order-unit-of-work.js';
import { CurrentOrderActor } from '../decorators/order-actor.decorator.js';
import { OrderListQuery } from '../dto/orders/order-list.query.js';
import { OrdersExceptionFilter } from '../filters/orders-exception.filter.js';

@Controller('admin/commission')
@UseGuards(AuthenticatedGuard, AdminRoleGuard)
@UseFilters(OrdersExceptionFilter)
export class AdminCommissionController {
  constructor(private readonly commissions: CommissionService) {}

  @Get()
  list(@Query() query: OrderListQuery, @CurrentOrderActor() actor: OrderActor) {
    return this.commissions.list({ kind: 'admin' }, query, actor);
  }

  @Post(':shopId/:month/collect')
  @HttpCode(200)
  collect(
    @Param('shopId', new ParseUUIDPipe({ version: '4' })) shopId: string,
    @Param('month') month: string,
    @CurrentOrderActor() actor: OrderActor,
  ) {
    return this.commissions.collect(shopId, month, actor);
  }
}
