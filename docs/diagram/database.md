# Sơ đồ database

27 bảng, chia theo nhóm cho dễ đọc. Mỗi bảng chỉ ghi vài cột chính; ý nghĩa từng bảng ở [backend/database.md](../backend/database.md), đủ cột ở [schema.prisma](../../apps/api/prisma/schema.prisma).

Cách đọc đường nối: `||` là đúng một, `|o` là không hoặc một, `o{` là không, một hoặc nhiều.

## Tài khoản

```mermaid
erDiagram
  User ||--o| UserProfile : "có"
  User ||--o{ AuthSession : "đăng nhập"
  User ||--o| TwoFactor : "xác thực hai lớp"
  User ||--o{ AccountAction : "xin mã"
  AccountAction |o--o{ IdentityMail : "gửi bằng"
  User {
    string id PK
    string emailNormalized UK
    string passwordHash
    string role "ADMIN, EMPLOYER, CUSTOMER"
    string status "ACTIVE, LOCKED"
    int authVersion
  }
  UserProfile {
    string userId PK
    string avatarUrl
  }
  AuthSession {
    string id PK
    string refreshTokenHash
    datetime expiresAt
    datetime revokedAt
  }
  TwoFactor {
    string userId PK
    string sealedSecret "đã mã hoá"
    datetime enabledAt "trống khi chưa cài xong"
  }
  AccountAction {
    string id PK
    string purpose "VERIFY_EMAIL, RESET_PASSWORD, CHANGE_EMAIL"
    string tokenHash UK
    int attempts
    datetime expiresAt
  }
  IdentityMail {
    string id PK
    string to
    datetime sentAt
    int attempts
  }
  RateLimitBucket {
    string key PK
    int count
    bigint resetAt
  }
```

`RateLimitBucket` đứng riêng: nó đếm theo IP hoặc email, không gắn với tài khoản.

## Shop, sản phẩm và ảnh

```mermaid
erDiagram
  User ||--o{ Shop : "làm chủ"
  Shop |o--o{ CatalogProduct : "bán"
  CatalogCategory |o--o{ CatalogCategory : "chứa"
  CatalogCategory ||--o{ CatalogProduct : "xếp loại"
  CatalogBrand |o--o{ CatalogProduct : "thương hiệu"
  CatalogProduct ||--o{ CatalogVariant : "có"
  CatalogProduct ||--o{ CatalogReview : "gửi duyệt"
  MediaAsset ||--o{ MediaUsage : "đang dùng ở"
  Shop {
    string id PK
    string slug UK
    string ownerId FK
    string status "ACTIVE, SUSPENDED"
    int version
  }
  CatalogCategory {
    string id PK
    string parentId FK
    string slug UK
    json attributeDefinitions
  }
  CatalogBrand {
    string id PK
    string slug UK
  }
  CatalogProduct {
    string id PK
    string shopId FK "trống là hàng của sàn"
    string slug UK
    string status "DRAFT, PUBLISHED, ARCHIVED"
    int minPriceAmount
    int version
  }
  CatalogVariant {
    string id PK
    string sku UK
    int priceAmount
    json attributes
    boolean isActive
  }
  CatalogReview {
    string id PK
    string status "DRAFT, PENDING, APPROVED, REJECTED"
    json snapshot
    string note
  }
  CatalogAudit {
    string id PK
    string action
    string entityId
    json before
    json after
  }
  MediaAsset {
    string id PK
    string shopId
    string storageKey UK
    string status "READY, DELETED"
    datetime unusedSince "không còn ai dùng từ lúc nào"
  }
  MediaUsage {
    string assetId PK
    string kind PK
    string resourceId PK
  }
```

`CatalogAudit`, `MediaAsset.shopId` và `MediaUsage.resourceId` chỉ ghi lại id, không có khoá ngoại.

## Kho

```mermaid
erDiagram
  Shop |o--o{ InventoryWarehouse : "có kho"
  InventoryWarehouse ||--o{ InventoryStock : "chứa"
  CatalogVariant ||--o{ InventoryStock : "tồn"
  InventoryStock ||--o{ InventoryMovement : "biến động"
  InventoryReservation ||--o{ InventoryReservationLine : "giữ"
  InventoryWarehouse {
    string id PK
    string shopId FK "trống là kho của sàn"
    string code
    int priority
    boolean isActive
  }
  InventoryStock {
    string id PK
    string warehouseId FK
    string variantId FK
    int onHand
    int reserved
    int version
  }
  InventoryMovement {
    string id PK
    string type
    int onHandDelta
    int reservedDelta
    string reason
  }
  InventoryReservation {
    string id PK
    string idempotencyKey UK
    string status
    datetime expiresAt
  }
  InventoryReservationLine {
    string id PK
    string stockId "không có khoá ngoại"
    string warehouseId
    string variantId
    int quantity
    datetime shippedAt
  }
```

## Giỏ hàng

```mermaid
erDiagram
  User ||--o{ CartItem : "giỏ"
  CatalogVariant ||--o{ CartItem : "món"
  CartItem {
    string userId PK
    string variantId PK
    int quantity
    int addedUnitPriceAmount
  }
```

## Đơn hàng

```mermaid
erDiagram
  User ||--o{ OrderCheckout : "đặt hàng"
  OrderCheckout ||--o{ Order : "tách theo shop"
  Shop |o--o{ Order : "nhận đơn"
  Order ||--o{ OrderLine : "gồm"
  CatalogVariant ||--o{ OrderLine : "món"
  OrderLine ||--o| OrderReview : "đánh giá"
  Shop ||--o{ CommissionPayment : "đã trả hoa hồng"
  CatalogProduct ||--o{ OrderReview : "được đánh giá"
  OrderCheckout {
    string id PK
    string buyerId FK
    string idempotencyKey "không trùng trong một người mua"
  }
  Order {
    string id PK
    string shopId FK "trống là đơn của sàn"
    string status
    string reservationId UK "lượt giữ hàng, không có khoá ngoại"
    int subtotalAmount
    int shippingFeeAmount
    int commissionAmount
    int version
  }
  OrderLine {
    string id PK
    string variantId FK
    string productName "chụp lại lúc mua"
    int quantity
    int unitPriceAmount
  }
  OrderReview {
    string id PK
    int rating "1 đến 5"
    string comment
  }
  CommissionPayment {
    string shopId PK
    string month PK "YYYY-MM"
    bigint amount
    string collectedBy FK "admin đã ghi nhận"
  }
```

`Order` và `OrderReview` cũng có khoá ngoại thẳng tới người mua (`buyerId`), không vẽ ở đây cho đỡ rối.
