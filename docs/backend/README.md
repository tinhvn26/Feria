# Backend

Backend nằm ở [apps/api](../../apps/api): NestJS 12, TypeScript ESM (NodeNext), Prisma 7, PostgreSQL 18 qua `@prisma/adapter-pg`. Cài và chạy: [apps/api/README.md](../../apps/api/README.md). Kiến trúc và quy tắc giữa các tầng: [arch/](../arch/README.md).

| File | Nội dung |
|---|---|
| [structure.md](./structure.md) | Cây thư mục, mỗi file làm gì |
| [api.md](./api.md) | Quy ước chung khi gọi API, giới hạn tần suất, route nào nằm ở module nào |
| [database.md](./database.md) | 26 bảng, và cách đổi database |
| [identity.md](./identity.md) | Tài khoản, đăng nhập, phiên, quên mật khẩu, quản trị người dùng |
| [shops.md](./shops.md) | Mở shop, quyền chủ shop, tạm khoá |
| [catalog.md](./catalog.md) | Danh mục, thương hiệu, sản phẩm, duyệt bài, tìm kiếm, báo giá |
| [media.md](./media.md) | Upload và trả ảnh |
| [inventory.md](./inventory.md) | Kho, tồn kho, giữ hàng |
| [cart.md](./cart.md) | Giỏ hàng của tài khoản |
| [orders.md](./orders.md) | Đặt hàng, vòng đời đơn, đánh giá |

## 1. Đọc code

Trong một module, tìm theo trách nhiệm:

- `domain/`: entity, value object, policy, lỗi nghiệp vụ.
- `application/`: service, input/result, `ports/`.
- `infrastructure/`: Prisma, JWT, scrypt, SMTP, ghi file, worker.
- `presentation/http/`: controller, DTO, guard, filter, decorator. CLI nằm ở `presentation/cli/`.
- `contracts/`: phần công khai cho module khác dùng.
- `*.module.ts`: nối các phần lại.

Đọc theo luồng request: controller, rồi service, rồi entity/policy, rồi port, rồi adapter Prisma, cuối cùng là file module. Ví dụ với Identity:

1. `presentation/http/controllers/`
2. `application/{auth,users,account-actions}/`
3. `application/ports/`
4. `infrastructure/persistence/`
5. `identity.module.ts`

Mới vào thì nên bắt đầu từ Shops: module nhỏ nhất mà có đủ mọi tầng. Catalog có [thứ tự đọc riêng](./catalog.md#7-đọc-code-theo-thứ-tự-nào).

## 2. Thêm hoặc sửa tính năng

1. Xác định module sở hữu nghiệp vụ. Đọc service, test và tài liệu của module đó.
2. Viết quy tắc trong `domain/` (entity, policy, lỗi có `code`). Cần database, mail hay clock thì khai báo port trong `application/ports/`.
3. Viết service trong `application/`: class thường, không có `@Injectable`.
4. Viết adapter trong `infrastructure/`. Repository chỉ map và lưu theo compare-and-set `updateMany where {id, version}`; quy tắc nghiệp vụ không nằm ở đây.
5. Viết DTO (class-validator, message tiếng Việt, mỗi class một file trong `dto/`), controller và filter trong `presentation/http/`. Route cần đăng nhập thì gắn `@UseGuards(AuthenticatedGuard)` của Identity, route admin thì `@UseGuards(AuthenticatedGuard, AdminRoleGuard)`; đừng viết guard riêng. Response chỉ chứa các field được phép lộ ra.
6. Nối bằng `useFactory` trong module. Module khác cần dùng thì thêm interface và token vào `contracts/`, cung cấp bằng `useExisting` và thêm vào `exports`.
7. Đổi schema thì viết migration ([database.md](./database.md#đổi-database)). Thêm test và cập nhật tài liệu.

**Quy ước code:**
- Import nội bộ ghi đuôi `.js` dù file nguồn là `.ts`.
- Không dùng `any` để lách ranh giới.
- Không log secret, OTP hay token.

## 3. Test

| Loại | Ở đâu | Cách |
|---|---|---|
| Domain | `*.spec.ts` cạnh code | Unit thuần, không khởi động Nest |
| Application | cạnh code, hoặc `test/*.spec.ts` | Port giả, ví dụ `test/support/in-memory-inventory.ts` |
| Adapter | `infrastructure/**/*.spec.ts` | Database PostgreSQL tạm, áp toàn bộ migration |
| Kiến trúc | `test/architecture.spec.ts` | Quét import |
| E2E | `test/*.e2e-spec.ts` | Ứng dụng thật qua HTTP (Supertest) |

```bash
npx tsc --noEmit -p tsconfig.json
npm run lint
npm test                                   # unit + integration + kiến trúc
npm run test:e2e                           # e2e qua HTTP
npm test -- test/architecture.spec.ts      # chạy riêng một file
npm run test:e2e -- test/inventory.e2e-spec.ts
npm run test:cov                           # coverage
```

- **Windows:** chạy test từ đường dẫn có chữ ổ đĩa viết hoa (`D:\...`). Nếu đang ở `d:\...`, mọi spec import `vitest` sẽ lỗi `Cannot read properties of undefined (reading 'config')`.
- **Spec của adapter Prisma** dùng `createTestDatabase()` trong `test/support/database.ts`: tạo database tạm trên server của `TEST_DATABASE_URL`, áp toàn bộ migration, xong thì xoá.
- **E2E** dùng `createIdentityTestApp([...modules])` trong `test/support/identity-app.ts`. Thêm bảng có khoá ngoại thì cập nhật `reset()` để xoá bảng con trước.
- **Nên test:** trường hợp thành công cùng các lỗi có ảnh hưởng thực tế (thiếu quyền, dữ liệu sai, trùng, version cũ, phiên bị thu hồi). Sửa transaction thì test adapter trên database thật, đừng chỉ dùng mock.
- **Những điều phải luôn đúng, ưu tiên test trước:** email không trùng, mật khẩu không lộ ra response, refresh token bị dùng lại thì thu hồi phiên, luôn còn ít nhất một admin, version cũ bị từ chối, không bán vượt tồn khi nhiều request cùng lúc, gửi lại request không tạo đơn thứ hai.
