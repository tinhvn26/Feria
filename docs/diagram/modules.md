# Sơ đồ module

## Module backend gọi nhau

Mũi tên đọc là "dùng". Mọi mũi tên đều đi qua thư mục `contracts/` của module bên kia. Chi tiết: [arch/modules.md](../arch/modules.md).

```mermaid
flowchart TD
  orders["Orders<br/>đơn hàng"]
  cart["Cart<br/>giỏ hàng"]
  inventory["Inventory<br/>kho, giữ hàng"]
  catalog["Catalog<br/>sản phẩm, giá"]
  media["Media<br/>ảnh"]
  shops["Shops<br/>cửa hàng"]
  identity["Identity<br/>tài khoản, phiên"]

  orders --> cart
  orders --> inventory
  orders --> catalog
  orders --> media
  orders --> shops
  cart --> catalog
  inventory --> catalog
  inventory --> shops
  catalog --> media
  catalog --> shops
  media --> shops
  shops --> identity
```

Mọi module còn dùng thẳng Identity để biết ai đang gọi. Sơ đồ chỉ vẽ mũi tên đó từ Shops cho dễ nhìn.

## Các tầng trong một module

```mermaid
flowchart LR
  request(["Request HTTP"]) --> presentation
  subgraph module["Một module"]
    presentation["presentation<br/>controller, DTO, guard, filter"]
    application["application<br/>service, port"]
    domain["domain<br/>quy tắc nghiệp vụ"]
    infrastructure["infrastructure<br/>Prisma, JWT, SMTP, file"]
    contracts["contracts<br/>phần công khai"]
  end
  other["Module khác"] --> contracts
  presentation --> application
  application --> domain
  infrastructure -->|"hiện thực port"| application
  infrastructure --> domain
```

Mũi tên là hướng import: `domain` không biết gì về các tầng còn lại. Bản vẽ kỹ hơn: [module-layers.html](./module-layers.html) (tải về rồi mở bằng trình duyệt).

## Feature của web

Mọi feature còn dùng `shared/`, trừ `policies`. Sơ đồ chỉ vẽ feature dùng feature; `auth` (đăng nhập, đăng ký), `account` (tài khoản) và `policies` (điều khoản) không dùng feature nào nên không có trong hình. Chi tiết: [frontend/README.md](../frontend/README.md#cấu-trúc-thư-mục).

```mermaid
flowchart TD
  admin["admin<br/>quản trị"] --> seller["seller<br/>kênh người bán"]
  admin --> orders
  admin --> catalog
  checkout["checkout<br/>đặt hàng"] --> orders["orders<br/>đơn hàng"]
  checkout --> cart["cart<br/>giỏ hàng"]
  checkout --> catalog["catalog<br/>xem và tìm sản phẩm"]
  seller --> orders
  seller --> catalog
  orders --> catalog
  catalog --> cart
```
