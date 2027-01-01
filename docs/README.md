# Tài liệu dự án

Feria là sàn thương mại điện tử nhiều người bán. Trang này giúp bạn biết dự án có gì và nên đọc file nào.

## Dự án có gì

**Ai dùng và làm được gì:**

| Người dùng | Làm được gì |
|---|---|
| Khách | Xem và tìm sản phẩm, xem shop và đánh giá, bỏ hàng vào giỏ |
| Người mua (đã đăng nhập) | Đặt hàng và trả tiền khi nhận, xem và huỷ đơn, đánh giá, quản lý tài khoản và thiết bị đăng nhập |
| Người bán | Mở shop, đăng sản phẩm và gửi duyệt, quản lý kho, xác nhận và giao đơn |
| Admin | Xem số liệu bán hàng toàn sàn, duyệt và gỡ sản phẩm, quản lý danh mục, thương hiệu, shop, người dùng, xem đơn và tồn kho toàn sàn |

**Code gồm những phần nào:**

| Phần | Ở đâu | Là gì |
|---|---|---|
| Backend | [apps/api](../apps/api) | API NestJS, 7 module, 124 endpoint, 26 bảng PostgreSQL |
| Frontend | [apps/web](../apps/web) | Web Next.js, 42 trang cho cả bốn nhóm người dùng |
| Dùng chung | [packages/contracts](../packages/contracts) | Hình dạng dữ liệu và giới hạn mà API và web cùng dùng |
| Deploy | [deploy](../deploy) | Docker Compose và Caddy |
| CI | [.github/workflows](../.github/workflows) | Chạy test và build mỗi lần push |

**7 module backend:** Identity (tài khoản, phiên), Shops (cửa hàng), Catalog (sản phẩm, giá, duyệt), Media (ảnh), Inventory (kho, giữ hàng), Cart (giỏ), Orders (đặt hàng, đơn, đánh giá).

**Chưa có:** thanh toán online, mã giảm giá, thông báo, giao diện cho hàng của chính sàn. Xem [arch/roadmap.md](./arch/roadmap.md).

## Đọc gì trước

| Bạn muốn | Đọc theo thứ tự |
|---|---|
| Chạy thử trên máy | [guide/installation.md](./guide/installation.md) |
| Hiểu tổng thể | [diagram/system.md](./diagram/system.md) → [arch/README.md](./arch/README.md) → [arch/modules.md](./arch/modules.md) |
| Sửa backend | [backend/README.md](./backend/README.md) → [backend/structure.md](./backend/structure.md) → file của module cần sửa |
| Sửa web | [frontend/README.md](./frontend/README.md) → [frontend/data-flow.md](./frontend/data-flow.md) |
| Gọi API | [backend/api.md](./backend/api.md) → file của module cần gọi |
| Đổi database | [backend/database.md](./backend/database.md) → [diagram/database.md](./diagram/database.md) |
| Đưa lên server | [guide/deploy.md](./guide/deploy.md) |

## Các thư mục

```text
docs/
├── arch/                  # Vì sao hệ thống được chia như vậy
│   ├── README.md          #   Các phần của hệ thống, các tầng, đường đi của một request
│   ├── modules.md         #   Module nào sở hữu gì, gọi nhau ra sao
│   ├── data-consistency.md#   Chống ghi đè, transaction, gửi lại request, worker
│   └── roadmap.md         #   Đã có gì, còn thiếu gì
├── backend/               # API NestJS
│   ├── README.md          #   Bắt đầu từ đâu, cách thêm chức năng, test
│   ├── structure.md       #   Cây thư mục, vai trò từng tầng
│   ├── api.md             #   Danh sách endpoint và quy ước chung
│   ├── database.md        #   Các bảng, cách đổi schema
│   └── identity, shops, catalog, media, inventory, cart, orders (.md)
├── frontend/              # Web Next.js
│   ├── README.md          #   Cây thư mục, quy tắc import, thêm trang, test
│   ├── pages.md           #   Mọi trang và ai vào được
│   ├── data-flow.md       #   Đọc, ghi, cache, phiên đăng nhập, báo lỗi
│   └── cart.md            #   Giỏ hàng phía web
├── diagram/               # Sơ đồ: hệ thống, module, database, từng bước, trạng thái
├── guide/                 # Làm theo từng bước
│   ├── installation.md    #   Cài và chạy trên máy
│   └── deploy.md          #   Đưa lên server, cập nhật, CI
└── images/                # Hình trong README gốc
```

## Khi sửa code

Đổi endpoint, bảng, trang hoặc trạng thái thì sửa luôn file tương ứng ở đây trong cùng commit. Mỗi thông tin chỉ viết ở một nơi, nơi khác dẫn link tới.

Hình trong `images/` có ghi số trang, số bảng và tên trạng thái. Mở file `.svg` bằng trình soạn thảo là sửa được chữ.
