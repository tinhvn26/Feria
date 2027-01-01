import { MAX_STOCK_QUANTITY, type MovementType } from "@feria/contracts";
import { UUID } from "@/shared/lib/uuid";

export const MOVEMENT_LABEL: Record<MovementType, string> = {
  RECEIPT: "Nhập kho",
  ADJUSTMENT: "Điều chỉnh",
  TRANSFER_OUT: "Chuyển đi",
  TRANSFER_IN: "Chuyển đến",
  RESERVE: "Giữ cho đơn",
  RELEASE: "Trả lại",
  EXPIRE: "Hết hạn giữ",
  SHIP: "Giao hàng",
  RETURN: "Khách không nhận",
};

/** Reads ?max=&shop=&page= leniently: anything the API would refuse is dropped. */
export function overviewQuery(raw: Record<string, string | string[] | undefined>) {
  const text = (value: string | string[] | undefined) => (typeof value === "string" ? value.trim() : "");
  const maxText = text(raw.max);
  const max = /^\d+$/.test(maxText) && Number(maxText) <= MAX_STOCK_QUANTITY ? Number(maxText) : undefined;
  const shop = UUID.test(text(raw.shop)) ? text(raw.shop) : undefined;
  const page = Math.min(500, Math.max(1, Number.parseInt(text(raw.page), 10) || 1));
  return { max, shop, page };
}
