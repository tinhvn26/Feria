import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { MediaService } from '../../application/media.service.js';

const SWEEP_MS = 60 * 60 * 1000;

@Injectable()
export class MediaCleanupWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MediaCleanupWorker.name);
  private timer?: ReturnType<typeof setInterval>;
  private running?: Promise<void>;

  constructor(private readonly media: MediaService) {}

  onModuleInit(): void {
    void this.sweep();
    this.timer = setInterval(() => void this.sweep(), SWEEP_MS);
    this.timer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.timer);
    await this.running;
  }

  sweep(): Promise<void> {
    this.running ??= this.clean().finally(() => {
      this.running = undefined;
    });
    return this.running;
  }

  private async clean(): Promise<void> {
    try {
      const { removed, failures } = await this.media.removeUnused();
      if (removed) this.logger.log(`Deleted ${removed} unused photos`);
      if (failures.length)
        this.logger.warn(
          `Could not delete ${failures.length} unused photos: ${reason(failures[0])}`,
        );
    } catch (error) {
      this.logger.error(`Photo cleanup failed: ${reason(error)}`);
    }
  }
}

// Not the message: it can hold file paths or SQL.
function reason(error: unknown): string {
  if (!(error instanceof Error)) return 'non-Error thrown';
  const { code } = error as { code?: unknown };
  return typeof code === 'string' ? `${error.name} (${code})` : error.name;
}
