import {
  changeUserRole,
  changeUserStatus,
  deleteUser,
  type User,
} from '../../domain/entities/user.js';
import { isActiveAdministrator } from '../../domain/policies/user-security.policy.js';
import {
  isUserRole,
  type UserRole,
} from '../../domain/types/user-role.type.js';
import type { UserStatus } from '../../domain/types/user-status.type.js';
import {
  AdminRequiredError,
  InvalidAccountInputError,
  UserNotFoundError,
} from '../../domain/errors/users.errors.js';
import type {
  UserListQuery,
  AdminUserRepository,
} from '../ports/user.repository.js';
import { assertAdministratorRemains } from './administrator-guard.js';
import type { UserProfileRecord } from './user-profile.record.js';
import {
  toUserProfileResult,
  type UserProfileResult,
} from './user-profile.result.js';

export interface UserListResult {
  users: UserProfileResult[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export class AdminUsersService {
  constructor(
    private readonly userRepository: AdminUserRepository,
    private readonly clock: { now(): Date },
  ) {}

  async list(query: UserListQuery): Promise<UserListResult> {
    const q = typeof query.q === 'string' ? query.q.trim() : query.q;
    if (
      !Number.isSafeInteger(query.page) ||
      query.page < 1 ||
      !Number.isSafeInteger(query.limit) ||
      query.limit < 1 ||
      query.limit > 100 ||
      !Number.isSafeInteger((query.page - 1) * query.limit) ||
      (query.page - 1) * query.limit > 2147483647 ||
      (q !== undefined &&
        (typeof q !== 'string' || Array.from(q).length > 100)) ||
      (query.role !== undefined && !isUserRole(query.role)) ||
      (query.status !== undefined &&
        !['ACTIVE', 'LOCKED'].includes(query.status))
    ) {
      throw new InvalidAccountInputError('Tìm kiếm hoặc phân trang người dùng không hợp lệ');
    }
    const result = await this.userRepository.list({
      ...query,
      q,
    });
    return {
      users: result.users.map(toUserProfileResult),
      total: result.total,
      page: query.page,
      limit: query.limit,
      pages: Math.ceil(result.total / query.limit),
    };
  }

  async get(userId: string): Promise<UserProfileResult> {
    const user = await this.userRepository.findProfileById(userId);
    if (!user) throw new UserNotFoundError();
    return toUserProfileResult(user);
  }

  async updateStatus(actorId: string, userId: string, status: UserStatus): Promise<UserProfileResult> {
    if (status !== 'ACTIVE' && status !== 'LOCKED') {
      throw new InvalidAccountInputError('Trạng thái người dùng không được hỗ trợ');
    }
    return toUserProfileResult(
      await this.change(actorId, userId, (user, now) =>
        changeUserStatus(user, status, now),
      ),
    );
  }

  async updateRole(actorId: string, userId: string, role: UserRole): Promise<UserProfileResult> {
    if (!isUserRole(role)) {
      throw new InvalidAccountInputError('Vai trò người dùng không được hỗ trợ');
    }
    return toUserProfileResult(
      await this.change(actorId, userId, (user, now) =>
        changeUserRole(user, role, now),
      ),
    );
  }

  async delete(actorId: string, userId: string): Promise<void> {
    await this.change(actorId, userId, deleteUser);
  }

  private change(actorId: string, userId: string, apply: (user: User, now: Date) => User): Promise<UserProfileRecord> {
    return this.userRepository.transaction({ userId }, async (store) => {
      if (!isActiveAdministrator(await store.findById(actorId)))
        throw new AdminRequiredError();
      const profile = await store.findProfileById(userId);
      if (!profile) throw new UserNotFoundError();
      const now = this.clock.now();
      const next = apply(profile.user, now);
      if (next === profile.user) return profile;
      await assertAdministratorRemains(store, profile.user, next);
      await store.save(next, profile.user.authVersion);
      await store.revokeCredentials(userId, now);
      return { ...profile, user: next };
    });
  }
}
