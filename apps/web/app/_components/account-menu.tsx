"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Opens on click; closes when the mouse leaves, on a click outside, on Escape or once a link is chosen. */
export function AccountMenu({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);

  const close = () => {
    if (menu.current) menu.current.open = false;
  };

  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !menu.current?.open) return;
      close();
      menu.current.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  return (
    <details
      ref={menu}
      onPointerLeave={(event) => event.pointerType === "mouse" && close()}
      onClick={(event) => (event.target as Element).closest("a") && close()}
      className="relative"
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-full py-1 pr-2 pl-1 hover:bg-white/15 [&::-webkit-details-marker]:hidden">{summary}</summary>
      {/* Padding, not margin: the gap must belong to the menu, or crossing it would close the menu. */}
      <div className="absolute right-0 z-20 pt-2">
        <div className="w-56 overflow-hidden rounded-md bg-white text-sm text-zinc-800 shadow-lg ring-1 ring-black/5">{children}</div>
      </div>
    </details>
  );
}
