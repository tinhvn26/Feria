import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductDetail } from "@/features/admin/components/products";
import { ManagerSkeleton } from "@/features/admin/components/taxonomy-managers";

export const metadata: Metadata = { title: "Chi tiết sản phẩm" };

async function Product({ params }: PageProps<"/admin/products/[id]">) {
  return <ProductDetail id={(await params).id} />;
}

export default function AdminProductPage(props: PageProps<"/admin/products/[id]">) {
  return (
    <Suspense fallback={<ManagerSkeleton />}>
      <Product {...props} />
    </Suspense>
  );
}
