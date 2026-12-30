import type { Metadata } from "next";
import { Suspense } from "react";
import { InventoryOverview, InventoryOverviewSkeleton } from "@/features/admin/components/inventory-overview";

export const metadata: Metadata = { title: "Tồn kho" };

export default function AdminInventoryPage({ searchParams }: PageProps<"/admin/inventory">) {
  return (
    <Suspense fallback={<InventoryOverviewSkeleton />}>
      <InventoryOverview searchParams={searchParams} />
    </Suspense>
  );
}
