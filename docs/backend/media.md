# Media

File ảnh: nhận ảnh, kiểm tra, tạo ảnh thu nhỏ, trả ảnh ra và nhớ ảnh đang được dùng ở đâu.

Code: [apps/api/src/modules/media](../../apps/api/src/modules/media). Bảng: `MediaAsset` (ảnh), `MediaUsage` (ảnh nào đang được sản phẩm hoặc bản chờ duyệt nào dùng).

## API

- `POST /media/assets`: multipart gồm `file` và `shopId?`.
  - Có `shopId`: ảnh của shop, cần là chủ shop hoặc ADMIN.
  - Không có `shopId`: ảnh của platform, chỉ ADMIN.
  - Định dạng PNG, JPEG hoặc WebP, tối đa 5 MiB. Server giải mã ảnh thật và tạo thumbnail.
  - Trả `{id, url, thumbnailUrl, ...metadata}`.
- `GET /media/assets/:id/original`, `/thumbnail`: public.
- `DELETE /media/assets/:id`: chỉ xoá được khi không còn product hoặc revision nào dùng ảnh.
- Tên file lưu trữ do server tự sinh; tên file client gửi không bao giờ thành đường dẫn.
- Ảnh lưu local tại `MEDIA_STORAGE_PATH`. Chạy nhiều instance thì phải dùng storage dùng chung.

Upload bị giới hạn 30 lần mỗi phút. Ảnh trả ra kèm `Cache-Control: public, max-age=300` và `X-Content-Type-Options: nosniff`.

## Quy tắc

- Ảnh tối đa 5 MiB, mỗi cạnh tối đa 12.000 px và tổng không quá 40 triệu điểm ảnh. Ảnh thu nhỏ luôn là WebP.
- Tài khoản và quyền với shop được kiểm tra lại trong transaction ghi (`MediaService`), vì xử lý ảnh mất thời gian và shop có thể đã bị khoá hay đổi chủ trong lúc đó.
- File được ghi ra đĩa trước, dòng trong database ghi sau. Ghi database lỗi thì file bị xoá.
- Xoá ảnh là đổi `MediaAsset` sang `DELETED` rồi xoá file.
- Catalog ghi `MediaUsage` trong cùng transaction với sản phẩm, nên không thể xoá một ảnh vừa được gắn vào sản phẩm.

## Mã lỗi

| HTTP | `code` |
|---|---|
| 400 | `INVALID_MEDIA_INPUT` |
| 403 | `MEDIA_FORBIDDEN`, `SHOP_ACCESS_DENIED` |
| 404 | `MEDIA_NOT_FOUND`, `SHOP_NOT_FOUND` |
| 409 | `MEDIA_IN_USE`, `SHOP_UNAVAILABLE` |
