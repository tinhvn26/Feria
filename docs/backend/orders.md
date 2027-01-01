# Orders

Orders sở hữu đơn hàng: vòng đời, snapshot giá và địa chỉ, việc giữ/xuất tồn kho cho từng đơn, và hoa hồng shop nợ sàn. Orders không giữ số lượng tồn (Inventory) hay giá niêm yết (Catalog); nó gọi `CATALOG_PRICING`, `INVENTORY_RESERVATIONS` và `reservationsInTransaction` qua `contracts/`. Orders không đọc giỏ hàng: người mua gửi các món cần đặt trong request; đặt xong, các món đó rời giỏ (`removeCartLines` của Cart). Chưa có thanh toán online: người mua trả tiền khi nhận hàng (COD), và hệ thống không ghi lại việc trả tiền.

Code: [apps/api/src/modules/orders](../../apps/api/src/modules/orders). Bảng: `OrderCheckout`, `Order`, `OrderLine`, `OrderReview`, `CommissionPayment`. Sơ đồ: [luồng đặt hàng](../diagram/flows.md#đặt-hàng), [trạng thái đơn](../diagram/states.md#đơn-hàng).

## 1. Mô hình

- **Checkout** là một lần đặt hàng, định danh theo `(buyerId, idempotencyKey)`. Một checkout tạo **một order cho mỗi shop** có hàng trong giỏ. Variant không thuộc shop nào (`shopId = null`) gom vào một order **platform**.
- **Order** giữ snapshot: dòng hàng (tên, SKU, ảnh đại diện, giá, thành tiền), `subtotalAmount` (tiền hàng), `shippingFeeAmount`, địa chỉ nhận, ghi chú. Đổi giá, tên hay ảnh ở Catalog sau đó không ảnh hưởng đơn: ảnh trong đơn được [giữ lại](./media.md#dọn-ảnh-thừa). Tiền là số nguyên VND, `currency` luôn là `VND`. Chưa có giảm giá.
- **Phí ship** tính cho từng order lúc đặt: 30.000đ, miễn phí khi tiền hàng của order từ 500.000đ. Đổi mức phí sau này không đổi đơn cũ; đơn từ trước khi có phí ship là 0. `totalAmount` (người mua trả khi nhận) = `subtotalAmount` + `shippingFeeAmount`, tính lúc trả về chứ không lưu. Hai con số nằm ở `domain/policies/shipping-fee.policy.ts` và `packages/contracts`, `contracts.spec.ts` bắt lệch. Shop tự giao hàng nên phí này là của shop, và không tính vào doanh thu. Chưa tính theo khoảng cách hay cân nặng, vì địa chỉ là một dòng chữ tự do và sản phẩm chưa có cân nặng.
- **Hoa hồng** là 5% `subtotalAmount`, bỏ phần lẻ dưới 1đ, chốt vào `commissionAmount` lúc đặt; order platform là 0. Shop chỉ nợ khoản này khi order đã `DELIVERED`. Response của order không có `commissionAmount`, vì người mua cũng đọc response đó. Xem [Hoa hồng](#hoa-hồng).
- Mỗi order có đúng một reservation ở Inventory: key `order:<orderId>`, reference `<orderId>`. Response không lộ `reservationId` và `productVersion`.
- Order có `version` (khoá lạc quan). Mọi thao tác ghi gửi kèm version mới nhất.

## 2. Vòng đời

```text
PLACED --confirm--> CONFIRMED --ship--> SHIPPED --deliver--> DELIVERED
   |                    |                    |
   +-- cancel ----------+--> CANCELLED       +-- return --> RETURNED
```

| Từ | Hành động | Ai | Tác động tồn kho |
|---|---|---|---|
| (đặt hàng) | tạo order PLACED | người mua | giữ hàng, rồi `confirm` ngay (reservation `ALLOCATED`) |
| PLACED | confirm | chủ shop, ADMIN | `confirm` reservation |
| CONFIRMED | ship | chủ shop, ADMIN | `ship` từng kho còn chưa xuất |
| SHIPPED | deliver | chủ shop, ADMIN | không |
| SHIPPED | return (giao không thành công, hàng đã về) | chủ shop, ADMIN | `takeBack`: cộng lại đúng kho đã xuất |
| PLACED | cancel | người mua, chủ shop, ADMIN | `release` |
| CONFIRMED | cancel | chủ shop, ADMIN (người mua không được) | `release` |

- **Order và hàng giữ đổi trong cùng một transaction** (`application/shared/order-transition.ts`): đọc order, kiểm tra version và quyền, đổi reservation, ghi order. Lỗi ở đâu cũng không lưu gì. Hai thao tác khác nhau cùng lúc trên một order (ví dụ huỷ và confirm) thì một bên thành công, bên kia nhận `409 ORDER_VERSION_CONFLICT` và không đụng tới hàng. Order nằm ở nhiều kho thì ship xuất hết mọi kho hoặc không kho nào.
- **Khách không nhận hàng** thì đơn `SHIPPED` chuyển sang `RETURNED`, bắt buộc có lý do. Đơn đóng lại, không có `deliveredAt` nên không tính doanh thu, và không đánh giá được. Bấm khi hàng đã về tới nơi, vì tồn kho tăng ngay lúc đó và bán lại được liền; hàng về bị hỏng thì chủ shop điều chỉnh giảm tồn kho. Người mua trả tiền lúc nhận, nên không có gì để hoàn. Chưa có trả hàng sau khi đã `DELIVERED`.
- SHIPPED và DELIVERED không huỷ được. Huỷ còn bị từ chối (`409 ORDER_STATE_CONFLICT`) khi **bất kỳ phần nào của đơn đã xuất kho** (`release(id, { refuseIfShipped: true })`). Chỉ order cũ, từ trước khi hai bên chung transaction, mới có thể xuất kho dở dang; `ship` vẫn xuất nốt các kho còn lại của chúng.
- Huỷ khi hold đã **EXPIRED** vẫn thực hiện được: hàng đã tự trả về kho.
- **Lặp lại hành động đã áp dụng** (confirm order đã CONFIRMED, cancel order đã CANCELLED...) trả `200` với order hiện tại, kể cả khi gửi version cũ, và không gọi tới Inventory. Hành động không áp dụng được từ trạng thái hiện tại thì `409 ORDER_STATE_CONFLICT`.
- Order có `confirmedAt`, `shippedAt`, `deliveredAt`, `cancelledAt`; huỷ ghi thêm `cancelledBy` (`BUYER`, `SELLER`, `ADMIN`) và `cancelReason`; hàng bị trả về ghi `returnedAt` và `returnReason`. `cancelledBy = SYSTEM` chỉ còn ở đơn cũ, hệ thống không tự huỷ đơn nữa.
- Hold chưa confirm hết hạn sau TTL của Inventory (mặc định 900 giây, `INVENTORY_RESERVATION_TTL_SECONDS`). Checkout confirm hold trong cùng transaction lưu order nên bình thường không dính TTL.

## 3. Luồng đặt hàng

1. Validate input; tính hash của `{lines, shippingAddress, note}`.
2. Đã có checkout cùng key: trả lại nó (xem Idempotency).
3. Báo giá (`CATALOG_PRICING.quote`), nhóm dòng theo shop.
4. Với mỗi nhóm: `reserve` (key `order:<orderId>`), tạo order PLACED.
5. Báo giá lần hai (với giá và `productVersion` vừa thấy) để bắt variant bị gỡ giữa chừng.
6. Một transaction: kiểm tra lại tài khoản còn hoạt động, ghi checkout cùng mọi order, `confirm` từng reservation, rồi xoá các món vừa đặt khỏi giỏ của người mua. Hold đã hết hạn hoặc không còn thì báo `409 ORDER_OUT_OF_STOCK`, **không order nào được lưu** và giỏ còn nguyên.

Lỗi ở bước 4-6 thì hold đã giữ được trả lại (`release`, best effort; hold không trả được vẫn tự hết hạn theo TTL). Trước khi trả, checkout được tìm lại theo key trong cùng transaction với việc trả hold: mất kết nối đúng lúc commit có thể báo lỗi dù order đã lưu hoặc sắp lưu xong, và khi đó request vẫn trả về order đã lưu, không trả hàng của nó. Không tìm lại được vì database lỗi thì hold được giữ nguyên, hold không gắn với order nào sẽ tự hết hạn.

**Idempotency.** Cùng `idempotencyKey` và cùng nội dung: trả lại đúng checkout cũ (`200`, `orders` như lần đầu) và không giữ thêm hàng. Cùng key nhưng khác `lines`, `shippingAddress` hoặc `note`: `409 ORDER_IDEMPOTENCY_CONFLICT`. Double submit đồng thời: request thua cuộc trả lại kết quả của request thắng thay vì báo hết hàng. Checkout lỗi `409` (ví dụ `ORDER_OUT_OF_STOCK`) không lưu gì, nên gửi lại cùng key sẽ đặt lại như mới.

## 4. API

Quy ước chung: [api.md](./api.md). Mọi route cần `Authorization: Bearer`, response có `Cache-Control: no-store`. Mọi tài khoản đang hoạt động, bất kể role, đều đặt và xem được đơn của mình.

### Người mua

| Method | Path | Body / query | Kết quả |
|---|---|---|---|
| POST | /orders | idempotencyKey, lines[], shippingAddress, note? | 201 tạo mới, 200 lặp lại: `{checkoutId, orders[]}` |
| GET | /orders | status?, page?, limit? | 200 trang order của mình |
| GET | /orders/:id | | 200 order |
| POST | /orders/:id/cancel | version, reason? | 200 order |
| POST | /orders/:id/reviews | variantId, rating (1-5), comment? (≤ 1000 ký tự) | 201 `{variantId, rating, comment, createdAt}` |
| GET | /orders/:id/reviews | | 200 các đánh giá của mình trên order này |

**Đánh giá sản phẩm.** Chỉ người mua của order, khi order đã `DELIVERED`, và mỗi dòng (variant) của order một lần. Không sửa hay xoá được. Danh sách công khai không cần đăng nhập:

| Method | Path | Query | Kết quả |
|---|---|---|---|
| GET | /reviews | productId, page?, limit? | 200 `{average, total, page, limit, items[]}`, mới nhất trước. `average` làm tròn 1 chữ số, `null` khi chưa có đánh giá. Mỗi item: `id, rating, comment, variantName, reviewer, createdAt`; `reviewer` chỉ giữ chữ đầu và chữ cuối của tên (`L***a`) |

### Chủ shop (và ADMIN)

Chủ shop hoặc ADMIN thao tác trên `/seller/shops/:shopId/orders`; order của shop khác trả `404`.

| Method | Path | Body / query | Kết quả |
|---|---|---|---|
| GET | /seller/shops/:shopId/orders | status?, page?, limit? | 200 trang |
| GET | /seller/shops/:shopId/orders/summary | days? (1–90, mặc định 30) | 200 số liệu của shop |
| GET | /seller/shops/:shopId/orders/:id | | 200 order |
| POST | /seller/shops/:shopId/orders/:id/confirm | version | 200 order |
| POST | /seller/shops/:shopId/orders/:id/ship | version | 200 order |
| POST | /seller/shops/:shopId/orders/:id/deliver | version | 200 order |
| POST | /seller/shops/:shopId/orders/:id/return | version, reason | 200 order |
| POST | /seller/shops/:shopId/orders/:id/cancel | version, reason | 200 order |

### ADMIN

Xử lý mọi order, gồm order platform và order của shop đang bị khoá.

| Method | Path | Body / query | Kết quả |
|---|---|---|---|
| GET | /admin/orders | status?, shopId?, buyerId?, code?, page?, limit? | 200 trang |
| GET | /admin/orders/summary | days? (1–90, mặc định 30) | 200 số liệu toàn sàn |
| GET | /admin/orders/:id | | 200 order |
| POST | /admin/orders/:id/confirm | version | 200 order |
| POST | /admin/orders/:id/ship | version | 200 order |
| POST | /admin/orders/:id/deliver | version | 200 order |
| POST | /admin/orders/:id/return | version, reason | 200 order |
| POST | /admin/orders/:id/cancel | version, reason | 200 order |

`shopId` ở danh sách admin là UUID v4 hoặc `platform` (chỉ order không thuộc shop). `code` là mã đơn người dùng nhìn thấy: 8 ký tự đầu của id. Danh sách sắp xếp mới nhất trước.

`summary` của chủ shop và của admin cùng trả `{days: [{date, placed, delivered, revenueAmount}], byStatus}`, khác nhau ở chỗ chỉ đếm đơn của shop hay đếm cả sàn:

- `days` có đủ mọi ngày trong khoảng, kể cả ngày không có đơn, và kết thúc ở hôm nay. Ngày tính theo giờ Việt Nam.
- `placed` đếm đơn theo ngày đặt, kể cả đơn bị huỷ hoặc bị trả về sau đó. `delivered` và `revenueAmount` (tiền hàng, không gồm phí ship) tính theo ngày giao xong.
- `byStatus` đếm mọi đơn từ trước tới nay, không theo `days`.

### Hoa hồng

Người mua trả tiền mặt cho shop, sàn không cầm đồng nào. Vì vậy sàn chỉ ghi sổ: mỗi shop có một khoản mỗi tháng, hết tháng shop chuyển tiền cho Feria ở ngoài hệ thống, rồi ADMIN đánh dấu đã thu.

| Method | Path | Body / query | Kết quả |
|---|---|---|---|
| GET | /seller/shops/:shopId/commission | status?, page?, limit? | 200 các tháng của shop |
| GET | /admin/commission | status?, page?, limit? | 200 các tháng của mọi shop |
| POST | /admin/commission/:shopId/:month/collect | | 200 tháng vừa đánh dấu |

```json
{"items":[{"shopId":"...","shopName":"...","month":"2027-01","orders":2,"goodsAmount":300000,
           "commissionAmount":15000,"status":"DUE","collectedAt":null}],
 "total":1,"page":1,"limit":20,"pages":1,"dueAmount":15000}
```

- Tháng tính theo **ngày giao xong**, giờ Việt Nam. Số tiền cộng từ các order, không lưu riêng. Order `DELIVERED` không đổi trạng thái nữa nên tháng đã qua giữ nguyên số. Tháng không có hoa hồng thì không hiện.
- `status`: `OPEN` là tháng đang chạy, `DUE` là tháng đã hết mà chưa thu, `COLLECTED` là đã thu. `dueAmount` là tổng mọi tháng `DUE`, không theo bộ lọc hay trang.
- `collect` thu trọn một tháng đã hết. Gọi lại tháng đã thu thì trả `200` và giữ lần ghi đầu. Tháng chưa hết: `409 ORDER_STATE_CONFLICT`. Shop không nợ gì trong tháng đó: `404 ORDER_NOT_FOUND`.
- Mức 5% nằm ở `domain/policies/commission.policy.ts` và `packages/contracts`, `contracts.spec.ts` bắt lệch. Đổi mức không đổi đơn cũ.
- Chưa có: bỏ đánh dấu khi bấm nhầm, thu một phần, nhắc nợ hay khoá shop không trả. Shop bị khoá không mở được trang hoa hồng của mình, ADMIN vẫn thấy khoản nợ.

### Giới hạn input

| Field | Quy tắc |
|---|---|
| `idempotencyKey` | `^[A-Za-z0-9_-]{8,100}$` |
| `lines` | 1-100 phần tử, không trùng `variantId` |
| `lines[].variantId` | UUID v4 |
| `lines[].quantity` | số nguyên 1-999 |
| `lines[].expectedUnitPriceAmount` | tuỳ chọn, số nguyên ≥ 0; lệch giá hiện tại thì `ORDER_PRICE_CHANGED` |
| `shippingAddress.recipientName` | 1-100 ký tự (sau trim) |
| `shippingAddress.phoneNumber` | `^\+?[0-9]{7,15}$` |
| `shippingAddress.addressLine` | 5-300 ký tự (sau trim) |
| `note` | ≤ 500 ký tự; rỗng thành `null` |
| `reason` | ≤ 200 ký tự; tuỳ chọn khi người mua huỷ, **bắt buộc ≥ 1 ký tự** khi chủ shop/ADMIN huỷ hoặc báo giao không thành công |
| `version` | số nguyên 0-2147483646 |
| `status` | `PLACED`, `CONFIRMED`, `SHIPPED`, `DELIVERED`, `CANCELLED`, `RETURNED`; của hoa hồng: `DUE`, `OPEN`, `COLLECTED` |
| `month` | `YYYY-MM` |
| `page`, `limit` | `page` ≥ 1 (mặc định 1); `limit` 1-100 (mặc định 20) |

### Response

Order:

```json
{"id":"...","checkoutId":"...","buyerId":"...","shopId":"...","status":"PLACED",
 "lines":[{"variantId":"...","productId":"...","productName":"Áo thun basic","variantName":"Đen / M",
           "sku":"AT-DEN-M","imageUrl":"https://.../thumbnail","quantity":2,"unitPriceAmount":150000,"lineTotalAmount":300000}],
 "subtotalAmount":300000,"shippingFeeAmount":30000,"totalAmount":330000,"currency":"VND",
 "shippingAddress":{"recipientName":"...","phoneNumber":"+84900000000","addressLine":"..."},
 "note":null,"cancelReason":null,"cancelledBy":null,"returnReason":null,"version":0,
 "createdAt":"...","confirmedAt":null,"shippedAt":null,"deliveredAt":null,"cancelledAt":null,"returnedAt":null}
```

Trang: `{items, total, page, limit, pages}`. `shopId` là `null` với order platform.

## 5. Quyền

- Người mua chỉ thấy order của mình; order người khác trả `404`, không phải `403`.
- Chủ shop qua `SHOP_ACCESS.requireManageable`: không phải chủ shop `403`, shop không tồn tại `404`, shop bị SUSPENDED `409 SHOP_UNAVAILABLE`. ADMIN vào được mọi shop. Người mua vẫn huỷ được order PLACED của shop đó.
- `/admin/orders` chỉ cho role ADMIN.
- Mọi thao tác ghi kiểm tra lại tài khoản (và shop, với `/seller`) **trong transaction ghi**, nên shop bị khoá hoặc tài khoản bị vô hiệu giữa chừng thì lệnh ghi bị chặn.
- Người mua được mua hàng của chính shop mình.

## 6. Mã lỗi

Dạng `{statusCode, message, error, code}`. Lỗi validation của DTO có `message` là mảng và không có `code`.

| HTTP | `code` | Khi nào |
|---|---|---|
| 400 | `ORDER_INVALID_INPUT` | Input sai ở domain, hoặc Catalog/Inventory từ chối input |
| 403 | `ORDER_ACCESS_DENIED` | Không phải ADMIN ở `/admin`; tài khoản không còn hoạt động khi ghi |
| 403 / 404 | (lỗi của Shops) | Không phải chủ shop / shop không tồn tại |
| 404 | `ORDER_NOT_FOUND` | Order không tồn tại, của người khác, hoặc ngoài phạm vi shop |
| 409 | `ORDER_VERSION_CONFLICT` | Version cũ, hoặc nhiều request ghi đụng nhau: tải lại order rồi thử lại |
| 409 | `ORDER_STATE_CONFLICT` | Chuyển trạng thái không hợp lệ; huỷ khi hàng đã xuất kho; đánh giá order chưa giao; thu hoa hồng của tháng chưa hết |
| 409 | `ORDER_ALREADY_REVIEWED` | Dòng này của order đã được đánh giá |
| 409 | `ORDER_IDEMPOTENCY_CONFLICT` | Cùng `idempotencyKey` nhưng khác nội dung |
| 409 | `ORDER_PRICE_CHANGED` | Giá hoặc phiên bản sản phẩm đã đổi so với `expectedUnitPriceAmount` |
| 409 | `ORDER_ITEM_UNAVAILABLE` | Variant không còn bán (hoặc không tồn tại) |
| 409 | `ORDER_OUT_OF_STOCK` | Không đủ hàng; cũng khi confirm hold thất bại lúc đặt hàng |
| 409 | `ORDER_STOCK_EXPIRED` | Hold của order đã hết hạn hoặc không còn (confirm, ship) |
| 409 | `SHOP_UNAVAILABLE` | Shop bị SUSPENDED (chủ shop thao tác) |

## 7. Khe hở đã biết

Hiện không còn khe hở nào đã biết. Order hỏng từ trước khi order và hàng giữ chung transaction (ví dụ CONFIRMED nhưng hàng đã được trả, `ship` báo `ORDER_STOCK_EXPIRED`) không được sửa tự động; chủ shop hoặc ADMIN huỷ order để xử lý.
