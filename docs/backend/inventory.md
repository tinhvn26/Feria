# Inventory

Kho và số lượng tồn. Đây là nơi duy nhất biết còn bao nhiêu hàng: Catalog, Cart và Orders đều không giữ số tồn.

Code: [apps/api/src/modules/inventory](../../apps/api/src/modules/inventory). Bảng: `InventoryWarehouse`, `InventoryStock`, `InventoryMovement`, `InventoryReservation`, `InventoryReservationLine`. Sơ đồ: [trạng thái lượt giữ hàng](../diagram/states.md#lượt-giữ-hàng).

- **Kho (warehouse):** mỗi shop có thể có nhiều kho.
- **Tồn (stock):** một dòng cho mỗi cặp kho và biến thể, gồm `onHand` (đang có trong kho) và `reserved` (đã giữ cho đơn). Luôn đúng: `0 ≤ reserved ≤ onHand`.
- **Biến động (movement):** sổ ghi mọi lần số lượng thay đổi.
- **Lượt giữ hàng (reservation):** phần hàng để dành cho một đơn, có thể nằm ở nhiều kho.

## API

Body là JSON. Quy ước chung: [api.md](./api.md).

Quyền:
- **Seller** (`/seller/shops/:shopId/inventory`): chủ shop hoặc ADMIN.
- **Admin** (`/admin/inventory`): chỉ ADMIN, thao tác trên kho platform (không thuộc shop nào).

Hai prefix có cùng các route sau:

| Method | Path | Body / query | Kết quả |
|---|---|---|---|
| POST | /warehouses | name, code, priority? | 201 warehouse |
| GET | /warehouses | | 200 danh sách |
| PATCH | /warehouses/:id | version, name?, priority?, isActive? | 200 warehouse |
| GET | /stocks | warehouseId?, variantId?, page?, limit? | 200 trang |
| POST | /stocks/receive | warehouseId, variantId, quantity, reason | 201 stock |
| POST | /stocks/adjust | warehouseId, variantId, quantityDelta, reason, version | 201 stock |
| POST | /stocks/transfer | fromWarehouseId, toWarehouseId, variantId, quantity, reason | 201 {from, to, transferId} |
| GET | /movements | warehouseId?, variantId?, page?, limit? | 200 trang |

Riêng admin còn có `GET /admin/inventory/overview?shopId=&maxAvailable=&page=&limit=`: xem tồn kho của **mọi shop**, chỉ đọc, không dính tới kho platform.

- **Lấy những gì:** mỗi dòng là một variant `isActive` của sản phẩm `PUBLISHED` thuộc một shop. Lấy cả shop đang SUSPENDED.
- **Số liệu:** `onHand` và `reserved` cộng qua các kho `isActive`, `available = onHand − reserved`. Variant chưa từng nhập kho cho ra cả ba số là 0.
- **Thứ tự:** `available` tăng dần, rồi tên sản phẩm, rồi `variantId`.
- **Query:**
  - `shopId` là UUID v4;
  - `maxAvailable` là số nguyên từ 0 tới 1.000.000.000, chỉ lấy dòng có `available ≤ maxAvailable`;
  - `limit` tối đa 100, mặc định 20.
- **Dòng:** `{variantId, sku, variantName, productId, productName, productSlug, shopId, shopName, shopStatus, onHand, reserved, available}`. Trả về dạng trang.
- **Ngoại lệ kiến trúc:** đây là báo cáo chỉ đọc, đọc thẳng bảng của Catalog và Shops bằng SQL, vì không thể sắp xếp và phân trang chéo ba module qua `contracts/`.

Public: `GET /inventory/availability?variantIds=a,b` trả `[{variantId, inStock}]`, nhận tối đa 100 id. Không trả số lượng.

Stock: `{id, warehouseId, variantId, onHand, reserved, available, version, updatedAt}`, trong đó `available = onHand − reserved`. Trang: `{items, total, page, limit, pages}`.

## Quy tắc

- **Kho:**
  - Mỗi kho thuộc một shop, hoặc thuộc platform (`shopId = null`).
  - Mã kho gồm 1–32 ký tự chữ, số, `-` hoặc `_`, tự chuyển chữ hoa, và không trùng trong cùng shop (hoặc trong platform).
  - `priority` từ 0 đến 1000, mặc định 100; giá trị nhỏ được lấy hàng trước.
  - Không có API xoá kho, chỉ có `isActive: false`. Kho tắt không nhận reservation mới và không được tính vào `inStock`.
- **Variant:** chỉ nhập được variant thuộc cùng shop với kho. Kho platform chỉ nhận variant của sản phẩm platform. Sai thì trả 404.
- **Phạm vi:** kho hoặc stock của shop khác được trả 404 (giả như không tồn tại), không trả 403.
- **Số lượng:**
  - `quantity` là số nguyên 1–1.000.000.000.
  - `quantityDelta` là số nguyên khác 0.
  - `reason` dài 1–200 ký tự.
- **Điều chỉnh và chuyển kho:**
  - Điều chỉnh phải gửi `version` đang có của stock; sai version trả 409 `INVENTORY_STALE_VERSION`.
  - Không thể làm `onHand` thấp hơn số đang giữ (`reserved`): trả 409 `INSUFFICIENT_STOCK`.
  - Chuyển kho cũng tuân theo quy tắc đó, và hai kho phải khác nhau.
- **Lịch sử:** mỗi thay đổi ghi thêm một dòng movement (`RECEIPT`, `ADJUSTMENT`, `TRANSFER_OUT`/`TRANSFER_IN` dùng chung `transferId`, `RESERVE`, `RELEASE`, `EXPIRE`, `SHIP`, `RETURN`). Movement không bao giờ bị sửa.
- **Shop bị SUSPENDED:** không đọc và không sửa được inventory của shop đó (409 `SHOP_UNAVAILABLE`), vì quy tắc của Shops áp dụng cho mọi thao tác quản lý shop.

## Giữ hàng (contract cho Orders)

Token `INVENTORY_RESERVATIONS`, import từ `inventory/contracts/inventory.api.ts`. Chưa có endpoint HTTP cho các thao tác này. Module [Orders](./orders.md) là bên gọi: `reserve` qua token này (cả `release` khi trùng `idempotencyKey` với một checkout đã lưu), còn `get`, `confirm`, `ship`, `takeBack`, `release` chạy trong transaction của order qua `reservationsInTransaction(tx)` (`inventory/contracts/inventory.persistence.ts`), cùng quy tắc nhưng không tự thử lại.

- **`reserve({idempotencyKey, reference, lines:[{variantId, quantity}]})`:**
  - Nhận 1–100 variant khác nhau, mỗi dòng số lượng 1–999.
  - Kiểm tra qua `CATALOG_PRICING` rằng variant còn bán được.
  - Chọn kho theo `priority`, rồi kho còn nhiều hàng hơn, rồi theo id. Một dòng có thể được tách ra nhiều kho.
  - Đủ hàng cho mọi dòng thì giữ hết, thiếu một dòng thì không giữ gì.
  - Trạng thái `ACTIVE`, tự hết hạn sau `INVENTORY_RESERVATION_TTL_SECONDS` (mặc định 900).
- **Idempotency:** gửi lại cùng key với cùng nội dung thì nhận lại đúng kết quả cũ; cùng key mà nội dung khác thì trả `IDEMPOTENCY_CONFLICT`.
- **`get(id)`:** đọc trạng thái và phân bổ hiện tại, không đổi gì.
- **`confirm(id)`:** chuyển sang `ALLOCATED`, không còn hết hạn. Gọi lại an toàn; gọi khi đã hết hạn thì trả `INVALID_RESERVATION_STATE`.
- **`ship(id, warehouseId)`:**
  - Xuất phần hàng của một kho: `onHand` và `reserved` cùng giảm.
  - Khi mọi kho đã xuất, trạng thái thành `SHIPPED`.
  - Chỉ dùng được sau `confirm`.
- **`takeBack(id)`:** hàng đã giao đi quay về (khách không nhận). Chỉ dùng được khi `SHIPPED`: cộng `onHand` lại đúng các kho đã xuất, ghi movement `RETURN`, và chuyển sang `RETURNED`. Gọi lại an toàn. Kho đã ngừng dùng vẫn nhận lại hàng của nó.
- **`release(id, { refuseIfShipped? })`:** trả lại phần chưa xuất và chuyển sang `RELEASED`. Gọi lại an toàn. Với `refuseIfShipped: true`, nếu đã có kho nào xuất thì trả `INVALID_RESERVATION_STATE` và không trả hàng; kiểm tra nằm trong cùng transaction với việc trả hàng (Orders dùng khi huỷ).
- **Hết hạn:** worker chạy mỗi `INVENTORY_EXPIRY_SWEEP_MS` (mặc định 30 giây), chuyển reservation `ACTIVE` quá hạn sang `EXPIRED` và trả hàng lại kho.
- **Kết quả:** `{reservationId, reference, status, expiresAt, allocations:[{variantId, warehouseId, quantity, shipped}]}`.

## Mã lỗi Inventory

| Mã HTTP | `code` |
|---|---|
| 400 | `INVALID_INVENTORY_INPUT` |
| 403 | `INVENTORY_ACCESS_DENIED`, `SHOP_ACCESS_DENIED` |
| 404 | `INVENTORY_NOT_FOUND`, `SHOP_NOT_FOUND` |
| 409 | `INVENTORY_CONFLICT`, `INVENTORY_VERSION_CONFLICT`, `INVENTORY_STALE_VERSION`, `INSUFFICIENT_STOCK`, `INVALID_RESERVATION_STATE`, `IDEMPOTENCY_CONFLICT`, `SHOP_UNAVAILABLE` |
