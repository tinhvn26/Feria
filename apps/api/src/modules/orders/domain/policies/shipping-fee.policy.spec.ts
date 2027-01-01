import { describe, expect, it } from 'vitest';
import { shippingFee } from './shipping-fee.policy.js';

describe('shippingFee', () => {
  it('is flat, and free once the goods of the order reach 500.000đ', () => {
    expect([0, 1, 499_999, 500_000, 2_147_483_647].map(shippingFee)).toEqual([
      30_000, 30_000, 30_000, 0, 0,
    ]);
  });
});
