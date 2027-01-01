import { commissionQuery } from "@/features/orders/commission";
import { CommissionBills, CommissionDue } from "@/features/orders/components/commission-bills";
import { orderErrorMessage } from "@/features/orders/orders";
import { Pagination } from "@/shared/ui/pagination";
import { shopCommission } from "../api";

const PAGE_SIZE = 12;
const LABELS = { DUE: "Chưa trả", OPEN: "Đang tính", COLLECTED: "Đã trả" };

export async function ShopCommission({ shopId, searchParams }: { shopId: string; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { page } = commissionQuery(await searchParams);
  const result = await shopCommission(shopId, page, PAGE_SIZE);
  return (
    <div className="space-y-3">
      <h1 className="text-lg font-semibold text-zinc-900">Hoa hồng</h1>
      {!result.ok ? (
        <p role="alert" className="rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {orderErrorMessage(result)}
        </p>
      ) : (
        <>
          <CommissionDue label="Cần trả cho Feria" amount={result.data.dueAmount} />
          {result.data.items.length === 0 ? (
            <p className="rounded border border-zinc-200 bg-white px-4 py-10 text-center text-sm text-zinc-600">Chưa có đơn nào giao xong.</p>
          ) : (
            <CommissionBills bills={result.data.items} labels={LABELS} />
          )}
          <Pagination page={page} pages={result.data.pages} href={(n) => `/seller/${shopId}/commission?page=${n}`} />
        </>
      )}
    </div>
  );
}
