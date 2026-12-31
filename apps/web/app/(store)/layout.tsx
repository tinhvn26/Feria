import { Suspense } from "react";
import { SiteFooter } from "@/app/_components/site-footer";
import { SiteHeader } from "@/app/_components/site-header";

export default function StoreLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        {/* Pages read cookies and search params at request time, so they stream in here. */}
        <Suspense fallback={<p className="mx-auto max-w-6xl px-4 py-10 text-sm text-zinc-500">Đang tải…</p>}>
          {children}
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
