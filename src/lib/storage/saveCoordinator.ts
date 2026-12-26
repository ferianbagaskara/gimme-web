import type {
  DiskSnapshot,
  ExternalConflictState,
  GimerraDataFile,
} from '../../types/game';
import {
  ExternalFileConflictError,
  PermissionLostError,
  writeToFileHandle,
  type FsaFileHandle,
  type WriteToFileOptions,
} from './fileStorage';

export interface SaveCoordinatorCallbacks {
  onSaving: () => void;
  onSaved: (snapshot: DiskSnapshot, data: GimerraDataFile, sessionToken: number) => void;
  onConflict: (conflict: ExternalConflictState) => void;
  onPermissionLost: (state: 'prompt' | 'denied', message: string) => void;
  onError: (message: string) => void;
}

export interface FlushOptions {
  forceOverwrite?: boolean;
  requestPermission?: boolean;
}

export class DiskSaveCoordinator {
  private handle: FsaFileHandle | null = null;
  private snapshot: DiskSnapshot | null = null;
  private sessionId = 0;
  private ownerSessionToken = 0;
  private activeWritePromise: Promise<void> = Promise.resolve();
  private debounceMs: number;
  private timerId: ReturnType<typeof setTimeout> | null = null;
  private inFlight = false;
  private pendingData: GimerraDataFile | null = null;
  private pendingOptions: FlushOptions = {};
  private writer: (
    handle: FsaFileHandle,
    data: GimerraDataFile,
    options?: WriteToFileOptions
  ) => Promise<DiskSnapshot>;
  private callbacks: SaveCoordinatorCallbacks;
  private flushWaiters: Array<(ok: boolean) => void> = [];

  constructor(
    callbacks: SaveCoordinatorCallbacks,
    options?: {
      debounceMs?: number;
      writer?: typeof writeToFileHandle;
    }
  ) {
    this.callbacks = callbacks;
    this.debounceMs = options?.debounceMs ?? 250;
    this.writer = options?.writer ?? writeToFileHandle;
  }

  public resetSession(
    handle: FsaFileHandle | null,
    snapshot: DiskSnapshot | null,
    ownerSessionToken?: number
  ): void {
    this.sessionId += 1;
    if (ownerSessionToken !== undefined) {
      this.ownerSessionToken = ownerSessionToken;
    } else {
      this.ownerSessionToken += 1;
    }
    this.clearTimer();
    this.handle = handle;
    this.snapshot = snapshot;
    this.pendingData = null;
    this.pendingOptions = {};
    this.inFlight = false;
    this.resolveWaiters(false);
  }

  public getSessionToken(): number {
    return this.ownerSessionToken;
  }

  public updateSnapshot(snapshot: DiskSnapshot | null): void {
    this.snapshot = snapshot;
  }

  public getSnapshot(): DiskSnapshot | null {
    return this.snapshot;
  }

  public hasHandle(): boolean {
    return this.handle !== null;
  }

  public hasPendingWork(): boolean {
    return this.inFlight || this.pendingData !== null || this.timerId !== null;
  }

  public scheduleSave(data: GimerraDataFile): void {
    if (!this.handle) return;
    this.pendingData = data;
    this.callbacks.onSaving();

    this.clearTimer();
    if (this.inFlight) {
      return;
    }

    const scheduledSession = this.sessionId;
    this.timerId = setTimeout(() => {
      this.timerId = null;
      if (scheduledSession !== this.sessionId) return;
      void this.drainQueue();
    }, this.debounceMs);
  }

  public async flushNow(data?: GimerraDataFile, options: FlushOptions = {}): Promise<boolean> {
    if (!this.handle) return false;
    if (data) {
      this.pendingData = data;
    }
    if (options.forceOverwrite) {
      this.pendingOptions.forceOverwrite = true;
    }
    if (options.requestPermission) {
      this.pendingOptions.requestPermission = true;
    }
    if (!this.pendingData && !this.inFlight) {
      return true;
    }

    this.clearTimer();
    this.callbacks.onSaving();

    const waitPromise = new Promise<boolean>((resolve) => {
      this.flushWaiters.push(resolve);
    });

    if (!this.inFlight) {
      void this.drainQueue();
    }

    return waitPromise;
  }

  public dispose(): void {
    this.sessionId += 1;
    this.clearTimer();
    this.pendingData = null;
    this.pendingOptions = {};
    this.resolveWaiters(false);
  }

  private clearTimer(): void {
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  private resolveWaiters(ok: boolean): void {
    const waiters = this.flushWaiters;
    this.flushWaiters = [];
    for (const resolve of waiters) {
      resolve(ok);
    }
  }

  private async drainQueue(): Promise<void> {
    if (this.inFlight || !this.handle || !this.pendingData) {
      if (!this.inFlight && !this.pendingData) {
        this.resolveWaiters(true);
      }
      return;
    }

    const currentSession = this.sessionId;
    const ownerToken = this.ownerSessionToken;
    const handle = this.handle;
    this.inFlight = true;
    let lastSuccess = true;

    while (this.pendingData && currentSession === this.sessionId) {
      const dataToWrite = this.pendingData;
      const writeOpts: WriteToFileOptions = {
        expectedSnapshot: this.snapshot,
        forceOverwrite: this.pendingOptions.forceOverwrite,
        requestPermission: this.pendingOptions.requestPermission,
      };
      this.pendingData = null;
      this.pendingOptions = {};

      // Strictly serialize disk writes across resets as well as within a session.
      const prevWrite = this.activeWritePromise;
      let releaseCurrentWrite!: () => void;
      this.activeWritePromise = new Promise<void>((resolve) => {
        releaseCurrentWrite = resolve;
      });

      try {
        await prevWrite;
        if (currentSession !== this.sessionId) {
          releaseCurrentWrite();
          return;
        }
        const nextSnapshot = await this.writer(handle, dataToWrite, writeOpts);
        releaseCurrentWrite();
        if (currentSession !== this.sessionId) return;
        this.snapshot = nextSnapshot;
        lastSuccess = true;
        if (!this.pendingData) {
          this.callbacks.onSaved(nextSnapshot, dataToWrite, ownerToken);
        }
      } catch (err) {
        releaseCurrentWrite();
        if (currentSession !== this.sessionId) return;
        lastSuccess = false;
        this.pendingData = null;
        this.pendingOptions = {};

        if (err instanceof ExternalFileConflictError) {
          this.callbacks.onConflict(err.conflict);
        } else if (err instanceof PermissionLostError) {
          this.callbacks.onPermissionLost(err.permissionState, err.message);
        } else {
          this.callbacks.onError(
            err instanceof Error ? err.message : 'Failed to save changes to disk.'
          );
        }
        break;
      }
    }

    if (currentSession === this.sessionId) {
      this.inFlight = false;
      this.resolveWaiters(lastSuccess);
    }
  }
}
