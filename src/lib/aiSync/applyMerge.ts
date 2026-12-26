import type { AiSyncMetadata, GimerraDataFile, PlayPriority } from '../../types/game';
import { MAX_CATEGORIES_PER_GAME, MAX_TAG_LENGTH, type AiSyncDiffReport } from './diffEngine';

const VALID_PRIORITIES = new Set<PlayPriority>([
  'P1 — Must Play',
  'P2 — High',
  'P3 — Medium',
  'P4 — Low',
  'P5 — Optional',
]);

export function applyApprovedFills(
  current: GimerraDataFile,
  report: AiSyncDiffReport,
  approvedNewExperiences: Set<string>,
  approvedNewCategories: Set<string>,
  expectedSession?: AiSyncMetadata
): GimerraDataFile {
  if (report.datasetId !== current.datasetId) {
    throw new Error('Cannot apply AI Sync fills: dataset ID no longer matches the open library.');
  }
  if (report.baseRevision !== current.revision) {
    throw new Error(
      'Cannot apply AI Sync fills: the library was modified after analysis. Re-export and analyze again.'
    );
  }
  if (expectedSession) {
    if (
      report.datasetId !== expectedSession.datasetId ||
      report.baseRevision !== expectedSession.baseRevision ||
      report.exportId !== expectedSession.exportId ||
      report.sessionId !== expectedSession.sessionId
    ) {
      throw new Error(
        'Cannot apply AI Sync fills: export session identity no longer matches the active session.'
      );
    }
  }

  const allowedNewExperiences = new Set(
    report.newExperiences.filter(
      (tag) => approvedNewExperiences.has(tag) && tag.trim().length > 0 && tag.length <= MAX_TAG_LENGTH
    )
  );
  const allowedNewCategories = new Set(
    report.newCategories.filter(
      (tag) => approvedNewCategories.has(tag) && tag.trim().length > 0 && tag.length <= MAX_TAG_LENGTH
    )
  );

  const knownExp = new Set(current.vocabularies.experiences);
  const knownCat = new Set(current.vocabularies.categories);
  const fillMap = new Map(report.fills.map((f) => [f.gameId, f]));
  const today = new Date().toISOString().slice(0, 10);

  let appliedAny = false;
  const usedNewExp = new Set<string>();
  const usedNewCat = new Set<string>();

  const games = current.games.map((game) => {
    const fill = fillMap.get(game.id);
    if (!fill || game.backlogStatus === 'N/A — Software') return game;

    // Revalidate every eligible still-blank field against live state at application time.
    const nextPriority: PlayPriority =
      game.playPriority === '' &&
      fill.playPriority !== undefined &&
      VALID_PRIORITIES.has(fill.playPriority)
        ? fill.playPriority
        : game.playPriority;

    const candidateExp = fill.gameplayExperience?.trim() ?? '';
    const expAllowed =
      candidateExp.length > 0 &&
      candidateExp.length <= MAX_TAG_LENGTH &&
      (knownExp.has(candidateExp) || allowedNewExperiences.has(candidateExp));
    const nextExperience =
      game.gameplayExperience === '' && expAllowed
        ? candidateExp
        : game.gameplayExperience;

    const filteredCats =
      game.category.length === 0 && Array.isArray(fill.category)
        ? Array.from(
            new Set(
              fill.category
                .map((c) => c.trim())
                .filter(
                  (c) =>
                    c.length > 0 &&
                    c.length <= MAX_TAG_LENGTH &&
                    (knownCat.has(c) || allowedNewCategories.has(c))
                )
            )
          ).slice(0, MAX_CATEGORIES_PER_GAME)
        : [];
    const nextCategory =
      game.category.length === 0 && filteredCats.length > 0 ? filteredCats : game.category;

    const changed =
      nextPriority !== game.playPriority ||
      nextExperience !== game.gameplayExperience ||
      nextCategory !== game.category;

    if (!changed) return game;

    appliedAny = true;
    if (nextExperience !== game.gameplayExperience && allowedNewExperiences.has(nextExperience)) {
      usedNewExp.add(nextExperience);
    }
    if (nextCategory !== game.category) {
      nextCategory.forEach((cat) => {
        if (allowedNewCategories.has(cat)) usedNewCat.add(cat);
      });
    }

    return {
      ...game,
      playPriority: nextPriority,
      gameplayExperience: nextExperience,
      category: nextCategory,
      updatedAt: today,
    };
  });

  if (!appliedAny) return current;

  return {
    ...current,
    exportedAt: new Date().toISOString(),
    vocabularies: {
      ...current.vocabularies,
      experiences: Array.from(new Set([...current.vocabularies.experiences, ...usedNewExp])),
      categories: Array.from(new Set([...current.vocabularies.categories, ...usedNewCat])),
    },
    games,
  };
}
