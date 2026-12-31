import type { UserRole } from "@feria/contracts";

export const ROLE_LABEL: Record<UserRole, string> = { CUSTOMER: "Khách hàng", EMPLOYER: "Employer", ADMIN: "Quản trị viên" };

export const fieldClass = "min-h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm focus:border-brand focus:ring-2 focus:ring-brand/30 focus:outline-none";

export function pageHref(path: string, query: Record<string, string | undefined>, page: number) {
  const params = new URLSearchParams(Object.entries(query).filter((entry): entry is [string, string] => Boolean(entry[1])));
  if (page > 1) params.set("page", String(page));
  const text = params.toString();
  return text ? `${path}?${text}` : path;
}

/** Reads ?search=&page=&<filter>= leniently: anything invalid is dropped, never sent to the API. Not `q`: the header search box owns that. */
export function listQuery<T extends string>(raw: Record<string, string | string[] | undefined>, filter: string, allowed: readonly T[]) {
  const text = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");
  const q = text(raw.search).trim().slice(0, 100);
  const value = allowed.find((item) => item === raw[filter]);
  const page = Math.min(500, Math.max(1, Number.parseInt(text(raw.page), 10) || 1));
  return { q, value, page };
}
