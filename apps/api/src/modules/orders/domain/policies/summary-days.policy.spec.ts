import { describe, expect, it } from 'vitest';
import { OrderValidationError } from '../errors/order.errors.js';
import { summaryDays } from './summary-days.policy.js';

describe('summaryDays', () => {
  it('ends today by the Vietnamese calendar, not by UTC', () => {
    expect(summaryDays(3, new Date('2026-11-30T17:30:00.000Z'))).toEqual({
      since: new Date('2026-11-28T17:00:00.000Z'),
      dates: ['2026-11-29', '2026-11-30', '2026-12-01'],
    });
    expect(
      summaryDays(1, new Date('2026-11-30T16:59:59.999Z')).dates,
    ).toEqual(['2026-11-30']);
  });

  it('covers 30 days unless told otherwise', () => {
    const now = new Date('2026-12-31T05:00:00.000Z');
    expect(summaryDays(undefined, now).dates).toHaveLength(30);
    expect(summaryDays(90, now).dates).toHaveLength(90);
  });

  it.each([0, 91, 1.5, '7', NaN])('refuses %s days', (days) => {
    expect(() => summaryDays(days, new Date())).toThrow(OrderValidationError);
  });
});
