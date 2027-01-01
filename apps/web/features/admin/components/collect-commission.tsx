"use client";

import { useActionState } from "react";
import type { CommissionBill } from "@feria/contracts";
import { monthText } from "@/features/orders/commission";
import { formatVnd } from "@/shared/lib/money";
import { FormMessage } from "@/shared/ui/form";
import { collectCommission } from "../actions";
import { Pending } from "./people-forms";

export function CollectCommission({ bill }: { bill: CommissionBill }) {
  const [state, action] = useActionState(collectCommission, {});
  return (
    <form action={action} className="space-y-2">
      <FormMessage state={state} />
      <input type="hidden" name="shopId" value={bill.shopId} />
      <input type="hidden" name="month" value={bill.month} />
      <Pending question={`Đã nhận đủ ${formatVnd(bill.commissionAmount)} hoa hồng tháng ${monthText(bill.month)} của “${bill.shopName}”? Đánh dấu rồi thì không bỏ được.`}>
        Đánh dấu đã thu
      </Pending>
    </form>
  );
}
