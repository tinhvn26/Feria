# Đã làm gì, chưa làm gì

## Đã có

**Backend**
- **Identity:** phiên lưu trong database, JWT, mật khẩu băm bằng scrypt, mã OTP, email outbox, giới hạn tần suất.
- **Shops:** mở shop, quyền chủ shop, tạm khoá.
- **Catalog:** danh mục dạng cây, thương hiệu, thuộc tính theo danh mục, bản sửa chờ duyệt, nhật ký, tìm kiếm tiếng Việt, phân trang bằng cursor, báo giá.
- **Media:** kiểm tra ảnh thật, tạo ảnh thu nhỏ, tự dọn ảnh không còn ai dùng.
- **Inventory:** nhiều kho, sổ biến động, giữ hàng có hạn, xuất theo từng kho, worker trả hàng quá hạn, báo cáo tồn kho toàn sàn cho admin.
- **Cart:** giỏ theo tài khoản, gộp giỏ của khách khi đăng nhập, món vừa mua rời giỏ cùng lúc với việc lưu đơn.
- **Orders:** đặt hàng tách đơn theo shop, phí ship, vòng đời từ `PLACED` đến `DELIVERED`, huỷ, giao không thành công thì hàng về kho, đánh giá sản phẩm; thống kê bán hàng; hoa hồng 5% cộng theo tháng cho từng shop, admin đánh dấu đã thu; API riêng cho người mua, chủ shop và admin.

**Frontend:** trang mua hàng, tài khoản, kênh người bán và trang quản trị. Danh sách: [frontend/pages.md](../frontend/pages.md).

**Khác:** test kiến trúc ở cả hai app, test trên PostgreSQL thật, e2e qua HTTP, CI, Docker Compose để deploy.

## Chưa có

- **Thanh toán online.** Hiện chỉ trả tiền khi nhận hàng, và hệ thống không ghi lại việc trả tiền.
- **Trả hàng và hoàn tiền sau khi đã giao.** Hiện chỉ xử lý được khách không nhận hàng lúc giao.
- **Giảm giá, phí ship theo khoảng cách.** Phí ship hiện là một mức chung cho mọi địa chỉ.
- **Thông báo** (email hay trong web) khi đơn đổi trạng thái.
- **Giao diện cho hàng của chính sàn** (sản phẩm và kho không thuộc shop nào): mới có API.
- **Swagger, route kiểm tra sức khoẻ (`/health`), CORS, request ID.** Web gọi API từ phía server nên chưa cần CORS.
- **Lưu ảnh ngoài ổ đĩa.** Ảnh nằm trên máy chạy API, nên hiện chỉ chạy được một instance API.

## Tiếp theo

1. Payment qua port: webhook idempotent, đối soát. SDK của nhà cung cấp không được lọt vào Orders.
2. Event giữa các module, Notifications (gửi theo sự kiện, không đổi trạng thái đơn), request ID và tracing.
3. Object storage/CDN cho ảnh, xếp hạng tìm kiếm, cache khi đo tải thấy cần.
4. Đo tải trên staging trước khi chọn cấu hình production. `npm run benchmark:catalog` chỉ đo trên máy local.
