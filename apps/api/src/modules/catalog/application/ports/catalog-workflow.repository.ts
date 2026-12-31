import type { CatalogRevision } from '../../domain/entities/catalog-revision.js';
import type { ProductSnapshot } from '../../domain/entities/product.js';
import type { CatalogMutationContext } from './catalog-actor.js';
import type { CatalogTransactions, ProductStore } from './catalog-store.js';

export const CATALOG_WORKFLOW = Symbol('CATALOG_WORKFLOW');

export interface SellerProductState {
  product: ProductSnapshot;
  revision: CatalogRevision | null;
}

export interface CatalogReviewOutcome {
  status: 'APPROVED' | 'REJECTED';
  note: string | null;
  reviewedAt: Date;
}

export interface CatalogReviewStatus {
  open: 'DRAFT' | 'PENDING' | null;
  lastReview: CatalogReviewOutcome | null;
}

export interface CatalogWorkflowTransaction extends ProductStore {
  claimProduct(id: string, version: number, shopId: string): Promise<ProductSnapshot>;
  brandExists(id: string): Promise<boolean>;
  findRevision(id: string): Promise<CatalogRevision | null>;
  findOpenRevision(productId: string): Promise<CatalogRevision | null>;
  saveRevision(revision: CatalogRevision, expectedVersion: number | undefined): Promise<void>;
  holdImages(revision: CatalogRevision): Promise<void>;
  releaseImages(revisionId: string): Promise<void>;
  recordAudit(context: CatalogMutationContext, before: unknown, after: CatalogRevision): Promise<void>;
}

export interface CatalogAuditRecord {
  id: string;
  actorId: string | null;
  action: string;
  before: unknown;
  after: unknown;
  createdAt: Date;
}

export interface CatalogWorkflowRepository extends CatalogTransactions<CatalogWorkflowTransaction> {
  load(productId: string, shopId: string): Promise<SellerProductState | null>;
  reviewStatuses(productIds: readonly string[]): Promise<Map<string, CatalogReviewStatus>>;
  listReviews(status: 'PENDING' | 'APPROVED' | 'REJECTED', page: number, limit: number): Promise<{ items: CatalogRevision[]; total: number }>;
  audit(entityId: string, limit: number): Promise<CatalogAuditRecord[]>;
}
