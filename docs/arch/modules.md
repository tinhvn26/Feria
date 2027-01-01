# Module backend

`apps/api/src/modules/` có 7 module. Mỗi module có các thư mục `contracts/ domain/ application/ infrastructure/ presentation/` và file `<tên>.module.ts`; chỉ tạo thư mục con khi thực sự có code. Cây thư mục: [backend/structure.md](../backend/structure.md). Sơ đồ phụ thuộc: [diagram/modules.md](../diagram/modules.md).

## 1. Ai giữ việc gì

| Module | Giữ | Không giữ |
|---|---|---|
| [Identity](../backend/identity.md) | Tài khoản, phiên đăng nhập, role | Thông tin shop, đơn hàng |
| [Shops](../backend/shops.md) | Chủ shop, trạng thái `ACTIVE`/`SUSPENDED` | |
| [Catalog](../backend/catalog.md) | Danh mục, thương hiệu, sản phẩm, giá niêm yết, duyệt bài | Số lượng tồn |
| [Media](../backend/media.md) | File ảnh, ảnh đang được dùng ở đâu | |
| [Inventory](../backend/inventory.md) | Kho, số lượng tồn, hàng giữ cho đơn | |
| [Cart](../backend/cart.md) | Món và số lượng trong giỏ của tài khoản | Tên, giá bán (hỏi Catalog lúc xem), tồn kho |
| [Orders](../backend/orders.md) | Lần đặt hàng, đơn, vòng đời đơn, đánh giá, bản chụp giá và địa chỉ, hoa hồng shop nợ sàn | Tồn kho, giá niêm yết |

## 2. Ai được gọi ai

| Module | Dùng |
|---|---|
| Identity | (không module nào) |
| Shops | Identity |
| Media | Identity, Shops |
| Catalog | Identity, Shops, Media |
| Inventory | Identity, Shops, Catalog |
| Cart | Identity, Catalog |
| Orders | Identity, Shops, Catalog, Media, Inventory, Cart |

Không được có phụ thuộc vòng. Vì vậy Catalog không import Inventory, và trạng thái còn/hết hàng là một endpoint riêng của Inventory. Không module nào import Orders.

`app.module.ts` chỉ ghép module, không chứa logic. Inventory tách wiring thành ba file dùng chung application/domain: `inventory.module.ts` (lõi), `inventory.http.module.ts` (controller) và `inventory.worker.module.ts` (worker). Worker dọn ảnh nằm ở `media.worker.module.ts`.

## 3. Contract hiện có

Module khác chỉ được gọi qua thư mục `contracts/`.

| Contract | Module cung cấp | Dùng để |
|---|---|---|
| `identity.http.ts` | Identity | `AuthenticatedGuard`, `AdminRoleGuard`, `AuthenticatedRequest`, `CurrentUserId`, `AccessTokenGuard` |
| `identity.roles.ts` | Identity | `USER_ROLES`, `UserRole`, `isUserRole`: danh sách role duy nhất, không viết tay ở module khác |
| `identity.persistence.ts` | Identity | `findActiveAccount`, `lockAccount`, `activeAccountWhere`, `activeAccountIdsSql`: kiểm tra tài khoản trong transaction của module khác |
| `shops.persistence.ts` | Shops | `findShopState`, `sellableShopWhere`, `sellableShopIdsSql`, `findShopNames`: kiểm tra shop trong transaction, lọc shop còn bán, đọc tên shop |
| `media.persistence.ts` | Media | `bindMediaUsages`, `releaseMediaUsages`, `holdMediaUrls` (cho đơn hàng, chỉ có URL ảnh): ghi ảnh đang được dùng trong transaction của module khác |
| `inventory.persistence.ts` | Inventory | `reservationsInTransaction`: đọc, xác nhận, xuất, nhận lại, huỷ hàng giữ trong transaction của module khác |
| `cart.persistence.ts` | Cart | `removeCartLines`: xoá các món vừa mua khỏi giỏ trong transaction lưu đơn |
| `SHOP_ACCESS` | Shops | `requireManageable`, `assertSellable` |
| `shops.api.ts` | Shops | `assertShopManageable`, `mayManageShop`: luật quyền shop duy nhất, không viết tay ở module khác |
| `MEDIA_ASSETS` | Media | `resolveForShop`: kiểm tra quyền, lấy URL chuẩn của ảnh theo `assetId` |
| `CATALOG_PRICING` | Catalog | Báo giá hiện tại theo variant |
| `CATALOG_VARIANTS` | Catalog | Cho biết variant thuộc shop nào |
| `CATALOG_LISTINGS` | Catalog | Tên, ảnh, shop, giá hiện tại của variant và nó còn bán không, kể cả variant đã ngừng bán |
| `INVENTORY_RESERVATIONS` | Inventory | Giữ, đọc (`get`), xác nhận, xuất, nhận lại hàng đã xuất (`takeBack`), huỷ hàng (`release`, tuỳ chọn `refuseIfShipped`) |

Các file `contracts/*.persistence.ts` chỉ dành cho tầng `infrastructure/` của module khác, vì chúng nhận `Prisma.TransactionClient`. Nhờ đó Catalog, Orders và Media không đọc thẳng bảng `User`, `Shop`, `MediaAsset`, `MediaUsage`: module sở hữu bảng viết truy vấn và luật, module gọi chỉ truyền transaction của mình vào.

Có ba chỗ **chỉ đọc** mà đi thẳng vào bảng của module khác:

- Shops đọc `User` để biết chủ shop còn hoạt động không, và lấy tên, email chủ shop cho trang admin.
- Danh sách đánh giá công khai của Orders đọc tên người mua từ `User` rồi che bớt.
- Báo cáo tồn kho toàn sàn (`GET /admin/inventory/overview`) đọc bảng của Catalog và Shops, vì phải sắp xếp và phân trang chéo ba module.

## 4. Hai cách viết entity

Chọn theo từng entity, không theo module:

- **Class** cho entity có trạng thái hoặc các số ràng buộc nhau: `Product`, `Order`, `Reservation`, `Stock`. Dữ liệu nằm trong một `snapshot` private, nên chỉ đổi được qua method có kiểm tra luật (`order.confirm(now)`, `stock.reserve(qty, now)`). Viết `{ ...order, status: 'DELIVERED' }` sẽ bị TypeScript báo lỗi.
- **Interface kèm hàm thuần** cho entity chủ yếu là dữ liệu: `Shop`, `Brand`, `Category`, `Warehouse`, `User`, dòng giỏ hàng... Hàm trả về bản ghi mới, ví dụ `updateShop(shop, changes, now)`.

Class có ba lối vào và ra: `create`/`place` tạo mới (có kiểm tra), `restore(snapshot)` dựng lại từ dữ liệu đã lưu, `toSnapshot()` lấy bản sao dữ liệu để lưu hoặc trả về. `restore` của `Order`, `Reservation` và `Stock` không kiểm tra luật, nên trong `src/` chỉ repository được gọi.

`Order`, `Reservation` và `Stock` bất biến: method trả về đối tượng mới, vì service cần bản cũ để so version và tính chênh lệch. Gọi lại một bước đã xong (xác nhận đơn đã xác nhận) thì trả về chính đối tượng đó. `Product` viết trước nên tự đổi bên trong.

Cả hai cách đều không import framework và không giữ tham chiếu tới repository.

## 5. Nối các phần với nhau (wiring)

Chỉ file module biết implementation cụ thể. Service ở application là class thường, không có decorator, nhận port qua constructor:

```ts
{ provide: CATALOG_REPOSITORY, useClass: PrismaCatalogRepository },
{
  provide: CatalogQueryService,
  inject: [CATALOG_REPOSITORY],
  useFactory: (reader: PublicCatalogReader) => new CatalogQueryService(reader),
},
{ provide: CATALOG_PRICING, useExisting: CatalogQuoteService },  // công khai qua contract
```

Id và clock được truyền vào dưới dạng `{ next: randomUUID }` và `{ now: () => new Date() }` để test có thể thay.
