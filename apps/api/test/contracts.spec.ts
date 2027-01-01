import * as contracts from '@feria/contracts';
import { describe, expect, expectTypeOf, it } from 'vitest';
import type { CartController } from '../src/modules/cart/presentation/http/controllers/cart.controller.js';
import {
  MAX_CART_LINES,
  MAX_LINE_QUANTITY,
} from '../src/modules/cart/domain/entities/cart.js';
import type { AdminCatalogBrandsController } from '../src/modules/catalog/presentation/http/controllers/admin-catalog-brands.controller.js';
import type { AdminCatalogController } from '../src/modules/catalog/presentation/http/controllers/admin-catalog.controller.js';
import type { CatalogDiscoveryController } from '../src/modules/catalog/presentation/http/controllers/catalog-discovery.controller.js';
import type { CatalogQuoteController } from '../src/modules/catalog/presentation/http/controllers/catalog-quote.controller.js';
import type { CatalogReviewController } from '../src/modules/catalog/presentation/http/controllers/catalog-review.controller.js';
import type { CatalogController } from '../src/modules/catalog/presentation/http/controllers/catalog.controller.js';
import type { SellerCatalogController } from '../src/modules/catalog/presentation/http/controllers/seller-catalog.controller.js';
import { USER_ROLES } from '../src/modules/identity/domain/types/user-role.type.js';
import type { AdminUsersController } from '../src/modules/identity/presentation/http/controllers/admin-users.controller.js';
import type { AuthController } from '../src/modules/identity/presentation/http/controllers/auth.controller.js';
import type { TwoFactorController } from '../src/modules/identity/presentation/http/controllers/two-factor.controller.js';
import type { UsersController } from '../src/modules/identity/presentation/http/controllers/users.controller.js';
import { MAX_STOCK_QUANTITY } from '../src/modules/inventory/domain/policies/inventory-input.policy.js';
import type { AdminInventoryController } from '../src/modules/inventory/presentation/http/controllers/admin-inventory.controller.js';
import type { InventoryAvailabilityController } from '../src/modules/inventory/presentation/http/controllers/inventory-availability.controller.js';
import type { SellerInventoryController } from '../src/modules/inventory/presentation/http/controllers/seller-inventory.controller.js';
import { MEDIA_MAX_BYTES } from '../src/modules/media/domain/entities/media-asset.js';
import { COMMISSION_PERCENT } from '../src/modules/orders/domain/policies/commission.policy.js';
import {
  FREE_SHIPPING_FROM_AMOUNT,
  SHIPPING_FEE_AMOUNT,
} from '../src/modules/orders/domain/policies/shipping-fee.policy.js';
import type { AdminCommissionController } from '../src/modules/orders/presentation/http/controllers/admin-commission.controller.js';
import type { AdminOrdersController } from '../src/modules/orders/presentation/http/controllers/admin-orders.controller.js';
import type { OrdersController } from '../src/modules/orders/presentation/http/controllers/orders.controller.js';
import type { ReviewsController } from '../src/modules/orders/presentation/http/controllers/reviews.controller.js';
import type { SellerCommissionController } from '../src/modules/orders/presentation/http/controllers/seller-commission.controller.js';
import type { SellerOrdersController } from '../src/modules/orders/presentation/http/controllers/seller-orders.controller.js';
import type { AdminShopsController } from '../src/modules/shops/presentation/http/controllers/admin-shops.controller.js';
import type { ShopsController } from '../src/modules/shops/presentation/http/controllers/shops.controller.js';

/**
 * A value after JSON: dates become strings. Optional fields count as present: the catalog's types
 * leave some optional, though its repositories always fill them in.
 */
type Wire<T> = T extends Date
  ? string
  : T extends readonly (infer Item)[]
    ? Wire<Item>[]
    : T extends object
      ? { [Key in keyof T]-?: Wire<Exclude<T[Key], undefined>> }
      : T;

/** What one route answers with. */
type Answer<Controller, Method extends keyof Controller> =
  Controller[Method] extends (...args: never[]) => infer Result
    ? Wire<Awaited<Result>>
    : never;

/**
 * A proposal with the states its query lets through; the API's type names all four
 * (`prisma-catalog-workflow.repository.ts` filters them).
 */
type InState<Proposal, Status> = Proposal extends { status: unknown }
  ? Omit<Proposal, 'status'> & { status: Status }
  : Proposal;

type SellerProductAnswer = Answer<SellerCatalogController, 'get'>;

describe('packages/contracts matches the API', () => {
  // Checked by `tsc`, not by vitest: a renamed or removed field fails the typecheck here.
  it('describes what every route the web reads answers with', () => {
    expectTypeOf<Answer<CartController, 'get'>>().toExtend<contracts.Cart>();
    expectTypeOf<Answer<CartController, 'merge'>>().toExtend<contracts.Cart>();

    expectTypeOf<Answer<CatalogController, 'listProducts'>>().toExtend<
      contracts.Page<contracts.ProductSummary>
    >();
    expectTypeOf<
      Answer<CatalogController, 'getProduct'>
    >().toExtend<contracts.PublicProduct>();
    expectTypeOf<Answer<CatalogDiscoveryController, 'listBrands'>>().toExtend<
      contracts.Brand[]
    >();
    expectTypeOf<Answer<CatalogDiscoveryController, 'categoryTree'>>().toExtend<
      contracts.CategoryNode[]
    >();
    expectTypeOf<
      Answer<CatalogDiscoveryController, 'browse'>
    >().toExtend<contracts.BrowsePage>();
    expectTypeOf<
      Answer<CatalogQuoteController, 'quote'>
    >().toExtend<contracts.Quote>();
    expectTypeOf<
      Answer<SellerCatalogController, 'list'>
    >().toExtend<contracts.SellerProductPage>();
    expectTypeOf<
      Omit<SellerProductAnswer, 'revision'> & {
        revision: InState<SellerProductAnswer['revision'], 'DRAFT' | 'PENDING'>;
      }
    >().toExtend<contracts.SellerProductState>();
    expectTypeOf<Answer<SellerCatalogController, 'create'>>().toExtend<
      Pick<contracts.SellerProductState, 'product'>
    >();
    expectTypeOf<
      InState<
        Answer<CatalogReviewController, 'list'>['items'][number],
        contracts.ReviewStatus
      >
    >().toExtend<contracts.CatalogReview>();
    expectTypeOf<
      Omit<Answer<CatalogReviewController, 'list'>, 'items'>
    >().toExtend<Omit<contracts.CatalogReviewPage, 'items'>>();
    expectTypeOf<Answer<CatalogReviewController, 'audit'>>().toExtend<
      contracts.CatalogAuditEntry[]
    >();
    expectTypeOf<
      Answer<AdminCatalogController, 'listProducts'>
    >().toExtend<contracts.AdminProductPage>();
    expectTypeOf<
      Answer<AdminCatalogController, 'getProduct'>
    >().toExtend<contracts.SellerProduct>();
    expectTypeOf<Answer<AdminCatalogController, 'listCategories'>>().toExtend<
      contracts.AdminCategory[]
    >();
    expectTypeOf<Answer<AdminCatalogBrandsController, 'list'>>().toExtend<
      contracts.AdminBrand[]
    >();

    expectTypeOf<
      Answer<OrdersController, 'place'>
    >().toExtend<contracts.PlacedOrders>();
    expectTypeOf<Answer<OrdersController, 'list'>>().toExtend<contracts.OrderPage>();
    expectTypeOf<Answer<OrdersController, 'get'>>().toExtend<contracts.Order>();
    expectTypeOf<Answer<OrdersController, 'cancel'>>().toExtend<contracts.Order>();
    expectTypeOf<
      Answer<OrdersController, 'review'>
    >().toExtend<contracts.OrderReview>();
    expectTypeOf<Answer<OrdersController, 'listReviews'>>().toExtend<
      contracts.OrderReview[]
    >();
    expectTypeOf<
      Answer<SellerOrdersController, 'list'>
    >().toExtend<contracts.OrderPage>();
    expectTypeOf<Answer<SellerOrdersController, 'get'>>().toExtend<contracts.Order>();
    expectTypeOf<
      Answer<SellerOrdersController, 'summary'>
    >().toExtend<contracts.OrderSummary>();
    expectTypeOf<
      Answer<AdminOrdersController, 'list'>
    >().toExtend<contracts.OrderPage>();
    expectTypeOf<Answer<AdminOrdersController, 'get'>>().toExtend<contracts.Order>();
    expectTypeOf<
      Answer<AdminOrdersController, 'summary'>
    >().toExtend<contracts.OrderSummary>();
    expectTypeOf<
      Answer<SellerCommissionController, 'list'>
    >().toExtend<contracts.CommissionPage>();
    expectTypeOf<
      Answer<AdminCommissionController, 'list'>
    >().toExtend<contracts.CommissionPage>();
    expectTypeOf<
      Answer<AdminCommissionController, 'collect'>
    >().toExtend<contracts.CommissionBill>();
    expectTypeOf<
      Answer<ReviewsController, 'list'>
    >().toExtend<contracts.ProductReviewPage>();

    expectTypeOf<Answer<SellerInventoryController, 'listWarehouses'>>().toExtend<
      contracts.Warehouse[]
    >();
    expectTypeOf<
      Answer<SellerInventoryController, 'listStocks'>
    >().toExtend<contracts.StockPage>();
    expectTypeOf<
      Answer<SellerInventoryController, 'movements'>
    >().toExtend<contracts.MovementPage>();
    expectTypeOf<
      Answer<AdminInventoryController, 'overview'>
    >().toExtend<contracts.OverviewPage>();
    expectTypeOf<Answer<InventoryAvailabilityController, 'check'>>().toExtend<
      contracts.Availability[]
    >();

    expectTypeOf<Answer<UsersController, 'getProfile'>>().toExtend<contracts.User>();
    expectTypeOf<
      Answer<AdminUsersController, 'list'>
    >().toExtend<contracts.UserPage>();
    expectTypeOf<Answer<AuthController, 'login'>>().toExtend<contracts.TokenPair>();
    expectTypeOf<Answer<AuthController, 'refresh'>>().toExtend<contracts.TokenPair>();
    expectTypeOf<Answer<AuthController, 'sessions'>>().toExtend<
      contracts.AuthSession[]
    >();
    expectTypeOf<
      Answer<TwoFactorController, 'status'>
    >().toExtend<contracts.TwoFactorStatus>();

    expectTypeOf<Answer<ShopsController, 'get'>>().toExtend<contracts.Shop>();
    expectTypeOf<Answer<ShopsController, 'mine'>>().toExtend<
      contracts.SellerShop[]
    >();
    expectTypeOf<Answer<ShopsController, 'create'>>().toExtend<contracts.SellerShop>();
    expectTypeOf<
      Answer<AdminShopsController, 'list'>
    >().toExtend<contracts.ShopPage>();
  });

  it('keeps the limits the domain enforces', () => {
    expect(contracts).toMatchObject({
      MAX_CART_LINES,
      MAX_LINE_QUANTITY,
      MAX_STOCK_QUANTITY,
      SHIPPING_FEE_AMOUNT,
      FREE_SHIPPING_FROM_AMOUNT,
      COMMISSION_PERCENT,
      IMAGE_MAX_BYTES: MEDIA_MAX_BYTES,
    });
    expect([...contracts.USER_ROLES].sort()).toEqual([...USER_ROLES].sort());
  });
});
