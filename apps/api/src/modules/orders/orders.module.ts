import { Module } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DatabaseModule } from '../../platform/database/database.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { CATALOG_PRICING } from '../catalog/contracts/catalog-pricing.api.js';
import type { CatalogPricing } from '../catalog/contracts/catalog-pricing.api.js';
import { IdentityModule } from '../identity/identity.module.js';
import { INVENTORY_RESERVATIONS } from '../inventory/contracts/inventory.api.js';
import type { InventoryReservations } from '../inventory/contracts/inventory.api.js';
import { InventoryModule } from '../inventory/inventory.module.js';
import { SHOP_ACCESS } from '../shops/contracts/shops.api.js';
import type { ShopAccess } from '../shops/contracts/shops.api.js';
import { ShopsModule } from '../shops/shops.module.js';
import { OrderBuyerService } from './application/buyer/order-buyer.service.js';
import { OrderCheckoutService } from './application/checkout/order-checkout.service.js';
import { CommissionService } from './application/commission/commission.service.js';
import { OrderFulfilmentService } from './application/fulfilment/order-fulfilment.service.js';
import { COMMISSION_STORE } from './application/ports/commission.store.js';
import type { CommissionStore } from './application/ports/commission.store.js';
import { ORDER_UNIT_OF_WORK } from './application/ports/order-unit-of-work.js';
import { OrderReviewService } from './application/reviews/order-review.service.js';
import type { OrderUnitOfWork } from './application/ports/order-unit-of-work.js';
import { ORDER_SUMMARY } from './application/ports/order-summary.reader.js';
import type { OrderSummaryReader } from './application/ports/order-summary.reader.js';
import { OrderSummaryService } from './application/summary/order-summary.service.js';
import { PrismaCommissionStore } from './infrastructure/persistence/prisma-commission.store.js';
import { PrismaOrderSummaryReader } from './infrastructure/persistence/prisma-order-summary.reader.js';
import { PrismaOrderUnitOfWork } from './infrastructure/persistence/prisma-order-unit-of-work.js';
import { AdminCommissionController } from './presentation/http/controllers/admin-commission.controller.js';
import { AdminOrdersController } from './presentation/http/controllers/admin-orders.controller.js';
import { OrdersController } from './presentation/http/controllers/orders.controller.js';
import { ReviewsController } from './presentation/http/controllers/reviews.controller.js';
import { SellerCommissionController } from './presentation/http/controllers/seller-commission.controller.js';
import { SellerOrdersController } from './presentation/http/controllers/seller-orders.controller.js';
import { OrdersExceptionFilter } from './presentation/http/filters/orders-exception.filter.js';

const ids = { next: randomUUID };
const clock = { now: () => new Date() };

@Module({
  imports: [
    DatabaseModule,
    IdentityModule,
    ShopsModule,
    CatalogModule,
    InventoryModule,
  ],
  controllers: [
    OrdersController,
    SellerOrdersController,
    AdminOrdersController,
    SellerCommissionController,
    AdminCommissionController,
    ReviewsController,
  ],
  providers: [
    { provide: ORDER_UNIT_OF_WORK, useClass: PrismaOrderUnitOfWork },
    {
      provide: OrderCheckoutService,
      inject: [ORDER_UNIT_OF_WORK, CATALOG_PRICING, INVENTORY_RESERVATIONS],
      useFactory: (
        unitOfWork: OrderUnitOfWork,
        pricing: CatalogPricing,
        reservations: InventoryReservations,
      ) =>
        new OrderCheckoutService(unitOfWork, pricing, reservations, ids, clock),
    },
    {
      provide: OrderBuyerService,
      inject: [ORDER_UNIT_OF_WORK],
      useFactory: (unitOfWork: OrderUnitOfWork) =>
        new OrderBuyerService(unitOfWork, clock),
    },
    {
      provide: OrderFulfilmentService,
      inject: [ORDER_UNIT_OF_WORK, SHOP_ACCESS],
      useFactory: (unitOfWork: OrderUnitOfWork, shops: ShopAccess) =>
        new OrderFulfilmentService(unitOfWork, shops, clock),
    },
    {
      provide: OrderReviewService,
      inject: [ORDER_UNIT_OF_WORK],
      useFactory: (unitOfWork: OrderUnitOfWork) =>
        new OrderReviewService(unitOfWork, ids, clock),
    },
    { provide: ORDER_SUMMARY, useClass: PrismaOrderSummaryReader },
    {
      provide: OrderSummaryService,
      inject: [ORDER_SUMMARY, SHOP_ACCESS],
      useFactory: (reader: OrderSummaryReader, shops: ShopAccess) =>
        new OrderSummaryService(reader, shops, clock),
    },
    { provide: COMMISSION_STORE, useClass: PrismaCommissionStore },
    {
      provide: CommissionService,
      inject: [COMMISSION_STORE, SHOP_ACCESS],
      useFactory: (store: CommissionStore, shops: ShopAccess) =>
        new CommissionService(store, shops, clock),
    },
    OrdersExceptionFilter,
  ],
})
export class OrdersModule {}
