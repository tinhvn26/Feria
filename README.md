<h1>
<img src="docs/images/banner.svg" width="880" alt="Feria: nhiều shop, một giỏ hàng. Sàn thương mại điện tử nhiều người bán, vẽ thành ba gian hàng trên một khu chợ treo cờ.">
</h1>

**Feria** là sàn thương mại điện tử cho nhiều người bán. Tên lấy từ tiếng Tây Ban Nha, nghĩa là *hội chợ*: nhiều gian hàng tụ về một chỗ, khách xách một cái giỏ đi hết các gian, đặt một lần là xong.

> [!NOTE]
> Đây là dự án cá nhân, đang phát triển. Người mua trả tiền khi nhận hàng, chưa có thanh toán online.

[Ai dùng Feria](#ai-dùng-feria) · [Dạo một vòng](#dạo-một-vòng) · [Từ giỏ hàng tới cửa nhà](#từ-giỏ-hàng-tới-cửa-nhà) · [Đưa hàng lên sàn](#đưa-hàng-lên-sàn) · [Bên trong](#bên-trong) · [Chạy thử](#chạy-thử) · [Đang có gì](#đang-có-gì) · [Đọc thêm](#đọc-thêm)

## Ai dùng Feria

<p><img src="docs/images/roles.svg" width="880" alt="Người mua: một giỏ cho mọi shop, trả tiền khi nhận hàng, theo dõi và huỷ đơn, nhận hàng rồi chấm sao. Người bán: mở shop, đăng sản phẩm, quản lý nhiều kho, xác nhận và giao đơn, sửa hàng mà shop vẫn bán. Quản trị viên: duyệt sản phẩm lên sàn, quản lý danh mục, shop và người dùng, xem đơn và kho toàn sàn."></p>

Chưa có tài khoản vẫn xem, tìm và bỏ hàng vào giỏ được. Đăng nhập rồi thì giỏ đi theo tài khoản.

## Dạo một vòng

| Trang chủ | Trang sản phẩm |
|---|---|
| ![Trang chủ: danh mục bên trái, sản phẩm gợi ý bên phải](docs/images/web-home.webp) | ![Trang sản phẩm: ảnh, giá, chọn màu và kích cỡ, nút mua ngay](docs/images/web-product.webp) |
| **Kênh người bán** | **Trang quản trị** |
| ![Kênh người bán: danh sách sản phẩm của shop và trạng thái](docs/images/web-seller.webp) | ![Trang quản trị: sản phẩm chờ duyệt, nút duyệt và từ chối](docs/images/web-admin.webp) |

## Từ giỏ hàng tới cửa nhà

Bỏ hàng của mấy shop vào chung một giỏ, bấm đặt một lần. Feria tự chia thành từng đơn, mỗi shop lo đơn của mình.

<p><img src="docs/images/order-flow.svg" width="880" alt="Giỏ có món của hai shop, đặt một lần thành hai đơn. Mỗi đơn đi qua: Chờ xác nhận, Đã xác nhận, Đang giao, Đã giao. Hàng được giữ khi đặt và trừ khỏi kho khi shop giao. Huỷ đơn thì hàng quay về kho. Nhận hàng rồi mới đánh giá được, mỗi món một lần."></p>

Nhiều người giành nhau món cuối cùng cũng không sao: ai đặt được là chắc có hàng.

<p><img src="docs/images/no-oversell.svg" width="880" alt="12 người cùng bấm, kho còn 5 món: 5 người giữ được hàng, 7 người nhận báo hết hàng."></p>

## Đưa hàng lên sàn

Sản phẩm nào cũng được quản trị viên xem trước khi lên sàn. Sửa hàng đang bán cũng vậy, và trong lúc chờ, khách vẫn mua bản cũ như thường.

<p><img src="docs/images/product-review.svg" width="880" alt="Bốn bước: người bán sửa trên bản riêng, chờ duyệt, admin duyệt, lên sàn. Trong lúc chờ, khách vẫn thấy và mua được bản cũ. Bị từ chối thì có lý do, sửa rồi gửi lại."></p>

## Bên trong

<p><img src="docs/images/architecture.svg" width="880" alt="Hệ thống vẽ như một sạp hàng. Mái sạp là trang web, người dùng mở bằng trình duyệt. Dưới mái là máy chủ với các kệ: đơn hàng, giỏ hàng và kho, sản phẩm, ảnh, shop, tài khoản; kệ trên lấy đồ ở kệ dưới. Việc chạy nền gửi email và trả hàng giữ quá hạn về kho. Dưới cùng là cơ sở dữ liệu PostgreSQL, ổ đĩa chứa ảnh và email."></p>

Trang web viết bằng **Next.js**, máy chủ viết bằng **NestJS**, cả hai bằng **TypeScript**. Dữ liệu nằm trong **PostgreSQL**. Muốn biết vì sao chia như vậy: [docs/arch](docs/arch/README.md).

## Chạy thử

Cần Node.js 24 và Docker. Làm lần đầu thì nên theo [hướng dẫn từng bước](docs/guide/installation.md).

<details>
<summary><b>Các lệnh, cho ai đã quen</b></summary>

**1. Chạy API**

```sh
git clone https://github.com/tinhvn26/Marketplace.git
cd Marketplace
npm ci
cd apps/api
cp .env.example .env
```

Mở `.env`, điền `JWT_ACCESS_SECRET` và `JWT_REFRESH_SECRET` bằng hai chuỗi khác nhau. Mỗi lần chạy lệnh này được một chuỗi:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Rồi tạo database và chạy:

```sh
npm run db:up
npm run db:deploy
npm run build
npm run start:prod
```

**2. Chạy web**, trong terminal thứ hai:

```sh
cd Marketplace/apps/web
cp .env.example .env
npm run dev
```

| Mở | Địa chỉ |
|---|---|
| Trang mua hàng | http://localhost:3001 |
| Kênh người bán | http://localhost:3001/seller |
| Trang quản trị | http://localhost:3001/admin |
| API | http://localhost:3000/catalog/products |

</details>

Lúc mới cài, sàn chưa có sản phẩm nào: [tạo quản trị viên đầu tiên](docs/guide/installation.md#4-chạy-và-thử-backend), thêm danh mục, rồi mở shop và đăng hàng. Đưa lên server: [hướng dẫn deploy](docs/guide/deploy.md).

## Đang có gì

| Đã chạy được | Chưa có |
|---|---|
| Tìm kiếm, lọc, giỏ hàng, đặt hàng nhiều shop | Thanh toán online |
| Theo dõi, huỷ đơn, đánh giá | Phí ship, mã giảm giá |
| Kênh người bán: sản phẩm, kho, đơn hàng | Thông báo khi đơn đổi trạng thái |
| Trang quản trị, đăng nhập hai lớp | Giao diện cho hàng của chính Feria |

Dự định tiếp theo: [docs/arch/roadmap.md](docs/arch/roadmap.md).

## Đọc thêm

| Muốn | Đọc |
|---|---|
| Hiểu dự án được chia ra sao | [docs/arch](docs/arch/README.md) |
| Sửa máy chủ | [docs/backend](docs/backend/README.md) |
| Sửa trang web | [docs/frontend](docs/frontend/README.md) |
| Xem sơ đồ chi tiết | [docs/diagram](docs/diagram/README.md) |

## Giấy phép

Repo chưa chọn giấy phép sử dụng. Ảnh sản phẩm trong các hình chụp web lấy từ [Unsplash](https://unsplash.com). Font Be Vietnam Pro theo [SIL Open Font License](apps/web/assets/fonts/OFL.txt), icon trên web của [Lucide](https://lucide.dev) theo giấy phép ISC. Logo và hình 3D trong README tự vẽ cho dự án này.
