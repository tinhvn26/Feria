# Các trang của web

39 trang. Khu cần đăng nhập mà chưa đăng nhập thì được đưa tới `/login`, đăng nhập xong quay lại đúng trang cũ.

## Ai cũng vào được

| Trang | Nội dung |
|---|---|
| `/` | Trang chủ: danh mục, cam kết, sản phẩm mới nhất (bấm để tải thêm) |
| `/search` | Tìm kiếm, lọc theo danh mục, thương hiệu, giá, thuộc tính; sắp xếp |
| `/products/[slug]` | Chi tiết sản phẩm: chọn phân loại, còn/hết hàng, đánh giá, sản phẩm khác của shop |
| `/shops/[id]` | Trang shop |
| `/cart` | Giỏ hàng, chọn món để mua |
| `/verify-email` | Xác minh email từ link trong thư |
| `/change-email` | Xác nhận email mới từ link trong thư |
| `/forgot-password` | Lấy mã OTP và đặt mật khẩu mới |
| `/dieu-khoan`, `/chinh-sach-bao-mat`, `/thanh-toan-va-giao-hang` | Điều khoản, chính sách |

`/login` và `/register` chỉ dành cho người chưa đăng nhập; đã đăng nhập thì được đưa về `/account`. Tài khoản bật xác thực hai lớp thì `/login` hỏi thêm mã sau khi mật khẩu đúng.

## Cần đăng nhập

| Trang | Nội dung |
|---|---|
| `/checkout` | Địa chỉ nhận hàng, xem lại món và giá, đặt hàng (trả tiền khi nhận) |
| `/checkout/success` | Đặt hàng thành công |
| `/account` | Hồ sơ |
| `/account/orders` | Đơn mua, lọc theo trạng thái |
| `/account/orders/[id]` | Chi tiết đơn: huỷ khi còn chờ xác nhận, đánh giá khi đã nhận |
| `/account/security` | Đổi mật khẩu, đổi email, xoá tài khoản; admin bật và tắt xác thực hai lớp |
| `/account/sessions` | Thiết bị đang đăng nhập, đăng xuất từng thiết bị hoặc tất cả |

## Kênh người bán

| Trang | Nội dung |
|---|---|
| `/seller` | Chưa có shop thì mở shop, có một shop thì vào thẳng, có nhiều shop thì chọn |
| `/seller/[shopId]` | Chuyển sang trang đơn hàng |
| `/seller/[shopId]/orders`, `/orders/[id]` | Đơn của shop: xác nhận, giao, đánh dấu đã giao xong, huỷ kèm lý do |
| `/seller/[shopId]/products` | Sản phẩm của shop và trạng thái duyệt |
| `/seller/[shopId]/products/new`, `/products/[id]` | Tạo và sửa sản phẩm: ảnh, phân loại, giá; gửi duyệt, xem lý do bị từ chối |
| `/seller/[shopId]/inventory` | Kho và tồn kho: nhập hàng, điều chỉnh |
| `/seller/[shopId]/settings` | Tên và đường dẫn shop |

Chỉ mở được shop **của mình**: shop của người khác trả 404, kể cả với admin. Shop đang bị khoá thì hiện cảnh báo và mọi thao tác bị API từ chối. Chuyển hàng giữa hai kho mới có ở API, chưa có trên web.

## Quản trị

| Trang | Nội dung |
|---|---|
| `/admin` | Chuyển sang trang duyệt sản phẩm |
| `/admin/reviews` | Duyệt sản phẩm, so với bản đang bán |
| `/admin/orders`, `/admin/orders/[id]` | Đơn toàn sàn |
| `/admin/inventory`, `/admin/inventory/[variantId]` | Tồn kho mọi shop (chỉ xem), sổ biến động của một biến thể |
| `/admin/categories` | Danh mục và thuộc tính phân loại |
| `/admin/brands` | Thương hiệu |
| `/admin/shops` | Tìm shop, tạm khoá, mở lại |
| `/admin/users` | Tìm người dùng, khoá, đổi vai trò, xoá |

Chỉ role `ADMIN` vào được; người khác thấy trang 404, để không lộ là có khu này. Admin chưa bật xác thực hai lớp được đưa tới `/account/security`, kể cả khi mở kênh người bán hay trang thanh toán.

## Phần phụ

| File | Việc |
|---|---|
| `app/session-expired/route.ts` | Phiên bị thu hồi từ nơi khác: xoá cookie rồi đưa về `/login` |
| `app/error.tsx` | Trang báo lỗi khi máy chủ có sự cố, có nút thử lại |
| `app/not-found.tsx` | Trang 404 |
| `app/opengraph-image.tsx` | Ảnh hiện khi chia sẻ link |
| `app/_components/logo.tsx` | Logo chữ Feria, chữ F là một gian hàng có mái che. Header, footer và ảnh chia sẻ dùng chung |
| `app/icon.svg`, `favicon.ico`, `apple-icon.png` | Biểu tượng trên tab trình duyệt và màn hình điện thoại. Đổi logo thì đổi cả ba |
