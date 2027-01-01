import type { Metadata } from "next";
import { Suspense } from "react";
import { CommissionManager } from "@/features/admin/components/commission-manager";
import { ManagerSkeleton } from "@/features/admin/components/taxonomy-managers";

export const metadata: Metadata = { title: "Hoa hồng" };

export default function AdminCommissionPage({ searchParams }: PageProps<"/admin/commission">) {
  return (
    <Suspense fallback={<ManagerSkeleton />}>
      <CommissionManager searchParams={searchParams} />
    </Suspense>
  );
}
