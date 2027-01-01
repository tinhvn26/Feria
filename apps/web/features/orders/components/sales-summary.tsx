import Link from "next/link";
import { ORDER_STATUSES, type OrderSummary } from "@feria/contracts";
import type { ApiResult } from "@/shared/api/client";
import { formatVnd } from "@/shared/lib/money";
import { ORDER_STATUS_LABEL, orderErrorMessage } from "../orders";
import { RANGES, shortDay } from "../summary";
import { DailyChart } from "./daily-chart";

const box = "rounded border border-zinc-200 bg-white";
const count = (value: number) => value.toLocaleString("vi-VN");

/** Sales of one shop, or of every shop for an administrator. */
export function SalesSummary({
  title,
  result,
  range,
  path,
  ordersPath,
}: {
  title: string;
  result: ApiResult<OrderSummary>;
  range: number;
  /** The page this stands on; it reads `?days=`. */
  path: string;
  ordersPath: string;
}) {
  if (!result.ok)
    return (
      <p role="alert" className="rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
        {orderErrorMessage(result)}
      </p>
    );
  const { days, byStatus } = result.data;
  const sum = (key: "placed" | "delivered" | "revenueAmount") => days.reduce((total, day) => total + day[key], 0);
  const orders = Object.values(byStatus).reduce((total, value) => total + value, 0);

  return (
    <section aria-labelledby="sales-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="sales-heading" className="font-semibold text-zinc-900">
          {title}
        </h2>
        <nav aria-label="Khoảng thời gian" className={`flex overflow-hidden ${box}`}>
          {RANGES.map((value) => (
            <Link
              key={value}
              href={`${path}?days=${value}`}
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
              <Link href={`${ordersPath}?status=${status}`} className="group flex min-h-9 items-center gap-3 hover:text-brand">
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
