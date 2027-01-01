import { OrderValidationError } from '../errors/order.errors.js';

const DAY = 86_400_000;
export const VIETNAM_OFFSET = 7 * 3_600_000;
const MAX_DAYS = 90;

/** The last `days` calendar days in Vietnam, today included, and the instant the first one starts. */
export function summaryDays(days: unknown = 30, now: Date) {
  if (!Number.isInteger(days) || Number(days) < 1 || Number(days) > MAX_DAYS)
    throw new OrderValidationError(`days phải là số nguyên từ 1 đến ${MAX_DAYS}`);
  const today = Math.floor((now.getTime() + VIETNAM_OFFSET) / DAY);
  const first = today - Number(days) + 1;
  return {
    since: new Date(first * DAY - VIETNAM_OFFSET),
    dates: Array.from({ length: Number(days) }, (_, index) =>
      new Date((first + index) * DAY).toISOString().slice(0, 10),
    ),
  };
}
