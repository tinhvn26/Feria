# Đưa lên server

Mục tiêu: một link công khai, chạy trên **một server có Docker**. Mọi file nằm trong [deploy/](../../deploy/).

## Cách các phần nối với nhau

Sơ đồ đầy đủ: [diagram/system.md](../diagram/system.md).

```text
Trình duyệt ──HTTPS──> Caddy ──> web (Next.js, cổng 3001) ──> api (NestJS, cổng 3000)
                         └── GET /media/assets/* ─────────────> api ──> postgres (PostgreSQL 18, cổng 5432)
```

- **Caddy** tự xin và gia hạn chứng chỉ HTTPS (Let's Encrypt). Nó chỉ chuyển cho API các request **đọc ảnh**; mọi API khác chỉ web gọi được, qua mạng nội bộ của Docker.
- **Database PostgreSQL** nằm trong volume `marketplace_postgres-data`, **ảnh upload** nằm trong volume `marketplace_api-data`, nên không mất khi build lại hay khởi động lại. Database không mở cổng ra ngoài, chỉ API gọi được. Ảnh lưu trên ổ đĩa của server, nên chỉ chạy một instance API.
- **API tự chạy migration** mỗi lần khởi động (`prisma migrate deploy`). Dữ liệu cũ được giữ nguyên.
- **Web build lúc khởi động container, không build trong image.** Lúc build, Next.js dựng sẵn trang chủ từ dữ liệu catalog, nên API phải đang chạy. Vì vậy mỗi lần web khởi động lại sẽ mất 1–2 phút để build. Trong lúc đó Caddy trả lỗi 502.

## Cần chuẩn bị

- **Một VPS Linux** có Docker và Docker Compose v2, mở cổng 80 và 443. Nên có từ 2 GB RAM trở lên, vì `next build` tốn bộ nhớ. Máy 1 GB thì phải thêm swap.
- **Một tên miền** trỏ về IP của server. Không có tên miền thì dùng `<ip-server>.sslip.io` (ví dụ `203.0.113.7.sslip.io`). Dịch vụ này tự trỏ về IP ghi trong tên, và Caddy vẫn xin được chứng chỉ thật.
- **SMTP.** Khi `NODE_ENV=production`, API không khởi động nếu thiếu SMTP có TLS. Với Gmail, tạo App Password theo mục "Gửi email thật" trong [apps/api/README.md](../../apps/api/README.md#gửi-email-thật). Đừng dán App Password vào chat hay commit nó; chỉ ghi vào `deploy/.env` trên server.

## Lần đầu

Trên server:

```sh
git clone https://github.com/tinhvn26/Feria.git feria
cd feria/deploy
cp .env.example .env
nano .env          # điền DOMAIN, hai JWT secret và POSTGRES_PASSWORD (mỗi cái một lần openssl rand -hex 32), SMTP_*
docker compose up -d --build
```

- Lệnh này khởi động PostgreSQL, API, web rồi Caddy. Web chờ API trả lời được mới build. Sau 1–2 phút, mở `https://<DOMAIN>`.
- Sàn mới chưa có gì. Đăng ký một tài khoản trên web, rồi cho nó làm quản trị viên đầu tiên:

  ```sh
  docker compose exec api node dist/modules/identity/presentation/cli/bootstrap-admin.js admin@example.com
  ```

- Đăng nhập lại, bật xác thực hai lớp ở trang **Bảo mật**, rồi vào `/admin` tạo danh mục. Từ đó các shop đăng sản phẩm được.

## Cập nhật code

```sh
cd feria && git pull
cd deploy && docker compose up -d --build
```

## Khi có sự cố

- Xem log: `docker compose logs -f postgres api web caddy` (chạy trong `deploy/`).
- API không lên: thường do thiếu biến trong `.env`. Log ghi rõ thiếu biến nào.
- API báo `password authentication failed`: `POSTGRES_PASSWORD` đã đổi sau lần chạy đầu. PostgreSQL chỉ đọc biến này khi tạo database, nên hãy đặt lại giá trị cũ.
- Admin mất cả điện thoại lẫn mã dự phòng: `docker compose exec api node dist/modules/identity/presentation/cli/reset-two-factor.js admin@example.com`.
- Lỗi 502 ngay sau khi khởi động: web đang build, chờ 1–2 phút.

## CI

[.github/workflows/ci.yml](../../.github/workflows/ci.yml) chạy mỗi lần push lên `main` và mỗi pull request:

- **api:** typecheck, lint, build, unit test, e2e.
- **web:** typecheck, lint, test, rồi khởi động API trên database trống để build web.
- **deploy:** chạy cả bộ `deploy/compose.yaml` (PostgreSQL, API, web, Caddy) như mục "Lần đầu", ghi thử vào ổ ảnh rồi mở trang chủ qua HTTPS, nên bắt được lỗi chỉ có trên server (quyền ghi ảnh, thiếu file trong image).

Ba job chạy song song. Push tiếp khi CI chưa xong thì lần chạy cũ tự dừng. Job hỏng thì mở tab **Actions** trên GitHub, bấm vào bước màu đỏ để xem log.

CI không deploy. Muốn cập nhật server thì làm theo mục "Cập nhật code" ở trên.

[.github/dependabot.yml](../../.github/dependabot.yml): khi có gói npm dính lỗ hổng, Dependabot tự mở pull request nâng gói đó, và CI kiểm tra pull request như bình thường. Các bản nâng nhỏ gộp chung một pull request, bản nâng lớn tách riêng. Cần bật **Dependabot alerts** và **Dependabot security updates** trong Settings → Advanced Security của repo.
