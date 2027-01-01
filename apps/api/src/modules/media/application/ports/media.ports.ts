import type { ShopState } from '../../../shops/contracts/shops.api.js';
import type { MediaActor } from '../../contracts/media.api.js';
import type { MediaAsset } from '../../domain/entities/media-asset.js';

export interface MediaAccessReader {
  isActiveAccount(actor: MediaActor): Promise<boolean>;
  findShopState(shopId: string): Promise<ShopState | null>;
}

export interface MediaTransaction {
  access: MediaAccessReader;
  lockAccount(userId: string): Promise<void>;
  findById(id: string): Promise<MediaAsset | null>;
  insert(asset: MediaAsset): Promise<MediaAsset>;
  /** False while something uses the photo or, with `unusedBefore`, when it became unused after that. */
  markDeleted(id: string, unusedBefore?: Date): Promise<boolean>;
}

export interface MediaRepository {
  findById(id: string): Promise<MediaAsset | null>;
  findByIds(ids: readonly string[]): Promise<MediaAsset[]>;
  /** Records `now` on photos that nothing uses; using one again clears it. */
  stampUnused(now: Date): Promise<void>;
  /** Includes photos already deleted whose files are still there. */
  findUnused(before: Date, limit: number): Promise<MediaAsset[]>;
  markFilesRemoved(id: string): Promise<void>;
  run<T>(work: (tx: MediaTransaction) => Promise<T>): Promise<T>;
}

export interface MediaStorage {
  write(key: string, original: Uint8Array, thumbnail: Uint8Array): Promise<void>;
  read(key: string, thumbnail: boolean): Promise<Uint8Array>;
  remove(key: string): Promise<void>;
}

export interface ProcessedMediaImage {
  original: Uint8Array;
  thumbnail: Uint8Array;
  extension: 'png' | 'jpg' | 'webp';
  mimeType: string;
  width: number;
  height: number;
}

export interface MediaImageProcessor {
  process(bytes: Uint8Array): Promise<ProcessedMediaImage>;
}

export interface MediaShopAccess {
  requireManageable(shopId: string, actor: MediaActor): Promise<unknown>;
}

export interface MediaRuntime {
  nextId(): string;
  now(): Date;
}
