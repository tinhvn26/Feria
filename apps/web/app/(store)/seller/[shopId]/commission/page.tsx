import type { Metadata } from "next";
import { Suspense } from "react";
import { ShopCommission } from "@/features/seller/components/shop-commission";

export const metadata: Metadata = { title: "Hoa hồng của shop" };

async function Commission({ params, searchParams }: PageProps<"/seller/[shopId]/commission">) {
  return <ShopCommission shopId={(await params).shopId} searchParams={searchParams} />;
}

export default function SellerCommissionPage(props: PageProps<"/seller/[shopId]/commission">) {
  return (
    <Suspense fallback={<div aria-busy="true" className="h-96 rounded border border-zinc-200 bg-white" />}>
      <Commission {...props} />
    </Suspense>
  );
}
