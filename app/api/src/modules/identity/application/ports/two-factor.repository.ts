export const TWO_FACTOR_REPOSITORY = Symbol('TWO_FACTOR_REPOSITORY');

export interface TwoFactor {
  sealedSecret: string;
  enabledAt: Date | null;
  recoveryCodesLeft: number;
}

export interface TwoFactorRepository {
  find(userId: string): Promise<TwoFactor | null>;
  savePending(userId: string, sealedSecret: string): Promise<boolean>;
  enable(input: {
    userId: string;
    sessionId: string;
    sealedSecret: string;
    step: number;
    recoveryCodeHashes: string[];
    now: Date;
  }): Promise<boolean>;
  useStep(userId: string, step: number): Promise<boolean>;
  useRecoveryCode(userId: string, codeHash: string): Promise<boolean>;
  remove(userId: string): Promise<boolean>;
}
