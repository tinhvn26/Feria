# Media

File ảnh: nhận ảnh, kiểm tra, tạo ảnh thu nhỏ, trả ảnh ra và nhớ ảnh đang được dùng ở đâu.

Code: [apps/api/src/modules/media](../../apps/api/src/modules/media). Bảng: `MediaAsset` (ảnh), `MediaUsage` (ảnh nào đang được sản phẩm, bản chờ duyệt hay đơn hàng nào dùng).

## API

- `POST /media/assets`: multipart gồm `file` và `shopId?`.
  - Có `shopId`: ảnh của shop, cần là chủ shop hoặc ADMIN.
  - Không có `shopId`: ảnh của platform, chỉ ADMIN.
  - Định dạng PNG, JPEG hoặc WebP, tối đa 5 MiB. Server giải mã ảnh thật và tạo thumbnail.
  - Trả `{id, url, thumbnailUrl, ...metadata}`.
- `GET /media/assets/:id/original`, `/thumbnail`: public.
- `DELETE /media/assets/:id`: chỉ xoá được khi không còn sản phẩm, bản chờ duyệt hay đơn hàng nào dùng ảnh.
- Tên file lưu trữ do server tự sinh; tên file client gửi không bao giờ thành đường dẫn.
- Ảnh lưu local tại `MEDIA_STORAGE_PATH`. Chạy nhiều instance thì phải dùng storage dùng chung.

Upload bị giới hạn 30 lần mỗi phút. Ảnh trả ra kèm `Cache-Control: public, max-age=300` và `X-Content-Type-Options: nosniff`.

## Quy tắc

- Ảnh tối đa 5 MiB, mỗi cạnh tối đa 12.000 px và tổng không quá 40 triệu điểm ảnh. Ảnh thu nhỏ luôn là WebP.
- Tài khoản và quyền với shop được kiểm tra lại trong transaction ghi (`MediaService`), vì xử lý ảnh mất thời gian và shop có thể đã bị khoá hay đổi chủ trong lúc đó.
- File được ghi ra đĩa trước, dòng trong database ghi sau. Ghi database lỗi thì file bị xoá.
- Xoá ảnh là đổi `MediaAsset` sang `DELETED` rồi xoá file.
- Catalog ghi `MediaUsage` trong cùng transaction với sản phẩm, nên không thể xoá một ảnh vừa được gắn vào sản phẩm. Ảnh chỉ được tính là đang dùng khi sản phẩm gửi kèm `assetId`; chỉ gửi `url` thì không.
- Đơn hàng giữ URL ảnh lúc mua, nên Orders cũng ghi `MediaUsage` (kind `ORDER`) khi tạo đơn. Ảnh trong đơn không bao giờ bị xoá, kể cả khi sản phẩm đã đổi ảnh.

## Dọn ảnh thừa

Ảnh thừa là ảnh không còn dòng `MediaUsage` nào: shop bỏ ảnh khỏi sản phẩm, upload xong nhưng không lưu, hoặc bản sửa bị từ chối.

`MediaCleanupWorker` chạy lúc API khởi động rồi mỗi giờ một lần:

1. Ảnh vừa hết người dùng được ghi giờ vào `MediaAsset.unusedSince`.
2. Ảnh được dùng lại thì `unusedSince` bị xoá, lần sau đếm lại từ đầu.
3. Ảnh thừa đủ 7 ngày (`MEDIA_UNUSED_KEEP_MS`) thì đổi sang `DELETED` và xoá file. **Không lấy lại được.** Mỗi lượt tối đa 500 ảnh.

- File chỉ bị xoá sau khi database đã lưu `DELETED`. File nào không xoá được thì lượt sau thử lại, xoá xong mới bỏ `unusedSince`.
- Gắn ảnh vào sản phẩm khoá dòng `MediaAsset` tới khi lưu xong, nên worker không thể xoá ảnh đang được gắn.
- Lịch sử duyệt không giữ ảnh. Trang admin hiện ô trống cho ảnh đã dọn.
- Worker luôn chạy trong API, không chạy trong `npm run start:worker`, vì file nằm trên ổ đĩa của API.

## Mã lỗi

| HTTP | `code` |
|---|---|
| 400 | `INVALID_MEDIA_INPUT` |
| 403 | `MEDIA_FORBIDDEN`, `SHOP_ACCESS_DENIED` |
| 404 | `MEDIA_NOT_FOUND`, `SHOP_NOT_FOUND` |
| 409 | `MEDIA_IN_USE`, `SHOP_UNAVAILABLE` |
