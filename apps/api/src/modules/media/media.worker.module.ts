import { Module } from '@nestjs/common';
import { MediaCleanupWorker } from './infrastructure/jobs/media-cleanup.worker.js';
import { MediaModule } from './media.module.js';

/** Runs in the API process, never in `src/worker.ts`: the photos are on the API's disk. */
@Module({ imports: [MediaModule], providers: [MediaCleanupWorker] })
export class MediaWorkerModule {}
