import { describe, expect, it } from 'vitest';
import {
  InvalidTwoFactorCodeError,
  TwoFactorAlreadyEnabledError,
} from '../errors/two-factor.errors.js';
import {
  enableTwoFactor,
  spendRecoveryCode,
  spendTotpStep,
  startTwoFactorSetup,
  type TwoFactor,
} from './two-factor.js';

const now = new Date('2026-12-26T00:00:00.000Z');
const pending: TwoFactor = Object.freeze({
  userId: 'admin',
  sealedSecret: 'sealed',
  enabledAt: null,
  lastUsedStep: 0,
  recoveryCodeHashes: [],
});
const enabled: TwoFactor = Object.freeze({
  ...pending,
  enabledAt: now,
  lastUsedStep: 100,
  recoveryCodeHashes: ['one', 'two'],
});

describe('startTwoFactorSetup', () => {
  it.each([null, { ...pending, sealedSecret: 'older' }])(
    'starts over from %j',
    (current) => {
      expect(startTwoFactorSetup(current, 'admin', 'sealed')).toEqual(pending);
    },
  );

  it('never replaces a finished setup', () => {
    expect(() => startTwoFactorSetup(enabled, 'admin', 'other')).toThrow(
      TwoFactorAlreadyEnabledError,
    );
  });
});

describe('enableTwoFactor', () => {
  it('burns the first code and keeps the recovery codes', () => {
    expect(
      enableTwoFactor(pending, {
        step: 100,
        recoveryCodeHashes: ['one', 'two'],
        now,
      }),
    ).toEqual(enabled);
  });
});

describe('spending a code', () => {
  it('moves only forward in time', () => {
    expect(spendTotpStep(enabled, 101)).toEqual({
      ...enabled,
      lastUsedStep: 101,
    });
    for (const step of [100, 99]) {
      expect(() => spendTotpStep(enabled, step)).toThrow(
        InvalidTwoFactorCodeError,
      );
    }
  });

  it('takes each recovery code once', () => {
    const left = spendRecoveryCode(enabled, 'one');
    expect(left).toEqual({ ...enabled, recoveryCodeHashes: ['two'] });
    expect(() => spendRecoveryCode(left, 'one')).toThrow(
      InvalidTwoFactorCodeError,
    );
  });
});
