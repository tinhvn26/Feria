import {
  draftRevision,
  submitRevision,
  withdrawRevision,
} from '../../domain/entities/catalog-revision.js';
import type { CatalogRevision } from '../../domain/entities/catalog-revision.js';
import type { ProductSnapshot } from '../../domain/entities/product.js';
import {
  CatalogNotFoundError,
  CatalogValidationError,
} from '../../domain/errors/catalog.errors.js';
import { validateVariantsForCategory } from '../../domain/policies/category-attributes.policy.js';
import type { CatalogMutationContext } from '../ports/catalog-actor.js';
import type {
  CatalogClock,
  CatalogIdGenerator,
} from '../ports/catalog-runtime.js';
import type {
  CatalogWorkflowRepository,
  CatalogWorkflowTransaction,
  SellerProductState,
} from '../ports/catalog-workflow.repository.js';
import { requireCatalogWrite } from '../shared/catalog-access.js';
import { assertProductVersion } from '../shared/catalog-query.policy.js';

/** Changes a seller's proposed version of a product, without touching the one on sale. */
export class CatalogRevisionService {
  constructor(
    private readonly workflow: CatalogWorkflowRepository,
    private readonly ids: CatalogIdGenerator,
    private readonly clock: CatalogClock,
  ) {}

  save(
    product: ProductSnapshot,
    version: number,
    revisionVersion: number | undefined,
    context: CatalogMutationContext,
  ): Promise<SellerProductState> {
    return this.change(
      product.id,
      version,
      context,
      async (tx, live, current) => {
        const next = draftRevision(current, product, {
          live,
          revisionVersion,
          id: this.ids.next(),
          now: this.clock.now(),
        });
        await this.acceptContent(tx, next);
        return next;
      },
    );
  }

  submit(
    productId: string,
    version: number,
    revisionVersion: number | undefined,
    context: CatalogMutationContext,
  ): Promise<SellerProductState> {
    return this.change(
      productId,
      version,
      context,
      async (tx, live, current) => {
        const next = submitRevision(current, context.actor.userId, {
          live,
          revisionVersion,
          id: this.ids.next(),
          now: this.clock.now(),
        });
        await this.acceptContent(tx, next);
        return next;
      },
    );
  }

  withdraw(
    productId: string,
    version: number,
    revisionVersion: number,
    context: CatalogMutationContext,
  ): Promise<SellerProductState> {
    return this.change(productId, version, context, async (_tx, live, current) =>
      withdrawRevision(current, {
        live,
        revisionVersion,
        now: this.clock.now(),
      }),
    );
  }

  private async change(
    productId: string,
    version: number,
    context: CatalogMutationContext,
    next: (
      tx: CatalogWorkflowTransaction,
      live: ProductSnapshot,
      current: CatalogRevision | null,
    ) => Promise<CatalogRevision>,
  ): Promise<SellerProductState> {
    const { shopId } = context;
    if (!shopId) throw new CatalogValidationError('Cần chỉ định cửa hàng');
    assertProductVersion(version);
    await this.workflow.run(async (tx) => {
      const live = await tx.claimProduct(productId, version, shopId);
      await requireCatalogWrite(tx.access, context, shopId);
      const current = await tx.findOpenRevision(productId);
      const revision = await next(tx, live, current);
      await tx.saveRevision(revision, current?.version);
      await tx.recordAudit(context, current, revision);
    });
    return (await this.workflow.load(productId, shopId))!;
  }

  private async acceptContent(
    tx: CatalogWorkflowTransaction,
    revision: CatalogRevision,
  ): Promise<void> {
    const { categoryId, brandId, variants } = revision.snapshot;
    const category = await tx.findCategory(categoryId);
    if (!category) throw new CatalogNotFoundError('Không tìm thấy danh mục');
    validateVariantsForCategory(category, variants);
    if (brandId && !(await tx.brandExists(brandId)))
      throw new CatalogNotFoundError('Không tìm thấy thương hiệu');
    await tx.holdImages(revision);
  }
}
