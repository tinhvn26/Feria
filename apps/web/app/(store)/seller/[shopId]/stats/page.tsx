import type { Metadata } from "next";
import { Suspense } from "react";
import { ShopStats } from "@/features/seller/components/shop-stats";

export const metadata: Metadata = { title: "Thống kê của shop" };

async function Stats({ params, searchParams }: PageProps<"/seller/[shopId]/stats">) {
  return <ShopStats shopId={(await params).shopId} searchParams={searchParams} />;
}

export default function SellerStatsPage(props: PageProps<"/seller/[shopId]/stats">) {
  return (
    <Suspense fallback={<div aria-busy="true" className="h-96 rounded border border-zinc-200 bg-white" />}>
      <Stats {...props} />
    </Suspense>
  );
}
