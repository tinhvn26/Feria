import type { ReactNode } from "react";
import { COMMISSION_PERCENT, type CommissionBill, type CommissionStatus } from "@feria/contracts";
import { formatDate } from "@/shared/lib/date";
import { formatVnd } from "@/shared/lib/money";
import { monthText } from "../commission";

const tones: Record<CommissionStatus, string> = {
  DUE: "bg-amber-50 text-amber-800 ring-amber-200",
  OPEN: "bg-zinc-100 text-zinc-700 ring-zinc-200",
  COLLECTED: "bg-green-50 text-green-800 ring-green-200",
};

export function CommissionDue({ label, amount }: { label: string; amount: number }) {
  return (
    <div className="rounded border border-zinc-200 bg-white px-4 py-3">
      <p className="text-sm text-zinc-600">{label}</p>
      <p className="mt-0.5 text-2xl font-semibold text-zinc-900">{formatVnd(amount)}</p>
      <p className="text-xs text-zinc-500">{COMMISSION_PERCENT}% tiền hàng của đơn đã giao, không tính phí vận chuyển. Hết tháng mới chốt.</p>
    </div>
  );
}

/** One row per shop and month; `action` adds the administrator's button. */
export function CommissionBills({
  bills,
  labels,
  showShop = false,
  action,
}: {
  bills: CommissionBill[];
  labels: Record<CommissionStatus, string>;
  showShop?: boolean;
  action?: (bill: CommissionBill) => ReactNode;
}) {
  return (
    <ul className="divide-y divide-zinc-100 rounded border border-zinc-200 bg-white">
      {bills.map((bill) => (
        <li key={`${bill.shopId} ${bill.month}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-sm">
          <span className="min-w-0 flex-1 basis-full sm:basis-56">
            <span className="block font-medium text-zinc-900">
              {showShop && `${bill.shopName} · `}Tháng {monthText(bill.month)}
            </span>
            <span className="block text-xs text-zinc-500">
              {bill.orders.toLocaleString("vi-VN")} đơn đã giao · tiền hàng {formatVnd(bill.goodsAmount)}
              {bill.collectedAt && ` · thu ngày ${formatDate(bill.collectedAt)}`}
            </span>
          </span>
          <span className="font-semibold text-zinc-900 tabular-nums">{formatVnd(bill.commissionAmount)}</span>
          <span className={`min-w-20 rounded px-2 py-0.5 text-center text-xs font-medium ring-1 ${tones[bill.status]}`}>{labels[bill.status]}</span>
          {action?.(bill)}
        </li>
      ))}
    </ul>
  );
}
