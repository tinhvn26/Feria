# Identity

Tài khoản, đăng nhập và quyền. Module khác chỉ tham chiếu `userId` và hỏi Identity xem người gọi là ai; Identity không biết gì về shop hay đơn hàng.

Code: [apps/api/src/modules/identity](../../apps/api/src/modules/identity). Bảng: `User`, `UserProfile`, `AuthSession`, `TwoFactor`, `AccountAction`, `IdentityMail`, `RateLimitBucket`. Sơ đồ: [đăng nhập và gia hạn phiên](../diagram/flows.md#đăng-nhập-và-gia-hạn-phiên), [email](../diagram/flows.md#gửi-email).

## Vai trò

| Role | Được gì |
|---|---|
| `CUSTOMER` | Mặc định khi đăng ký. Mua hàng, mở shop, quản lý shop của mình |
| `EMPLOYER` | Hiện có quyền giống hệt `CUSTOMER` |
| `ADMIN` | Thêm các route `/admin/*`, và quản lý được mọi shop. Phải [bật xác thực hai lớp](#xác-thực-hai-lớp) trước |

Không có role "người bán": ai sở hữu shop thì là người bán của shop đó.

## API

Body là JSON. Quy ước chung, giới hạn tần suất: [api.md](./api.md).

| Method | Path | Quyền | Body / query | Kết quả |
|---|---|---|---|---|
| POST | /auth/register | Public | fullName, email, password, phoneNumber?, avatarUrl? | 201 profile |
| POST | /auth/login | Public | email, password, code? | 200 tokens |
| POST | /auth/refresh | Public | refreshToken | 200 tokens mới |
| POST | /auth/logout | Đăng nhập | | 204 |
| POST | /auth/logout-all | Đăng nhập | | 204 |
| GET | /auth/sessions | Đăng nhập | | 200 danh sách phiên |
| DELETE | /auth/sessions/:sessionId | Đăng nhập | UUID v4 | 204 |
| GET | /auth/two-factor | Đăng nhập | | 200 enabled, setupRequired, recoveryCodesLeft |
| POST | /auth/two-factor/setup | ADMIN | currentPassword | 200 secret, uri |
| POST | /auth/two-factor/enable | Đăng nhập | code | 200 recoveryCodes |
| POST | /auth/two-factor/disable | Đăng nhập | currentPassword, code | 204 |
| GET | /user/me | Đăng nhập | | 200 profile |
| PATCH | /user/me | Đăng nhập | fullName?, phoneNumber?, avatarUrl? | 200 profile |
| POST | /user/me/change-password | Đăng nhập | currentPassword, newPassword | 204 |
| POST | /user/me/change-email | Đăng nhập | newEmail, currentPassword | 202 |
| DELETE | /user/me | Đăng nhập | currentPassword | 204 |
| POST | /auth/forgot-password | Public | email | 202 |
| POST | /auth/reset-password | Public | email, otp, newPassword | 204 |
| POST | /auth/verification/request | Public | email | 202 |
| POST | /auth/verification/confirm | Public | token | 204 |
| POST | /auth/email-change/confirm | Public | token | 204 |
| GET | /admin/users | ADMIN | q?, page?, limit?, role?, status? | 200 trang |
| GET | /admin/users/:id | ADMIN | | 200 profile |
| PATCH | /admin/users/:id/status | ADMIN | status: ACTIVE / LOCKED | 200 profile |
| PATCH | /admin/users/:id/role | ADMIN | role: ADMIN / EMPLOYER / CUSTOMER | 200 profile |
| DELETE | /admin/users/:id | ADMIN | | 204 |

## Response

Profile:

```json
{"id":"f985875b-...","fullName":"Nguyen Van A","email":"a@example.com","phoneNumber":null,"avatarUrl":null,
 "status":"ACTIVE","role":"CUSTOMER","emailVerifiedAt":null,"isEmailVerified":false,
 "createdAt":"2026-10-03T00:00:00.000Z","updatedAt":"2026-10-03T00:00:00.000Z"}
```

- Không bao giờ trả passwordHash, emailNormalized, authVersion, deletedAt hay refreshTokenHash.
- `isEmailVerified` suy ra từ `emailVerifiedAt`, chỉ đọc.
- `updatedAt` là thời điểm mới hơn giữa tài khoản và hồ sơ.
- Avatar lưu ở bảng `UserProfile` riêng nhưng vẫn trả dưới tên `avatarUrl`.

Tokens: `{"accessToken","refreshToken","tokenType":"Bearer","expiresIn":900}`. `expiresIn` tính bằng giây, tối đa 900 và không vượt hạn phiên. Response `204` không có body.

Response `202` của forgot-password và verification-request luôn là `{"message":"Nếu tài khoản hợp lệ, một email hướng dẫn sẽ được gửi tới bạn"}`, kể cả khi email không tồn tại, tài khoản bị khoá/xoá, đang cooldown hoặc đã xác minh. `202` không chứng minh email đã được gửi.

## Đăng ký, đăng nhập, phiên

Luật phiên nằm ở `AuthService` và entity `AuthSession`. `isSessionActive` trả lời "phiên này còn dùng được không" cho cả `AccessTokenGuard` lẫn refresh.

- Email được trim và chuyển chữ thường. Đăng ký công khai luôn tạo `CUSTOMER`/`ACTIVE`, không nhận role/status.
- Đăng ký xếp sẵn email xác minh. Nếu xếp lỗi, tài khoản vẫn được tạo; gọi verification/request để thử lại. Được đăng nhập trước khi xác minh.
- Mỗi lần login tạo một phiên với hạn tuyệt đối 7 ngày. Mỗi request kiểm tra cả tài khoản và phiên trong database, ngoài chữ ký JWT. Tài khoản bị khoá/xoá không login được và không dùng được phiên cũ.
- Refresh trả **cả hai** token mới và không kéo dài phiên. Client phải tuần tự hoá refresh: dùng lại token cũ, hoặc refresh đồng thời, sẽ thu hồi cả phiên đó (kể cả token vừa cấp). Phiên khác không bị ảnh hưởng.
- Logout thu hồi phiên hiện tại; logout-all thu hồi mọi phiên.
- `GET /auth/sessions` trả các phiên còn hoạt động: `[{id, createdAt, lastUsedAt, expiresAt, current}]`. `lastUsedAt` cập nhật khi refresh.
- `DELETE /auth/sessions/:id` chỉ tác động phiên của chính mình; phiên không tồn tại hoặc của người khác vẫn trả 204 mà không xoá gì.

## Xác thực hai lớp

Chỉ dành cho admin, theo chuẩn TOTP (RFC 6238): app như Google Authenticator tạo mã 6 số, đổi mỗi 30 giây. Luật nằm ở `TwoFactorService` và entity `TwoFactor`.

- **Bắt buộc:** admin chưa bật thì mọi route trả 403 `TWO_FACTOR_SETUP_REQUIRED`, trừ route công khai và route về tài khoản của chính mình (`/auth/*`, `/user/me*`). `AccessTokenGuard` kiểm tra việc này, không phải `AdminRoleGuard`, vì route của người bán cũng cho admin thao tác trên mọi shop. Route mới mặc định bị chặn; route về tài khoản cá nhân thì gắn `@AllowWithoutTwoFactor()`.
- **`ADMIN_TWO_FACTOR=optional`** bỏ bắt buộc, chỉ dùng cho bản demo có mật khẩu admin công khai. Để trống là `required`.
- **Bật:** `setup` (cần mật khẩu) trả khoá và link `otpauth://` để vẽ mã QR, rồi `enable` với một mã đúng mới thật sự bật. Lúc đó mọi phiên khác bị thu hồi, và API trả 10 mã dự phòng **một lần duy nhất**.
- **Đăng nhập:** mật khẩu đúng mà thiếu `code` thì trả 401 `TWO_FACTOR_REQUIRED`; client gọi lại với cả mật khẩu và mã. Mật khẩu sai thì chỉ trả `INVALID_CREDENTIALS`, không nói gì về mã.
- **Mã trong app:** nhận lệch một nhịp 30 giây, dùng một lần. Nhập 5 lần trong một giờ mà chưa đúng thì trả 429 `TOO_MANY_TWO_FACTOR_ATTEMPTS`, tính theo tài khoản.
- **Mã dự phòng:** 16 ký tự, mỗi mã dùng một lần, vẫn dùng được khi mã trong app đang bị chặn. Muốn bộ mới hoặc đổi điện thoại thì tắt rồi bật lại.
- **Tắt:** cần cả mật khẩu và mã. Đặt lại mật khẩu qua email không tắt xác thực hai lớp.
- **Mất cả điện thoại lẫn mã dự phòng:** trên server chạy `npm run identity:reset-two-factor -- admin@example.com`, đăng nhập bằng mật khẩu rồi bật lại ngay.
- **Lưu trữ:** khoá được mã hoá AES-256-GCM bằng khoá suy ra từ `JWT_REFRESH_SECRET`; mã dự phòng chỉ lưu bản băm. Đổi `JWT_REFRESH_SECRET` thì mã trong app không dùng được nữa: đăng nhập bằng mã dự phòng rồi tắt và bật lại, hoặc chạy lệnh trên.

## Hồ sơ và thông tin đăng nhập

- `PATCH /user/me`: field bỏ qua giữ nguyên; `phoneNumber: null` hoặc `avatarUrl: null` để xoá; body rỗng bị từ chối. Tài khoản và avatar cùng commit hoặc cùng rollback. Không thu hồi phiên.
- Đổi mật khẩu thu hồi mọi phiên.
- Xoá tài khoản là xoá mềm, thu hồi phiên, và email vẫn bị giữ chỗ. Không xoá được admin hoạt động cuối cùng.
- `change-email` kiểm tra mật khẩu rồi gửi link xác nhận tới email **mới**, và gửi thư báo có yêu cầu đổi email tới email **cũ**. Email chưa đổi ở bước này. Gọi lại trong 60 giây trả 429 `EMAIL_CHANGE_TOO_SOON`.
- `/auth/email-change/confirm` nhận token trong link: thành công thì đổi email, đánh dấu đã xác minh và thu hồi mọi phiên. Đổi mật khẩu trước lúc đó thì link mất hiệu lực.

## Khôi phục mật khẩu và xác minh email

Luật nằm ở `AccountActionsService`, `account-action.policy.ts` và entity `User`, `AccountAction`. `PrismaAccountActionRepository` chỉ khoá dòng, đọc và lưu.

- **OTP reset mật khẩu:**
  - Gồm 8 ký tự chữ và số, không có 0, O, 1, I, L vì dễ nhìn nhầm. Gõ chữ thường hay chữ hoa đều được. Mã dài như vậy vì cứ 60 giây lại xin được mã mới: mã 6 số sẽ bị đoán dần.
  - Hết hạn sau 15 phút, dùng một lần.
  - Mỗi mã cho thử tối đa 5 lần, tính chung mọi IP. Lượt thử được lưu trước khi so mã, nên nhập sai vẫn bị tính.
  - Sai, hết hạn hay hết lượt đều trả 400 và không tiết lộ tài khoản có tồn tại hay không.
- **Token xác minh / đổi email:** dài 43 ký tự, dùng một lần, đúng mục đích. Token xác minh hết hạn sau 24 giờ, token đổi email sau 15 phút.
- **Cooldown:** 60 giây cho mỗi tài khoản và mục đích. Yêu cầu trong cooldown vẫn nhận 202 nhưng không gửi mã mới (riêng `change-email` trả 429). Mã mới làm mã cũ cùng mục đích mất hiệu lực.
- **Sau khi reset thành công:** mọi phiên và mã cũ bị thu hồi.
- **Email chờ gửi:**
  - Mỗi email gắn với đúng lần cấp mã; xin mã mới hoặc dùng mã thì email cũ bị huỷ trong cùng transaction.
  - Worker kiểm tra lại hiệu lực ngay trước khi gửi SMTP, nhưng email đã bắt đầu gửi thì không thu hồi được.
  - Bảng chỉ lưu bản chữ. Bản HTML được dựng từ bản chữ lúc gửi (`infrastructure/mail/identity-mail.html.ts`): đoạn `Nhãn:` rồi xuống dòng là link thành nút bấm, đoạn `OTP: ...` hoặc `Mã xác nhận: ...` thành khung mã. Thư gửi đi có cả hai bản.
- **Chế độ outbox (mặc định local):** email chỉ nằm trong bảng `IdentityMail` (xem bằng Prisma Studio); không có API nào đọc được OTP/token. Cấu hình SMTP: [apps/api/README.md](../../apps/api/README.md#gửi-email-thật).

## Quản trị

- **Admin đầu tiên:** điền `ADMIN_EMAIL`, `ADMIN_PASSWORD` trong `.env` rồi chạy `npm run identity:bootstrap-admin`: lệnh tạo tài khoản (nếu email chưa có ai dùng) và nâng quyền. Đã có tài khoản thì chạy `npm run identity:bootstrap-admin -- email@example.com`, lệnh chỉ nâng quyền. Cả hai chỉ chạy được khi chưa có admin nào, và không bao giờ đổi mật khẩu của tài khoản đã có. Đăng nhập lại sau đó và [bật xác thực hai lớp](#xác-thực-hai-lớp).
- **`GET /admin/users`:**
  - `page` mặc định 1; `limit` mặc định 20, tối đa 100; `q` tối đa 100 ký tự.
  - Không trả user đã xoá.
  - Response: `{"users":[],"total":0,"page":1,"limit":20,"pages":0}`.
- **Đổi status/role:** thu hồi các phiên cũ; mở khoá không khôi phục phiên đã thu hồi. Không thể khoá, hạ quyền hoặc xoá admin hoạt động cuối cùng.
- **EMPLOYER:** không có quyền quản trị. Quyền quản lý shop luôn dựa trên việc sở hữu shop. Role `USER` cũ không còn hợp lệ.

## Validation, lỗi, giới hạn

- **fullName:** trim, 1–100 ký tự.
- **email/newEmail:** email hợp lệ, tối đa 254 ký tự, trim và chữ thường.
- **Mật khẩu:** mật khẩu mới 8–128 ký tự; mật khẩu hiện tại không rỗng, tối đa 128 ký tự.
- **Mật khẩu dễ đoán** bị từ chối với `WEAK_PASSWORD` khi đăng ký, đổi và đặt lại: toàn số, một ký tự lặp lại, từ phổ biến kèm số hoặc ký hiệu (`Password123!`, `matkhau2026`), hoặc trùng tên email. Danh sách ở `domain/policies/password-strength.policy.ts`. Tài khoản cũ có mật khẩu yếu vẫn đăng nhập được.
- **otp:** chuỗi 8 ký tự trong `23456789ABCDEFGHJKMNPQRSTUVWXYZ`, không phân biệt hoa thường.
- **code:** chuỗi tối đa 40 ký tự; bỏ qua dấu cách, gạch ngang và hoa thường.
- **avatarUrl:** URL HTTP(S) tối đa 2048 ký tự, hoặc null.
- **phoneNumber:** chuỗi khớp `^\+?[0-9]{7,15}$` sau khi trim, hoặc null. Không nhận kiểu số; chuỗi rỗng, dấu cách, chữ hay gạch ngang đều bị từ chối.

| Mã | Khi nào |
|---|---|
| 400 | Validation, `WEAK_PASSWORD`, OTP/token sai, email mới trùng email hiện tại |
| 401 | Sai thông tin đăng nhập, `TWO_FACTOR_REQUIRED`, `INVALID_TWO_FACTOR_CODE`, token/phiên không hợp lệ, tài khoản không hoạt động |
| 403 | Thiếu quyền ADMIN, `TWO_FACTOR_SETUP_REQUIRED`, `TWO_FACTOR_NOT_AVAILABLE`, hoặc quyền thay đổi trong lúc xử lý |
| 404 | User không tồn tại hoặc đã xoá (API admin) |
| 409 | Email đã dùng, sửa đồng thời, vi phạm bảo vệ admin cuối cùng, `TWO_FACTOR_ALREADY_ENABLED`, `TWO_FACTOR_NOT_SET_UP` |
| 429 | Vượt rate limit, `TOO_MANY_LOGIN_ATTEMPTS`, `TOO_MANY_PASSWORD_ATTEMPTS`, `TOO_MANY_TWO_FACTOR_ATTEMPTS`, `EMAIL_CHANGE_TOO_SOON`; kèm header `Retry-After` |

- **Dạng lỗi:** `{"statusCode":400,"message":"...","error":"Bad Request"}`. Lỗi validation có thể trả `message` là mảng. Không bao giờ trả stack trace hay chi tiết SQL.
- **Giới hạn tần suất:** xem [api.md](./api.md#giới-hạn-tần-suất). Đăng nhập, nhập lại mật khẩu hiện tại và mã xác thực hai lớp còn đếm theo tài khoản.
- **Thời gian trả lời khi đăng nhập:** email không tồn tại vẫn chạy một lần băm mật khẩu, để không đoán được email nào có tài khoản qua tốc độ trả lời. Đăng ký vẫn trả 409 khi email đã dùng.
- **Cache:** response Identity có `Cache-Control: no-store`.
- **Guard cho module khác:** `AuthenticatedGuard` kiểm tra token rồi gắn `Cache-Control: no-store`. Không gắn thẳng `AccessTokenGuard` ở module khác: Nest tạo guard ngay trong module dùng nó, mà các phụ thuộc của `AccessTokenGuard` chỉ có trong Identity.
