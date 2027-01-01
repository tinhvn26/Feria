# Database

PostgreSQL 18, 27 bảng, một database cho cả hệ thống. Mỗi bảng thuộc đúng một module: chỉ module đó ghi vào bảng, module khác hỏi qua `contracts/` (có [ba chỗ chỉ đọc](../arch/modules.md#3-contract-hiện-có) đi thẳng vào bảng). Sơ đồ quan hệ: [diagram/database.md](../diagram/database.md). Định nghĩa đầy đủ từng cột: [schema.prisma](../../apps/api/prisma/schema.prisma).

## Các bảng

### Identity

| Bảng | Giữ gì |
|---|---|
| `User` | Tài khoản: tên, email, mật khẩu đã băm, role, trạng thái. Xoá là đánh dấu `deletedAt`. `authVersion` tăng lên khi đổi mật khẩu, email, role, trạng thái, bật xác thực hai lớp hoặc đăng xuất mọi thiết bị, làm mọi phiên cũ hết hiệu lực |
| `UserProfile` | Ảnh đại diện, tách khỏi `User` |
| `AuthSession` | Mỗi lần đăng nhập là một dòng: hạn, lần dùng cuối, đã thu hồi chưa. Chỉ lưu bản băm của refresh token |
| `TwoFactor` | Xác thực hai lớp của admin: khoá đã mã hoá, bật lúc nào, nhịp mã đã dùng, bản băm các mã dự phòng còn lại |
| `AccountAction` | Mã OTP và link đã cấp (xác minh email, đặt lại mật khẩu, đổi email). Chỉ lưu bản băm |
| `IdentityMail` | Thư chờ gửi (outbox). Gửi xong hoặc hết hạn thì nội dung bị xoá trắng |
| `RateLimitBucket` | Bộ đếm giới hạn tần suất |

### Shops và Media

| Bảng | Giữ gì |
|---|---|
| `Shop` | Tên, slug, chủ shop, trạng thái `ACTIVE`/`SUSPENDED` |
| `MediaAsset` | Mỗi ảnh đã upload: shop, định dạng, kích thước, tên file trên đĩa |
| `MediaUsage` | Ảnh nào đang được sản phẩm, bản chờ duyệt hay đơn hàng nào dùng |

### Catalog

| Bảng | Giữ gì |
|---|---|
| `CatalogCategory` | Danh mục dạng cây (`parentId`), kèm thuộc tính phân loại bắt buộc |
| `CatalogBrand` | Thương hiệu |
| `CatalogProduct` | Sản phẩm: mô tả, ảnh, trạng thái, giá thấp nhất, chuỗi dùng để tìm kiếm. `shopId` trống là hàng của sàn |
| `CatalogVariant` | Biến thể: SKU, giá, thuộc tính, đang bán hay không |
| `CatalogReview` | Bản sửa của người bán: chụp lại toàn bộ sản phẩm, trạng thái duyệt, người duyệt, lý do. Mỗi sản phẩm chỉ có một bản đang mở |
| `CatalogAudit` | Nhật ký: ai làm gì, dữ liệu trước và sau |

### Inventory

| Bảng | Giữ gì |
|---|---|
| `InventoryWarehouse` | Kho của shop, hoặc của sàn khi `shopId` trống |
| `InventoryStock` | Số lượng của một biến thể trong một kho: `onHand`, `reserved` |
| `InventoryMovement` | Sổ biến động, chỉ thêm, không sửa |
| `InventoryReservation` | Lượt giữ hàng: trạng thái, hạn |
| `InventoryReservationLine` | Từng phần hàng đã giữ, ở kho nào, đã xuất chưa |

### Cart và Orders

| Bảng | Giữ gì |
|---|---|
| `CartItem` | Mỗi dòng là một món trong giỏ của một người |
| `OrderCheckout` | Một lần bấm đặt hàng, nhận ra nhau bằng `idempotencyKey` |
| `Order` | Đơn của một shop trong lần đặt đó: trạng thái, tiền hàng, phí ship, hoa hồng, địa chỉ, mốc thời gian |
| `OrderLine` | Từng món trong đơn, chụp lại tên, ảnh, SKU và giá lúc mua |
| `OrderReview` | Đánh giá của người mua cho một dòng hàng đã nhận |
| `CommissionPayment` | Tháng hoa hồng mà shop đã trả: số tiền, admin nào ghi nhận, lúc nào. Chưa trả thì không có dòng |

## Quy ước chung

- Khoá chính là UUID do ứng dụng sinh, trừ các bảng có khoá ghép (`CartItem`, `MediaUsage`, `CommissionPayment`), `UserProfile` và `TwoFactor` (dùng `userId`) và `RateLimitBucket`.
- Tiền là số nguyên VND. Trạng thái là chuỗi, có `CHECK` giới hạn giá trị ở các bảng nghiệp vụ.
- `version` dùng để chống ghi đè: [arch/data-consistency.md](../arch/data-consistency.md#2-hai-người-sửa-cùng-một-thứ).
- Điều phải luôn đúng được viết thành `CHECK` trong migration, ví dụ `0 ≤ reserved ≤ onHand` và `lineTotalAmount = unitPriceAmount × quantity`. Prisma không mô tả được `CHECK`, nên muốn xem phải mở file SQL.
- Khoá ngoại giữa các bản ghi quan trọng (shop, sản phẩm, kho, đơn) là `RESTRICT`: còn nơi dùng thì không xoá được. Phần phụ thuộc hẳn vào bản ghi cha (hồ sơ, phiên, giỏ, biến thể) là `CASCADE`. Sản phẩm và biến thể không có API xoá.
- Hai chỗ cố ý **không** có khoá ngoại: `Order.reservationId`, và `InventoryReservationLine` trỏ tới tồn kho. Code giữ cho chúng khớp nhau.

## Đổi database

Chạy trong `apps/api`:

```bash
npm run db:deploy      # áp migration đã có (sau khi pull)
npm run db:generate    # sinh lại Prisma client (sau khi schema đổi)
npm run db:studio      # xem dữ liệu local
```

Khi chính bạn sửa `prisma/schema.prisma`:

1. Viết `prisma/migrations/<YYYYMMDDHHMMSS>_<tên>/migration.sql` bằng tay theo kiểu các migration sẵn có: có `CHECK` cho những điều phải luôn đúng, chuyển dữ liệu cũ sang dạng mới. Xem mẫu `20261210000000_postgres_baseline`. Cũng có thể dùng `npm run db:migrate -- --name <tên>` để sinh khung rồi sửa lại.
2. Kiểm tra migration khớp schema trên một database tạm. Kết quả diff phải là `-- This is an empty migration.`:
   ```bash
   DATABASE_URL="postgresql://.../<db tạm>" npx prisma migrate deploy   # tự tạo database
   DATABASE_URL="postgresql://.../<db tạm>" npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script
   ```
3. Commit schema, thư mục migration và code cùng một lúc.

Không dùng `db push`, `migrate reset`, và không xoá database để "sửa" dữ liệu. Trước khi nâng cấp database đang có dữ liệu: dừng API và worker, sao lưu bằng `pg_dump`, rồi `db:generate`, `db:deploy`, build và chạy bản mới. Code mới và schema mới phải lên cùng nhau.

| Migration | Nội dung |
|---|---|
| `20261210000000_postgres_baseline` | Toàn bộ schema lúc chuyển từ SQLite sang PostgreSQL. Các migration SQLite trước đó đã bỏ (xem lại trong lịch sử git), và dữ liệu trong file SQLite cũ không được chuyển sang |
| `20261224000000_cart` | Bảng `CartItem` |
| `20261226000000_two_factor` | Bảng `TwoFactor` cho đăng nhập 2 lớp |
| `20261231000000_media_cleanup` | Cột `MediaAsset.unusedSince`; ghi `MediaUsage` cho ảnh trong các đơn đã có |
| `20270101000000_order_return` | Trạng thái `RETURNED` cho đơn và lượt giữ hàng, movement `RETURN`, cột `Order.returnReason` và `returnedAt` |
| `20270101010000_order_shipping_fee` | Cột `Order.shippingFeeAmount`, đơn đã có là 0 |
| `20270101020000_commission` | Cột `Order.commissionAmount`, đơn đã có là 0; bảng `CommissionPayment` |
