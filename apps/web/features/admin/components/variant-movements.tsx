import Link from "next/link";
import { formatDateTime } from "@/features/orders/components/order-parts";
import { listWarehouses } from "@/features/seller/api";
import { Pagination } from "@/shared/ui/pagination";
import { variantMovements } from "../api";
import { MOVEMENT_LABEL } from "../inventory";
import { adminErrorMessage } from "../reviews";

const PAGE_SIZE = 50;

const signed = (value: number) => (value > 0 ? `+${value}` : value === 0 ? "0" : `−${-value}`);

export async function VariantMovements({ shopId, variantId, page }: { shopId: string; variantId: string; page: number }) {
  const [movements, warehouses] = await Promise.all([variantMovements(shopId, variantId, page, PAGE_SIZE), listWarehouses(shopId)]);
  const warehouseName = new Map(warehouses.ok ? warehouses.data.map((warehouse) => [warehouse.id, warehouse.name]) : []);

  return (
    <div className="space-y-3">
      <Link href="/admin/inventory" className="text-sm text-brand hover:underline">
        ← Tồn kho
      </Link>
      <h1 className="text-lg font-semibold text-zinc-900">Lịch sử nhập xuất</h1>

      {!movements.ok ? (
        <p role="alert" className="rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {movements.status === 409 ? "Shop đang bị khoá nên không xem được lịch sử nhập xuất." : adminErrorMessage(movements)}
        </p>
      ) : movements.data.items.length === 0 ? (
        <p className="rounded border border-zinc-200 bg-white px-4 py-10 text-center text-sm text-zinc-600">Phân loại này chưa từng nhập kho.</p>
      ) : (
        <>
          <ul className="divide-y divide-zinc-100 rounded border border-zinc-200 bg-white">
            {movements.data.items.map((movement) => (
              <li key={movement.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-3 py-2.5 text-sm">
                <span className="w-32 shrink-0 text-zinc-500 tabular-nums">{formatDateTime(movement.createdAt)}</span>
                <span className="w-28 shrink-0 font-medium text-zinc-900">{MOVEMENT_LABEL[movement.type] ?? movement.type}</span>
                <span className="w-40 shrink-0 text-zinc-700 tabular-nums">
                  Tồn {signed(movement.onHandDelta)} · Giữ {signed(movement.reservedDelta)}
                </span>
                <span className="min-w-0 flex-1 text-zinc-600">
                  {warehouseName.get(movement.warehouseId) ?? "Kho"}
                  {movement.reason && ` · ${movement.reason}`}
                </span>
              </li>
            ))}
          </ul>
          <Pagination
            page={page}
            pages={movements.data.pages}
            href={(n) => `/admin/inventory/${variantId}?shop=${shopId}${n > 1 ? `&page=${n}` : ""}`}
          />
        </>
      )}
    </div>
  );
}
