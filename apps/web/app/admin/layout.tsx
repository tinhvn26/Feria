import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LogOut, Store } from "lucide-react";
import type { User } from "@feria/contracts";
import { Logo } from "@/app/_components/logo";
import { logout } from "@/features/account/actions";
import { AdminDrawer } from "@/features/admin/components/admin-drawer";
import { AdminNav } from "@/features/admin/components/admin-nav";
import { PendingReviews } from "@/features/admin/components/pending-reviews";
import { requireMe } from "@/shared/session/session";
import { Avatar } from "@/shared/ui/ui";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<p className="px-4 py-10 text-center text-sm text-zinc-500">Đang tải…</p>}>
      <AdminFrame>{children}</AdminFrame>
    </Suspense>
  );
}

async function AdminFrame({ children }: { children: ReactNode }) {
  const me = await requireMe("/admin");
  // Only administrators learn that this area exists; the API checks the role again on every call.
  if (me.role !== "ADMIN") notFound();

  return (
    <div className="flex flex-1 flex-col lg:flex-row">
      <header className="sticky top-0 z-10 flex items-center gap-2 border-b border-zinc-200 bg-white px-2 py-2 lg:hidden">
        <AdminDrawer>
          <AdminMenu me={me} />
        </AdminDrawer>
        <Brand />
      </header>
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col overflow-y-auto border-r border-zinc-200 bg-white p-3 lg:flex">
        <div className="px-3 pt-2 pb-5">
          <Brand />
        </div>
        <AdminMenu me={me} />
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 lg:px-8">
        <div className="mx-auto max-w-6xl space-y-4">{children}</div>
      </main>
    </div>
  );
}

function Brand() {
  return (
    <Link href="/admin" className="flex items-center gap-2 text-brand">
      <Logo className="h-6 w-auto" />
      <span className="border-l border-zinc-300 pl-2 text-sm font-semibold text-zinc-700">Quản trị</span>
    </Link>
  );
}

function AdminMenu({ me }: { me: User }) {
  const link = "flex min-h-10 w-full items-center gap-3 rounded-md px-3 text-sm font-medium text-zinc-700 hover:bg-zinc-100";
  return (
    <div className="flex flex-1 flex-col justify-between gap-6">
      <AdminNav
        pendingReviews={
          <Suspense fallback={null}>
            <PendingReviews />
          </Suspense>
        }
      />
      <div className="space-y-0.5 border-t border-zinc-200 pt-3">
        <Link href="/account" className="mb-1 flex items-center gap-3 rounded-md px-3 py-2 hover:bg-zinc-100">
          <Avatar name={me.fullName} size="sm" />
          <span className="min-w-0 text-sm">
            <span className="block truncate font-medium text-zinc-900">{me.fullName}</span>
            <span className="block truncate text-xs text-zinc-500">{me.email}</span>
          </span>
        </Link>
        <Link href="/" className={link}>
          <Store aria-hidden className="size-5" strokeWidth={1.75} />
          Về trang mua sắm
        </Link>
        <form action={logout}>
          <button type="submit" className={link}>
            <LogOut aria-hidden className="size-5" strokeWidth={1.75} />
            Đăng xuất
          </button>
        </form>
      </div>
    </div>
  );
}
