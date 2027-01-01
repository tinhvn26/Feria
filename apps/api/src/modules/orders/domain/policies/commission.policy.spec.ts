import { describe, expect, it } from 'vitest';
import { OrderValidationError } from '../errors/order.errors.js';
import {
  commission,
  commissionMonth,
  monthInput,
} from './commission.policy.js';

describe('commission', () => {
  it('takes 5% of the goods and drops the fraction of a dong', () => {
    expect(commission(180_000)).toBe(9_000);
    expect(commission(999)).toBe(49);
    expect(commission(19)).toBe(0);
    expect(commission(2_147_483_647)).toBe(107_374_182);
  });

  it('names the month by the Vietnamese calendar, not by UTC', () => {
    expect(commissionMonth(new Date('2026-12-31T16:59:59.999Z'))).toBe(
      '2026-12',
    );
    expect(commissionMonth(new Date('2026-12-31T17:00:00.000Z'))).toBe(
      '2027-01',
    );
  });

  it.each([
    '2026-13',
    '2026-00',
    '2026-1',
    '26-01',
    '2026-01-01',
    7,
    undefined,
  ])('refuses %s as a month', (value) => {
    expect(() => monthInput(value)).toThrow(OrderValidationError);
  });
});
