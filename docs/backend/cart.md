# Cart

Cart giữ giỏ hàng của người đã đăng nhập: món nào và bao nhiêu. Tên, ảnh, shop, giá hiện tại và việc còn bán hay không được lấy từ Catalog mỗi lần xem giỏ (`CATALOG_LISTINGS`). Cart không biết tồn kho. Orders cũng không đọc giỏ: web gửi các món cần mua trong `POST /orders`.

Khách chưa đăng nhập vẫn có giỏ, nằm trong trình duyệt. Khi đăng nhập, giỏ đó được gộp vào tài khoản (mục 3). Cách web dùng giỏ: [frontend/cart.md](../frontend/cart.md).

Code: [apps/api/src/modules/cart](../../apps/api/src/modules/cart). Bảng: `CartItem`.

## 1. Mô hình

- Không có bảng "giỏ". Giỏ của một người là các dòng `CartItem` mang `userId` của người đó, khoá chính `(userId, variantId)`. Chưa thêm gì thì giỏ rỗng, không phải tạo trước.
- `quantity` từ 1 đến 999, tối đa 100 dòng: bằng giới hạn của một lần đặt hàng.
- `addedUnitPriceAmount` là giá lúc thêm, chỉ để báo "giá đã đổi". Tiền hàng luôn tính theo giá hiện tại. Thêm lại cùng món thì giá này được cập nhật.
- Món ngừng bán vẫn nằm trong giỏ với `available: false` để người mua thấy mà bỏ ra, nhưng không thêm mới được.

## 2. API

Quy ước chung: [api.md](./api.md). Mọi route cần `Authorization: Bearer`, role nào cũng dùng được, response có `Cache-Control: no-store`. Route nào cũng trả về **cả giỏ**, nên client không phải tải lại sau mỗi thay đổi.

| Method | Path | Body | Kết quả |
|---|---|---|---|
| GET | /cart | | 200 giỏ |
| POST | /cart/items | variantId, quantity | 200 giỏ. Món đã có thì cộng thêm, dừng ở 999 |
| PATCH | /cart/items/:variantId | quantity | 200 giỏ. Đặt lại số lượng |
| DELETE | /cart/items/:variantId | | 200 giỏ. Món không có trong giỏ thì không báo lỗi |
| POST | /cart/merge | lines[]: 1-100 phần tử `{variantId, quantity}` | 200 giỏ sau khi gộp |

```json
{"lines":[{"variantId":"...","quantity":2,"unitPriceAmount":140000,"addedUnitPriceAmount":150000,"available":true,
           "productSlug":"ao-thun-basic","productName":"Áo thun basic","variantName":"Đen / M",
           "imageUrl":"https://.../thumbnail","shopId":"...","shopName":"..."}]}
```

Các dòng xếp theo thứ tự thêm vào. `shopId` và `shopName` là `null` với hàng của sàn.

| HTTP | `code` | Khi nào |
|---|---|---|
| 400 | `CART_INVALID_INPUT` | Số lượng sai ở domain. Body sai định dạng bị DTO chặn trước, khi đó `message` là mảng và không có `code` |
| 401 | | Chưa đăng nhập, hoặc phiên đã hết |
| 404 | `CART_ITEM_NOT_FOUND` | Đổi số lượng của món không có trong giỏ |
| 409 | `CART_ITEM_UNAVAILABLE` | Thêm món không còn bán hoặc không tồn tại |
| 409 | `CART_FULL` | Thêm món thứ 101 |

## 3. Gộp giỏ khi đăng nhập

- Số lượng trong trình duyệt **thay cho** số lượng trong tài khoản, không cộng vào. Người mua nhận đúng số vừa thấy, và gửi lại lần nữa (ví dụ mất mạng giữa chừng) không bị nhân đôi.
- Món không còn bán, hoặc vượt quá 100 dòng, bị bỏ qua mà không báo lỗi.
- Web chỉ xoá bản trong trình duyệt sau khi server trả lời thành công.

## 4. Ghi đồng thời và đặt hàng

- Mỗi lần sửa giỏ là một transaction: khoá dòng tài khoản (`lockAccount`), đọc giỏ, tính giỏ mới ở domain, rồi chỉ ghi các dòng đã đổi. Hai thiết bị của một người lần lượt chờ nhau nên không mất lần thêm nào; người khác nhau không đụng nhau.
- Transaction này chạy ở mức `ReadCommitted`. Mức `Serializable` mặc định sẽ huỷ lẫn nhau cả những người mua khác nhau khi bảng còn nhỏ.
- Orders xoá đúng các món vừa mua khỏi giỏ **trong transaction lưu đơn** (`removeCartLines` ở `contracts/cart.persistence.ts`). Đơn lỗi thì giỏ còn nguyên. Món được đặt mà không có trong giỏ thì bỏ qua.
- Phụ thuộc một chiều: Orders dùng Cart, Cart dùng Catalog và Identity.

## 5. Giới hạn đã biết

- Giỏ không giữ hàng và không báo hết hàng. Hết hàng chỉ biết ở trang sản phẩm hoặc lúc đặt.
- "Mua ngay" một món đã có trong giỏ thì cộng thêm vào số lượng cũ.
- Sửa số lượng một món từ thiết bị khác đúng lúc món đó đang được đặt thì món có thể nằm lại trong giỏ. Đơn hàng không bị ảnh hưởng.
- Thông báo "giá đã đổi" hiện lại mỗi lần mở giỏ cho đến khi món đó được mua, xoá hoặc thêm lại.
- Tài khoản bị xoá chỉ được đánh dấu là đã xoá, nên các dòng giỏ của nó vẫn nằm trong database. Không API nào đọc được chúng.
