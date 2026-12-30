# Giỏ hàng phía web

Giỏ có hai chỗ ở: khách chưa đăng nhập thì giỏ nằm trong trình duyệt (`localStorage`), đã đăng nhập thì nằm trên server. Mọi trang dùng chung một giỏ và không cần biết nó đang ở đâu. API và quy tắc phía server: [backend/cart.md](../backend/cart.md).

Code nằm ở [apps/web/features/cart](../../apps/web/features/cart):

| File | Việc |
|---|---|
| `cart.ts` | Hàm thuần: đọc giỏ trong trình duyệt, cộng dồn, giới hạn, so lại giá |
| `cart-store.ts` | Một giỏ cho mọi trang, lưu ở trình duyệt (khách) hoặc server (đã đăng nhập). Không dùng React hay Next nên test được riêng |
| `store.ts` | Tạo store trong trình duyệt, `useCart()` cho component |
| `actions.ts` | Server Actions gọi [API giỏ hàng](../backend/cart.md#2-api) |
| `components/cart-session.tsx` | Nằm trong header, báo cho store biết ai đang đăng nhập |

## Cách hoạt động

- **Đổi số lượng** hiện ngay trên màn hình. Request gửi lần lượt, bấm nhanh nhiều lần thì chỉ gửi số cuối. Lỗi thì quay về số trên server và báo lý do. "Thêm vào giỏ" thì chỉ báo thành công khi server đã nhận.
- **Chọn món để mua.** Món bỏ chọn vẫn ở trong giỏ nhưng không được đặt. "Mua ngay" chỉ chọn món vừa bấm. Đăng nhập giữa chừng thì hàng cũ có sẵn trong tài khoản được bỏ chọn, để đơn đang đặt không kéo theo chúng. Lựa chọn lưu ở `sessionStorage`; đặt hàng xong hoặc đăng xuất thì chọn lại từ đầu.
- **Nhiều tab.** Quay lại tab và ở lại được một giây thì giỏ được tải lại; tab chỉ lướt qua hay đang ẩn thì không gọi server. Tab mở từ lúc chưa đăng nhập sẽ tải lại header nếu một tab khác đã đăng nhập (cờ `marketplace.signed-in` trong `localStorage`).
- **API lỗi lúc tải trang.** Header chưa biết ai đang đăng nhập nhưng cookie phiên vẫn còn, nên giỏ báo "không tải được" kèm nút thử lại, không hiện "giỏ hàng trống".
- **Đăng nhập khi giỏ đang có hàng:** giỏ trong trình duyệt được gộp vào tài khoản. Bản trong trình duyệt chỉ bị xoá sau khi server trả lời thành công. Quy tắc gộp: [backend/cart.md](../backend/cart.md#3-gộp-giỏ-khi-đăng-nhập).
- **Giá** được kiểm tra lại mỗi khi mở giỏ hoặc trang thanh toán.
