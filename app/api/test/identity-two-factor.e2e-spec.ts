import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { totpCode } from '../src/modules/identity/domain/policies/totp.policy.js';
import { resetTwoFactor } from '../src/modules/identity/presentation/cli/reset-two-factor.js';
import { CartModule } from '../src/modules/cart/cart.module.js';
import { CatalogModule } from '../src/modules/catalog/catalog.module.js';
import { InventoryHttpModule } from '../src/modules/inventory/inventory.http.module.js';
import { OrdersModule } from '../src/modules/orders/orders.module.js';
import {
  createIdentityTestApp,
  TEST_PASSWORD,
  type IdentityTestApp,
} from './support/identity-app.js';

const email = 'admin@example.com';
// Every other route must refuse an administrator who has not set up two-factor sign-in.
const PUBLIC_ROUTES = [
  'get /catalog/brands',
  'get /catalog/browse',
  'get /catalog/categories',
  'get /catalog/categories/tree',
  'get /catalog/products',
  'get /catalog/products/:slug',
  'post /catalog/quote',
  'get /inventory/availability',
  'get /media/assets/:id/original',
  'get /media/assets/:id/thumbnail',
  'get /reviews',
  'get /shops/:id',
];

function fromBase32(text: string): Buffer {
  const bits = text.split('').map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('');
  return Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)));
}

describe('Two-factor sign-in for administrators over HTTP', () => {
  let test: IdentityTestApp;

  beforeAll(async () => {
    // The modules of AppModule, which itself would load the real .env.
    test = await createIdentityTestApp(
      [CatalogModule, InventoryHttpModule, CartModule, OrdersModule],
      { adminTwoFactor: '' },
    );
  });
  afterAll(async () => {
    await test?.close();
  });
  beforeEach(async () => {
    await test.reset();
    await test.register(email);
    await test.prisma.user.update({ where: { emailNormalized: email }, data: { role: 'ADMIN' } });
  });

  const as = (token: string) => ({ Authorization: `Bearer ${token}` });
  const signIn = (code?: string, password = TEST_PASSWORD) =>
    test.http().post('/auth/login').send({ email, password, ...(code !== undefined && { code }) });
  const post = (token: string, path: string, body: object) =>
    test.http().post(`/auth/two-factor${path}`).set(as(token)).send(body);
  /** A code for now, as if the last one was used long ago. */
  async function freshCode(secret: string) {
    await test.prisma.twoFactor.updateMany({ data: { lastUsedStep: 0 } });
    return totpCode(fromBase32(secret), Math.floor(Date.now() / 30_000));
  }
  async function turnOn() {
    const { accessToken } = await test.login(email);
    const { body } = await post(accessToken, '/setup', { currentPassword: TEST_PASSWORD }).expect(200);
    const enabled = await post(accessToken, '/enable', { code: await freshCode(body.secret) }).expect(200);
    return { accessToken, secret: body.secret as string, recoveryCodes: enabled.body.recoveryCodes as string[] };
  }

  it('lets an admin without it reach only their own account', async () => {
    const { accessToken } = await test.login(email);
    const { stack } = test.app.getHttpAdapter().getInstance().router as {
      stack: { route?: { path: string; methods: Record<string, boolean> } }[];
    };
    const routes = stack.flatMap(({ route }) =>
      route ? Object.keys(route.methods).map((method) => ({ method, path: route.path })) : [],
    );
    const open: string[] = [];
    let refused = 0;
    for (const { method, path } of routes) {
      if (/^\/(auth|user)\//.test(path)) continue;
      const url = path.replace(/[:*]\w+/g, '6f1c1e0a-6a1f-4c3e-9a52-0d8f6a1b2c3d');
      const { status, body } = await test.http()[method as 'get'](url).set(as(accessToken));
      if (status === 403 && body.code === 'TWO_FACTOR_SETUP_REQUIRED') refused += 1;
      else open.push(`${method} ${path}`);
    }
    expect(refused).toBeGreaterThan(50);
    expect(open.toSorted()).toEqual(PUBLIC_ROUTES.toSorted());
    for (const path of ['/user/me', '/auth/sessions'])
      await test.http().get(path).set(as(accessToken)).expect(200);
    const status = await test.http().get('/auth/two-factor').set(as(accessToken)).expect(200);
    expect(status.body).toEqual({ enabled: false, setupRequired: true, recoveryCodesLeft: 0 });
    expect(status.headers['cache-control']).toBe('no-store');
  });

  it('opens the admin area once a first code proves the app works, and signs out other devices', async () => {
    const other = await test.login(email);
    const { accessToken, recoveryCodes } = await turnOn();
    expect(recoveryCodes).toHaveLength(10);
    await test.http().get('/admin/users').set(as(accessToken)).expect(200);
    await test.http().get('/user/me').set(as(other.accessToken)).expect(401);
    const status = await test.http().get('/auth/two-factor').set(as(accessToken)).expect(200);
    expect(status.body).toEqual({ enabled: true, setupRequired: false, recoveryCodesLeft: 10 });
  });

  it('stores neither the secret nor the recovery codes in the clear', async () => {
    const { secret, recoveryCodes } = await turnOn();
    const row = JSON.stringify(await test.prisma.twoFactor.findFirstOrThrow());
    for (const text of [secret, fromBase32(secret).toString('hex'), fromBase32(secret).toString('base64url'), recoveryCodes[0], recoveryCodes[0].replaceAll('-', '')])
      expect(row).not.toContain(text);
  });

  it('asks for a code at sign-in, only after the right password, and takes each code once', async () => {
    const { secret } = await turnOn();
    const missing = await signIn().expect(401);
    expect(missing.body.code).toBe('TWO_FACTOR_REQUIRED');
    const wrongPassword = await signIn(undefined, 'not-the-password').expect(401);
    expect(wrongPassword.body.code).toBe('INVALID_CREDENTIALS');

    const code = await freshCode(secret);
    const { body } = await signIn(code).expect(200);
    await test.http().get('/admin/users').set(as(body.accessToken)).expect(200);
    expect((await signIn(code).expect(401)).body.code).toBe('INVALID_TWO_FACTOR_CODE');
  });

  it('takes a recovery code once', async () => {
    const { recoveryCodes } = await turnOn();
    const { body } = await signIn(recoveryCodes[3].toLowerCase()).expect(200);
    expect((await signIn(recoveryCodes[3]).expect(401)).body.code).toBe('INVALID_TWO_FACTOR_CODE');
    const status = await test.http().get('/auth/two-factor').set(as(body.accessToken)).expect(200);
    expect(status.body.recoveryCodesLeft).toBe(9);
  });

  it('blocks guessing for the account from any address, but not a recovery code', async () => {
    const { secret, recoveryCodes } = await turnOn();
    const good = await freshCode(secret);
    const wrong = good === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i += 1) {
      await test.prisma.rateLimitBucket.deleteMany({ where: { key: { not: { startsWith: 'login:' } } } });
      await signIn(wrong).expect(401);
    }
    await test.prisma.rateLimitBucket.deleteMany({ where: { key: { not: { startsWith: 'login:' } } } });
    const blocked = await signIn(good).expect(429);
    expect(blocked.body.code).toBe('TOO_MANY_TWO_FACTOR_ATTEMPTS');
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(3000);
    await signIn(recoveryCodes[0]).expect(200);
  });

  it('needs the password to set up, and refuses customers', async () => {
    const { accessToken } = await test.login(email);
    expect((await post(accessToken, '/setup', { currentPassword: 'wrong-password' }).expect(401)).body.code).toBe('INCORRECT_PASSWORD');
    expect((await post(accessToken, '/enable', { code: '123456' }).expect(409)).body.code).toBe('TWO_FACTOR_NOT_SET_UP');
    await test.register('customer@example.com');
    const customer = await test.login('customer@example.com');
    expect((await post(customer.accessToken, '/setup', { currentPassword: TEST_PASSWORD }).expect(403)).body.code).toBe('TWO_FACTOR_NOT_AVAILABLE');
    await test.http().get('/orders').set(as(customer.accessToken)).expect(200);
    await test.http().get('/auth/two-factor').expect(401);
  });

  it('refuses a second setup, and turning it off without a code', async () => {
    const { accessToken, secret } = await turnOn();
    expect((await post(accessToken, '/setup', { currentPassword: TEST_PASSWORD }).expect(409)).body.code).toBe('TWO_FACTOR_ALREADY_ENABLED');
    await post(accessToken, '/disable', { currentPassword: TEST_PASSWORD }).expect(400);
    await post(accessToken, '/disable', { currentPassword: 'wrong-password', code: await freshCode(secret) }).expect(401);
    await test.http().get('/admin/users').set(as(accessToken)).expect(200);
    await post(accessToken, '/disable', { currentPassword: TEST_PASSWORD, code: await freshCode(secret) }).expect(204);
    await test.http().get('/admin/users').set(as(accessToken)).expect(403);
    await signIn().expect(200);
  });

  it('is removed from the server when phone and recovery codes are both lost', async () => {
    const { accessToken } = await turnOn();
    await expect(resetTwoFactor(test.prisma, 'nobody@example.com')).rejects.toThrow('tài khoản');
    expect(await resetTwoFactor(test.prisma, ` ${email.toUpperCase()} `)).toBe(true);
    expect(await resetTwoFactor(test.prisma, email)).toBe(false);
    await test.http().get('/admin/users').set(as(accessToken)).expect(403);
    await signIn().expect(200);
  });
});
