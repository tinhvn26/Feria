import { Suspense } from "react";
import Link from "next/link";
import { ORDER_STATUSES } from "@feria/contracts";
import { orderNumber, StatusBadge } from "@/features/orders/components/order-parts";
import { ORDER_STATUS_LABEL } from "@/features/orders/orders";
import type { ApiResult } from "@/shared/api/client";
import { formatDateTime } from "@/shared/lib/date";
import { formatVnd } from "@/shared/lib/money";
import { listAdminOrders, listReviews, listShops, orderSummary, shopNames, stockOverview } from "../api";
import { RANGES, rangeDays, shortDay } from "../overview";
import { adminErrorMessage } from "../reviews";
import { DailyChart } from "./daily-chart";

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
  const result = await orderSummary(range);
  if (!result.ok)
    return (
      <p role="alert" className="rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
        {adminErrorMessage(result)}
      </p>
    );
  const { days, byStatus } = result.data;
  const sum = (key: "placed" | "delivered" | "revenueAmount") => days.reduce((total, day) => total + day[key], 0);
  const orders = Object.values(byStatus).reduce((total, value) => total + value, 0);

  return (
    <section aria-labelledby="sales-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="sales-heading" className="font-semibold text-zinc-900">
          Bán hàng toàn sàn
        </h2>
        <nav aria-label="Khoảng thời gian" className={`flex overflow-hidden ${box}`}>
          {RANGES.map((value) => (
            <Link
              key={value}
              href={`/admin?days=${value}`}
              scroll={false}
              aria-current={value === range ? "page" : undefined}
              className={`px-3 py-2 text-sm ${value === range ? "bg-brand-soft font-medium text-brand" : "text-zinc-700 hover:bg-zinc-50"}`}
            >
              {value} ngày
            </Link>
          ))}
        </nav>
      </div>

      <dl className={`grid divide-y divide-zinc-100 sm:grid-cols-3 sm:divide-x sm:divide-y-0 ${box}`}>
        <Figure label="Doanh thu" value={formatVnd(sum("revenueAmount"))} hint="Tiền hàng của đơn đã giao" />
        <Figure label="Đơn mới đặt" value={count(sum("placed"))} hint="Tính cả đơn bị huỷ sau đó" />
        <Figure label="Đơn giao xong" value={count(sum("delivered"))} hint="Tính theo ngày giao" />
      </dl>

      <div className="grid gap-3 lg:grid-cols-2">
        <DailyChart title="Doanh thu mỗi ngày" unit="vnd" points={days.map((day) => ({ date: day.date, value: day.revenueAmount }))} />
        <DailyChart title="Đơn mới đặt mỗi ngày" unit="order" points={days.map((day) => ({ date: day.date, value: day.placed }))} />
      </div>

      <details className={`px-4 py-3 text-sm ${box}`}>
        <summary className="cursor-pointer text-brand">Xem bảng số liệu</summary>
        <div className="mt-3 max-h-80 overflow-auto">
          <table className="w-full text-right tabular-nums">
            <thead className="text-xs text-zinc-600">
              <tr className="border-b border-zinc-200">
                <th scope="col" className="py-2 text-left font-medium">Ngày</th>
                <th scope="col" className="py-2 font-medium">Đơn mới</th>
                <th scope="col" className="py-2 font-medium">Giao xong</th>
                <th scope="col" className="py-2 font-medium">Doanh thu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {days.toReversed().map((day) => (
                <tr key={day.date}>
                  <th scope="row" className="py-2 text-left font-normal">
                    {shortDay(day.date)}
                  </th>
                  <td className="py-2">{count(day.placed)}</td>
                  <td className="py-2">{count(day.delivered)}</td>
                  <td className="py-2">{formatVnd(day.revenueAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <div className={`p-4 ${box}`}>
        <h3 className="mb-2 text-sm font-medium text-zinc-900">Mọi đơn theo trạng thái</h3>
        <ul className="text-sm">
          {ORDER_STATUSES.map((status) => (
            <li key={status}>
              <Link href={`/admin/orders?status=${status}`} className="group flex min-h-9 items-center gap-3 hover:text-brand">
                <span className="w-28 shrink-0">{ORDER_STATUS_LABEL[status]}</span>
                <span aria-hidden className="h-2 min-w-0 flex-1">
                  <span className="block h-full rounded-r bg-brand" style={{ width: orders ? `${(byStatus[status] / orders) * 100}%` : 0 }} />
                </span>
                <span className="w-14 shrink-0 text-right font-medium tabular-nums">{count(byStatus[status])}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Figure({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="px-4 py-3">
      <dt className="text-sm text-zinc-600">{label}</dt>
      <dd className="mt-0.5">
        <span className="block text-2xl font-semibold text-zinc-900">{value}</span>
        <span className="text-xs text-zinc-500">{hint}</span>
      </dd>
    </div>
  );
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
              <span className="font-medium text-zinc-900 tabular-nums">{formatVnd(order.subtotalAmount)}</span>
              <StatusBadge status={order.status} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
