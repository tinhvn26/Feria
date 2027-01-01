import Image from "next/image";
import { Check, ImageOff, Store } from "lucide-react";
import type { Order, OrderStatus } from "@feria/contracts";
import { formatDateTime } from "@/shared/lib/date";
import { formatVnd } from "@/shared/lib/money";
import { CANCELLED_BY_LABEL, ORDER_STATUS_LABEL, shippingText } from "../orders";

const statusTones: Record<OrderStatus, string> = {
  PLACED: "bg-amber-50 text-amber-800 ring-amber-200",
  CONFIRMED: "bg-sky-50 text-sky-800 ring-sky-200",
  SHIPPED: "bg-indigo-50 text-indigo-800 ring-indigo-200",
  DELIVERED: "bg-green-50 text-green-800 ring-green-200",
  CANCELLED: "bg-zinc-100 text-zinc-700 ring-zinc-200",
  RETURNED: "bg-rose-50 text-rose-800 ring-rose-200",
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={`inline-flex shrink-0 items-center rounded px-2 py-0.5 text-xs font-medium ring-1 ${statusTones[status]}`}>{ORDER_STATUS_LABEL[status]}</span>;
}

export function ShopLabel({ name }: { name: string }) {
  return (
    <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-zinc-900">
      <Store aria-hidden className="size-4 shrink-0 text-zinc-500" strokeWidth={1.75} />
      <span className="truncate">{name}</span>
    </span>
  );
}

export function LineImage({ url }: { url: string | null }) {
  return (
    <span className="relative size-14 shrink-0 overflow-hidden rounded border border-zinc-200 bg-zinc-50">
      {url ? <Image src={url} alt="" fill sizes="56px" className="object-cover" /> : <ImageOff aria-hidden className="absolute inset-0 m-auto size-5 text-zinc-300" strokeWidth={1.75} />}
    </span>
  );
}

export function OrderLines({ order }: { order: Order }) {
  return (
    <ul className="divide-y divide-zinc-100">
      {order.lines.map((line) => (
        <li key={line.variantId} className="flex items-start gap-3 py-2.5 text-sm">
          <LineImage url={line.imageUrl} />
          <div className="min-w-0 flex-1">
            <p className="text-zinc-900">{line.productName}</p>
            <p className="text-zinc-500">
              {line.variantName} · ×<span className="tabular-nums">{line.quantity}</span>
            </p>
          </div>
          <span className="shrink-0 text-zinc-900 tabular-nums">{formatVnd(line.lineTotalAmount)}</span>
        </li>
      ))}
    </ul>
  );
}

/** The two amounts that make up the total, as rows of a <dl>. */
export function OrderAmounts({ order }: { order: Order }) {
  return (
    <>
      <div className="flex justify-between text-zinc-600">
        <dt>Tiền hàng</dt>
        <dd className="tabular-nums">{formatVnd(order.subtotalAmount)}</dd>
      </div>
      <div className="flex justify-between text-zinc-600">
        <dt>Phí vận chuyển</dt>
        <dd className="tabular-nums">{shippingText(order.shippingFeeAmount)}</dd>
      </div>
    </>
  );
}

export const orderNumber = (id: string) => `#${id.slice(0, 8).toUpperCase()}`;

/** The four steps with their times, or why the order was closed. */
export function OrderProgress({ order }: { order: Order }) {
  if (order.status === "CANCELLED")
    return (
      <div className="rounded bg-zinc-50 px-4 py-3 text-sm text-zinc-700">
        <p>
          Đã huỷ bởi <span className="font-medium text-zinc-900">{CANCELLED_BY_LABEL[order.cancelledBy ?? ""] ?? "hệ thống"}</span>
          {order.cancelledAt && <> lúc {formatDateTime(order.cancelledAt)}</>}.
        </p>
        {order.cancelReason && <p className="mt-1">Lý do: {order.cancelReason}</p>}
      </div>
    );

  if (order.status === "RETURNED")
    return (
      <div className="rounded bg-zinc-50 px-4 py-3 text-sm text-zinc-700">
        <p>
          <span className="font-medium text-zinc-900">Giao không thành công</span>
          {order.returnedAt && <>, hàng về kho lúc {formatDateTime(order.returnedAt)}</>}. Đơn đã đóng, người mua không phải trả tiền.
        </p>
        {order.returnReason && <p className="mt-1">Lý do: {order.returnReason}</p>}
      </div>
    );

  const steps = [
    { label: "Đã đặt hàng", at: order.createdAt },
    { label: "Người bán xác nhận", at: order.confirmedAt },
    { label: "Đang giao", at: order.shippedAt },
    { label: "Đã giao", at: order.deliveredAt },
  ];
  return (
    <ol className="grid gap-3 sm:grid-cols-4">
      {steps.map((step) => (
        <li key={step.label} className={`flex items-start gap-2 sm:flex-col ${step.at ? "" : "opacity-50"}`}>
          <span
            aria-hidden
            className={`flex size-7 shrink-0 items-center justify-center rounded-full border-2 ${step.at ? "border-green-600 bg-green-600 text-white" : "border-zinc-300 text-transparent"}`}
          >
            <Check className="size-4" strokeWidth={2} />
          </span>
          <span className="text-sm">
            <span className="block font-medium text-zinc-900">{step.label}</span>
            <span className="text-zinc-500">{step.at ? formatDateTime(step.at) : "Chưa tới"}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
