# Shops

Cửa hàng: ai là chủ, tên và đường dẫn, đang được bán hay bị tạm khoá.

Code: [apps/api/src/modules/shops](../../apps/api/src/modules/shops). Bảng: `Shop`.

## Quy tắc

- Ai đăng nhập cũng mở được shop, và một người mở được nhiều shop. Người mở là chủ; chưa có cách chuyển chủ.
- **Quyền bán đến từ việc sở hữu shop**, không phải từ role. Chủ shop và ADMIN quản lý được shop.
- Shop bán được khi trạng thái là `ACTIVE` **và** tài khoản chủ shop đang hoạt động.
- Tên shop 1–100 ký tự. Slug tối đa 180 ký tự, gồm chữ thường ASCII, số và `-`, duy nhất toàn hệ thống.
- Shop có `version`: sửa thì gửi kèm version đang có.

## API

| Route | Quyền | Body |
|---|---|---|
| `POST /shops` | Đăng nhập | `{name, slug}` |
| `GET /shops/me` | Đăng nhập | Các shop của mình |
| `GET /shops/:id` | Public | Chỉ trả shop đang hoạt động |
| `PATCH /shops/:id` | Chủ shop / ADMIN | `{version, name?, slug?}` |
| `GET /admin/shops` | ADMIN | `q?` (tên hoặc slug), `status?`, `page?`, `limit?` (≤100). Trả `{items, total, page, limit, pages}`, mới nhất trước; mỗi item có `owner: {fullName, email, active}`, null nếu tài khoản chủ shop không còn |
| `PATCH /admin/shops/:id/status` | ADMIN | `{version, status: ACTIVE / SUSPENDED}` |

Luật "ai được thao tác trên shop" chỉ có một bản, ở [shop-access.policy.ts](../../apps/api/src/modules/shops/domain/policies/shop-access.policy.ts). Module khác gọi hàm đó, không tự so `ownerId`. Đổi luật (ví dụ thêm nhân viên shop) thì sửa ở đây.

Khi shop bị SUSPENDED hoặc chủ shop bị khoá/xoá, sản phẩm của shop biến mất khỏi kết quả bán, không báo giá được, và mọi thao tác quản lý shop đều bị chặn.

## Module khác dùng gì

| Contract | Dùng để |
|---|---|
| `SHOP_ACCESS.requireManageable(shopId, actor)` | Chặn người không phải chủ shop, shop không tồn tại hoặc đang bị khoá |
| `assertShopManageable(shop, actor)` | Cùng luật với `requireManageable`, dùng khi kiểm tra lại trong transaction ghi: `shop` lấy từ `findShopState` |
| `mayManageShop(ownerId, actor)` | Chỉ hỏi có quyền không, để Catalog tự trả `404` thay vì lộ lý do |
| `SHOP_ACCESS.assertSellable(shopIds)` | Chặn hàng của shop không được bán |
| `shops.persistence.ts` | Kiểm tra shop ngay trong transaction của module gọi, lọc shop còn bán, đọc tên shop |

## Mã lỗi

| HTTP | `code` |
|---|---|
| 400 | `INVALID_SHOP_INPUT` |
| 403 | `SHOP_ACCESS_DENIED` |
| 404 | `SHOP_NOT_FOUND` |
| 409 | `SHOP_CONFLICT` (trùng slug), `SHOP_VERSION_CONFLICT`, `SHOP_UNAVAILABLE` (đang bị khoá) |
