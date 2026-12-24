import type { GimmeDataFile } from '../../types/game';

export function buildLlmSyncPrompt(data: GimmeDataFile, includeJson = false): string {
  const experiences = data.vocabularies.experiences.join(', ');
  const categories = data.vocabularies.categories.join(', ');

  const prompt = [
    'You are curating my personal game library JSON for Gimme (Game of Me).',
    '',
    'TASK:',
    '1. Study my rated games (myRating) to understand my personal gaming taste.',
    '2. For every game where backlogStatus is NOT "N/A — Software", fill ONLY blank fields:',
    '   - playPriority (only if "") -> allowed: "S — Must Play", "A — Highly Interested", "B — Worth Playing", "C — Low Priority", "D — Optional"',
    '   - gameplayExperience (only if "") -> single value, prefer: ' + experiences,
    '   - category (only if []) -> 1 to 3 tags, prefer: ' + categories,
    '',
    'STRICT RULES:',
    '- NEVER modify, rename, reformat, or delete: id, name, backlogStatus, myRating, boughtPrice, gameStore, addedAt.',
    '- NEVER overwrite non-empty playPriority, gameplayExperience, or category values.',
    '- SKIP all entries with backlogStatus === "N/A — Software".',
    '- Return valid JSON only with the exact same top-level structure.',
  ].join('\n');

  if (!includeJson) return prompt;
  return `${prompt}\n\n\`\`\`json\n${JSON.stringify(data, null, 2)}\n\`\`\``;
}
