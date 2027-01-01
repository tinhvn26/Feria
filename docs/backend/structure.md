# Cây thư mục backend

Mọi module trong `apps/api/src/modules/` có cùng bố cục `contracts/ domain/ application/ infrastructure/ presentation/` cộng file `<tên>.module.ts`. Unit test (`*.spec.ts`) đặt cạnh code; e2e đặt ở `apps/api/test/`. Quy tắc phụ thuộc giữa các tầng: [arch/README.md](../arch/README.md#2-các-tầng-trong-một-module). Cây thư mục của web: [frontend/README.md](../frontend/README.md#cấu-trúc-thư-mục).

```text
apps/api/
├── prisma/                 # schema.prisma, migrations/ (SQL viết tay)
├── prisma.config.ts
├── src/
│   ├── main.ts             # Khởi động HTTP API
│   ├── worker.ts           # Khởi động riêng worker trả hàng quá hạn (npm run start:worker)
│   ├── app.module.ts       # Ghép các module
│   ├── config/             # app (TRUST_PROXY), auth, identity-mail, inventory
│   ├── platform/
│   │   ├── database/       # PrismaService, thử lại khi xung đột ghi, generated/ (sinh tự động, gitignore)
│   │   └── http/           # global-pipes: kiểm tra chạy cho mọi route; request-fields: hàm dùng chung cho DTO
│   └── modules/            # 7 module bên dưới
├── test/                   # *.e2e-spec.ts, architecture.spec.ts, contracts.spec.ts (so với packages/contracts), spec của inventory và orders, support/
├── scripts/                # benchmark-catalog.mjs
├── docker/                 # compose.yaml: PostgreSQL cho máy dev (npm run db:up)
└── Dockerfile              # Image dùng khi deploy
```

## Identity

```text
identity/
├── contracts/identity.http.ts        # AuthenticatedGuard, AccessTokenGuard, AdminRoleGuard, AuthenticatedRequest, CurrentUserId
├── contracts/identity.roles.ts       # USER_ROLES, UserRole, isUserRole
├── contracts/identity.persistence.ts # findActiveAccount, lockAccount... cho adapter module khác
├── domain/
│   ├── entities/user.ts              # Interface User + các hàm đổi tài khoản (mật khẩu, email, vai trò...)
│   ├── entities/account-action.ts    # Interface AccountAction (mã OTP, link) + issueAccountAction
│   ├── entities/auth-session.ts      # Interface AuthSession + phiên còn dùng được không, xoay token, thu hồi
│   ├── entities/two-factor.ts        # Interface TwoFactor + cài, bật, dùng mã trong app và mã dự phòng
│   ├── errors/                       # auth, users, account-actions
│   ├── policies/                     # user-input, profile-input, password-strength (mật khẩu dễ đoán), user-security (admin cuối),
│   │                                 # account-action, totp (mã trong app), two-factor (khi nào bắt buộc)
│   └── types/                        # user-role (ADMIN/EMPLOYER/CUSTOMER), user-status, account-action-purpose
├── application/
│   ├── auth/                         # AuthService: register, login, refresh, logout; input, tokens
│   ├── users/                        # UsersService (hồ sơ, credential, xoá), AdminUsersService (luật admin), BootstrapAdminService và FirstAdminAccountService (admin đầu tiên),
│   │                                 # administrator-guard (giữ admin cuối, dùng chung); record/result
│   ├── account-actions/              # AccountActionsService: xác minh, reset OTP, đổi email
│   ├── two-factor/                   # TwoFactorService: bật, tắt, kiểm tra mã lúc đăng nhập
│   ├── shared/                       # current-password (kiểm tra mật khẩu hiện tại, đếm lần sai theo tài khoản),
│   │                                 # readable-code (sinh mã dễ gõ)
│   └── ports/                        # user, session, account-action, two-factor repository; password-hasher, secret-cipher, token-issuer,
│                                     # login-attempt-limiter, identity-mailer, message-builder, logger,
│                                     # email-verification-requester
├── infrastructure/
│   ├── persistence/                  # prisma-user, -session, -account-action, -two-factor repository; prisma-rate-limit.store,
│   │                                 # prisma-login-attempt.limiter; account.persistence (phần cho module khác)
│   ├── security/                     # jwt-token.issuer, scrypt-password.hasher, aes-secret.cipher
│   └── mail/                         # smtp-identity.mailer, account-action-message.builder, identity-mail.html (giao diện thư), identity-mail.worker
└── presentation/
    ├── cli/                          # bootstrap-admin (admin đầu tiên), reset-two-factor (gỡ xác thực hai lớp)
    └── http/
        ├── controllers/              # auth, users, admin-users, account-actions
        ├── dto/{auth,users,account-actions,two-factor}/   # mỗi DTO một file: login.request.ts, register.request.ts...
        ├── guards/                   # access-token, authenticated (cho module khác), admin-role, rate-limit (chỉ đếm route có @Throttle)
        ├── decorators/               # current-user-id, current-session-id
        └── filters/                  # auth, users, account-actions
```

`User` chứa credential nên không bao giờ được trả thẳng ra ngoài. Hồ sơ trả về đi qua `UserProfileResult`, ghép từ `User` và bảng `UserProfile` (avatar).

## Shops

```text
shops/
├── contracts/shops.api.ts            # SHOP_ACCESS, luật quyền shop (assertShopManageable, mayManageShop), ShopActor, ShopState, lỗi
├── contracts/shops.persistence.ts    # findShopState, findShopNames, sellableShopWhere/-IdsSql cho adapter module khác
├── domain/                           # entities/shop.ts, errors/, policies/shop-access.policy.ts (luật quyền shop)
├── application/                      # shops.service.ts (hiện thực SHOP_ACCESS), ports/shop.repository.ts
├── infrastructure/persistence/       # prisma-shop.repository.ts (chỉ đọc/ghi + transaction), shop.persistence.ts
└── presentation/http/                # shops, admin-shops controller; dto, decorator, filter
```

## Catalog

```text
catalog/
├── contracts/                        # catalog-pricing.api.ts (CATALOG_PRICING), catalog-variants.api.ts (CATALOG_VARIANTS),
│                                     # catalog-listings.api.ts (CATALOG_LISTINGS)
├── domain/
│   ├── entities/                     # product (kèm các variant), catalog-revision (bản sửa chờ duyệt), category, brand
│   ├── value-objects/                # money, product-image, variant-attributes
│   ├── policies/                     # catalog-input, catalog-search, category-attributes, product-change
│   └── errors/
├── application/
│   ├── admin/                        # Quản trị category, product, variant
│   ├── query/                        # Truy vấn public, cursor, phần được phép trả ra ngoài
│   ├── seller/                       # Sản phẩm theo shop, bản sửa, gửi duyệt
│   ├── review/                       # Duyệt bản sửa, nhật ký
│   ├── quote/                        # Báo giá (hiện thực CatalogPricing)
│   ├── taxonomy/                     # Brand
│   ├── shared/                       # Input dùng chung, CatalogPage, policy query/version, quyền ghi (catalog-access),
│   │                                 # luật tạo/lưu product dùng chung cho admin, seller, duyệt (product-writes)
│   └── ports/                        # catalog, seller, taxonomy, workflow repository; catalog-store (đọc/ghi trong transaction);
│                                     # access, purchasing reader; actor; runtime
├── infrastructure/
│   ├── persistence/                  # prisma-category, -brand, -product repository: chỉ khoá, đọc, ghi (prisma-catalog gộp chúng lại);
│   │                                 # catalog-persistence.shared (mapper, đổi lỗi lưu trữ); -catalog-workflow; -catalog-purchasing.reader
│   └── integrations/catalog-integrity.ts   # Đọc người gọi/shop, ghi MediaUsage và nhật ký trong cùng transaction
└── presentation/http/                # controllers (public, discovery, quote, seller, admin, brands, review),
                                      # dto/{products,variants,categories,brands}, filter, middleware (thuộc tính), catalog-actor
```

## Media

```text
media/
├── media.worker.module.ts            # MediaCleanupWorker
├── contracts/media.api.ts            # MEDIA_ASSETS: resolveForShop; lỗi
├── contracts/media.persistence.ts    # bindMediaUsages, releaseMediaUsages, holdMediaUrls cho adapter module khác
├── domain/                           # entities/media-asset.ts, errors/
├── application/                      # media.service.ts, ports/media.ports.ts
├── infrastructure/
│   ├── persistence/                  # prisma-media.repository.ts, media-usage.persistence.ts
│   ├── storage/                      # local-media.storage.ts
│   ├── jobs/                         # media-cleanup.worker.ts
│   └── image/                        # sharp-image.processor.ts
└── presentation/http/                # controllers, filters
```

## Inventory

```text
inventory/
├── inventory.module.ts               # Lõi: wiring, export INVENTORY_RESERVATIONS và các service
├── inventory.http.module.ts          # Controller, filter
├── inventory.worker.module.ts        # ReservationExpiryWorker
├── contracts/                        # inventory.api.ts (INVENTORY_RESERVATIONS, lỗi), inventory.types.ts,
│                                     # inventory.persistence.ts (dùng trong transaction của module khác)
├── domain/
│   ├── entities/                     # warehouse, stock-movement; class: stock (0 ≤ reserved ≤ onHand), reservation (máy trạng thái)
│   ├── policies/                     # stock-allocation (chọn và tách kho), inventory-input (validate)
│   └── errors/
├── application/
│   ├── warehouses/ · stock/          # Kho; nhập, điều chỉnh, chuyển kho
│   ├── reservations/                 # Giữ, xác nhận, xuất, trả, hết hạn; reservation-transitions dùng chung với Orders
│   ├── availability/ · overview/     # Còn/hết hàng cho khách; báo cáo toàn sàn cho admin
│   ├── shared/                       # Thử lại khi thua cuộc ghi, phân quyền theo scope, phân trang/kết quả
│   └── ports/                        # unit of work, warehouse/stock/reservation repository, access và overview reader, clock, id
├── infrastructure/
│   ├── persistence/                  # Prisma repository; unit of work, reservationsInTransaction, overview reader
│   └── jobs/reservation-expiry.worker.ts
└── presentation/http/                # seller-inventory, admin-inventory, inventory-availability controller;
                                      # dto/{stock,warehouses}, decorator, filter
```

## Cart

```text
cart/
├── cart.module.ts                    # Wiring; dùng CATALOG_LISTINGS của Catalog và guard của Identity
├── contracts/cart.persistence.ts     # removeCartLines: Orders gọi trong transaction lưu đơn
├── domain/                           # entities/cart.ts (hàm thuần: thêm, đổi số lượng, xoá, gộp; giới hạn 100 dòng, 999 mỗi dòng), errors/
├── application/                      # cart.service.ts, ports/cart.repository.ts
├── infrastructure/persistence/       # prisma-cart.repository.ts (khoá tài khoản, chỉ ghi dòng đã đổi), cart.persistence.ts
└── presentation/http/                # cart controller; dto, filter
```

## Orders

```text
orders/
├── orders.module.ts                  # Wiring; dùng CATALOG_PRICING, INVENTORY_RESERVATIONS, SHOP_ACCESS (chưa có contracts/)
├── domain/
│   ├── entities/                     # order.ts (class, máy trạng thái), order-review.ts (đánh giá, che tên người mua)
│   ├── policies/                     # Validate input, phí ship, hoa hồng, khoảng ngày của thống kê
│   └── errors/
├── application/
│   ├── checkout/                     # Đặt hàng: báo giá, giữ hàng, tách đơn theo shop, idempotency
│   ├── buyer/ · fulfilment/          # Người mua (xem, huỷ); chủ shop/ADMIN (confirm, ship, deliver, huỷ)
│   ├── reviews/                      # Đánh giá sản phẩm sau khi nhận hàng
│   ├── summary/                      # Thống kê: toàn sàn cho ADMIN, riêng shop cho chủ shop
│   ├── commission/                   # Hoa hồng theo tháng của từng shop, ADMIN đánh dấu đã thu
│   ├── shared/                       # order-transition (đổi đơn và hàng giữ cùng lúc), fulfilment-scope (shop hay cả sàn), đổi lỗi Catalog/Inventory, view
│   └── ports/                        # order-unit-of-work.ts (unit of work, store, access reader, actor), order-summary.reader, commission.store
├── infrastructure/persistence/       # prisma-order.store.ts, prisma-order-review.store.ts, prisma-order-unit-of-work.ts, prisma-commission.store.ts
└── presentation/http/                # orders, seller-orders, admin-orders, seller-commission, admin-commission, reviews controller; dto/{orders,reviews}, decorator, filter
```
