import { describe, expect, it } from 'vitest';
import {
  assertKeepsAdministrator,
  isActiveAdministrator,
  type UserSecurityState,
} from './user-security.policy.js';
import { LastAdminError } from '../errors/users.errors.js';
import { isUserRole, USER_ROLES } from '../types/user-role.type.js';

const administrator: UserSecurityState = {
  role: 'ADMIN',
  status: 'ACTIVE',
  deletedAt: null,
};

describe('administrator security policy', () => {
  it.each([
    null,
    { ...administrator, role: 'CUSTOMER' },
    { ...administrator, role: 'EMPLOYER' },
    { ...administrator, status: 'LOCKED' },
    { ...administrator, deletedAt: new Date() },
  ])('rejects unavailable or nonadministrator actors: %j', (actor) => {
    expect(isActiveAdministrator(actor)).toBe(false);
  });

  it('accepts an active administrator', () => {
    expect(isActiveAdministrator(administrator)).toBe(true);
  });

  it('accepts exactly the three current roles and rejects the legacy role', () => {
    expect(USER_ROLES).toEqual(['ADMIN', 'EMPLOYER', 'CUSTOMER']);
    for (const role of USER_ROLES) expect(isUserRole(role)).toBe(true);
    for (const role of [
      'USER',
      'Employee',
      'EMPLOYEE',
      'employer',
      '',
      null,
      undefined,
      {},
      1,
    ]) {
      expect(isUserRole(role)).toBe(false);
    }
  });
});

describe('assertKeepsAdministrator', () => {
  const customer: UserSecurityState = { ...administrator, role: 'CUSTOMER' };

  it.each([
    { role: 'CUSTOMER' },
    { role: 'EMPLOYER' },
    { status: 'LOCKED' },
    { deletedAt: new Date() },
  ])('rejects removing the last active administrator: %j', (change) => {
    for (const count of [0, 1])
      expect(() =>
        assertKeepsAdministrator(
          administrator,
          { ...administrator, ...change },
          count,
        ),
      ).toThrow(LastAdminError);
  });

  it('allows it while another administrator remains', () => {
    expect(() =>
      assertKeepsAdministrator(administrator, customer, 2),
    ).not.toThrow();
  });

  it('ignores accounts that are not active administrators', () => {
    expect(() =>
      assertKeepsAdministrator(customer, { ...customer, status: 'LOCKED' }, 1),
    ).not.toThrow();
  });
});
