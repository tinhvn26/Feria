# Cài đặt và chạy

Hướng dẫn từng bước trên Windows PowerShell. Đường dẫn `D:\Project\Feria` chỉ là ví dụ. Nếu PowerShell chặn `npm.ps1`, dùng `npm.cmd`. Sau khi chạy được, đọc tiếp [docs/README.md](../README.md).

## 1. Chuẩn bị

Cần Git, Node.js 24.x kèm npm, PostgreSQL 18, và một trình soạn thảo. Kiểm tra bằng `git --version`, `node --version`, `npm --version`. PostgreSQL có thể chạy bằng Docker hoặc cài thẳng trên máy (xem bước 3); mỗi người có database riêng trên máy mình.

```powershell
git clone https://github.com/tinhvn26/Feria.git
cd Feria
npm ci
```

`npm ci` ở thư mục gốc cài thư viện một lần cho cả backend (`apps/api`), web (`apps/web`) và phần dùng chung (`packages/contracts`), đúng phiên bản trong `package-lock.json`. Nó cũng tự sinh Prisma client và build `packages/contracts`. Sau đó mỗi app chạy lệnh trong thư mục của nó. Đang đứng ở thư mục gốc thì dùng được `npm run dev:api`, `npm run dev:web` và `npm test` (test của cả hai app).

## 2. Cấu hình backend

```powershell
cd apps/api
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"   # chạy 2 lần
```

Dán kết quả lần đầu vào `JWT_ACCESS_SECRET`, lần sau vào `JWT_REFRESH_SECRET`. Hai giá trị phải khác nhau và dài ít nhất 32 byte. Nếu máy đã có `.env` riêng thì giữ nguyên.

| Biến | Giá trị local | Ghi chú |
|---|---|---|
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5433/marketplace` | Khớp với PostgreSQL chạy bằng Docker ở bước 3 |
| `TEST_DATABASE_URL` | `postgresql://postgres:postgres@localhost:5433/postgres` | Server mà test tạo database tạm trên đó |
| `ADMIN_TWO_FACTOR` | `required` | Bắt admin bật xác thực hai lớp; `optional` chỉ dành cho bản chạy thử |
| `PORT` | `3000` | Đổi cổng thì sửa cả `MEDIA_PUBLIC_BASE_URL` |
| `IDENTITY_MAIL_TRANSPORT` | `outbox` | Không cần tài khoản gửi email |
| `IDENTITY_PUBLIC_APP_URL` | trống | Đặt `http://localhost:3001` nếu muốn thư chứa link mở thẳng trang xác minh và đổi email của web |
| `MEDIA_STORAGE_PATH` | `./var/media` | Nơi lưu ảnh upload |
| `MEDIA_PUBLIC_BASE_URL` | `http://localhost:3000` | Dùng để tạo URL ảnh trả cho client |
| `INVENTORY_RESERVATION_TTL_SECONDS`, `INVENTORY_EXPIRY_SWEEP_MS` | `900`, `30000` | Thời gian giữ hàng, chu kỳ worker |

`.env`, database, ảnh và client sinh tự động đều đã nằm trong `.gitignore`.

## 3. Tạo database

Chọn một trong hai cách để có PostgreSQL:

- **Docker:** `npm run db:up` khởi động PostgreSQL ở cổng `5433`. Giá trị trong `.env.example` dùng được ngay.
- **PostgreSQL cài trên máy** (cổng `5432`): mở pgAdmin hoặc `psql` bằng tài khoản `postgres`, chạy hai lệnh dưới đây với mật khẩu của bạn. Rồi đặt cả `DATABASE_URL` và `TEST_DATABASE_URL` trong `.env` thành `postgresql://marketplace:<mật khẩu>@localhost:5432/marketplace`.

  ```sql
  CREATE ROLE marketplace LOGIN CREATEDB PASSWORD '<mật khẩu>';
  CREATE DATABASE marketplace OWNER marketplace;
  ```

  Test cần quyền `CREATEDB` vì mỗi file test tạo một database riêng rồi xoá.

Sau đó:

```powershell
npm run db:deploy
```

- `db:deploy` áp các migration còn thiếu.
- Database mới chưa có dữ liệu, nên danh sách rỗng là bình thường.

## 4. Chạy và thử backend

```powershell
npm run start:dev
```

Mở terminal thứ hai:

```powershell
$baseUrl = 'http://localhost:3000'
Invoke-RestMethod "$baseUrl/catalog/products"     # 200, danh sách rỗng

$profile = Invoke-RestMethod -Method Post "$baseUrl/auth/register" -ContentType 'application/json' `
  -Body (@{ fullName='Local Developer'; email='developer@example.com'; password='LocalDev123!' } | ConvertTo-Json)
$tokens = Invoke-RestMethod -Method Post "$baseUrl/auth/login" -ContentType 'application/json' `
  -Body (@{ email='developer@example.com'; password='LocalDev123!' } | ConvertTo-Json)
$headers = @{ Authorization = "Bearer $($tokens.accessToken)" }
Invoke-RestMethod "$baseUrl/user/me" -Headers $headers
```

- Đăng ký trả `201` kèm hồ sơ role `CUSTOMER`, nhưng không trả token. Đăng nhập trả `200` kèm token.
- Không có route `/`, `/health` hay Swagger, nên `GET /` trả 404 là bình thường. Không có tiền tố `/api`.

Tạo admin đầu tiên: điền `ADMIN_EMAIL` và `ADMIN_PASSWORD` trong `.env`, rồi chạy

```powershell
npm run identity:bootstrap-admin
```

Hoặc nâng quyền tài khoản vừa đăng ký (đăng nhập lại sau khi chạy): `npm run identity:bootstrap-admin -- developer@example.com`.

Admin phải bật xác thực hai lớp ở trang **Bảo mật** của web rồi mới dùng được khu quản trị. Mất điện thoại và cả mã dự phòng thì chạy `npm run identity:reset-two-factor -- developer@example.com`.

## 5. Chạy web

Trong một terminal khác:

```powershell
cd apps/web
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

Mở http://localhost:3001. Backend phải đang chạy thì trang mới có dữ liệu.

- Đổi cổng API thì sửa `API_URL` và `MEDIA_BASE_URL` trong `apps/web/.env`.
- API không bật CORS và cũng không cần: trình duyệt chỉ nói chuyện với web, web gọi API từ phía server ([data-flow.md](../frontend/data-flow.md)).
- Database trống thì web chưa có gì để xem. Vào `/admin` bằng tài khoản admin ở bước 4 để tạo danh mục, vào `/seller` để mở shop và đăng sản phẩm, rồi quay lại `/admin` duyệt.

## 6. Email và OTP local

Ở chế độ `outbox`, email chỉ được lưu vào bảng `IdentityMail` và **không gửi đi**. Để xem OTP hay link xác minh: chạy `npm run db:studio`, mở bảng `IdentityMail`, đọc cột `text` của email mới nhất. OTP là mã 8 ký tự chữ và số. Muốn gửi email thật, xem [apps/api/README.md](../../apps/api/README.md#gửi-email-thật).

## 7. Kiểm tra trước khi gửi thay đổi

```powershell
# apps/api
npx tsc --noEmit -p tsconfig.json; npm run lint; npm test; npm run test:e2e; npm run build
# apps/web (build cần API đang chạy)
npx tsc --noEmit; npm run lint; npm test; npm run build
```

- Test tạo database tạm `mp_test_*` trên server của `TEST_DATABASE_URL` rồi xoá, không đụng tới database của bạn. PostgreSQL phải đang chạy. Test SMTP dùng server giả.
- Test phải chạy từ đường dẫn có chữ ổ đĩa viết hoa (`D:\...`); nếu đang ở `d:\...`, vitest báo `Cannot read properties of undefined (reading 'config')`.
- Chạy bản build: `npm run start:prod` (api) và `npm run start` (web). `start:prod` không tự đặt `NODE_ENV=production`. Production còn cần SMTP có TLS, HTTPS và nơi lưu database/ảnh bền vững.

## 8. Cập nhật source

Ở thư mục gốc, chạy `npm ci`. Trong `apps/api`, chạy `npm run db:deploy`, rồi khởi động lại API và web.

Trước khi áp migration: dừng server và sao lưu database (`pg_dump`) nếu có dữ liệu cần giữ. Không dùng `prisma migrate reset` hay xoá database để chữa lỗi.

## 9. Lỗi thường gặp

| Triệu chứng | Cách xử lý |
|---|---|
| Không chạy được `npm.ps1` | Dùng `npm.cmd` |
| `Missing script` | `cd` vào `apps/api` hoặc `apps/web` rồi chạy lại |
| `Cannot find module '@feria/contracts'`, hoặc vừa sửa `packages/contracts` mà app chưa thấy | Ở thư mục gốc, chạy `npm run build -w @feria/contracts` |
| `JWT_*_SECRET must contain at least 32 bytes`, hoặc hai secret giống nhau | Tạo lại theo bước 2, rồi restart |
| `The table ... does not exist`, thiếu Prisma Client | Đứng ở `apps/api`, kiểm tra `DATABASE_URL`, chạy lại `npm run db:generate` và `npm run db:deploy` |
| `Can't reach database server`, `ECONNREFUSED` | PostgreSQL chưa chạy, hoặc sai cổng: Docker là `5433`, bản cài trên máy là `5432` |
| `password authentication failed` | Mật khẩu trong `DATABASE_URL` hoặc `TEST_DATABASE_URL` không khớp với role trong PostgreSQL |
| Không cài được `sharp` | Dùng Node 24.x và `npm ci`. Native module có thể cần bộ build C++/Python. Không chép `node_modules` từ máy khác |
| `EADDRINUSE` | Cổng đang bị dùng: web chạy ở 3001; đổi cổng API thì sửa cả `PORT` và `MEDIA_PUBLIC_BASE_URL` |
| `401` | Đăng nhập lại; gửi access token (không phải refresh token). Đổi mật khẩu hay quyền sẽ thu hồi phiên |
| `403` | Kiểm tra quyền ADMIN hoặc quyền sở hữu shop |
| `409` | Trùng email/slug/SKU hoặc version đã cũ; tải lại dữ liệu rồi gửi lại |
| `429` | Chờ theo header `Retry-After` |
| Trình duyệt báo lỗi CORS | Code đang gọi thẳng API từ trình duyệt. Gọi qua server của web như các trang khác (bước 5) |
| Web báo "Không kết nối được máy chủ" hoặc build lỗi "Không tải được danh mục" | API chưa chạy, hoặc `API_URL` trong `apps/web/.env` sai |
| Không nhận được email | Kiểm tra đang dùng outbox hay SMTP (bước 6) |
| Thư của Feria vào Spam | Hay gặp khi địa chỉ gửi còn mới. Trong Gmail của người nhận (bản web), tạo bộ lọc với ô **Từ** là địa chỉ gửi và chọn **Không bao giờ gửi tới thư rác**. Khi chạy thật nên gửi từ tên miền riêng có SPF, DKIM, DMARC, và đặt `IDENTITY_PUBLIC_APP_URL` là địa chỉ `https` công khai |
| Log API báo `was not delivered: MailSmtpError AUTH 535` | Gmail từ chối `SMTP_PASSWORD`: App Password sai hoặc đã bị thu hồi (đổi mật khẩu Google là mất hết App Password). Tạo cái mới, sửa `.env`, khởi động lại API |
| Test lỗi `reading 'config'` | Chạy lại từ đường dẫn `D:\...` |
