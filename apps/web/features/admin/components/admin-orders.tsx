import Link from "next/link";
import { notFound } from "next/navigation";
import { ManagedOrderDetail, ManagedOrderList, orderListParams } from "@/features/orders/components/managed-orders";
import { buttonClass } from "@/shared/ui/ui";
import { getAdminOrder, listAdminOrders, shopNames } from "../api";
import { fieldClass } from "../people";
import { UUID } from "@/shared/lib/uuid";

const PAGE_SIZE = 10;

export async function AdminOrderList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const { status, page } = orderListParams(raw);
  // The API takes a shop id or "platform" for orders of the platform's own products.
  const shopId = typeof raw.shopId === "string" && (UUID.test(raw.shopId) || raw.shopId === "platform") ? raw.shopId : undefined;
  const typed = typeof raw.code === "string" ? raw.code.trim().replace(/^#/, "") : "";
  const code = /^[0-9a-f]{8}$/i.test(typed) ? typed : undefined;
  const result = await listAdminOrders({ status, shopId, code, page, limit: PAGE_SIZE });
  const name = await shopNames([...(result.ok ? result.data.items.map((order) => order.shopId) : []), shopId && shopId !== "platform" ? shopId : null]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-lg font-semibold text-zinc-900">
          Đơn hàng{shopId && ` · ${name(shopId === "platform" ? null : shopId)}`}
        </h1>
        {shopId && (
          <Link href="/admin/orders" className="text-sm text-brand hover:underline">
            Xem đơn của mọi shop
          </Link>
        )}
      </div>
      <form action="/admin/orders" className="flex flex-wrap gap-2 rounded border border-zinc-200 bg-white p-3">
        {shopId && <input type="hidden" name="shopId" value={shopId} />}
        <input name="code" defaultValue={typed} placeholder="Mã đơn, ví dụ #1A2B3C4D" aria-label="Tìm theo mã đơn" className={`${fieldClass} min-w-48 flex-1`} />
        <button type="submit" className={buttonClass("outline", "min-h-10")}>
          Tìm
        </button>
      </form>
      {typed && !code && (
        <p role="alert" className="text-sm text-red-800">
          Mã đơn gồm 8 ký tự, chỉ có số và chữ từ A đến F.
        </p>
      )}
      <ManagedOrderList
        scope={{ kind: "admin" }}
        result={result}
        status={status}
        page={page}
        query={{ ...(shopId && { shopId }), ...(code && { code }) }}
        shopName={name}
      />
    </div>
  );
}

export async function AdminOrderDetail({ orderId }: { orderId: string }) {
  const order = await getAdminOrder(orderId);
  if (!order) notFound();
  const name = await shopNames([order.shopId]);
  return <ManagedOrderDetail scope={{ kind: "admin" }} order={order} shopName={name(order.shopId)} />;
}
