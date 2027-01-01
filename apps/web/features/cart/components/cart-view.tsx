"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ImageOff, ShoppingCart, Store } from "lucide-react";
import type { CartLine } from "@feria/contracts";
import { QuantityStepper } from "@/shared/ui/quantity-stepper";
import { Alert, buttonClass } from "@/shared/ui/ui";
import { chosenLines, groupByShop, type RequoteResult } from "../cart";
import { cartStore, useCart } from "../store";
import { formatVnd } from "@/shared/lib/money";
import { CartFailed } from "./cart-failed";

type Quote = { status: "loading" } | { status: "error" } | ({ status: "done" } & RequoteResult);
type QuoteFor = { ids: string; quote: Quote };

export function CartView() {
  const cart = useCart();
  const ids = cart.lines.map((line) => line.variantId).join(",");
  const [result, setResult] = useState<QuoteFor | null>(null);
  // A result for another set of variants is stale: show "loading" until the new one arrives.
  const quote: Quote = result && result.ids === ids ? result.quote : { status: "loading" };

  // Re-price whenever the set of variants changes; quantity changes do not affect unit prices.
  useEffect(() => {
    if (cart.status !== "ready" || !ids) return;
    let cancelled = false;
    cartStore.refresh().then(
      (fresh) => !cancelled && setResult({ ids, quote: { status: "done", ...fresh } }),
      () => !cancelled && setResult({ ids, quote: { status: "error" } }),
    );
    return () => {
      cancelled = true;
    };
  }, [cart.status, ids]);

  // An old error must not greet the buyer on the next visit.
  useEffect(() => cartStore.dismissError, []);

  if (cart.status === "loading") return <CartSkeleton />;
  if (cart.status === "failed") return <CartFailed error={cart.error} />;
  if (cart.lines.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded border border-zinc-200 bg-white px-4 py-16 text-center">
        <ShoppingCart aria-hidden className="size-12 text-zinc-300" strokeWidth={1.75} />
        <p className="font-medium text-zinc-800">Giỏ hàng trống</p>
        <Link href="/" className={buttonClass("primary", "mt-2")}>
          Tiếp tục mua sắm
        </Link>
      </div>
    );
  }

  const unavailable = quote.status === "done" ? quote.unavailable : [];
  const orderable = chosenLines(cart.lines, [], unavailable);
  const chosen = chosenLines(cart.lines, cart.skipped, unavailable);
  const allChosen = orderable.length > 0 && chosen.length === orderable.length;
  const total = chosen.reduce((sum, line) => sum + line.unitPriceAmount * line.quantity, 0);
  const count = chosen.reduce((sum, line) => sum + line.quantity, 0);
  const nameOf = (variantId: string) => {
    const line = cart.lines.find((item) => item.variantId === variantId);
    return line ? `${line.productName} (${line.variantName})` : "Sản phẩm";
  };

  return (
    <div className="space-y-3">
      {cart.error && <Alert tone="error">{cart.error}</Alert>}
      {quote.status === "error" && <Alert tone="error">Không kiểm tra được giá mới nhất. Tải lại trang để thử lại.</Alert>}
      {quote.status === "done" && (quote.changed.length > 0 || unavailable.length > 0) && (
        <Alert tone="info">
          <ul className="space-y-1">
            {quote.changed.map((change) => (
              <li key={change.variantId}>
                Giá {nameOf(change.variantId)} đã thay đổi từ {formatVnd(change.from)} thành {formatVnd(change.to)}.
              </li>
            ))}
            {unavailable.map((variantId) => (
              <li key={variantId}>{nameOf(variantId)} đã ngừng bán và không được tính vào đơn.</li>
            ))}
          </ul>
        </Alert>
      )}

      {groupByShop(cart.lines).map((group) => (
        <section key={group.shopId ?? "platform"} aria-label={group.shopName ?? "Feria"} className="rounded border border-zinc-200 bg-white">
          <h2 className="flex items-center gap-2 border-b border-zinc-200 px-4 py-3 text-sm font-semibold text-zinc-900">
            <Store aria-hidden className="size-4 text-zinc-500" strokeWidth={1.75} />
            {group.shopId ? (
              <Link href={`/shops/${group.shopId}`} className="hover:text-brand">
                {group.shopName ?? "Shop"}
              </Link>
            ) : (
              "Feria"
            )}
          </h2>
          <ul className="divide-y divide-zinc-100">
            {group.lines.map((line) => (
              <CartRow
                key={line.variantId}
                line={line}
                unavailable={unavailable.includes(line.variantId)}
                chosen={chosen.includes(line)}
                onChoose={(choose) => cartStore.skip(choose ? cart.skipped.filter((id) => id !== line.variantId) : [...cart.skipped, line.variantId])}
                onQuantity={(quantity) => cartStore.setQuantity(line.variantId, quantity)}
                onRemove={() => cartStore.remove(line.variantId)}
              />
            ))}
          </ul>
        </section>
      ))}

      <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-x-3 gap-y-2 rounded border border-zinc-200 bg-white px-4 py-3 sm:gap-x-6">
        <label className="mr-auto flex min-h-11 items-center gap-3 text-sm text-zinc-700">
          <input
            type="checkbox"
            checked={allChosen}
            disabled={orderable.length === 0}
            ref={(box) => {
              if (box) box.indeterminate = chosen.length > 0 && !allChosen;
            }}
            onChange={() => cartStore.skip(allChosen ? orderable.map((line) => line.variantId) : [])}
            className="size-4 accent-brand"
          />
          Chọn tất cả
        </label>
        <p className="text-sm text-zinc-700">
          Tổng<span className="tabular-nums max-sm:hidden"> ({count} sản phẩm)</span>:{" "}
          <span className="text-xl font-semibold text-brand tabular-nums">{quote.status === "loading" ? "…" : formatVnd(total)}</span>
          <span className="block text-right text-xs text-zinc-500">Chưa gồm phí vận chuyển</span>
        </p>
        {quote.status === "done" && chosen.length > 0 ? (
          <Link href="/checkout" className={buttonClass("primary", "min-w-40 max-sm:w-full")}>
            Thanh toán<span className="ml-1 tabular-nums sm:hidden">({count})</span>
          </Link>
        ) : (
          <button type="button" disabled className={buttonClass("primary", "min-w-40 max-sm:w-full")}>
            {quote.status === "loading" ? "Đang kiểm tra giá…" : "Thanh toán"}
          </button>
        )}
      </div>
    </div>
  );
}

function CartRow({
  line,
  unavailable,
  chosen,
  onChoose,
  onQuantity,
  onRemove,
}: {
  line: CartLine;
  unavailable: boolean;
  chosen: boolean;
  onChoose: (choose: boolean) => void;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
}) {
  return (
    // Phone: image beside the name, controls on a second row. sm and up: one row, the controls joining the grid.
    <li
      className={`grid grid-cols-[1rem_4rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-4 py-3 sm:grid-cols-[1rem_4rem_minmax(0,1fr)_7rem_auto_8rem_auto] sm:gap-x-4 ${unavailable ? "bg-zinc-50" : ""}`}
    >
      {/* The label is wider than the box, so a thumb hits it easily. */}
      <label className="-mx-3 -my-2 flex min-h-11 items-center justify-center self-stretch">
        <input
          type="checkbox"
          checked={chosen}
          disabled={unavailable}
          onChange={(event) => onChoose(event.target.checked)}
          aria-label={`Chọn ${line.productName} (${line.variantName})`}
          className="size-4 accent-brand"
        />
      </label>
      <Link href={`/products/${line.productSlug}`} className="relative size-16 shrink-0 self-start overflow-hidden rounded border border-zinc-200 bg-zinc-50 sm:self-center">
        {line.imageUrl ? (
          <Image src={line.imageUrl} alt="" fill sizes="64px" className={`object-cover ${unavailable ? "opacity-50" : ""}`} />
        ) : (
          <ImageOff aria-hidden className="absolute inset-0 m-auto size-5 text-zinc-300" strokeWidth={1.75} />
        )}
      </Link>
      <div className="min-w-0 flex-1 basis-40">
        <Link href={`/products/${line.productSlug}`} className={`line-clamp-2 text-sm hover:text-brand ${unavailable ? "text-zinc-500" : "text-zinc-900"}`}>
          {line.productName}
        </Link>
        <p className="text-sm text-zinc-500">
          {line.variantName}
          <span className="tabular-nums sm:hidden"> · {formatVnd(line.unitPriceAmount)}</span>
        </p>
        {unavailable && <p className="text-sm font-medium text-red-700">Ngừng bán</p>}
      </div>
      <div className="col-span-3 flex items-center justify-between gap-3 sm:contents">
        <p className="hidden text-right text-sm text-zinc-700 tabular-nums sm:block">{formatVnd(line.unitPriceAmount)}</p>
        <QuantityStepper value={line.quantity} onChange={onQuantity} label={`Số lượng ${line.productName}`} disabled={unavailable} />
        <p className="ml-auto text-right text-sm font-semibold text-brand tabular-nums sm:ml-0">{unavailable ? "—" : formatVnd(line.unitPriceAmount * line.quantity)}</p>
        <button type="button" onClick={onRemove} className="min-h-9 rounded px-2 text-sm text-zinc-600 hover:bg-zinc-100 hover:text-red-700">
          Xoá
        </button>
      </div>
    </li>
  );
}

function CartSkeleton() {
  return (
    <div aria-busy="true" className="space-y-3">
      {[0, 1].map((index) => (
        <div key={index} className="rounded border border-zinc-200 bg-white p-4">
          <div className="mb-4 h-4 w-32 rounded bg-zinc-100" />
          <div className="flex items-center gap-4">
            <div className="size-16 rounded bg-zinc-100" />
            <div className="h-4 flex-1 rounded bg-zinc-100" />
          </div>
        </div>
      ))}
    </div>
  );
}
