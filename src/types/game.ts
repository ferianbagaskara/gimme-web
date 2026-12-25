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
  | 'S — Must Play'
  | 'A — Highly Interested'
  | 'B — Worth Playing'
  | 'C — Low Priority'
  | 'D — Optional'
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
}

export interface DraftMeta {
  fileName: string;
  updatedAt: string;
  hasDiskTarget: boolean;
  hasUnsavedDiskChanges: boolean;
  lastDiskModified: number | null;
  lastDiskSize: number | null;
  lastDiskContentHash: string | null;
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
  exportedAt: string;
  settings: {
    currency: CurrencyCode;
  };
  vocabularies: GimerraVocabularies;
  games: GameEntry[];
}
