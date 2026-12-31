import { Injectable } from '@nestjs/common';
import type {
  CatalogReview,
  Prisma,
} from '../../../../platform/database/generated/client.js';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import type {
  CatalogReviewStatus,
  CatalogWorkflowRepository,
  CatalogWorkflowTransaction,
  SellerProductState,
} from '../../application/ports/catalog-workflow.repository.js';
import type { CatalogRevision } from '../../domain/entities/catalog-revision.js';
import { Product } from '../../domain/entities/product.js';
import type { ProductSnapshot } from '../../domain/entities/product.js';
import { CatalogVersionConflictError } from '../../domain/errors/catalog.errors.js';
import {
  auditCatalog,
  catalogJson,
  syncCatalogMedia,
} from '../integrations/catalog-integrity.js';
import { releaseMediaUsages } from '../../../media/contracts/media.persistence.js';
import { toProductSnapshot } from './catalog-persistence.shared.js';
import { PrismaCatalogRepository } from './prisma-catalog.repository.js';

const MEDIA_KIND = 'CATALOG_REVIEW';
const openStatus = { status: { in: ['DRAFT', 'PENDING'] } };

@Injectable()
export class PrismaCatalogWorkflowRepository implements CatalogWorkflowRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: PrismaCatalogRepository,
  ) {}

  run<T>(work: (tx: CatalogWorkflowTransaction) => Promise<T>): Promise<T> {
    return this.catalog.runInTransaction((tx) => work(this.transaction(tx)));
  }

  async load(
    productId: string,
    shopId: string,
  ): Promise<SellerProductState | null> {
    const product = await this.catalog.findProductById(productId);
    if (!product || product.shopId !== shopId) return null;
    const revision = await this.prisma.catalogReview.findFirst({
      where: { productId, ...openStatus },
      orderBy: { createdAt: 'desc' },
    });
    return { product, revision: revision && toRevision(revision) };
  }

  async reviewStatuses(productIds: readonly string[]) {
    const rows = await this.prisma.catalogReview.findMany({
      where: { productId: { in: [...productIds] } },
      select: {
        productId: true,
        status: true,
        note: true,
        reviewedBy: true,
        updatedAt: true,
      },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
    });
    const statuses = new Map<string, CatalogReviewStatus>();
    for (const row of rows) {
      const open = row.status === 'DRAFT' || row.status === 'PENDING';
      // Proposals voided by a direct product save have no reviewer: nobody decided on them.
      if (!open && !row.reviewedBy) continue;
      const status = statuses.get(row.productId) ?? {
        open: null,
        lastReview: null,
      };
      if (open) status.open ??= row.status as 'DRAFT' | 'PENDING';
      else
        status.lastReview ??= {
          status: row.status as 'APPROVED' | 'REJECTED',
          note: row.note,
          reviewedAt: row.updatedAt,
        };
      statuses.set(row.productId, status);
    }
    return statuses;
  }

  async listReviews(
    status: 'PENDING' | 'APPROVED' | 'REJECTED',
    page: number,
    limit: number,
  ) {
    const [rows, total] = await Promise.all([
      this.prisma.catalogReview.findMany({
        where: { status },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.catalogReview.count({ where: { status } }),
    ]);
    return { items: rows.map(toRevision), total };
  }

  audit(entityId: string, limit: number) {
    return this.prisma.catalogAudit.findMany({
      where: { entityId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
  }

  private transaction(tx: Prisma.TransactionClient): CatalogWorkflowTransaction {
    return {
      ...this.catalog.store(tx),
      claimProduct: async (id, version, shopId) => {
        const claimed =
          await tx.$executeRaw`UPDATE "CatalogProduct" SET "version" = "version" WHERE "id" = ${id} AND "version" = ${version} AND "shopId" = ${shopId}`;
        if (claimed !== 1) throw new CatalogVersionConflictError();
        return toProductSnapshot(
          await tx.catalogProduct.findUniqueOrThrow({
            where: { id },
            include: {
              variants: { orderBy: [{ position: 'asc' }, { id: 'asc' }] },
            },
          }),
        );
      },
      brandExists: async (id) =>
        (await tx.catalogBrand.count({ where: { id } })) > 0,
      findRevision: async (id) => {
        const row = await tx.catalogReview.findUnique({ where: { id } });
        return row && toRevision(row);
      },
      findOpenRevision: async (productId) => {
        const row = await tx.catalogReview.findFirst({
          where: { productId, ...openStatus },
        });
        return row && toRevision(row);
      },
      saveRevision: async (revision, expectedVersion) => {
        const data = { ...revision, snapshot: catalogJson(revision.snapshot) };
        if (expectedVersion === undefined) {
          await tx.catalogReview.create({ data });
          return;
        }
        const { count } = await tx.catalogReview.updateMany({
          where: { id: revision.id, version: expectedVersion },
          data,
        });
        if (count !== 1) throw new CatalogVersionConflictError();
      },
      holdImages: ({ id, snapshot }) =>
        syncCatalogMedia(tx, snapshot, MEDIA_KIND, id),
      releaseImages: (id) => releaseMediaUsages(tx, MEDIA_KIND, [id]),
      recordAudit: (context, before, after) =>
        auditCatalog(
          tx,
          context,
          'REVIEW',
          after.id,
          before,
          after,
          after.snapshot.shopId,
        ),
    };
  }
}

function toRevision(row: CatalogReview): CatalogRevision {
  const snapshot = row.snapshot as unknown as ProductSnapshot;
  return {
    ...row,
    status: row.status as CatalogRevision['status'],
    snapshot: Product.restore({
      ...snapshot,
      createdAt: new Date(snapshot.createdAt),
      updatedAt: new Date(snapshot.updatedAt),
      publishedAt:
        snapshot.publishedAt === null ? null : new Date(snapshot.publishedAt),
    }).toSnapshot(),
  };
}
