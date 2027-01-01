"use client";

import { useActionState, useEffect, useRef } from "react";
import { FormMessage, SubmitButton } from "@/shared/ui/form";
import { buttonClass } from "@/shared/ui/ui";
import { cancelOrder } from "../actions";
import type { FormState } from "@/shared/lib/form-state";

const CANCEL_TEXT = {
  open: "Huỷ đơn",
  title: "Huỷ đơn hàng?",
  hint: "Hàng sẽ được trả về kho. Bạn không thể khôi phục đơn sau khi huỷ.",
  keep: "Giữ đơn",
  submit: "Xác nhận huỷ",
};

/** The buyer's cancel by default; sellers pass their own action, texts, extra hidden fields and a required reason. */
export function CloseOrder({
  orderId,
  version,
  action: close = cancelOrder,
  text = CANCEL_TEXT,
  fields = {},
  reasonRequired = false,
}: {
  orderId: string;
  version: number;
  action?: (state: FormState, form: FormData) => Promise<FormState>;
  text?: typeof CANCEL_TEXT;
  fields?: Record<string, string>;
  reasonRequired?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [state, action] = useActionState<FormState, FormData>(close, {});

  useEffect(() => {
    if (state.success) dialog.current?.close();
  }, [state]);

  return (
    <>
      <button ref={opener} type="button" onClick={() => dialog.current?.showModal()} className={buttonClass("outline")}>
        {text.open}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="close-title"
        onClose={() => opener.current?.focus()}
        className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-md bg-white p-0 shadow-lg backdrop:bg-black/40"
      >
        <form action={action} className="space-y-4 p-5">
          <h2 id="close-title" className="text-lg font-semibold text-zinc-900">
            {text.title}
          </h2>
          <p className="text-sm text-zinc-600">{text.hint}</p>
          <input type="hidden" name="orderId" value={orderId} />
          <input type="hidden" name="version" value={version} />
          {Object.entries(fields).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <div className="space-y-1.5">
            <label htmlFor="close-reason" className="block text-sm font-medium text-zinc-700">
              {reasonRequired ? "Lý do (người mua sẽ thấy)" : "Lý do (không bắt buộc)"}
            </label>
            <textarea
              id="close-reason"
              name="reason"
              rows={3}
              maxLength={200}
              required={reasonRequired}
              defaultValue={state.values?.reason}
              className="block w-full rounded-md border border-zinc-300 px-3 py-2 text-base focus:border-brand focus:ring-2 focus:ring-brand/30 focus:outline-none"
            />
          </div>
          <FormMessage state={state.success ? {} : state} />
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => dialog.current?.close()} className={buttonClass("outline")}>
              {text.keep}
            </button>
            <SubmitButton tone="danger" className="">
              {text.submit}
            </SubmitButton>
          </div>
        </form>
      </dialog>
    </>
  );
}
