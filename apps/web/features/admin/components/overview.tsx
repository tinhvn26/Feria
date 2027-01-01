import { Suspense } from "react";
import Link from "next/link";
import { orderNumber, StatusBadge } from "@/features/orders/components/order-parts";
import { SalesSummary } from "@/features/orders/components/sales-summary";
import { rangeDays } from "@/features/orders/summary";
import type { ApiResult } from "@/shared/api/client";
import { formatDateTime } from "@/shared/lib/date";
import { formatVnd } from "@/shared/lib/money";
import { listAdminOrders, listReviews, listShops, orderSummary, shopNames, stockOverview } from "../api";

type Params = Promise<Record<string, string | string[] | undefined>>;

const box = "rounded border border-zinc-200 bg-white";
const count = (value: number) => value.toLocaleString("vi-VN");

export function Overview({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold text-zinc-900">Tổng quan</h1>
      <Suspense fallback={<div className={`h-24 ${box}`} aria-busy="true" />}>
        <ToDo />
      </Suspense>
      <Suspense fallback={<div className={`h-96 ${box}`} aria-busy="true" />}>
        <Sales searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<div className={`h-64 ${box}`} aria-busy="true" />}>
        <RecentOrders />
      </Suspense>
    </div>
  );
}

async function ToDo() {
  const [reviews, orders, stock, shops] = await Promise.all([
    listReviews("PENDING", 1, 1),
    listAdminOrders({ status: "PLACED", page: 1, limit: 1 }),
    stockOverview({ max: 0, page: 1, limit: 1 }),
    listShops({ q: "", status: "SUSPENDED", page: 1, limit: 1 }),
  ]);
  const total = (result: ApiResult<{ total: number }>) => (result.ok ? result.data.total : null);
  const tiles = [
    { label: "Sản phẩm chờ duyệt", value: total(reviews), href: "/admin/reviews" },
    { label: "Đơn chờ xác nhận", value: total(orders), href: "/admin/orders?status=PLACED" },
    { label: "Phân loại hết hàng", value: total(stock), href: "/admin/inventory?max=0" },
    { label: "Shop đang tạm khoá", value: total(shops), href: "/admin/shops?status=SUSPENDED" },
  ];
  return (
    <section aria-labelledby="todo-heading" className="space-y-2">
      <h2 id="todo-heading" className="font-semibold text-zinc-900">
        Cần để ý
      </h2>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((tile) => (
          <li key={tile.href}>
            <Link href={tile.href} className={`flex h-full flex-col justify-between gap-1 px-4 py-3 hover:border-brand ${box}`}>
              <span className="text-sm text-zinc-600">{tile.label}</span>
              <span className={`text-2xl font-semibold ${tile.value ? "text-zinc-900" : "text-zinc-400"}`}>{tile.value === null ? "Không tải được" : count(tile.value)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function Sales({ searchParams }: { searchParams: Params }) {
  const range = rangeDays((await searchParams).days);
  return <SalesSummary title="Bán hàng toàn sàn" result={await orderSummary(range)} range={range} path="/admin" ordersPath="/admin/orders" />;
}

async function RecentOrders() {
  const result = await listAdminOrders({ page: 1, limit: 6 });
  if (!result.ok || result.data.items.length === 0) return null;
  const name = await shopNames(result.data.items.map((order) => order.shopId));
  return (
    <section aria-labelledby="recent-heading" className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="recent-heading" className="font-semibold text-zinc-900">
          Đơn mới nhất
        </h2>
        <Link href="/admin/orders" className="text-sm text-brand hover:underline">
          Xem tất cả
        </Link>
      </div>
      <ul className={`divide-y divide-zinc-100 ${box}`}>
        {result.data.items.map((order) => (
          <li key={order.id}>
            <Link href={`/admin/orders/${order.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm hover:bg-zinc-50">
              <span className="min-w-0 flex-1 basis-48">
                <span className="block truncate font-medium text-zinc-900">{name(order.shopId)}</span>
                <span className="text-xs text-zinc-500">
                  {orderNumber(order.id)} · {formatDateTime(order.createdAt)}
                </span>
              </span>
              <span className="font-medium text-zinc-900 tabular-nums">{formatVnd(order.totalAmount)}</span>
              <StatusBadge status={order.status} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
