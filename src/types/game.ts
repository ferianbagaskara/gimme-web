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
export type SaveStatus = 'saved' | 'saving' | 'unsaved';
export type NavTab = 'overview' | 'library' | 'insights';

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

export interface GimmeVocabularies {
  stores: string[];
  experiences: string[];
  categories: string[];
}

export type VocabularyKey = keyof GimmeVocabularies;

export interface GimmeDataFile {
  schemaVersion: 1;
  exportedAt: string;
  settings: {
    currency: CurrencyCode;
  };
  vocabularies: GimmeVocabularies;
  games: GameEntry[];
}
