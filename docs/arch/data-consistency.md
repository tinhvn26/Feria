# Giữ dữ liệu đúng

Trang này nói về những chỗ dễ sai nhất: nhiều người sửa cùng lúc, request bị gửi hai lần, và việc chạy nền.

## 1. Ba loại model

Domain entity, record Prisma và response DTO là ba thứ tách riêng. Adapter map tường minh từng cột; controller không bao giờ trả object Prisma.

## 2. Hai người sửa cùng một thứ

- Bản ghi quan trọng có cột `version`. Client gửi lại version đã đọc, và repository ghi bằng `updateMany where {id, version}`.
- Không cập nhật được dòng nào nghĩa là có người sửa trước: trả 409, client tải lại dữ liệu.
- Ở Inventory, thua cuộc theo `version` hoặc trùng khoá idempotency thì service tự làm lại cả thao tác, tối đa 3 lần.
- **Lớp chặn cuối** là database: unique, khoá ngoại và `CHECK`, ví dụ `0 ≤ reserved ≤ onHand`.

## 3. Transaction

- Bản ghi chính cùng các bảng phụ (nhật ký, `MediaUsage`, sổ biến động tồn kho) được lưu cùng nhau, hoặc không lưu gì.
- **Chạm nhiều module** thì vẫn một transaction, điều phối ở adapter. Ví dụ `catalog-integrity.ts` gọi `contracts/*.persistence.ts` của Identity, Shops và Media; `prisma-order-unit-of-work.ts` gọi `reservationsInTransaction` của Inventory để đổi đơn và hàng giữ cùng lúc. Không gọi HTTP nội bộ.
- Hàm chạy trong transaction của module khác không tự thử lại: xung đột ghi huỷ cả transaction, nên chỉ nơi mở transaction mới chạy lại được.
- Service mở transaction qua `run()` của port: `InventoryUnitOfWork`, `OrderUnitOfWork`, `CatalogWorkflowRepository` (bản sửa và phê duyệt), `MediaRepository`. Identity làm tương tự qua `transaction(khoá, ...)` của bốn repository: user, session, two-factor, account-action. Quy tắc nằm ở service và domain, adapter chỉ đọc và lưu.
- **Xung đột ghi:** transaction chạy ở mức `Serializable`, nên PostgreSQL huỷ một trong hai transaction đụng nhau. `PrismaService.$transaction` (dạng hàm) tự chạy lại cả transaction, tối đa 10 lần, và là nơi duy nhất thử lại loại lỗi này. Vì vậy code bên trong chỉ được đụng tới database, và không được bắt hay đổi lỗi xung đột (`isWriteConflict`).
- **Đông request:** pool có 10 kết nối. Transaction chờ kết nối trống tối đa 15 giây (`maxWait` trong `PrismaService`), quá thì request lỗi 500.

Ba chỗ không chạy ở mức `Serializable`:

| Chỗ | Mức | Vì sao |
|---|---|---|
| Dạng mảng `$transaction([...])` | `RepeatableRead`, không thử lại | Chỉ dùng để đọc một trang cùng tổng số dòng, không dùng để ghi |
| Giữ hàng (`InventoryUnitOfWork.runInTurn()`) | `ReadCommitted`, khoá dòng tồn kho (`FOR UPDATE`) | Nhiều người mua cùng món xếp hàng chờ nhau, thay vì huỷ lẫn nhau |
| Sửa giỏ hàng | `ReadCommitted`, khoá dòng tài khoản (`lockAccount`) | Chỉ các thay đổi của cùng một người mới cần chờ nhau |

## 4. Gửi lại cùng một request

- Đặt hàng và giữ hàng nhận một `idempotencyKey`. Cùng key và cùng nội dung thì nhận lại kết quả cũ; cùng key mà khác nội dung thì 409.
- Đổi trạng thái đơn hai lần (bấm đúp "Xác nhận") trả về đơn hiện tại, không báo lỗi.
- Chi tiết từng bước đặt hàng: [backend/orders.md](../backend/orders.md#3-luồng-đặt-hàng). Sơ đồ: [diagram/flows.md](../diagram/flows.md#đặt-hàng).

## 5. Worker

| Worker | Làm gì | Chu kỳ |
|---|---|---|
| Email (Identity) | Gửi thư đang chờ trong bảng `IdentityMail` qua SMTP, mỗi lượt tối đa 20 thư. Lỗi thì thử lại, chờ tăng dần từ 30 giây, tối đa 8 lần. Chế độ `outbox` thì không chạy | 5 giây |
| Hết hạn giữ hàng (Inventory) | Chuyển lượt giữ quá hạn sang `EXPIRED` và trả hàng về kho | 30 giây (`INVENTORY_EXPIRY_SWEEP_MS`) |
| Dọn ảnh thừa (Media) | Xoá ảnh không còn ai dùng đủ 7 ngày: [chi tiết](../backend/media.md#dọn-ảnh-thừa) | 1 giờ |

- **Email là outbox:** thư được ghi cùng transaction với việc cấp mã, nên không có mã nào thiếu thư, cũng không có thư nào mang mã không tồn tại. Worker nhận từng thư theo lượt có thời hạn 2 phút, để hai instance không gửi trùng.
- Mặc định cả ba worker chạy trong cùng tiến trình với API, và nhiều instance cùng chạy vẫn an toàn.
- Để các instance API không cùng quét hàng giữ quá hạn: đặt `INVENTORY_EMBEDDED_WORKER=false` cho chúng và chạy một tiến trình riêng bằng `npm run start:worker` (`src/worker.ts`).

## 6. Ràng buộc khi làm tiếp

- Orders không truy vấn bảng của Cart hay Inventory, chỉ gọi hàm trong `contracts/` của chúng. Inventory không import Orders.
- Hàng giữ phải có hạn và có cách trả lại.
- Giá, giảm giá và phí ship phải chụp lại vào đơn.
- Lệnh quan trọng phải có idempotency key. Webhook thanh toán phải idempotent theo event ID của nhà cung cấp.
- Khi có event giữa các module: phân biệt domain event, integration event và job; bên nhận phải chịu được event lặp lại; mỗi event có `eventId`, `eventType`, `version`, `occurredAt`, `aggregateId`, `payload`; ưu tiên outbox cộng thử lại, không dùng distributed transaction.
