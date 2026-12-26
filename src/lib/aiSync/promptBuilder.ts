import type { AiSyncMetadata, GimerraDataFile } from '../../types/game';

export const AI_SYNC_CONTRACT_VERSION = 1 as const;

function generateExportId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `sync_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `sync_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createAiSyncSession(data: GimerraDataFile): AiSyncMetadata {
  return {
    contractVersion: AI_SYNC_CONTRACT_VERSION,
    datasetId: data.datasetId,
    baseRevision: data.revision,
    exportId: generateExportId(),
    exportedAt: new Date().toISOString(),
  };
}

export interface AiSyncExportPayload extends GimerraDataFile {
  aiSync: AiSyncMetadata;
}

export function buildAiSyncExportPayload(
  data: GimerraDataFile,
  session: AiSyncMetadata
): AiSyncExportPayload {
  return {
    ...data,
    exportedAt: session.exportedAt,
    aiSync: session,
  };
}

export function buildLlmSyncPrompt(
  data: GimerraDataFile,
  includeJson = false,
  session?: AiSyncMetadata
): string {
  const experiences = data.vocabularies.experiences.join(', ');
  const categories = data.vocabularies.categories.join(', ');
  const activeSession = session ?? createAiSyncSession(data);

  const prompt = [
    'You are curating my personal game library JSON for Gimerra.',
    '',
    'EXPORT IDENTITY (MUST BE RETURNED UNCHANGED):',
    `- contractVersion: ${activeSession.contractVersion}`,
    `- datasetId: "${activeSession.datasetId}"`,
    `- baseRevision: ${activeSession.baseRevision}`,
    `- exportId: "${activeSession.exportId}"`,
    '',
    'TASK:',
    '1. Study my rated games (myRating) to understand my personal gaming taste.',
    '2. For every game where backlogStatus is NOT "N/A — Software", fill ONLY blank fields:',
    '   - playPriority (only if "") -> allowed: "P1 — Must Play", "P2 — High", "P3 — Medium", "P4 — Low", "P5 — Optional"',
    '   - gameplayExperience (only if "") -> single value, prefer: ' + experiences,
    '   - category (only if []) -> 1 to 3 tags, prefer: ' + categories,
    '',
    'STRICT RULES:',
    '- Preserve the top-level "aiSync" object verbatim (contractVersion, datasetId, baseRevision, exportId).',
    '- NEVER modify, rename, reformat, or delete: id, name, backlogStatus, myRating, boughtPrice, gameStore, addedAt.',
    '- NEVER overwrite non-empty playPriority, gameplayExperience, or category values.',
    '- NEVER invent new games or emit duplicate game IDs.',
    '- SKIP all entries with backlogStatus === "N/A — Software".',
    '- Return valid JSON only with the exact same top-level structure (no duplicate keys).',
  ].join('\n');

  if (!includeJson) return prompt;
  const payload = buildAiSyncExportPayload(data, activeSession);
  return `${prompt}\n\n\`\`\`json\n${JSON.stringify(payload, null, 2)}\n\`\`\``;
}
