import Link from "next/link";
import { BadgeCheck, HandCoins, PackageX, Truck, type LucideIcon } from "lucide-react";
import { FREE_SHIPPING_FROM_AMOUNT } from "@feria/contracts";

// Each line restates a policy page; change both together. The share image (app/opengraph-image.tsx) shows them too.
export const commitments: { icon: LucideIcon; title: string; detail: string; href: string }[] = [
  { icon: Truck, title: `Freeship từ ${FREE_SHIPPING_FROM_AMOUNT / 1000}k`, detail: "Tính theo từng shop", href: "/thanh-toan-va-giao-hang" },
  { icon: HandCoins, title: "Trả tiền khi nhận hàng", detail: "Bằng tiền mặt (COD)", href: "/thanh-toan-va-giao-hang" },
  { icon: BadgeCheck, title: "Sản phẩm được duyệt", detail: "Trước khi lên sàn", href: "/dieu-khoan" },
  { icon: PackageX, title: "Huỷ đơn miễn phí", detail: "Khi shop chưa xác nhận", href: "/thanh-toan-va-giao-hang" },
];

export function Commitments() {
  return (
    <section aria-label="Cam kết của Feria" className="rounded border border-zinc-200 bg-white">
      <ul className="grid grid-cols-2 sm:grid-cols-4">
        {commitments.map(({ icon: Icon, title, detail, href }) => (
          <li key={title}>
            <Link href={href} className="flex h-full items-center gap-2 px-3 py-2.5 transition-colors duration-150 hover:bg-zinc-50 motion-reduce:transition-none sm:gap-3 sm:px-4 sm:py-3">
              <Icon aria-hidden className="size-5 shrink-0 text-brand sm:size-6" strokeWidth={1.75} />
              {/* Phones get the title alone, so the strip stays two short rows. */}
              <span className="min-w-0">
                <span className="block text-xs leading-tight font-medium text-zinc-900 sm:text-sm">{title}</span>
                <span className="hidden text-xs text-zinc-500 sm:block">{detail}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
