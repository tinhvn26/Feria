"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { formatVnd } from "@/shared/lib/money";
import { axisMax, compactNumber, shortDay } from "../overview";

export function DailyChart({ title, unit, points }: { title: string; unit: "vnd" | "order"; points: { date: string; value: number }[] }) {
  const [active, setActive] = useState<number | null>(null);
  const top = axisMax(Math.max(...points.map((point) => point.value)));
  const last = points.length - 1;
  const show = (value: number) => (unit === "vnd" ? formatVnd(value) : `${value.toLocaleString("vi-VN")} đơn`);
  const labels = points.length <= 7 ? points : [points[0], points[Math.floor(last / 2)], points[last]];

  const follow = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - box.left) / box.width) * points.length);
    setActive(Math.min(last, Math.max(0, index)));
  };
  const move = (event: KeyboardEvent) => {
    const from = active ?? last;
    const next = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive(Math.min(last, Math.max(0, next)));
  };

  return (
    <figure className="rounded border border-zinc-200 bg-white p-4">
      <figcaption className="mb-4 text-sm font-medium text-zinc-900">{title}</figcaption>
      <div className="flex gap-2">
        <div aria-hidden className="flex h-44 w-10 shrink-0 flex-col justify-between text-right text-xs leading-none text-zinc-500 tabular-nums">
          {[top, top / 2, 0].map((tick) => (
            <span key={tick} className="-my-1.5">
              {compactNumber(tick)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div
            role="group"
            tabIndex={0}
            aria-label={`${title}. Dùng phím mũi tên trái, phải để xem từng ngày.`}
            onPointerMove={follow}
            onPointerDown={follow}
            onPointerLeave={(event) => event.pointerType === "mouse" && setActive(null)}
            onFocus={() => setActive((index) => index ?? last)}
            onBlur={() => setActive(null)}
            onKeyDown={move}
            className="relative flex h-44 touch-pan-y items-end rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand"
          >
            <span aria-hidden className="absolute inset-x-0 top-0 h-px bg-zinc-200" />
            <span aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-zinc-200" />
            <span aria-hidden className="absolute inset-x-0 bottom-0 h-px bg-zinc-300" />
            {points.map((point, index) => (
              <span key={point.date} aria-hidden className={`relative flex h-full flex-1 items-end justify-center px-px ${index === active ? "bg-zinc-100" : ""}`}>
                <span
                  className={`w-full max-w-6 rounded-t ${index === active ? "bg-brand-dark" : "bg-brand"}`}
                  style={{ height: `${(point.value / top) * 100}%`, minHeight: point.value > 0 ? 2 : 0 }}
                />
              </span>
            ))}
            {active !== null && (
              <span
                role="status"
                className="pointer-events-none absolute -top-2 w-36 -translate-x-1/2 -translate-y-full rounded border border-zinc-200 bg-white px-2 py-1.5 text-center text-xs text-zinc-600 shadow-md"
                style={{ left: `clamp(4.5rem, ${((active + 0.5) / points.length) * 100}%, calc(100% - 4.5rem))` }}
              >
                <strong className="block text-sm font-semibold text-zinc-900">{show(points[active].value)}</strong>
                {shortDay(points[active].date)}/{points[active].date.slice(0, 4)}
              </span>
            )}
          </div>
          <div aria-hidden className="mt-2 flex justify-between text-xs text-zinc-500 tabular-nums">
            {labels.map((point) => (
              <span key={point.date} className={points.length <= 7 ? "flex-1 text-center" : ""}>
                {shortDay(point.date)}
              </span>
            ))}
          </div>
        </div>
      </div>
    </figure>
  );
}
