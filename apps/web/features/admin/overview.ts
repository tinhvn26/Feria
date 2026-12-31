export const RANGES = [7, 30, 90] as const;

export function rangeDays(raw: string | string[] | undefined): number {
  return RANGES.find((days) => String(days) === raw) ?? 30;
}

/** A round top for a chart axis whose half is a whole number too. */
export function axisMax(max: number): number {
  if (max <= 2) return 2;
  const unit = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 6, 8, 10].map((step) => step * unit).find((top) => top >= max) ?? max;
}

export function compactNumber(value: number): string {
  const [size, suffix] = value >= 1e9 ? [1e9, "tỷ"] : value >= 1e6 ? [1e6, "tr"] : value >= 1e3 ? [1e3, "k"] : [1, ""];
  return `${String(value / size).replace(".", ",")}${suffix}`;
}

/** "2026-12-31" → "31/12". */
export const shortDay = (date: string) => `${date.slice(8)}/${date.slice(5, 7)}`;
