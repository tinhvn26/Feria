"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Boxes, ClipboardCheck, HandCoins, LayoutDashboard, Package, Receipt, Store, Tags, Users, Warehouse } from "lucide-react";

const groups = [
  { title: null, links: [{ href: "/admin", label: "Tổng quan", icon: LayoutDashboard }] },
  {
    title: "Hàng hoá",
    links: [
      { href: "/admin/reviews", label: "Duyệt sản phẩm", icon: ClipboardCheck },
      { href: "/admin/products", label: "Sản phẩm", icon: Package },
      { href: "/admin/inventory", label: "Tồn kho", icon: Warehouse },
      { href: "/admin/categories", label: "Danh mục", icon: Boxes },
      { href: "/admin/brands", label: "Thương hiệu", icon: Tags },
    ],
  },
  {
    title: "Bán hàng",
    links: [
      { href: "/admin/orders", label: "Đơn hàng", icon: Receipt },
      { href: "/admin/commission", label: "Hoa hồng", icon: HandCoins },
    ],
  },
  {
    title: "Người dùng",
    links: [
      { href: "/admin/shops", label: "Shop", icon: Store },
      { href: "/admin/users", label: "Tài khoản", icon: Users },
    ],
  },
] as const;

export function AdminNav({ pendingReviews }: { pendingReviews: ReactNode }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Quản trị" className="space-y-5">
      {groups.map((group) => (
        <div key={group.title ?? "home"}>
          {group.title && <p className="mb-1 px-3 text-xs font-medium text-zinc-500">{group.title}</p>}
          <ul className="space-y-0.5">
            {group.links.map(({ href, label, icon: Icon }) => {
              const active = href === "/admin" ? pathname === href : pathname.startsWith(href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-10 items-center gap-3 rounded-md px-3 text-sm font-medium ${active ? "bg-brand-soft text-brand" : "text-zinc-700 hover:bg-zinc-100"}`}
                  >
                    <Icon aria-hidden className="size-5 shrink-0" strokeWidth={1.75} />
                    <span className="flex-1">{label}</span>
                    {href === "/admin/reviews" && pendingReviews}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
