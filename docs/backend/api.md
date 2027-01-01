# API: quy ước chung

API có 124 route. Trang này nói những điều đúng cho mọi route; chi tiết từng route nằm ở tài liệu của module.

## Route nằm ở đâu

| Đường dẫn bắt đầu bằng | Ai gọi được | Số route | Tài liệu |
|---|---|---|---|
| `/auth` | Mọi người; đăng xuất và quản lý phiên thì cần đăng nhập | 11 | [identity.md](./identity.md#api) |
| `/user/me` | Đăng nhập | 5 | [identity.md](./identity.md#api) |
| `/admin/users` | ADMIN | 5 | [identity.md](./identity.md#api) |
| `/shops` | Xem: mọi người. Mở, sửa: đăng nhập | 4 | [shops.md](./shops.md#api) |
| `/admin/shops` | ADMIN | 2 | [shops.md](./shops.md#api) |
| `/catalog` | Mọi người | 7 | [catalog.md](./catalog.md#public) |
| `/seller/shops/:shopId/catalog` | Chủ shop, ADMIN | 11 | [catalog.md](./catalog.md#6-api) |
| `/admin/catalog` | ADMIN | 24 | [catalog.md](./catalog.md#6-api) |
| `/media/assets` | Xem ảnh: mọi người. Upload, xoá: chủ shop, ADMIN | 4 | [media.md](./media.md#api) |
| `/inventory/availability` | Mọi người | 1 | [inventory.md](./inventory.md#api) |
| `/seller/shops/:shopId/inventory` | Chủ shop, ADMIN | 8 | [inventory.md](./inventory.md#api) |
| `/admin/inventory` | ADMIN | 9 | [inventory.md](./inventory.md#api) |
| `/cart` | Đăng nhập | 5 | [cart.md](./cart.md#2-api) |
| `/orders` | Đăng nhập, chỉ đơn của mình | 6 | [orders.md](./orders.md#người-mua) |
| `/reviews` | Mọi người | 1 | [orders.md](./orders.md#người-mua) |
| `/seller/shops/:shopId/orders` | Chủ shop, ADMIN | 8 | [orders.md](./orders.md#chủ-shop-và-admin) |
| `/admin/orders` | ADMIN | 8 | [orders.md](./orders.md#admin) |
| `/seller/shops/:shopId/commission` | Chủ shop, ADMIN | 1 | [orders.md](./orders.md#hoa-hồng) |
| `/admin/commission` | ADMIN | 2 | [orders.md](./orders.md#hoa-hồng) |

## Gửi request

- **Địa chỉ:** `http://localhost:3000`, không có tiền tố `/api`. Không có route `/`, `/health` hay Swagger.
- **Body:** JSON (`Content-Type: application/json`); riêng upload ảnh dùng multipart.
- **Token:** header `Authorization: Bearer <accessToken>`. Refresh token không dùng thay được. Backend không đặt cookie; cookie là việc của web.
- **Field không khai báo** trong body hoặc query bị trả `400`, ví dụ gửi `role` khi đăng ký.
- **Ký tự NUL** (`\0`) ở bất kỳ đâu trong dữ liệu bị trả `400`.
- **Version:** thao tác có version thì dùng version từ response mới nhất, đừng gửi cứng `version: 0`. Gặp `409` thì tải lại dữ liệu trước khi thử lại.
- **Tiền** là số nguyên VND (`priceAmount`).
- **CORS** chưa bật: trình duyệt ở địa chỉ khác không gọi thẳng API được. Web của dự án không vướng vì nó gọi từ phía server.

## Nhận response

- **`204`** không có body; đừng parse JSON.
- **Danh sách phân trang** có dạng `{items, total, page, limit, pages}`. Hai chỗ khác: `GET /admin/users` dùng `users` thay cho `items`, và `GET /catalog/browse` trả `{items, hasNext, nextCursor}`.
- **Lỗi nghiệp vụ:** `{statusCode, message, error, code}`. `code` ổn định, dùng nó để phân biệt lỗi, đừng so `message`.
- **Lỗi kiểm tra dữ liệu (DTO):** `message` là mảng và không có `code`. Client phải xử lý cả hai dạng.

| HTTP | Nghĩa chung |
|---|---|
| 400 | Dữ liệu gửi lên sai |
| 401 | Chưa đăng nhập, hoặc phiên đã hết |
| 403 | Không có quyền |
| 404 | Không có, hoặc có nhưng không phải của bạn |
| 409 | Version cũ, trùng, hoặc thao tác không hợp với trạng thái hiện tại |
| 429 | Gọi quá nhanh; xem header `Retry-After` |

## Giới hạn tần suất

Đếm theo IP và theo route, bộ đếm lưu trong database nên không mất khi khởi động lại và dùng chung giữa các instance.

| Route | Giới hạn |
|---|---|
| Đăng ký | 5/phút |
| Đăng nhập, đổi mật khẩu, xoá tài khoản | 10/phút |
| Gia hạn token (`/auth/refresh`) | 30/phút |
| Quên mật khẩu, xác minh email, đổi email | 5/15 phút |
| Các route còn lại của Identity | 120/phút |
| Đặt hàng (`POST /orders`) | 10/phút |
| Gửi đánh giá (`POST /orders/:id/reviews`) | 10/phút |
| Upload ảnh (`POST /media/assets`) | 30/phút |

- **Đăng nhập còn đếm theo tài khoản:** 20 lần trong 15 phút tính chung mọi IP, quá thì trả 429 `TOO_MANY_LOGIN_ATTEMPTS` dù mật khẩu đúng. Đăng nhập đúng thì đếm lại từ đầu. Đổi lại, người biết email có thể cố tình làm tài khoản đó không đăng nhập được mỗi lần 15 phút; phiên đang mở không bị ảnh hưởng.
- **Nhập lại mật khẩu hiện tại cũng đếm theo tài khoản:** đổi mật khẩu, đổi email, xoá tài khoản, bật và tắt xác thực hai lớp dùng chung 10 lần sai trong 15 phút, quá thì trả 429 `TOO_MANY_PASSWORD_ATTEMPTS`. Nhờ vậy lộ access token cũng không dò được mật khẩu. Bộ đếm này tách khỏi đăng nhập: người chỉ biết email không làm nó đầy được.
- **Mã xác thực hai lớp** đếm riêng: 5 lần trong một giờ cho mỗi tài khoản, quá thì trả 429 `TOO_MANY_TWO_FACTOR_ATTEMPTS`. Chỉ người đã có mật khẩu mới làm nó đầy được, và mã dự phòng vẫn dùng được.
- **Đọc catalog không bị giới hạn:** web gọi qua cache phía server, không kèm IP khách, nên mọi người dùng sẽ chung một bộ đếm.
- **Thêm giới hạn cho route mới:** gắn `@Throttle({ default: { limit, ttl } })` lên controller hoặc handler. Guard toàn cục `RateLimitGuard` của Identity chỉ đếm route có decorator này; `PrismaRateLimitStore` hiện thực `ThrottlerStorage`.
- Route bị giới hạn trả thêm header `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`.

## IP thật của khách (`TRUST_PROXY`)

Mặc định là `loopback`: chỉ tin `X-Forwarded-For` khi request đến từ proxy chạy cùng máy (nginx, hoặc server Next.js của `apps/web`). Có thể đặt số hop (`1`), danh sách địa chỉ/subnet (`10.0.0.0/8, loopback`), hoặc `false` khi client gọi thẳng API. Giá trị `true` bị từ chối khi khởi động, vì nó cho client tự khai IP.

Next.js chỉ điền `X-Forwarded-For` khi request **chưa có** header này, không nối thêm IP thật. Vì vậy khi deploy phải đặt một proxy (nginx, Caddy, load balancer) **trước** Next.js và cho nó nối IP thật vào header (nginx: `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for`). Để Next.js nhận request trực tiếp từ Internet thì client gửi header giả là né được giới hạn tần suất.
