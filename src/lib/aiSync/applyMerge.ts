import type { GimerraDataFile } from '../../types/game';
import type { AiSyncDiffReport } from './diffEngine';

export function applyApprovedFills(
  current: GimerraDataFile,
  report: AiSyncDiffReport,
  approvedNewExperiences: Set<string>,
  approvedNewCategories: Set<string>
): GimerraDataFile {
  const fillMap = new Map(report.fills.map((f) => [f.gameId, f]));
  const today = new Date().toISOString().slice(0, 10);

  const games = current.games.map((game) => {
    const fill = fillMap.get(game.id);
    if (!fill || game.backlogStatus === 'N/A — Software') return game;

    const nextExperience =
      fill.gameplayExperience &&
      (current.vocabularies.experiences.includes(fill.gameplayExperience) ||
        approvedNewExperiences.has(fill.gameplayExperience))
        ? fill.gameplayExperience
        : game.gameplayExperience;

    const nextCategory =
      fill.category
        ? fill.category.filter(
            (c) =>
              current.vocabularies.categories.includes(c) ||
              approvedNewCategories.has(c)
          )
        : game.category;

    return {
      ...game,
      playPriority: fill.playPriority ?? game.playPriority,
      gameplayExperience: nextExperience,
      category: nextCategory.length > 0 ? nextCategory : game.category,
      updatedAt: today,
    };
  });

  return {
    ...current,
    exportedAt: new Date().toISOString(),
    vocabularies: {
      ...current.vocabularies,
      experiences: Array.from(
        new Set([...current.vocabularies.experiences, ...approvedNewExperiences])
      ),
      categories: Array.from(
        new Set([...current.vocabularies.categories, ...approvedNewCategories])
      ),
    },
    games,
  };
}
