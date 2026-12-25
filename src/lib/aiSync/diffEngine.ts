import type { GameEntry, GimerraDataFile, PlayPriority } from '../../types/game';

const VALID_PRIORITIES = new Set<PlayPriority>([
  'S — Must Play',
  'A — Highly Interested',
  'B — Worth Playing',
  'C — Low Priority',
  'D — Optional',
]);

export interface BlockedMutation {
  gameId: string;
  gameName: string;
  field: string;
  originalValue: string;
  attemptedValue: string;
}

export interface ProposedFill {
  gameId: string;
  gameName: string;
  playPriority?: PlayPriority;
  gameplayExperience?: string;
  category?: string[];
}

export interface AiSyncDiffReport {
  fills: ProposedFill[];
  blocked: BlockedMutation[];
  newExperiences: string[];
  newCategories: string[];
}

export function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)```$/i);
  return match ? match[1].trim() : trimmed;
}

export function computeAiSyncDiff(current: GimerraDataFile, incomingRaw: string): AiSyncDiffReport {
  const parsed = JSON.parse(stripJsonFences(incomingRaw)) as Partial<GimerraDataFile>;
  if (!parsed || !Array.isArray(parsed.games)) {
    throw new Error('Incoming JSON must contain a "games" array.');
  }

  const incomingById = new Map<string, Partial<GameEntry>>();
  for (const item of parsed.games) {
    if (item && typeof item.id === 'string') {
      incomingById.set(item.id, item);
    }
  }

  const fills: ProposedFill[] = [];
  const blocked: BlockedMutation[] = [];
  const newExpSet = new Set<string>();
  const newCatSet = new Set<string>();
  const knownExp = new Set(current.vocabularies.experiences);
  const knownCat = new Set(current.vocabularies.categories);
  const originalIds = new Set(current.games.map((g) => g.id));

  for (const item of parsed.games) {
    if (item && (typeof item.id !== 'string' || !originalIds.has(item.id))) {
      blocked.push({
        gameId: typeof item.id === 'string' && item.id ? item.id : '(new)',
        gameName: typeof item.name === 'string' && item.name ? item.name : '(unknown)',
        field: 'entry',
        originalValue: '(not in library)',
        attemptedValue: '(invented)',
      });
    }
  }

  for (const orig of current.games) {
    const next = incomingById.get(orig.id);
    if (!next) {
      blocked.push({
        gameId: orig.id,
        gameName: orig.name,
        field: 'entry',
        originalValue: orig.name,
        attemptedValue: '(deleted)',
      });
      continue;
    }

    const readOnlyFields: (keyof GameEntry)[] = [
      'name',
      'backlogStatus',
      'myRating',
      'boughtPrice',
      'gameStore',
    ];

    for (const field of readOnlyFields) {
      if (next[field] !== undefined && next[field] !== orig[field]) {
        blocked.push({
          gameId: orig.id,
          gameName: orig.name,
          field,
          originalValue: String(orig[field]),
          attemptedValue: String(next[field]),
        });
      }
    }

    if (orig.backlogStatus === 'N/A — Software') continue;

    const fill: ProposedFill = { gameId: orig.id, gameName: orig.name };
    let hasFill = false;

    if (
      orig.playPriority === '' &&
      typeof next.playPriority === 'string' &&
      VALID_PRIORITIES.has(next.playPriority as PlayPriority)
    ) {
      fill.playPriority = next.playPriority as PlayPriority;
      hasFill = true;
    }

    if (orig.gameplayExperience === '' && typeof next.gameplayExperience === 'string' && next.gameplayExperience.trim()) {
      const val = next.gameplayExperience.trim();
      fill.gameplayExperience = val;
      if (!knownExp.has(val)) newExpSet.add(val);
      hasFill = true;
    }

    if (orig.category.length === 0 && Array.isArray(next.category) && next.category.length > 0) {
      const cleaned = next.category
        .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
        .map((c) => c.trim());
      if (cleaned.length > 0) {
        fill.category = Array.from(new Set(cleaned));
        fill.category.forEach((c) => {
          if (!knownCat.has(c)) newCatSet.add(c);
        });
        hasFill = true;
      }
    }

    if (hasFill) fills.push(fill);
  }

  return {
    fills,
    blocked,
    newExperiences: Array.from(newExpSet),
    newCategories: Array.from(newCatSet),
  };
}
