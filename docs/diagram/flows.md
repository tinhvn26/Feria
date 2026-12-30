# Sơ đồ từng bước

## Đăng nhập và gia hạn phiên

Trình duyệt chỉ giữ cookie, không gọi API. Quy tắc: [backend/identity.md](../backend/identity.md#đăng-ký-đăng-nhập-phiên), [frontend/data-flow.md](../frontend/data-flow.md#phiên-đăng-nhập).

```mermaid
sequenceDiagram
  autonumber
  actor U as Trình duyệt
  participant W as Web (Next.js)
  participant A as API (Identity)
  participant D as Database

  U->>W: Gửi form đăng nhập
  W->>A: POST /auth/login
  A->>D: Kiểm tra mật khẩu
  opt Tài khoản bật xác thực hai lớp
    A-->>W: 401 TWO_FACTOR_REQUIRED
    W-->>U: Hỏi mã trong app
    U->>W: Gửi mã
    W->>A: POST /auth/login kèm mật khẩu và mã
  end
  A->>D: Tạo phiên 7 ngày
  A-->>W: Access token (15 phút) và refresh token
  W-->>U: Hai cookie httpOnly

  Note over U,D: Những lần mở trang sau
  U->>W: Mở trang (kèm cookie)
  opt Access token còn dưới 60 giây
    W->>A: POST /auth/refresh
    break Refresh token đã bị dùng một lần rồi
      A->>D: Thu hồi cả phiên
      A-->>W: 401
      W-->>U: Xoá cookie, về trang đăng nhập
    end
    A->>D: Đổi refresh token của phiên
    A-->>W: Hai token mới
  end
  W->>A: Gọi API với access token
  A->>D: Phiên và tài khoản còn hiệu lực?
  A-->>W: Dữ liệu
  W-->>U: Trang
```

## Đặt hàng

Một lần đặt có hàng của hai shop thì ra hai đơn. Chi tiết và các trường hợp lỗi: [backend/orders.md](../backend/orders.md#3-luồng-đặt-hàng).

```mermaid
sequenceDiagram
  autonumber
  actor B as Người mua
  participant W as Web
  participant O as Orders
  participant C as Catalog
  participant I as Inventory
  participant G as Cart

  B->>W: Bấm Đặt hàng
  W->>O: POST /orders (idempotencyKey, món, địa chỉ)
  alt Đã có lần đặt với key này
    O-->>W: 200, đúng các đơn cũ
  else Lần đầu
    O->>C: Báo giá
    C-->>O: Giá hiện tại, shop của từng món
    loop Mỗi shop
      O->>I: Giữ hàng (có hạn 15 phút)
      I-->>O: Đã giữ, ở kho nào
    end
    O->>C: Báo giá lại, bắt món vừa đổi giá hoặc ngừng bán
    rect rgba(191, 69, 32, 0.12)
      Note over O,G: Một transaction
      O->>O: Lưu lần đặt và các đơn
      O->>I: Xác nhận hàng đã giữ
      O->>G: Bỏ món vừa mua khỏi giỏ
    end
    O-->>W: 201, danh sách đơn
  end
  W-->>B: Đặt hàng thành công
  Note over O,I: Bước nào lỗi thì trả lại hàng đã giữ, không đơn nào được lưu
```

## Người bán đăng sản phẩm

Quy tắc: [backend/catalog.md](../backend/catalog.md#4-seller-revision-và-phê-duyệt).

```mermaid
sequenceDiagram
  autonumber
  actor S as Người bán
  participant M as Media
  participant C as Catalog
  actor A as Admin
  participant K as Khách

  S->>C: Tạo sản phẩm (nháp)
  S->>M: Upload ảnh
  M-->>S: assetId, địa chỉ ảnh
  S->>C: Gắn ảnh, thêm phân loại và giá
  S->>C: Gửi duyệt
  Note over C: Bản chờ duyệt chụp lại toàn bộ sản phẩm
  A->>C: Xem bản chờ duyệt, so với bản đang bán
  alt Duyệt
    A->>C: Duyệt
    C->>C: Kiểm tra lại danh mục, shop, giá, ảnh
    C-->>K: Sản phẩm hiện trên sàn
  else Từ chối
    A->>C: Từ chối, ghi lý do
    C-->>S: Thấy lý do, sửa rồi gửi lại
  end
  Note over S,K: Sửa sản phẩm đang bán cũng qua duyệt. Trong lúc chờ, khách vẫn thấy bản cũ
```

## Gửi email

Xác minh email, đặt lại mật khẩu và đổi email đều đi theo đường này. Quy tắc: [backend/identity.md](../backend/identity.md#khôi-phục-mật-khẩu-và-xác-minh-email).

```mermaid
sequenceDiagram
  autonumber
  actor U as Người dùng
  participant A as API (Identity)
  participant D as Database
  participant K as Worker
  participant S as Máy chủ SMTP

  U->>A: Quên mật khẩu
  rect rgba(191, 69, 32, 0.12)
    Note over A,D: Một transaction
    A->>D: Lưu mã (chỉ bản băm)
    A->>D: Lưu thư chờ gửi
  end
  A-->>U: 202, câu trả lời giống nhau dù email có tồn tại hay không
  loop Mỗi 5 giây
    K->>D: Lấy thư chờ gửi, nhận phần mình trong 2 phút
    K->>D: Mã còn hiệu lực không?
    K->>S: Gửi thư
    alt Gửi được
      K->>D: Đánh dấu đã gửi, xoá nội dung thư
    else Lỗi
      K->>D: Hẹn thử lại, chờ lâu dần, tối đa 8 lần
    end
  end
```

Trên máy dev, thư chỉ nằm trong bảng `IdentityMail` và worker không chạy: [cách xem mã OTP](../guide/installation.md#6-email-và-otp-local).
