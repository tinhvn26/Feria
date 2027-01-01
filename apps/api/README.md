# Feria API

Backend NestJS 12 + Prisma 7 + PostgreSQL 18, tổ chức theo kiểu modular monolith với các module `identity`, `shops`, `catalog`, `media`, `inventory`, `cart` và `orders`. Tổng quan dự án ở [README gốc](../../README.md). Hướng dẫn từng bước cho PowerShell ở [docs/guide/installation.md](../../docs/guide/installation.md).

## Cài và chạy

Chạy lệnh trong `apps/api`, trừ `npm ci`. Cần Node.js 24 trở lên và PostgreSQL 18: `npm run db:up` khởi động một server bằng Docker, hoặc dùng bản cài trên máy và sửa hai URL database trong `.env`. Trên PowerShell, dùng `npm.cmd` nếu `npm.ps1` bị chặn.

1. Tạo `.env` từ `.env.example`, rồi điền `JWT_ACCESS_SECRET` và `JWT_REFRESH_SECRET`. Hai giá trị phải khác nhau và dài ít nhất 32 byte; chạy lệnh dưới đây hai lần để sinh:
   ```bash
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```
2. Cài thư viện (chạy ở thư mục gốc, một lần cho cả API và web; tự sinh Prisma client):
   ```bash
   npm ci
   ```
   Rồi tạo database, trong `apps/api`:
   ```bash
   npm run db:deploy
   ```
3. Chạy:
   ```bash
   npm run start:dev
   ```

API chạy ở http://localhost:3000 (đổi bằng `PORT`), không có tiền tố `/api` và không có route `/`. Thử `GET /catalog/products`: database mới trả danh sách rỗng. Xem dữ liệu bằng `npm run db:studio`.

Bản build: `npm run build`, rồi `npm run start:prod`. Khi triển khai, đặt `NODE_ENV=production`; production bắt buộc SMTP có TLS và HTTPS.

Khi lấy code mới về, chạy lại `npm ci` ở thư mục gốc và `npm run db:deploy`. Nên backup database trước khi áp migration. Không reset database.

## Biến môi trường

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | bắt buộc | Khoá ký token |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5433/marketplace` | Database của API. Bắt buộc khi `NODE_ENV=production` |
| `TEST_DATABASE_URL` | `postgresql://postgres:postgres@localhost:5433/postgres` | Server mà test tạo database tạm trên đó; tài khoản cần quyền `CREATEDB` |
| `PORT` | `3000` | Cổng HTTP |
| `TRUST_PROXY` | trống | Địa chỉ hoặc số lớp proxy được tin khi đọc IP của khách, xem [docs/backend/api.md](../../docs/backend/api.md) |
| `OBSERVE_APP_KEY`, `OBSERVE_APP_SECRET` | trống | Khoá của `@nestjs/observe`; để trống thì không gửi gì |
| `ADMIN_TWO_FACTOR` | `required` | Admin phải bật xác thực hai lớp mới dùng được quyền quản trị; `optional` chỉ dành cho bản chạy thử |
| `IDENTITY_MAIL_TRANSPORT` | `outbox` | `outbox` chỉ lưu email vào bảng `IdentityMail`, không gửi; `smtp` gửi thật |
| `IDENTITY_PUBLIC_APP_URL` | trống | URL frontend cho link xác minh/đổi email |
| `MEDIA_STORAGE_PATH` | `./var/media` | Thư mục lưu ảnh upload |
| `MEDIA_PUBLIC_BASE_URL` | `http://localhost:3000` | Origin dùng trong URL ảnh trả về |
| `INVENTORY_RESERVATION_TTL_SECONDS` | `900` | Thời gian giữ hàng khi chưa xác nhận |
| `INVENTORY_EXPIRY_SWEEP_MS` | `30000` | Chu kỳ worker giải phóng hàng giữ quá hạn |
| `INVENTORY_EMBEDDED_WORKER` | `true` | `false` thì API không tự chạy worker; chạy riêng bằng `npm run start:worker` sau `npm run build` |

## Admin đầu tiên

Điền `ADMIN_EMAIL` và `ADMIN_PASSWORD` trong `.env`, rồi chạy lệnh dưới đây. Lệnh tạo tài khoản đó và cho nó làm quản trị viên:

```bash
npm run identity:bootstrap-admin
```

Hai biến này chỉ lệnh trên đọc, và chỉ lúc tạo tài khoản: đổi mật khẩu thì đổi trên web, và nên xoá `ADMIN_PASSWORD` khỏi `.env` sau khi tạo xong. Đã có sẵn tài khoản thì không cần điền, chỉ cần đưa email:

```bash
npm run identity:bootstrap-admin -- existing-user@example.com
```

Lệnh chỉ nâng quyền khi hệ thống chưa có admin nào đang hoạt động. Sau khi nâng quyền, mọi phiên của tài khoản đó bị thu hồi, nên cần đăng nhập lại, rồi bật xác thực hai lớp ở trang Bảo mật của web.

Mất cả điện thoại lẫn mã dự phòng thì gỡ xác thực hai lớp bằng lệnh sau, rồi bật lại ngay:

```bash
npm run identity:reset-two-factor -- admin@example.com
```

## Gửi email thật

Mặc định (outbox), OTP và link xác minh chỉ nằm trong bảng `IdentityMail`; mở bằng `npm run db:studio`. Để gửi thật, sửa `.env` rồi khởi động lại API:

```dotenv
IDENTITY_MAIL_TRANSPORT=smtp
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_REQUIRE_TLS=true
SMTP_FROM="Feria <your-sender@gmail.com>"
SMTP_USER=your-sender@gmail.com
SMTP_PASSWORD=your-google-app-password
```

- Với Gmail, bật xác minh 2 bước rồi tạo [App Password](https://support.google.com/accounts/answer/185833). Không dùng mật khẩu Google thường.
- Cổng 465 dùng `SMTP_SECURE=true`; cổng 587 dùng STARTTLS.
- `SMTP_USER` và `SMTP_PASSWORD` phải đặt cùng nhau, hoặc bỏ trống cả hai nếu dùng relay nội bộ.

## Kiểm tra

```bash
npx tsc --noEmit -p tsconfig.json
npm run lint
npm test            # unit, integration và kiểm tra ranh giới kiến trúc
npm run test:e2e    # e2e qua HTTP
```

Test tạo database tạm `mp_test_*` trên server của `TEST_DATABASE_URL` rồi xoá, không đụng tới database của bạn. Test SMTP dùng server giả, không gửi email ra ngoài.

Trên Windows, chạy test từ đường dẫn có chữ ổ đĩa viết hoa (`D:\...`). Nếu terminal mở ở `d:\...`, vitest báo lỗi `Cannot read properties of undefined (reading 'config')` ở mọi spec.

## Tài liệu

- [docs/backend](../../docs/backend/README.md): cách đọc code, danh sách endpoint, database và từng module
- [docs/arch](../../docs/arch/README.md): kiến trúc và lộ trình
- [docs/diagram](../../docs/diagram/README.md): sơ đồ
