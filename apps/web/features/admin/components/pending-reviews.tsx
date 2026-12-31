import { listReviews } from "../api";

export async function PendingReviews() {
  const result = await listReviews("PENDING", 1, 1);
  if (!result.ok || result.data.total === 0) return null;
  return (
    <span className="rounded-full bg-brand px-2 py-0.5 text-xs font-semibold text-white tabular-nums">
      {result.data.total}
      <span className="sr-only"> chờ duyệt</span>
    </span>
  );
}
