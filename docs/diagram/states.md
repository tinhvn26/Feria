# Sơ đồ trạng thái

## Đơn hàng

Chi tiết: [backend/orders.md](../backend/orders.md#2-vòng-đời).

```mermaid
stateDiagram-v2
  [*] --> PLACED : người mua đặt hàng
  PLACED --> CONFIRMED : shop xác nhận
  CONFIRMED --> SHIPPED : shop giao, hàng rời kho
  SHIPPED --> DELIVERED : shop đánh dấu đã giao
  SHIPPED --> RETURNED : khách không nhận, hàng về kho
  PLACED --> CANCELLED : người mua, shop hoặc admin huỷ
  CONFIRMED --> CANCELLED : shop hoặc admin huỷ
  DELIVERED --> [*]
  CANCELLED --> [*]
  RETURNED --> [*]
```

Admin làm được mọi việc của shop. Huỷ đơn thì hàng quay về kho. Đơn đã `SHIPPED` không huỷ được: khách không nhận thì shop báo giao không thành công, kèm lý do. Đơn `DELIVERED` mới được đánh giá.

## Lượt giữ hàng

Mỗi đơn có một lượt giữ hàng trong kho. Chi tiết: [backend/inventory.md](../backend/inventory.md#giữ-hàng-contract-cho-orders).

```mermaid
stateDiagram-v2
  [*] --> ACTIVE : giữ hàng
  ACTIVE --> ALLOCATED : đơn đã lưu, không còn hết hạn
  ACTIVE --> EXPIRED : quá 15 phút, worker trả hàng
  ACTIVE --> RELEASED : đặt hàng lỗi
  ALLOCATED --> SHIPPED : đã xuất hết các kho
  ALLOCATED --> RELEASED : huỷ đơn
  SHIPPED --> RETURNED : khách không nhận, hàng về đúng kho cũ
  SHIPPED --> [*]
  RETURNED --> [*]
  RELEASED --> [*]
  EXPIRED --> [*]
```

Hàng của một đơn nằm ở nhiều kho thì mỗi kho xuất riêng. Còn kho chưa xuất thì lượt giữ vẫn là `ALLOCATED`.

## Sản phẩm

Chi tiết: [backend/catalog.md](../backend/catalog.md#2-vòng-đời-và-invariant).

```mermaid
stateDiagram-v2
  [*] --> DRAFT : tạo mới
  DRAFT --> PUBLISHED : admin duyệt hoặc tự đăng
  PUBLISHED --> DRAFT : ngừng bán
  DRAFT --> ARCHIVED : lưu trữ
  PUBLISHED --> ARCHIVED : lưu trữ
  ARCHIVED --> DRAFT : khôi phục
```

Khách chỉ thấy sản phẩm `PUBLISHED` của shop đang được bán. Muốn `PUBLISHED` phải có ít nhất một phân loại đang bán với giá lớn hơn 0.

## Bản chờ duyệt

Người bán không đăng bán trực tiếp được: thay đổi nằm trong một bản riêng cho tới khi admin duyệt. Chi tiết: [backend/catalog.md](../backend/catalog.md#4-seller-revision-và-phê-duyệt).

```mermaid
stateDiagram-v2
  [*] --> DRAFT : sửa sản phẩm đang bán
  [*] --> PENDING : gửi duyệt sản phẩm nháp
  DRAFT --> PENDING : gửi duyệt
  PENDING --> DRAFT : rút lại để sửa
  PENDING --> APPROVED : admin duyệt, sản phẩm đổi theo
  PENDING --> REJECTED : admin từ chối, kèm lý do
  APPROVED --> [*]
  REJECTED --> [*]
```

Sản phẩm bị sửa thẳng trong lúc đang có bản mở (admin sửa, người bán ngừng bán hay lưu trữ) thì bản đó tự thành `REJECTED` với ghi chú `PRODUCT_CHANGED`.
