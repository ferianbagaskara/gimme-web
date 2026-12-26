export type BacklogStatus =
  | 'Not Started'
  | 'Playing'
  | 'On Hold'
  | 'Completed'
  | 'Abandoned'
  | 'Replay Later'
  | 'N/A — Software';

export type MyRating =
  | 'S — Best'
  | 'A — Great'
  | 'B — Good'
  | 'C — Bad'
  | 'D — Trash'
  | 'N/A — Software'
  | 'N/A — Not Started';

export type PlayPriority =
  | ''
  | 'P1 — Must Play'
  | 'P2 — High'
  | 'P3 — Medium'
  | 'P4 — Low'
  | 'P5 — Optional'
  | 'N/A — Software';

export type CurrencyCode = 'IDR' | 'USD' | 'JPY' | 'EUR' | 'GBP';
export type Language = 'en' | 'id';
export type ThemeMode = 'light' | 'dark';
export type SaveStatus = 'saved' | 'local-draft' | 'saving' | 'unsaved' | 'conflict';
export type NavTab = 'overview' | 'library' | 'insights';

export interface DiskSnapshot {
  lastModified: number;
  size: number;
  contentHash: string;
  rawText: string;
}

export interface DraftMeta {
  fileName: string;
  updatedAt: string;
  hasDiskTarget: boolean;
  hasUnsavedDiskChanges: boolean;
  lastDiskModified: number | null;
  lastDiskSize: number | null;
  lastDiskContentHash: string | null;
  datasetId?: string;
  revision?: number;
  closedForSwitch?: boolean;
  migratedFromLocalStorage?: boolean;
}

export interface WorkingCopyRecord {
  id: 'active' | 'previous';
  version: number;
  data: GimerraDataFile;
  rawText?: string;
  meta: DraftMeta;
  updatedAt: string;
}

export interface RetainedWorkingCopySummary {
  fileName: string;
  gameCount: number;
  updatedAt: string;
  hasUnsavedDiskChanges: boolean;
}

export interface AiSyncMetadata {
  contractVersion: 1;
  datasetId: string;
  baseRevision: number;
  exportId: string;
  sessionId: string;
  exportedAt: string;
}

export interface ToastMessage {
  id: number;
  message: string;
  tone: 'info' | 'warning';
}

export type PreservedDocumentReason =
  | 'corrupted_json'
  | 'unsupported_version'
  | 'invalid_schema';

export interface PreservedDocument {
  rawText: string;
  fileName: string;
  reason: PreservedDocumentReason;
  message: string;
  capturedAt: string;
}

export interface ExternalConflictState {
  fileName: string;
  detectedAt: string;
  externalModified: number;
  externalSize: number;
  externalRawText: string;
  message: string;
}

export interface GameEntry {
  id: string;
  name: string;
  backlogStatus: BacklogStatus;
  myRating: MyRating;
  boughtPrice: number;
  playPriority: PlayPriority;
  gameplayExperience: string;
  category: string[];
  gameStore: string;
  addedAt: string;
  updatedAt: string;
}

export interface GimerraVocabularies {
  stores: string[];
  experiences: string[];
  categories: string[];
}

export type VocabularyKey = keyof GimerraVocabularies;

export interface GimerraDataFile {
  schemaVersion: 1;
  datasetId: string;
  revision: number;
  exportedAt: string;
  settings: {
    currency: CurrencyCode;
  };
  vocabularies: GimerraVocabularies;
  games: GameEntry[];
}
