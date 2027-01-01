import { COMMISSION_STATUSES, type CommissionStatus } from "@feria/contracts";

export const COMMISSION_STATUS_LABEL: Record<CommissionStatus, string> = { DUE: "Chưa thu", OPEN: "Đang tính", COLLECTED: "Đã thu" };

/** Reads ?status=&page= leniently: anything the API would refuse is dropped. */
export function commissionQuery(raw: Record<string, string | string[] | undefined>) {
  const status = COMMISSION_STATUSES.find((value) => value === raw.status);
  const page = Math.min(500, Math.max(1, Number.parseInt(typeof raw.page === "string" ? raw.page : "1", 10) || 1));
  return { status, page };
}

/** "2027-01" → "01/2027". */
export const monthText = (month: string) => `${month.slice(5)}/${month.slice(0, 4)}`;
