# Kiến trúc tổng quan

Feria gồm hai ứng dụng: **web** (Next.js) là phần người dùng nhìn thấy, **API** (NestJS) giữ toàn bộ nghiệp vụ và dữ liệu. Trình duyệt chỉ nói chuyện với web; web gọi API từ phía server.

| Trong thư mục này | Nội dung |
|---|---|
| README.md (trang này) | Hệ thống gồm những phần nào, các tầng trong backend, một request đi qua đâu |
| [modules.md](./modules.md) | 7 module backend: ai giữ việc gì, gọi nhau ra sao |
| [data-consistency.md](./data-consistency.md) | Transaction, sửa đồng thời, gửi lại request, worker chạy nền |
| [roadmap.md](./roadmap.md) | Đã làm gì, chưa làm gì, làm gì tiếp |

Sơ đồ: [hệ thống](../diagram/system.md), [module](../diagram/modules.md).

## 1. Các phần của hệ thống

| Phần | Là gì | Giữ gì |
|---|---|---|
| Web | Next.js 16, cổng 3001 | Không có database. Token đăng nhập nằm trong cookie `httpOnly`, giỏ của khách nằm trong trình duyệt |
| API | NestJS 12, cổng 3000 | Mọi quy tắc nghiệp vụ |
| `packages/contracts` | Package TypeScript dùng chung | Hình dạng dữ liệu API trả về và các giới hạn (số dòng giỏ, dạng slug...) |
| Database | PostgreSQL 18, qua Prisma 7 | [27 bảng](../backend/database.md) |
| Ảnh | Thư mục trên ổ đĩa của API (`MEDIA_STORAGE_PATH`) | Ảnh gốc và ảnh thu nhỏ |
| Worker | Chạy chung tiến trình với API | Gửi email, trả lại hàng giữ quá hạn, dọn ảnh thừa. Worker trả hàng có thể [chạy riêng](./data-consistency.md#5-worker) |
| Email | Máy chủ SMTP bên ngoài | Chỉ dùng khi bật `IDENTITY_MAIL_TRANSPORT=smtp` |
| Theo dõi (tuỳ chọn) | `@nestjs/observe` | Gửi thời gian xử lý và lỗi sang NestJS Observe khi đặt `OBSERVE_APP_KEY` và `OBSERVE_APP_SECRET` |

Backend là một **modular monolith**: một ứng dụng, một database, chia thành các module theo nghiệp vụ. Bên trong mỗi module áp dụng **Clean Architecture**. Mục tiêu:

- Quy tắc nghiệp vụ không phụ thuộc NestJS, Express hay database, nên thay database không phải sửa quy tắc.
- HTTP API và worker dùng chung một codebase.
- Mỗi module có ranh giới rõ, để sau này tách thành service riêng được khi cần.

## 2. Các tầng trong một module

```text
presentation  ─┐
               ├─> application ─> domain
infrastructure ┘
```

| Tầng | Chứa gì | Không được import |
|---|---|---|
| `domain/` | entity, value object, policy, lỗi nghiệp vụ | application, infrastructure, presentation, `@nestjs/*`, `@prisma/*`, `@feria/contracts`, `src/config`, `src/platform`, `process.env` |
| `application/` | service theo nhóm nghiệp vụ, input/result, port (interface + `Symbol` token) | infrastructure, presentation, `@nestjs/*`, `@prisma/*`, `@feria/contracts`, `src/config`, `src/platform`, `process.env` |
| `infrastructure/` | hiện thực port: Prisma, JWT, scrypt, SMTP, ghi file, worker | presentation |
| `presentation/` | controller, DTO, guard, filter, decorator, CLI | infrastructure (trừ `cli/`, vì mỗi lệnh là một chương trình riêng) |
| `contracts/` | phần công khai cho module khác: token, interface, lỗi | |

`apps/api/test/architecture.spec.ts` kiểm tra tự động: tầng nào vi phạm bảng trên, hay import code riêng của module khác (ngoài `contracts/`), thì test fail. File `<tên>.module.ts` chỉ nối các phần lại nên không bị kiểm tra.

Ví dụ phụ thuộc sai: entity gọi `PrismaService`; service import controller; domain đọc `ConfigService`.

### Phần dùng chung với web: `packages/contracts`

Web không tự chép lại kiểu dữ liệu của API: cả hai cùng đọc `@feria/contracts`. Khác với thư mục `contracts/` trong từng module, là phần công khai giữa các module backend với nhau.

- API chỉ dùng nó ở `presentation/` (DTO). `domain/` và `application/` không được import, vì đây là mô tả HTTP.
- `apps/api/test/contracts.spec.ts` so nó với kiểu mà từng route trả về. API đổi tên hay bỏ một trường thì `tsc` báo lỗi ở đó; sửa `packages/contracts` xong, `tsc` của web chỉ ra những chỗ phải sửa theo.
- Ngày giờ trong `packages/contracts` là chuỗi ISO, vì JSON không có kiểu ngày.
- Dữ liệu web gửi lên vẫn do DTO của API kiểm tra bằng class-validator.
- Sửa xong thì build lại: `npm run build -w @feria/contracts` ở thư mục gốc.

Frontend cũng có ba tầng và test tương tự: [frontend/README.md](../frontend/README.md#cấu-trúc-thư-mục).

## 3. Một request đi qua đâu

```text
request -> middleware -> guard -> pipe (DTO) -> controller -> service -> domain/port -> adapter
lỗi ở bất kỳ bước nào -> exception filter của module
```

- **Guard** chỉ trả lời "request này có được đi tiếp không". Nghiệp vụ không đặt trong guard.
- **Pipe** chạy cho mọi route (`src/platform/http/global-pipes.ts`): từ chối ký tự NUL vì PostgreSQL không lưu được, rồi kiểm tra DTO và từ chối field lạ.
- **Kiểm tra lại khi ghi:** quyền và trạng thái được kiểm tra lại trong transaction ghi. Guard cho qua chưa đủ, vì giữa lúc kiểm tra và lúc ghi trạng thái có thể đã đổi.
- **Lỗi nghiệp vụ** là class có `code` ổn định, không chứa HTTP status. Filter đổi sang status: validation 400, access 403, not found 404, conflict 409.
- Không bao giờ trả stack trace, chi tiết SQL hay secret.

Dạng request, response và lỗi: [backend/api.md](../backend/api.md).
