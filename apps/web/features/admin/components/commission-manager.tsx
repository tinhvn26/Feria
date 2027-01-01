import Link from "next/link";
import { COMMISSION_STATUSES } from "@feria/contracts";
import { COMMISSION_STATUS_LABEL, commissionQuery } from "@/features/orders/commission";
import { CommissionBills, CommissionDue } from "@/features/orders/components/commission-bills";
import { Pagination } from "@/shared/ui/pagination";
import { listCommission } from "../api";
import { adminErrorMessage } from "../reviews";
import { CollectCommission } from "./collect-commission";

const PAGE_SIZE = 20;
const EMPTY = { DUE: "Không có shop nào đang nợ hoa hồng.", OPEN: "Tháng này chưa có đơn nào giao xong.", COLLECTED: "Chưa thu tháng nào." };

export async function CommissionManager({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { status = "DUE", page } = commissionQuery(await searchParams);
  const result = await listCommission({ status, page, limit: PAGE_SIZE });
  return (
    <div className="space-y-3">
      <h1 className="text-lg font-semibold text-zinc-900">Hoa hồng</h1>
      {result.ok && <CommissionDue label="Các shop đang nợ" amount={result.data.dueAmount} />}
      <nav aria-label="Lọc theo trạng thái" className="flex overflow-x-auto rounded border border-zinc-200 bg-white">
        {COMMISSION_STATUSES.map((value) => (
          <Link
            key={value}
            href={`/admin/commission?status=${value}`}
            aria-current={value === status ? "page" : undefined}
            className={`shrink-0 grow border-b-2 px-4 py-3 text-center text-sm whitespace-nowrap ${
              value === status ? "border-brand font-medium text-brand" : "border-transparent text-zinc-700 hover:text-brand"
            }`}
          >
            {COMMISSION_STATUS_LABEL[value]}
          </Link>
        ))}
      </nav>
      {!result.ok ? (
        <p role="alert" className="rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {adminErrorMessage(result)}
        </p>
      ) : result.data.items.length === 0 ? (
        <p className="rounded border border-zinc-200 bg-white px-4 py-10 text-center text-sm text-zinc-600">{EMPTY[status]}</p>
      ) : (
        <>
          <CommissionBills
            bills={result.data.items}
            labels={COMMISSION_STATUS_LABEL}
            showShop
            action={(bill) => bill.status === "DUE" && <CollectCommission bill={bill} />}
          />
          <Pagination page={page} pages={result.data.pages} href={(n) => `/admin/commission?status=${status}&page=${n}`} />
        </>
      )}
    </div>
  );
}
