import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { createObserveModule } from '@nestjs/observe';

import { IdentityModule } from './modules/identity/identity.module.js';
import { CartModule } from './modules/cart/cart.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { InventoryHttpModule } from './modules/inventory/inventory.http.module.js';
import { InventoryWorkerModule } from './modules/inventory/inventory.worker.module.js';
import { MediaWorkerModule } from './modules/media/media.worker.module.js';
import { OrdersModule } from './modules/orders/orders.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    // Loads .env into process.env, so it must come before anything that reads it.
    ConfigModule.forRoot(),
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY,
      appSecret: process.env.OBSERVE_APP_SECRET,
      serviceId: 'marketplace-api',
    }),
    IdentityModule,
    CatalogModule,
    InventoryHttpModule,
    CartModule,
    OrdersModule,
    MediaWorkerModule,

    ...(process.env.INVENTORY_EMBEDDED_WORKER === 'false'
      ? []
      : [InventoryWorkerModule]),
  ],
})
export class AppModule {}
