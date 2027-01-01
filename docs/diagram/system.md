# Sơ đồ hệ thống

## Khi deploy

Một server chạy Docker Compose. Cách làm: [guide/deploy.md](../guide/deploy.md).

```mermaid
flowchart LR
  browser["Trình duyệt"]
  subgraph server["Server (Docker Compose)"]
    caddy["Caddy<br/>HTTPS, cổng 80 và 443"]
    web["Web<br/>Next.js, cổng 3001"]
    subgraph apibox["API, NestJS, cổng 3000"]
      http["HTTP API"]
      worker["Worker<br/>gửi email, trả hàng giữ quá hạn,<br/>dọn ảnh thừa"]
    end
    db[("PostgreSQL 18")]
    media[("Ảnh trên ổ đĩa")]
  end
  smtp["Máy chủ email (SMTP)"]

  browser -->|HTTPS| caddy
  caddy -->|"mọi trang"| web
  caddy -->|"chỉ đọc ảnh"| http
  web -->|"HTTP, mạng nội bộ"| http
  http --> db
  http --> media
  worker --> db
  worker --> media
  worker --> smtp
```

- Từ Internet chỉ vào được web và ảnh. Mọi API khác chỉ web gọi được.
- Database không mở cổng ra ngoài.

## Trên máy của bạn

```mermaid
flowchart LR
  browser["Trình duyệt<br/>localhost:3001"] --> web["Web<br/>npm run dev"]
  web -->|"API_URL, cổng 3000"| api["API<br/>npm run start:dev"]
  api --> db[("PostgreSQL<br/>Docker cổng 5433 hoặc bản cài trên máy cổng 5432")]
  api --> media[("apps/api/var/media")]
  api -.->|"email chỉ được lưu, không gửi"| outbox["Bảng IdentityMail"]
  outbox --- db
```

Cài đặt: [guide/installation.md](../guide/installation.md).
