import { SalesSummary } from "@/features/orders/components/sales-summary";
import { rangeDays } from "@/features/orders/summary";
import { shopSummary } from "../api";

export async function ShopStats({ shopId, searchParams }: { shopId: string; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const range = rangeDays((await searchParams).days);
  const base = `/seller/${shopId}`;
  return (
    <div className="space-y-3">
      <h1 className="text-lg font-semibold text-zinc-900">Thống kê</h1>
      <SalesSummary title="Bán hàng của shop" result={await shopSummary(shopId, range)} range={range} path={`${base}/stats`} ordersPath={`${base}/orders`} />
    </div>
  );
}
