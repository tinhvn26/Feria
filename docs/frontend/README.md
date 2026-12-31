# Frontend

Web nằm ở [apps/web](../../apps/web): Next.js 16 (App Router, Cache Components), React 19, Tailwind CSS 4, icon từ lucide-react. Cài và chạy: [apps/web/README.md](../../apps/web/README.md).

| File | Nội dung |
|---|---|
| README.md (trang này) | Cây thư mục, quy tắc import, thêm tính năng, test |
| [pages.md](./pages.md) | Mọi trang của web và ai vào được |
| [data-flow.md](./data-flow.md) | Web đọc và ghi dữ liệu ra sao, đăng nhập, cache, báo lỗi |
| [cart.md](./cart.md) | Giỏ hàng: khách và người đã đăng nhập |

> Next.js bản này khác các bản trước. Đọc tài liệu trong `apps/web/node_modules/next/dist/docs/` trước khi sửa.

## Cấu trúc thư mục

Code chia theo tính năng (feature), không chia theo loại file.

```text
apps/web/
├── app/                 # Chỉ route: page, layout, not-found, metadata, <Suspense>; ghép component của feature
│   ├── _components/     # Khung chung: header, footer, logo
│   ├── (store)/         # Trang có header và footer mua sắm: (auth)/ (info)/ account/ seller/ cart/ ...
│   └── admin/           # Khu quản trị, khung riêng
├── features/<tên>/      # Một nghiệp vụ
│   ├── components/      # Giao diện của nghiệp vụ (server và client component)
│   ├── api.ts           # Đọc dữ liệu từ backend (chỉ chạy ở server)
│   ├── actions.ts       # Server Actions: ghi dữ liệu, kiểm tra input từ trình duyệt
│   └── *.ts, *.spec.ts  # Logic thuần và test đặt cạnh nhau
├── shared/
│   ├── api/             # Client gọi backend, đổi lỗi thành câu tiếng Việt
│   ├── session/         # Cookie phiên, đọc JWT, gia hạn, getMe/requireMe
│   ├── ui/              # Nút, ô nhập, thẻ, thông báo, phân trang, sao...
│   └── lib/             # Tiền tệ, ngày giờ Việt Nam, UUID, form state, safeNext
├── assets/fonts/        # Font vẽ ảnh chia sẻ (og:image)
└── proxy.ts             # Chạy trước mọi trang: gia hạn phiên, chặn trang cần đăng nhập
```

| Feature | Làm gì | Dùng feature |
|---|---|---|
| `auth` | Đăng ký, đăng nhập, quên mật khẩu, xác minh email | |
| `account` | Hồ sơ, đổi mật khẩu và email, thiết bị đăng nhập, xoá tài khoản | |
| `policies` | Điều khoản, chính sách, cam kết | |
| `cart` | Giỏ hàng | |
| `catalog` | Trang chủ, tìm kiếm, trang sản phẩm, trang shop, đánh giá | `cart` |
| `orders` | Đơn mua; phần xem và xử lý đơn dùng chung cho người bán và admin | `catalog` |
| `checkout` | Đặt hàng | `cart`, `catalog`, `orders` |
| `seller` | Kênh người bán: shop, sản phẩm, kho, đơn | `catalog`, `orders` |
| `admin` | Trang quản trị | `catalog`, `orders`, `seller` |

## Quy tắc import

`apps/web/architecture.spec.ts` kiểm tra tự động ba quy tắc đầu:

- `app` → `features` → `shared`. `shared` không import `features` hay `app`.
- `features` không import `app`.
- Feature được dùng feature khác, nhưng không tạo vòng.
- Trong cùng một feature dùng import tương đối (`./`, `../`); khác feature hoặc sang `shared` thì dùng alias `@/`.
- Kiểu dữ liệu API trả về thì import từ `@feria/contracts`, không khai báo lại trong web ([cách hai bên dùng chung](../arch/README.md#phần-dùng-chung-với-web-packagescontracts)).
- Không có file `index.ts` gom export: trộn module chỉ chạy ở server với client component sẽ kéo code server vào trình duyệt.

## Thêm một trang

1. Chọn feature sở hữu nghiệp vụ, hoặc tạo `features/<tên>/`.
2. Đọc dữ liệu: thêm hàm vào `api.ts`; kiểu dữ liệu mới thì thêm vào `packages/contracts`. Ghi dữ liệu: thêm Server Action vào `actions.ts`, kiểm tra lại mọi thứ trình duyệt gửi lên.
3. Viết component trong `components/`. Mặc định là server component; chỉ thêm `"use client"` khi cần bấm, gõ hay lưu trong trình duyệt.
4. Tạo `app/<đường dẫn>/page.tsx` chỉ để ghép component, đặt phần đọc cookie hoặc dữ liệu người dùng trong `<Suspense>`.
5. Trang cần đăng nhập: gọi `requireMe()`, và thêm đường dẫn vào `SIGNED_IN_ONLY` trong `proxy.ts` nếu nó nằm ngoài các khu đã có.
6. Logic tách được khỏi giao diện thì đặt ở file riêng kèm `*.spec.ts`.

## Giao diện

- Màu thương hiệu và font khai báo trong `app/globals.css`. Màu chính `#d73211` đủ tương phản với chữ trắng (WCAG AA).
- Dùng lại `shared/ui` (`Button`, `Input`, `Field`, `Card`, `Alert`, `Pagination`...) trước khi viết mới.
- Next.js giữ lại vài trang vừa rời ở dạng ẩn, kèm mọi thứ người dùng đã nhập. Chỗ nào giữ mật khẩu hay mã trong state thì bọc bằng `ForgetOnLeave` (`shared/ui/forget-on-leave.tsx`) để rời trang là quên.
- Font chữ: Be Vietnam Pro. Mọi chữ trên web là tiếng Việt.

## Test

Chạy trong `apps/web`:

```bash
npx tsc --noEmit
npm run lint
npm test          # vitest: giỏ hàng, bộ lọc, chọn biến thể, đặt hàng, phiên, kênh người bán, quản trị, kiến trúc
npm run build     # cần API đang chạy
```

`npm run build` dựng sẵn trang chủ kèm dữ liệu catalog, nên **backend phải chạy** lúc build. Không gọi được API thì build dừng với lỗi "Không tải được danh mục".

Test phía web là test logic. Chưa có test tự động bấm trên trình duyệt.
