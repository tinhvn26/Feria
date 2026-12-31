import {
  InvalidTwoFactorCodeError,
  TwoFactorAlreadyEnabledError,
} from '../errors/two-factor.errors.js';

export interface TwoFactor {
  userId: string;
  sealedSecret: string;
  enabledAt: Date | null;
  lastUsedStep: number;
  recoveryCodeHashes: string[];
}

export function startTwoFactorSetup(current: TwoFactor | null, userId: string, sealedSecret: string): TwoFactor {
  if (current?.enabledAt) throw new TwoFactorAlreadyEnabledError();
  return {
    userId,
    sealedSecret,
    enabledAt: null,
    lastUsedStep: 0,
    recoveryCodeHashes: [],
  };
}

export function enableTwoFactor(
  pending: TwoFactor,
  input: { step: number; recoveryCodeHashes: string[]; now: Date },
): TwoFactor {
  return {
    ...pending,
    enabledAt: input.now,
    lastUsedStep: input.step,
    recoveryCodeHashes: input.recoveryCodeHashes,
  };
}

export function spendTotpStep(twoFactor: TwoFactor, step: number): TwoFactor {
  if (step <= twoFactor.lastUsedStep) throw new InvalidTwoFactorCodeError();
  return { ...twoFactor, lastUsedStep: step };
}

export function spendRecoveryCode(twoFactor: TwoFactor, codeHash: string): TwoFactor {
  if (!twoFactor.recoveryCodeHashes.includes(codeHash)) {
    throw new InvalidTwoFactorCodeError();
  }
  return {
    ...twoFactor,
    recoveryCodeHashes: twoFactor.recoveryCodeHashes.filter((hash) => hash !== codeHash),
  };
}
