import { decideRevision } from '../../domain/entities/catalog-revision.js';
import type { CatalogRevision } from '../../domain/entities/catalog-revision.js';
import {
  CatalogNotFoundError,
  CatalogValidationError,
} from '../../domain/errors/catalog.errors.js';
import type { CatalogActor } from '../ports/catalog-actor.js';
import type { CatalogClock } from '../ports/catalog-runtime.js';
import type { CatalogWorkflowRepository } from '../ports/catalog-workflow.repository.js';
import { requireCatalogWrite } from '../shared/catalog-access.js';
import type { CatalogPage } from '../shared/catalog-page.js';
import { assertProductVersion } from '../shared/catalog-query.policy.js';
import { saveProduct } from '../shared/product-writes.js';

export class CatalogReviewService {
  constructor(
    private readonly workflow: CatalogWorkflowRepository,
    private readonly clock: CatalogClock,
  ) {}

  async list(
    status: 'PENDING' | 'APPROVED' | 'REJECTED',
    page: number,
    limit: number,
    actor: CatalogActor,
  ): Promise<CatalogPage<CatalogRevision>> {
    this.admin(actor);
    if (
      !['PENDING', 'APPROVED', 'REJECTED'].includes(status) ||
      !validLimit(limit) ||
      !Number.isSafeInteger(page) ||
      page < 1 ||
      (page - 1) * limit > 2_147_483_647
    )
      throw new CatalogValidationError('Truy vấn duyệt không hợp lệ');
    const result = await this.workflow.listReviews(status, page, limit);
    return { ...result, page, limit, pages: Math.ceil(result.total / limit) };
  }

  async decide(
    id: string,
    version: number,
    approve: boolean,
    note: string | undefined,
    actor: CatalogActor,
  ): Promise<CatalogRevision> {
    this.admin(actor);
    assertProductVersion(version);
    if (note !== undefined && (typeof note !== 'string' || note.length > 1000))
      throw new CatalogValidationError('Ghi chú duyệt không hợp lệ');
    const context = {
      actor,
      action: approve ? 'APPROVE_REVIEW' : 'REJECT_REVIEW',
    };
    return this.workflow.run(async (tx) => {
      const decided = decideRevision(await tx.findRevision(id), version, {
        approve,
        note,
        reviewerId: actor.userId,
        now: this.clock.now(),
      });
      await requireCatalogWrite(tx.access, context, decided.snapshot.shopId);
      await tx.saveRevision(decided, version);
      if (approve)
        await saveProduct(tx, decided.snapshot, decided.baseVersion, {
          actor,
          action: 'APPROVE_PRODUCT',
        });
      await tx.releaseImages(id);
      await tx.recordAudit(context, { status: 'PENDING', version }, decided);
      return decided;
    });
  }

  async audit(id: string, limit: number, actor: CatalogActor) {
    this.admin(actor);
    if (!id || !validLimit(limit))
      throw new CatalogValidationError('Truy vấn nhật ký không hợp lệ');
    return this.workflow.audit(id, limit);
  }

  private admin(actor: CatalogActor) {
    if (actor.role !== 'ADMIN')
      throw new CatalogNotFoundError('Không tìm thấy yêu cầu duyệt');
  }
}

function validLimit(limit: number): boolean {
  return Number.isInteger(limit) && limit >= 1 && limit <= 100;
}
