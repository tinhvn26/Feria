import 'reflect-metadata';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  createTestDatabase,
  type TestDatabase,
} from '../../../../../test/support/database.js';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import { MediaService } from '../../application/media.service.js';
import type { MediaActor } from '../../contracts/media.api.js';
import {
  MediaForbiddenError,
  MediaInUseError,
} from '../../domain/errors/media.errors.js';
import {
  ShopAccessDeniedError,
  ShopUnavailableError,
} from '../../../shops/contracts/shops.api.js';
import { bindMediaUsages } from './media-usage.persistence.js';
import { PrismaMediaRepository } from './prisma-media.repository.js';

describe('PrismaMediaRepository live authorization and usage transactions', () => {
  let database: TestDatabase;
  let prisma: PrismaService;
  let repository: PrismaMediaRepository;
  let service: MediaService;
  const ownerId = '11111111-1111-4111-8111-111111111111';
  const otherId = '22222222-2222-4222-8222-222222222222';
  const shopId = '33333333-3333-4333-8333-333333333333';
  const id = '44444444-4444-4444-8444-444444444444';
  const actor = { userId: ownerId, role: 'CUSTOMER' as const };
  const day = 24 * 60 * 60 * 1000;
  const remove = vi.fn(async (_key: string) => undefined as void);
  let now = new Date();
  let nextId = id;
  const upload = (by: MediaActor = actor, shop: string | null = shopId) =>
    service.upload(shop, by, new Uint8Array([1]));

  beforeAll(async () => {
    database = await createTestDatabase();
    vi.stubEnv('DATABASE_URL', database.url);
    prisma = new PrismaService();
    await prisma.$connect();
    repository = new PrismaMediaRepository(prisma);
    service = new MediaService(
      repository,
      { write: vi.fn(), read: vi.fn(), remove },
      {
        process: async () => ({
          original: new Uint8Array([1]),
          thumbnail: new Uint8Array([1]),
          extension: 'png',
          mimeType: 'image/png',
          width: 2,
          height: 2,
        }),
      },
      // The first check has passed; these tests are about the one inside the transaction.
      { requireManageable: async () => undefined },
      { nextId: () => nextId, now: () => now },
      'https://assets.example.test',
    );
  });
  beforeEach(async () => {
    remove.mockReset();
    now = new Date('2026-12-31T00:00:00.000Z');
    nextId = id;
    await prisma.mediaUsage.deleteMany();
    await prisma.mediaAsset.deleteMany();
    await prisma.shop.deleteMany();
    await prisma.user.deleteMany();
    await prisma.user.createMany({
      data: [
        {
          id: ownerId,
          fullName: 'Owner',
          emailNormalized: 'owner@example.test',
          passwordHash: 'hash',
        },
        {
          id: otherId,
          fullName: 'Other',
          emailNormalized: 'other@example.test',
          passwordHash: 'hash',
        },
      ],
    });
    await prisma.shop.create({
      data: { id: shopId, name: 'Shop', slug: 'shop', ownerId },
    });
  });
  afterAll(async () => {
    await prisma?.$disconnect();
    vi.unstubAllEnvs();
    await database?.drop();
  });

  it('persists a ready asset for a live owner and deletes only after its final usage is removed', async () => {
    await upload();
    await prisma.mediaUsage.create({
      data: { assetId: id, resourceId: 'product', kind: 'CATALOG_PRODUCT' },
    });
    await expect(service.delete(id, actor)).rejects.toBeInstanceOf(
      MediaInUseError,
    );
    expect((await repository.findById(id))?.status).toBe('READY');
    await prisma.mediaUsage.deleteMany({ where: { assetId: id } });
    await service.delete(id, actor);
    expect((await repository.findById(id))?.status).toBe('DELETED');
  });

  const wait = (days: number) => {
    now = new Date(now.getTime() + days * day);
  };
  const bind = (resourceId: string, assetIds: string[]) =>
    prisma.$transaction((tx) =>
      bindMediaUsages(tx, { assetIds, shopId, kind: 'CATALOG_PRODUCT', resourceId }),
    );

  it('removes a photo only after a week without any use', async () => {
    await upload();
    expect(await service.removeUnused()).toEqual({ removed: 0, failures: [] });
    wait(6);
    expect(await service.removeUnused()).toEqual({ removed: 0, failures: [] });
    expect(remove).not.toHaveBeenCalled();
    wait(1);
    expect(await service.removeUnused()).toEqual({ removed: 1, failures: [] });
    expect(remove).toHaveBeenCalledExactlyOnceWith(`${id}.png`);
    expect((await repository.findById(id))?.status).toBe('DELETED');
    expect(await service.removeUnused()).toEqual({ removed: 0, failures: [] });
  });

  it('starts the week again when a photo was used in between', async () => {
    await upload();
    await service.removeUnused();
    wait(5);
    expect(await bind('product', [id])).toBe(true);
    wait(30);
    expect(await service.removeUnused()).toEqual({ removed: 0, failures: [] });
    expect(await bind('product', [])).toBe(true);
    expect(await service.removeUnused()).toEqual({ removed: 0, failures: [] });
    wait(6);
    expect(await service.removeUnused()).toEqual({ removed: 0, failures: [] });
    wait(1);
    expect(await service.removeUnused()).toEqual({ removed: 1, failures: [] });
  });

  it('never removes a photo that an order still shows', async () => {
    await upload();
    await service.removeUnused();
    await prisma.mediaUsage.create({
      data: { assetId: id, resourceId: 'order', kind: 'ORDER' },
    });
    wait(400);
    expect(await service.removeUnused()).toEqual({ removed: 0, failures: [] });
    expect((await repository.findById(id))?.status).toBe('READY');
  });

  it('keeps going when one file cannot be deleted, and tries that one again next time', async () => {
    const second = '55555555-5555-4555-8555-555555555555';
    await upload();
    nextId = second;
    await upload();
    await service.removeUnused();
    wait(7);
    const locked = Object.assign(new Error('locked'), { code: 'EBUSY' });
    remove.mockImplementation(async (key) => {
      if (key === `${id}.png`) throw locked;
    });
    expect(await service.removeUnused()).toEqual({ removed: 1, failures: [locked] });
    expect((await repository.findById(second))?.status).toBe('DELETED');
    remove.mockReset();
    expect(await service.removeUnused()).toEqual({ removed: 1, failures: [] });
    expect(remove).toHaveBeenCalledExactlyOnceWith(`${id}.png`);
    expect(await service.removeUnused()).toEqual({ removed: 0, failures: [] });
  });

  it('leaves a photo alone when a product takes it while the cleanup is running', async () => {
    await upload();
    await service.removeUnused();
    wait(7);
    let cleanup: ReturnType<MediaService['removeUnused']> | undefined;
    await prisma.$transaction(async (tx) => {
      const input = { assetIds: [id], shopId, kind: 'CATALOG_PRODUCT', resourceId: 'product' };
      expect(await bindMediaUsages(tx, input)).toBe(true);
      cleanup = service.removeUnused();
      await new Promise((resolve) => setTimeout(resolve, 300));
    });
    expect(await cleanup).toEqual({ removed: 0, failures: [] });
    expect(remove).not.toHaveBeenCalled();
    expect((await repository.findById(id))?.status).toBe('READY');
  });

  it('deletes the files only after the photo is saved as deleted', async () => {
    await upload();
    await service.removeUnused();
    wait(7);
    let saved: string | undefined;
    remove.mockImplementation(async () => {
      saved = (await repository.findById(id))?.status;
    });
    expect(await service.removeUnused()).toEqual({ removed: 1, failures: [] });
    expect(saved).toBe('DELETED');
  });

  it('rejects upload persistence if the owner lost the shop during image processing', async () => {
    await prisma.shop.update({
      where: { id: shopId },
      data: { ownerId: otherId },
    });
    await expect(upload()).rejects.toBeInstanceOf(
      ShopAccessDeniedError,
    );
    expect(await prisma.mediaAsset.count()).toBe(0);
  });

  it('rejects deletion if ownership changed after the application precheck', async () => {
    await upload();
    await prisma.shop.update({
      where: { id: shopId },
      data: { ownerId: otherId },
    });
    await expect(service.delete(id, actor)).rejects.toBeInstanceOf(
      ShopAccessDeniedError,
    );
    expect((await repository.findById(id))?.status).toBe('READY');
  });

  it('rejects a suspended shop or an actor whose live account was locked', async () => {
    await prisma.shop.update({
      where: { id: shopId },
      data: { status: 'SUSPENDED' },
    });
    await expect(upload()).rejects.toBeInstanceOf(
      ShopUnavailableError,
    );
    await prisma.shop.update({
      where: { id: shopId },
      data: { status: 'ACTIVE' },
    });
    await prisma.user.update({
      where: { id: ownerId },
      data: { status: 'LOCKED' },
    });
    await expect(upload()).rejects.toBeInstanceOf(
      MediaForbiddenError,
    );
  });

  it('does not trust a stale administrator role for platform media', async () => {
    const admin = { userId: ownerId, role: 'ADMIN' as const };
    await prisma.user.update({
      where: { id: ownerId },
      data: { role: 'ADMIN' },
    });
    await prisma.user.update({
      where: { id: ownerId },
      data: { role: 'CUSTOMER' },
    });
    await expect(
      upload(admin, null),
    ).rejects.toBeInstanceOf(MediaForbiddenError);
    expect(await prisma.mediaAsset.count()).toBe(0);
  });
});
