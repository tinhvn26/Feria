import type { Metadata } from "next";
import Link from "next/link";
import { FREE_SHIPPING_FROM_AMOUNT, SHIPPING_FEE_AMOUNT } from "@feria/contracts";
import { DocumentHeader, Section } from "@/features/policies/components/prose";
import { formatVnd } from "@/shared/lib/money";

export const metadata: Metadata = { title: "Thanh toán và giao hàng" };

export default function PaymentShippingPage() {
  return (
    <>
      <DocumentHeader title="Thanh toán và giao hàng" updated="01/01/2027" />

      <Section title="1. Thanh toán">
        <ul>
          <li>Feria hiện chỉ nhận thanh toán bằng tiền mặt khi nhận hàng (COD). Chưa có thanh toán bằng thẻ hay ví điện tử.</li>
          <li>Số tiền phải trả là tổng ghi trên đơn, gồm tiền hàng và phí vận chuyển, tính bằng đồng Việt Nam.</li>
          <li>Bạn trả tiền trực tiếp cho người giao hàng của shop khi nhận hàng.</li>
        </ul>
      </Section>

      <Section title="2. Phí vận chuyển">
        <ul>
          <li>
            Mỗi đơn {formatVnd(SHIPPING_FEE_AMOUNT)}, miễn phí khi tiền hàng của đơn từ {formatVnd(FREE_SHIPPING_FROM_AMOUNT)}.
          </li>
          <li>Đặt hàng từ nhiều shop thì mỗi shop là một đơn và tính phí riêng, vì mỗi shop tự giao hàng của mình.</li>
          <li>Phí như nhau ở mọi địa chỉ và hiện rõ trước khi bạn bấm Đặt hàng.</li>
        </ul>
      </Section>

      <Section title="3. Giao hàng">
        <ul>
          <li>Mỗi shop tự giao đơn của mình. Đặt hàng từ nhiều shop cùng lúc sẽ nhận nhiều kiện riêng.</li>
          <li>Người bán xác nhận đơn, sau đó chuyển sang Đang giao khi gửi hàng và Đã giao khi bạn nhận được.</li>
          <li>
            Theo dõi trạng thái và thời điểm của từng bước trong{" "}
            <Link href="/account/orders" className="text-brand hover:underline">
              Đơn mua
            </Link>
            .
          </li>
        </ul>
      </Section>

      <Section title="4. Huỷ đơn và đổi trả">
        <ul>
          <li>Bạn tự huỷ được đơn khi đơn còn Chờ xác nhận. Không mất phí, vì bạn chưa phải thanh toán.</li>
          <li>Sau khi người bán xác nhận, chỉ người bán hoặc quản trị viên huỷ được đơn.</li>
          <li>Sàn chưa hỗ trợ đổi trả trực tuyến cho đơn đã giao.</li>
        </ul>
      </Section>
    </>
  );
}
