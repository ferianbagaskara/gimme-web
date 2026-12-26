import type { AiSyncMetadata, GameEntry, GimerraDataFile, PlayPriority } from '../../types/game';
import { assertJsonSizeWithinLimit, parseJsonStrictNoDuplicateKeys } from '../storage/jsonSafety';
import { AI_SYNC_CONTRACT_VERSION } from './promptBuilder';

export const MAX_TAG_LENGTH = 80;
export const MAX_CATEGORIES_PER_GAME = 5;

const VALID_PRIORITIES = new Set<PlayPriority>([
  'P1 — Must Play',
  'P2 — High',
  'P3 — Medium',
  'P4 — Low',
  'P5 — Optional',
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
  contractVersion: typeof AI_SYNC_CONTRACT_VERSION;
  datasetId: string;
  baseRevision: number;
  exportId: string;
  sessionId: string;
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateAiSyncEnvelope(
  parsed: Record<string, unknown>,
  current: GimerraDataFile,
  expectedSession?: AiSyncMetadata
): { exportId: string; sessionId: string } {
  const rawMeta = parsed.aiSync;

  if (!isRecord(rawMeta)) {
    throw new Error(
      'Missing "aiSync" export metadata. Re-export from Step 1 and instruct your LLM to keep the "aiSync" object unchanged.'
    );
  }

  if (rawMeta.contractVersion !== AI_SYNC_CONTRACT_VERSION) {
    throw new Error(
      `Unsupported aiSync contractVersion "${String(rawMeta.contractVersion)}". Expected ${AI_SYNC_CONTRACT_VERSION}.`
    );
  }

  if (typeof rawMeta.datasetId !== 'string' || rawMeta.datasetId !== current.datasetId) {
    throw new Error(
      'AI Sync dataset ID does not match the currently open library. Re-export from Step 1 for this library.'
    );
  }

  if (
    typeof rawMeta.baseRevision !== 'number' ||
    !Number.isSafeInteger(rawMeta.baseRevision) ||
    rawMeta.baseRevision !== current.revision
  ) {
    throw new Error(
      `Stale AI Sync revision (expected ${current.revision}, received ${String(
        rawMeta.baseRevision
      )}). Your library changed since export — re-export from Step 1.`
    );
  }

  if (typeof rawMeta.exportId !== 'string' || rawMeta.exportId.trim().length === 0) {
    throw new Error('Invalid "aiSync.exportId": expected a non-empty string.');
  }

  if (typeof rawMeta.sessionId !== 'string' || rawMeta.sessionId.trim().length === 0) {
    throw new Error('Invalid "aiSync.sessionId": expected a non-empty string.');
  }

  if (expectedSession) {
    if (rawMeta.exportId !== expectedSession.exportId) {
      throw new Error(
        'AI Sync export ID does not match Step 1. Paste the response generated from your latest export.'
      );
    }
    if (rawMeta.sessionId !== expectedSession.sessionId) {
      throw new Error(
        'AI Sync session ID does not match Step 1. Paste the response generated from your current session.'
      );
    }
  }

  return { exportId: rawMeta.exportId, sessionId: rawMeta.sessionId };
}

export function computeAiSyncDiff(
  current: GimerraDataFile,
  incomingRaw: string,
  expectedSession?: AiSyncMetadata
): AiSyncDiffReport {
  const stripped = stripJsonFences(incomingRaw);
  assertJsonSizeWithinLimit(stripped);

  const parsedUnknown = parseJsonStrictNoDuplicateKeys(stripped);
  if (!isRecord(parsedUnknown) || !Array.isArray(parsedUnknown.games)) {
    throw new Error('Incoming JSON must be an object containing a "games" array.');
  }

  const { exportId, sessionId } = validateAiSyncEnvelope(parsedUnknown, current, expectedSession);

  const incomingById = new Map<string, Partial<GameEntry>>();
  const seenIncomingIds = new Set<string>();
  const blocked: BlockedMutation[] = [];
  const originalIds = new Set(current.games.map((g) => g.id));

  for (const item of parsedUnknown.games) {
    if (!isRecord(item)) {
      throw new Error('Every entry in "games" must be a JSON object.');
    }
    const id = item.id;
    if (typeof id !== 'string' || id.trim().length === 0) {
      blocked.push({
        gameId: '(missing)',
        gameName: typeof item.name === 'string' && item.name ? item.name : '(unknown)',
        field: 'entry',
        originalValue: '(not in library)',
        attemptedValue: '(invented)',
      });
      continue;
    }

    if (seenIncomingIds.has(id)) {
      throw new Error(`Duplicate game id "${id}" in incoming AI Sync JSON.`);
    }
    seenIncomingIds.add(id);

    if (!originalIds.has(id)) {
      blocked.push({
        gameId: id,
        gameName: typeof item.name === 'string' && item.name ? item.name : '(unknown)',
        field: 'entry',
        originalValue: '(not in library)',
        attemptedValue: '(invented)',
      });
      continue;
    }

    incomingById.set(id, item as Partial<GameEntry>);
  }

  const fills: ProposedFill[] = [];
  const newExpSet = new Set<string>();
  const newCatSet = new Set<string>();
  const knownExp = new Set(current.vocabularies.experiences);
  const knownCat = new Set(current.vocabularies.categories);

  const readOnlyFields: (keyof GameEntry)[] = [
    'name',
    'backlogStatus',
    'myRating',
    'boughtPrice',
    'gameStore',
    'addedAt',
    'updatedAt',
  ];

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

    if (orig.gameplayExperience === '' && typeof next.gameplayExperience === 'string') {
      const val = next.gameplayExperience.trim();
      if (val.length > 0 && val.length <= MAX_TAG_LENGTH) {
        fill.gameplayExperience = val;
        if (!knownExp.has(val)) newExpSet.add(val);
        hasFill = true;
      }
    }

    if (orig.category.length === 0 && Array.isArray(next.category) && next.category.length > 0) {
      const cleaned = Array.from(
        new Set(
          next.category
            .filter((c): c is string => typeof c === 'string')
            .map((c) => c.trim())
            .filter((c) => c.length > 0 && c.length <= MAX_TAG_LENGTH)
        )
      ).slice(0, MAX_CATEGORIES_PER_GAME);

      if (cleaned.length > 0) {
        fill.category = cleaned;
        cleaned.forEach((c) => {
          if (!knownCat.has(c)) newCatSet.add(c);
        });
        hasFill = true;
      }
    }

    if (hasFill) fills.push(fill);
  }

  return {
    contractVersion: AI_SYNC_CONTRACT_VERSION,
    datasetId: current.datasetId,
    baseRevision: current.revision,
    exportId,
    sessionId,
    fills,
    blocked,
    newExperiences: Array.from(newExpSet),
    newCategories: Array.from(newCatSet),
  };
}
