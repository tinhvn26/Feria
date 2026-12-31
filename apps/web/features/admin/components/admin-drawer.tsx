"use client";

import { useRef, type ReactNode } from "react";
import { Menu, X } from "lucide-react";

export function AdminDrawer({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} aria-label="Mở menu quản trị" className="rounded p-2 text-zinc-700 hover:bg-zinc-100">
        <Menu aria-hidden className="size-6" strokeWidth={1.75} />
      </button>
      <dialog
        ref={dialog}
        aria-label="Menu quản trị"
        onClick={(event) => {
          if (event.target === event.currentTarget || (event.target as Element).closest("a")) dialog.current?.close();
        }}
        className="m-0 h-dvh max-h-none w-[min(18rem,85vw)] max-w-none bg-white p-0 backdrop:bg-black/40"
      >
        <div className="flex min-h-full flex-col p-3">
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Đóng menu" className="self-end rounded p-2 hover:bg-zinc-100">
            <X aria-hidden className="size-5" strokeWidth={1.75} />
          </button>
          {children}
        </div>
      </dialog>
    </>
  );
}
