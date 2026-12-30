import Link from "next/link";
import { Pagination } from "@/shared/ui/pagination";
import { buttonClass } from "@/shared/ui/ui";
import { stockOverview } from "../api";
import { overviewQuery } from "../inventory";
import { adminErrorMessage } from "../reviews";

const PAGE_SIZE = 50;
type Params = Promise<Record<string, string | string[] | undefined>>;

function overviewHref(query: { max?: number; shop?: string }, page = 1) {
  const params = new URLSearchParams();
  if (query.max !== undefined) params.set("max", String(query.max));
  if (query.shop) params.set("shop", query.shop);
  if (page > 1) params.set("page", String(page));
  const text = params.toString();
  return text ? `/admin/inventory?${text}` : "/admin/inventory";
}

export async function InventoryOverview({ searchParams }: { searchParams: Params }) {
  const { max, shop, page } = overviewQuery(await searchParams);
  const result = await stockOverview({ max, shop, page, limit: PAGE_SIZE });
  const shopName = result.ok ? result.data.items[0]?.shopName : undefined;

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-lg font-semibold text-zinc-900">Tồn kho</h1>
        <p className="text-sm text-zinc-500">Hàng đang bán của mọi shop, ít hàng nhất lên đầu. Còn bán = tồn − đang giữ cho đơn.</p>
      </div>

      <form action="/admin/inventory" className="flex flex-wrap items-end gap-2 rounded border border-zinc-200 bg-white p-3">
        {shop && <input type="hidden" name="shop" value={shop} />}
        <label className="text-sm text-zinc-700">
          <span className="mb-1 block">Còn bán ≤</span>
          <input
            name="max"
            type="number"
            min={0}
            defaultValue={max ?? ""}
            placeholder="Mọi mức"
            className="min-h-10 w-32 rounded-md border border-zinc-300 bg-white px-3 text-sm tabular-nums focus:border-brand focus:ring-2 focus:ring-brand/30 focus:outline-none"
          />
        </label>
        <button type="submit" className={buttonClass("outline", "min-h-10")}>
          Lọc
        </button>
        {(max !== undefined || shop) && (
          <Link href="/admin/inventory" className="px-2 py-2 text-sm text-brand hover:underline">
            Xoá lọc
          </Link>
        )}
      </form>

      {shop && (
        <p className="text-sm text-zinc-700">
          Đang xem shop <strong className="font-medium text-zinc-900">{shopName ?? "đã chọn"}</strong> ·{" "}
          <Link href={overviewHref({ max })} className="text-brand hover:underline">
            Xem mọi shop
          </Link>
        </p>
      )}

      {!result.ok ? (
        <p role="alert" className="rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {adminErrorMessage(result)}{" "}
          <Link href={overviewHref({ max, shop }, page)} className="font-medium underline">
            Thử lại
          </Link>
        </p>
      ) : result.data.items.length === 0 ? (
        <p className="rounded border border-zinc-200 bg-white px-4 py-10 text-center text-sm text-zinc-600">Không có mặt hàng nào khớp.</p>
      ) : (
        <>
          <p className="text-sm text-zinc-500">{result.data.total} phân loại</p>
          <div className="overflow-x-auto rounded border border-zinc-200 bg-white">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-xs text-zinc-600">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">Sản phẩm</th>
                  <th scope="col" className="px-3 py-2 font-medium">Phân loại</th>
                  <th scope="col" className="px-3 py-2 font-medium">Shop</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Tồn</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Đang giữ</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Còn bán</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {result.data.items.map((row) => (
                  <tr key={row.variantId}>
                    <td className="max-w-56 px-3 py-2.5">
                      <Link href={`/products/${row.productSlug}`} className="line-clamp-2 text-zinc-900 hover:text-brand">
                        {row.productName}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5">
                      <Link href={`/admin/inventory/${row.variantId}?shop=${row.shopId}`} className="block text-zinc-900 hover:text-brand">
                        {row.variantName}
                        <span className="block text-xs text-zinc-500">{row.sku} · Lịch sử</span>
                      </Link>
                    </td>
                    <td className="px-3 py-2.5">
                      <Link href={overviewHref({ max, shop: row.shopId })} className="text-zinc-900 hover:text-brand">
                        {row.shopName}
                      </Link>
                      {row.shopStatus !== "ACTIVE" && (
                        <span className="ml-2 rounded bg-red-50 px-1.5 py-0.5 text-xs font-medium text-red-800 ring-1 ring-red-200">Đã khoá</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{row.onHand}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{row.reserved}</td>
                    <td className={`px-3 py-2.5 text-right font-semibold tabular-nums ${row.available > 0 ? "text-zinc-900" : "text-red-700"}`}>{row.available}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pages={result.data.pages} href={(n) => overviewHref({ max, shop }, n)} />
        </>
      )}
    </div>
  );
}

export function InventoryOverviewSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true">
      <div className="h-7 w-32 rounded bg-zinc-200/60" />
      <div className="h-16 rounded border border-zinc-200 bg-white" />
      <div className="h-96 rounded border border-zinc-200 bg-white" />
    </div>
  );
}
