# Dữ liệu đi thế nào

**Trình duyệt không bao giờ gọi thẳng API.** Mọi lời gọi đi từ server Next.js, nên token không lộ ra trình duyệt và API không cần bật CORS. Ngoại lệ là ảnh sản phẩm: `next/image` tải ảnh từ API qua server Next.js.

Sơ đồ: [đăng nhập và gia hạn phiên](../diagram/flows.md#đăng-nhập-và-gia-hạn-phiên).

## Đọc dữ liệu

Server component gọi hàm trong `features/<tên>/api.ts`, hàm này gọi `shared/api/client.ts`:

- `callApi(path)`: gọi không kèm phiên, dùng cho dữ liệu công khai.
- `api(path)`: tự gắn token từ cookie và IP của khách.

Cả hai không ném lỗi: chúng trả `{ok: true, data}` hoặc `{ok: false, status, code, ...}`. Không kết nối được thì `status` là 0.

**Cache:**

| Dữ liệu | Cache | Xoá cache khi |
|---|---|---|
| Danh mục, thương hiệu, sản phẩm, shop (công khai) | Có, vài phút, nhãn `catalog` | Duyệt sản phẩm, ngừng bán, sửa danh mục/thương hiệu, sửa hoặc khoá shop |
| Đánh giá sản phẩm | Có, nhãn `catalog` và `reviews:<productId>` | Có đánh giá mới |
| Còn/hết hàng, giỏ hàng, đơn hàng, tài khoản, trang người bán, trang quản trị | Không | |

Trang vẽ phần đã cache trước, phần theo người dùng nằm trong `<Suspense>` và hiện ra sau.

## Ghi dữ liệu

Form gọi Server Action trong `actions.ts`:

1. Kiểm tra lại mọi thứ trình duyệt gửi lên. Đường dẫn API không bao giờ lấy từ trình duyệt.
2. Gọi `api(...)` kèm `version` đang có.
3. Lỗi thì trả `FormState` có câu tiếng Việt và giữ lại những gì người dùng đã gõ.
4. Xong thì `refresh()` để tải lại trang, và `updateTag("catalog")` nếu trang công khai cũng đổi.

Web kiểm tra để báo lỗi đúng ô nhập; API vẫn kiểm tra lại tất cả.

## Phiên đăng nhập

- Đăng nhập xong, hai token nằm trong cookie `mp_at` (access, 15 phút) và `mp_rt` (refresh, 7 ngày): `httpOnly`, `sameSite=lax`, và `secure` khi chạy production. Mỗi cookie hết hạn đúng lúc token của nó hết hạn.
- **`proxy.ts` chạy trước mọi trang.** Access token còn dưới 60 giây thì gia hạn trước khi vẽ trang. Nó cũng đưa người chưa đăng nhập ra khỏi `/account`, `/checkout`, `/seller`, `/admin`.
- **Chỉ gia hạn một lần cho mỗi token.** API thu hồi cả phiên khi một refresh token bị dùng hai lần, nên các request đến cùng lúc phải dùng chung một lần gia hạn (`createRefresher`). Kết quả giữ trong bộ nhớ 10 giây, vì vậy chỉ đúng khi web chạy **một tiến trình**; muốn chạy nhiều thì phải chuyển sang Redis hay nơi lưu chung khác.
- **API hỏng không làm mất đăng nhập.** Chỉ khi API trả 400/401 lúc gia hạn thì cookie mới bị xoá; lỗi mạng hoặc 429 thì giữ nguyên.
- **Phiên bị thu hồi từ nơi khác:** cookie vẫn còn hạn nên proxy cho qua, nhưng `requireMe()` nhận 401 và đưa sang `/session-expired` để xoá cookie.
- `proxy.ts` và các layout chỉ để người dùng không vào nhầm trang. Quyền thật do API kiểm tra ở mọi lời gọi.
- `safeNext()` chỉ nhận đường dẫn trong site, để link `/login?next=...` không đưa người dùng sang trang lạ.

## Báo lỗi

| Trường hợp | Người dùng thấy |
|---|---|
| Dữ liệu gửi lên sai | Câu tiếng Việt của API, hoặc câu riêng của form |
| 409 | "Dữ liệu vừa được thay đổi ở nơi khác, vui lòng tải lại trang.", hoặc câu riêng của đặt hàng, sản phẩm, tồn kho |
| 429 | Phải chờ bao nhiêu giây |
| Không gọi được API | "Không kết nối được máy chủ, vui lòng thử lại." |
| Trang không vẽ được | `app/error.tsx` kèm nút thử lại |

Câu chung nằm ở `shared/api/errors.ts`. Mỗi feature có câu riêng theo `code`, ví dụ `orderErrorMessage` trong `features/orders/orders.ts`.
