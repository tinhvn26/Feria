export const USER_ROLES = ['CUSTOMER', 'EMPLOYER', 'ADMIN'] as const;
export type UserRole = (typeof USER_ROLES)[number];

/** GET /user/me, and each account in GET /admin/users. */
export interface User {
  id: string;
  fullName: string;
  email: string;
  phoneNumber: string | null;
  avatarUrl: string | null;
  status: string;
  role: UserRole;
  emailVerifiedAt: string | null;
  isEmailVerified: boolean;
  createdAt: string;
  updatedAt: string;
}

/** GET /admin/users. */
export interface UserPage {
  users: User[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface AuthSession {
  id: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  current: boolean;
}

export interface TwoFactorStatus {
  enabled: boolean;
  setupRequired: boolean;
  recoveryCodesLeft: number;
}
