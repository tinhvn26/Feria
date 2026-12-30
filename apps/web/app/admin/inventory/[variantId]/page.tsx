import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { InventoryOverviewSkeleton } from "@/features/admin/components/inventory-overview";
import { VariantMovements } from "@/features/admin/components/variant-movements";
import { UUID } from "@/features/admin/inventory";

export const metadata: Metadata = { title: "Lịch sử nhập xuất" };

async function Movements({ params, searchParams }: PageProps<"/admin/inventory/[variantId]">) {
  const [{ variantId }, query] = await Promise.all([params, searchParams]);
  const shop = typeof query.shop === "string" ? query.shop : "";
  if (!UUID.test(variantId) || !UUID.test(shop)) notFound();
  const page = Math.min(500, Math.max(1, Number.parseInt(typeof query.page === "string" ? query.page : "1", 10) || 1));
  return <VariantMovements shopId={shop} variantId={variantId} page={page} />;
}

export default function AdminVariantMovementsPage(props: PageProps<"/admin/inventory/[variantId]">) {
  return (
    <Suspense fallback={<InventoryOverviewSkeleton />}>
      <Movements {...props} />
    </Suspense>
  );
}
