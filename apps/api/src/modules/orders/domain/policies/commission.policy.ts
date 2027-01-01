import { OrderValidationError } from '../errors/order.errors.js';
import { VIETNAM_OFFSET } from './summary-days.policy.js';

export const COMMISSION_PERCENT = 5;

export function commission(goodsAmount: number): number {
  return Math.floor((goodsAmount * COMMISSION_PERCENT) / 100);
}

/** The calendar month in Vietnam, as YYYY-MM. */
export function commissionMonth(at: Date): string {
  return new Date(at.getTime() + VIETNAM_OFFSET).toISOString().slice(0, 7);
}

export function monthInput(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value))
    throw new OrderValidationError('Tháng phải có dạng YYYY-MM');
  return value;
}
