import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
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
import {
  catalogWriter,
  type CatalogWriter,
} from '../../../../../test/support/catalog-writer.js';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import type { CatalogMutationContext } from '../../application/ports/catalog-actor.js';
import { CatalogReviewService } from '../../application/review/catalog-review.service.js';
import { CatalogRevisionService } from '../../application/seller/catalog-revision.service.js';
import {
  Product,
  type ProductSnapshot,
} from '../../domain/entities/product.js';
import {
  CatalogConflictError,
  CatalogNotFoundError,
  CatalogValidationError,
  CatalogVersionConflictError,
} from '../../domain/errors/catalog.errors.js';
import { PrismaCatalogWorkflowRepository } from './prisma-catalog-workflow.repository.js';

describe('Catalog workflow transaction boundaries', () => {
  let database: TestDatabase;
  let prisma: PrismaService;
  let catalog: CatalogWriter;
  let workflow: PrismaCatalogWorkflowRepository;
  let revisions: CatalogRevisionService;
  let reviews: CatalogReviewService;
  const clock = { now: () => new Date() };
  const now = new Date('2026-11-03T00:00:00.000Z');
  const seller: CatalogMutationContext = {
    actor: { userId: 'seller', role: 'CUSTOMER' },
    shopId: 'shop',
    action: 'SELLER_EDIT_PRODUCT',
  };
  const admin: CatalogMutationContext = {
    actor: { userId: 'admin', role: 'ADMIN' },
    action: 'ADMIN_REVIEW_PRODUCT',
  };

  beforeAll(async () => {
    database = await createTestDatabase();
    vi.stubEnv('DATABASE_URL', database.url);
    prisma = new PrismaService();
    await prisma.$connect();
    catalog = catalogWriter(prisma);
    workflow = new PrismaCatalogWorkflowRepository(prisma, catalog);
    revisions = new CatalogRevisionService(
      workflow,
      { next: randomUUID },
      clock,
    );
    reviews = new CatalogReviewService(workflow, clock);
  });
  beforeEach(async () => {
    await prisma.mediaUsage.deleteMany();
    await prisma.catalogReview.deleteMany();
    await prisma.catalogAudit.deleteMany();
    await prisma.catalogVariant.deleteMany();
    await prisma.catalogProduct.deleteMany();
    await prisma.catalogCategory.updateMany({ data: { parentId: null } });
    await prisma.catalogCategory.deleteMany();
    await prisma.catalogBrand.deleteMany();
    await prisma.mediaAsset.deleteMany();
    await prisma.shop.deleteMany();
    await prisma.user.deleteMany();
    await prisma.user.createMany({
      data: [
        {
          id: 'seller',
          fullName: 'Seller',
          emailNormalized: 'seller@example.com',
          passwordHash: 'hash',
          role: 'CUSTOMER',
        },
        {
          id: 'admin',
          fullName: 'Admin',
          emailNormalized: 'admin@example.com',
          passwordHash: 'hash',
          role: 'ADMIN',
        },
      ],
    });
    await prisma.shop.create({
      data: { id: 'shop', ownerId: 'seller', name: 'Shop', slug: 'shop' },
    });
    await catalog.createCategory(
      {
        id: 'category',
        name: 'Category',
        slug: 'category',
        version: 0,
        createdAt: now,
      },
      admin,
    );
  });
  afterAll(async () => {
    await prisma?.$disconnect();
    vi.unstubAllEnvs();
    await database?.drop();
  });

  async function product(
    id: string,
    published = false,
    attributes: Record<string, string> = {},
  ): Promise<ProductSnapshot> {
    const aggregate = Product.create({
      id,
      shopId: 'shop',
      categoryId: 'category',
      name: id,
      slug: id,
      now,
    });
    aggregate.addVariant(
      {
        id: id + '-variant',
        sku: id.toUpperCase(),
        name: 'Default',
        priceAmount: 1000,
        attributes,
      },
      now,
    );
    if (published) aggregate.publish(now);
    return catalog.createProduct(aggregate.toSnapshot(), admin);
  }
  async function proposed(
    snapshot: ProductSnapshot,
    edit: (aggregate: Product) => void,
  ) {
    const aggregate = Product.restore(snapshot);
    edit(aggregate);
    const state = await revisions.save(
      aggregate.toSnapshot(),
      snapshot.version,
      undefined,
      seller,
    );
    return revisions.submit(
      snapshot.id,
      snapshot.version,
      state.revision!.version,
      seller,
    );
  }

  it.each(['sku', 'slug'] as const)(
    'rolls back an approval claim, aggregate and audit when a duplicate %s conflicts',
    async (duplicate) => {
      const original = await product('target');
      const occupied = await product('occupied');
      const state = await proposed(original, (aggregate) => {
        if (duplicate === 'slug')
          aggregate.updateDetails({ slug: occupied.slug }, now);
        else
          aggregate.addVariant(
            {
              id: 'new-collision',
              sku: occupied.variants[0].sku,
              name: 'Collision',
              priceAmount: 1000,
            },
            now,
          );
      });
      const pending = state.revision!;
      const beforeReview = await prisma.catalogReview.findUniqueOrThrow({
        where: { id: pending.id },
      });
      const auditCount = await prisma.catalogAudit.count();
      await expect(
        reviews.decide(
          pending.id,
          pending.version,
          true,
          undefined,
          admin.actor,
        ),
      ).rejects.toBeInstanceOf(CatalogConflictError);
      expect(
        await prisma.catalogReview.findUniqueOrThrow({
          where: { id: pending.id },
        }),
      ).toEqual(beforeReview);
      expect(await catalog.findProductById(original.id)).toEqual(original);
      expect(await prisma.catalogAudit.count()).toBe(auditCount);
      expect(
        await prisma.catalogVariant.findUnique({
          where: { id: 'new-collision' },
        }),
      ).toBeNull();
    },
  );

  it('allows exactly one approval across independent connections', async () => {
    const original = await product('approval-race');
    const state = await revisions.submit(
      original.id,
      original.version,
      undefined,
      seller,
    );
    const review = state.revision!;
    const second = new PrismaService();
    await second.$connect();
    try {
      const other = new CatalogReviewService(
        new PrismaCatalogWorkflowRepository(
          second,
          catalogWriter(second),
        ),
        clock,
      );
      const results = await Promise.allSettled(
        [reviews, other].map((writer) =>
          writer.decide(
            review.id,
            review.version,
            true,
            'Approved',
            admin.actor,
          ),
        ),
      );
      expect(results.filter((row) => row.status === 'fulfilled')).toHaveLength(
        1,
      );
      const failed = results.find((row) => row.status === 'rejected');
      expect(failed?.reason).toBeInstanceOf(CatalogVersionConflictError);
      expect(await catalog.findProductById(original.id)).toMatchObject({
        status: 'PUBLISHED',
        version: 1,
      });
      expect(
        await prisma.catalogReview.findUniqueOrThrow({
          where: { id: review.id },
        }),
      ).toMatchObject({
        status: 'APPROVED',
        version: review.version + 1,
        reviewedBy: 'admin',
      });
      expect(
        await prisma.catalogAudit.count({
          where: {
            actorId: 'admin',
            action: 'APPROVE_PRODUCT',
            entityId: original.id,
          },
        }),
      ).toBe(1);
    } finally {
      await second.$disconnect();
    }
  }, 15_000);

  it('pages the review list and tells the total', async () => {
    const submitted: string[] = [];
    for (const name of ['first', 'second', 'third']) {
      const { id, version } = await product(name);
      await revisions.submit(id, version, undefined, seller);
      submitted.push(id);
    }
    const one = await reviews.list('PENDING', 1, 2, admin.actor);
    const two = await reviews.list('PENDING', 2, 2, admin.actor);
    expect(one).toMatchObject({ total: 3, page: 1, limit: 2, pages: 2 });
    expect(
      [...one.items, ...two.items].map((review) => review.productId).sort(),
    ).toEqual(submitted.sort());
    expect(await reviews.list('REJECTED', 1, 2, admin.actor)).toMatchObject({
      items: [],
      total: 0,
    });
    await expect(
      reviews.list('PENDING', 0, 2, admin.actor),
    ).rejects.toBeInstanceOf(CatalogValidationError);
  });

  it('reports the open proposal and the latest decision of each product', async () => {
    const live = await product('rejected-then-edited', true);
    const rejected = await proposed(live, (aggregate) =>
      aggregate.updateDetails({ name: 'First try' }, now),
    );
    await reviews.decide(
      rejected.revision!.id,
      rejected.revision!.version,
      false,
      'Blurry photo',
      admin.actor,
    );
    const retry = Product.restore(live);
    retry.updateDetails({ name: 'Second try' }, now);
    await revisions.save(
      retry.toSnapshot(),
      live.version,
      undefined,
      seller,
    );
    const waiting = await product('waiting');
    await revisions.submit(waiting.id, waiting.version, undefined, seller);
    const untouched = await product('untouched');
    const voided = await product('voided', true);
    const draft = Product.restore(voided);
    draft.updateDetails({ name: 'Unsent edit' }, now);
    await revisions.save(
      draft.toSnapshot(),
      voided.version,
      undefined,
      seller,
    );
    const archived = Product.restore(voided);
    archived.archive(now);
    await catalog.saveProduct(archived.toSnapshot(), voided.version, {
      ...seller,
      action: 'SELLER_ARCHIVE_PRODUCT',
    });

    const statuses = await workflow.reviewStatuses([
      live.id,
      waiting.id,
      untouched.id,
      voided.id,
    ]);

    expect(statuses.get(live.id)).toEqual({
      open: 'DRAFT',
      lastReview: {
        status: 'REJECTED',
        note: 'Blurry photo',
        reviewedAt: expect.any(Date),
      },
    });
    expect(statuses.get(waiting.id)).toEqual({
      open: 'PENDING',
      lastReview: null,
    });
    expect(statuses.has(untouched.id)).toBe(false);
    // Archiving voids the unsent edit; that is not a rejection by anyone.
    expect(statuses.has(voided.id)).toBe(false);
  });

  it('rejects a stale proposal revision without changing the live aggregate', async () => {
    const original = await product('revision-race', true);
    const initial = Product.restore(original);
    initial.updateDetails({ name: 'Initial proposal' }, now);
    const first = await revisions.save(
      initial.toSnapshot(),
      original.version,
      undefined,
      seller,
    );
    const version = first.revision!.version;
    const results = await Promise.allSettled(
      ['One', 'Two'].map((name) => {
        const edit = Product.restore(original);
        edit.updateDetails({ name }, now);
        return revisions.save(
          edit.toSnapshot(),
          original.version,
          version,
          seller,
        );
      }),
    );
    expect(results.filter((row) => row.status === 'fulfilled')).toHaveLength(1);
    expect(
      results.find((row) => row.status === 'rejected')?.reason,
    ).toBeInstanceOf(CatalogVersionConflictError);
    expect(await catalog.findProductById(original.id)).toEqual(original);
    const current = await workflow.load(original.id, 'shop');
    expect(current?.revision?.version).toBe(version + 1);
    expect(['One', 'Two']).toContain(current?.revision?.snapshot.name);
  });

  it('withdraws a draft publication into an editable proposal while retaining its managed media references', async () => {
    const original = await product('withdraw-draft');
    const asset = await prisma.mediaAsset.create({
      data: {
        id: 'proposal-image',
        shopId: 'shop',
        ownerId: 'seller',
        storageKey: 'proposal-image',
        mimeType: 'image/png',
        byteSize: 100,
        width: 10,
        height: 10,
      },
    });
    const state = await proposed(original, (aggregate) =>
      aggregate.updateDetails(
        {
          images: [
            {
              url: 'https://example.com/proposal.png',
              alt: 'Proposal',
              assetId: asset.id,
            },
          ],
        },
        now,
      ),
    );
    const review = state.revision!;
    const usage = await prisma.mediaUsage.findMany({
      where: { kind: 'CATALOG_REVIEW', resourceId: review.id },
    });
    expect(usage).toHaveLength(1);
    const withdrawn = await revisions.withdraw(
      original.id,
      original.version,
      review.version,
      seller,
    );
    expect(withdrawn.product).toEqual(original);
    expect(withdrawn.revision).toMatchObject({
      status: 'DRAFT',
      version: review.version + 1,
      note: 'WITHDRAWN',
      snapshot: {
        status: 'DRAFT',
        publishedAt: null,
        images: [{ assetId: asset.id }],
      },
    });
    expect(
      await prisma.mediaUsage.findMany({
        where: { kind: 'CATALOG_REVIEW', resourceId: review.id },
      }),
    ).toEqual(usage);
  });

  it.each(['shop', 'actor'] as const)(
    'rechecks a stale %s authorization after the application precheck',
    async (invalidated) => {
      const original = await product('stale-authorization');
      expect(await workflow.load(original.id, 'shop')).not.toBeNull();
      const audits = await prisma.catalogAudit.count();
      if (invalidated === 'shop')
        await prisma.shop.update({
          where: { id: 'shop' },
          data: { status: 'SUSPENDED' },
        });
      else
        await prisma.user.update({
          where: { id: 'seller' },
          data: { status: 'LOCKED' },
        });
      await expect(
        revisions.submit(original.id, original.version, undefined, seller),
      ).rejects.toBeInstanceOf(CatalogNotFoundError);
      expect(await prisma.catalogReview.count()).toBe(0);
      expect(await catalog.findProductById(original.id)).toEqual(original);
      expect(await prisma.catalogAudit.count()).toBe(audits);
    },
  );

  it('revalidates category enum changes during approval and retains the pending proposal on failure', async () => {
    const category = (await catalog.findCategoryById('category'))!;
    const defined = await catalog.saveCategory(
      {
        ...category,
        attributeDefinitions: [
          { key: 'color', values: ['red', 'blue'], required: true },
        ],
      },
      category.version,
      admin,
    );
    const original = await product('schema-change', false, { color: 'red' });
    const state = await proposed(original, (aggregate) =>
      aggregate.updateVariant(
        original.variants[0].id,
        { attributes: { color: 'blue' } },
        now,
      ),
    );
    const review = state.revision!;
    await catalog.saveCategory(
      {
        ...defined,
        attributeDefinitions: [
          { key: 'color', values: ['red'], required: true },
        ],
      },
      defined.version,
      admin,
    );
    const audits = await prisma.catalogAudit.count();
    await expect(
      reviews.decide(review.id, review.version, true, undefined, admin.actor),
    ).rejects.toThrow('không phải tuỳ chọn hợp lệ của danh mục');
    expect(
      await prisma.catalogReview.findUniqueOrThrow({
        where: { id: review.id },
      }),
    ).toMatchObject({
      status: 'PENDING',
      version: review.version,
      reviewedBy: null,
    });
    expect(await catalog.findProductById(original.id)).toEqual(original);
    expect(await prisma.catalogAudit.count()).toBe(audits);
  });
});
