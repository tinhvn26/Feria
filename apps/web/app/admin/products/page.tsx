import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductTable } from "@/features/admin/components/products";
import { ManagerSkeleton } from "@/features/admin/components/taxonomy-managers";

export const metadata: Metadata = { title: "Sản phẩm toàn sàn" };

export default function AdminProductsPage({ searchParams }: PageProps<"/admin/products">) {
  return (
    <Suspense fallback={<ManagerSkeleton />}>
      <ProductTable searchParams={searchParams} />
    </Suspense>
  );
}
