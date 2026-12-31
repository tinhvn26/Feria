import type { Metadata } from "next";
import { Overview } from "@/features/admin/components/overview";

export const metadata: Metadata = { title: "Tổng quan" };

export default function AdminPage({ searchParams }: PageProps<"/admin">) {
  return <Overview searchParams={searchParams} />;
}
