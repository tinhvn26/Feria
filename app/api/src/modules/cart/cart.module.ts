import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../platform/database/database.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { CATALOG_LISTINGS } from '../catalog/contracts/catalog-listings.api.js';
import type { CatalogListings } from '../catalog/contracts/catalog-listings.api.js';
import { IdentityModule } from '../identity/identity.module.js';
import { CartService } from './application/cart.service.js';
import { CART_REPOSITORY } from './application/ports/cart.repository.js';
import type { CartRepository } from './application/ports/cart.repository.js';
import { PrismaCartRepository } from './infrastructure/persistence/prisma-cart.repository.js';
import { CartController } from './presentation/http/controllers/cart.controller.js';
import { CartExceptionFilter } from './presentation/http/filters/cart-exception.filter.js';
import { CartAuthenticatedGuard } from './presentation/http/guards/cart-authenticated.guard.js';

@Module({
  imports: [DatabaseModule, IdentityModule, CatalogModule],
  controllers: [CartController],
  providers: [
    { provide: CART_REPOSITORY, useClass: PrismaCartRepository },
    {
      provide: CartService,
      inject: [CART_REPOSITORY, CATALOG_LISTINGS],
      useFactory: (carts: CartRepository, catalog: CatalogListings) =>
        new CartService(carts, catalog, { now: () => new Date() }),
    },
    CartAuthenticatedGuard,
    CartExceptionFilter,
  ],
})
export class CartModule {}
