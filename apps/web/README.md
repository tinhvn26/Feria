# Feria Web

Frontend Next.js 16 (App Router, Cache Components) + React 19 + Tailwind CSS 4. Hiện có:

- **Tài khoản:** đăng ký, đăng nhập, khôi phục mật khẩu, hồ sơ, bảo mật, thiết bị đăng nhập.
- **Người mua:** trang chủ, tìm kiếm có bộ lọc, chi tiết sản phẩm, trang shop, giỏ hàng, thanh toán khi nhận hàng, đơn mua (xem, huỷ, đánh giá).
- **Kênh người bán** (`/seller`): mở shop, đăng sản phẩm có phân loại và ảnh rồi gửi duyệt, nhập và điều chỉnh tồn kho, xác nhận, giao và huỷ đơn.
- **Quản trị** (`/admin`, chỉ ADMIN): số liệu tổng quan, duyệt sản phẩm (so với bản đang bán), xem và gỡ sản phẩm, đơn hàng toàn sàn, danh mục kèm thuộc tính phân loại, thương hiệu, tạm khoá shop, khoá và đổi vai trò người dùng.

Cấu trúc code, danh sách trang, cách web đọc và ghi dữ liệu: [docs/frontend](../../docs/frontend/README.md).

## Chạy

Cài thư viện bằng `npm ci` ở thư mục gốc (một lần cho cả web và API). Rồi chạy trong `apps/web`, cổng `3001` (backend dùng `3000`):

```bash
npm run dev
```

Mở http://localhost:3001.

### Biến môi trường

Xem [.env.example](.env.example). Mọi biến đều chỉ dùng phía server.

| Biến | Ý nghĩa |
|---|---|
| `API_URL` | Địa chỉ Next.js gọi tới backend. Mặc định `http://localhost:3000`. |
| `MEDIA_BASE_URL` | Gốc URL ảnh mà backend trả về (`MEDIA_PUBLIC_BASE_URL` của API), dùng cho `next/image`. |
| `SITE_URL` | Địa chỉ công khai của web, để link ảnh chia sẻ (`og:image`) là URL đầy đủ. Mặc định `http://localhost:3001`. |

## Kiểm tra

```bash
npx tsc --noEmit
npm run lint
npm test          # vitest: logic giỏ hàng, bộ lọc, chọn biến thể, đặt hàng, kiến trúc
npm run build
```

`npm run build` prerender trang chủ kèm dữ liệu catalog, nên **backend phải chạy** lúc build (đặt `API_URL` cho đúng). Không gọi được API thì build dừng với lỗi "Không tải được danh mục".

Next.js bản này khác các bản trước. Đọc tài liệu trong `node_modules/next/dist/docs/` trước khi sửa.
