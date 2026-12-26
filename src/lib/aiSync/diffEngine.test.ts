import { describe, expect, it } from 'vitest';
import type { GameEntry, GimerraDataFile } from '../../types/game';
import { applyApprovedFills } from './applyMerge';
import { computeAiSyncDiff, stripJsonFences } from './diffEngine';
import { buildAiSyncExportPayload, createAiSyncSession } from './promptBuilder';

function createFixture(games: GameEntry[], revision = 0): GimerraDataFile {
  return {
    schemaVersion: 1,
    datasetId: 'ds_test_ai_sync',
    revision,
    exportedAt: '2026-12-24T09:00:00Z',
    settings: { currency: 'IDR' },
    vocabularies: {
      stores: ['N/A', 'Steam', 'EGS'],
      experiences: ['Epic Adventure', 'Story-Driven', 'Relaxing & Cozy'],
      categories: ['RPG', 'Story-Driven', 'Action', 'Horror'],
    },
    games,
  };
}

function createPlayableBlankGame(overrides: Partial<GameEntry> = {}): GameEntry {
  return {
    id: 'gm_blank',
    name: 'Alan Wake 2',
    backlogStatus: 'Not Started',
    myRating: 'N/A — Not Started',
    boughtPrice: 569000,
    playPriority: '',
    gameplayExperience: '',
    category: [],
    gameStore: 'EGS',
    addedAt: '2026-12-24',
    updatedAt: '2026-12-24',
    ...overrides,
  };
}

function createPopulatedGame(overrides: Partial<GameEntry> = {}): GameEntry {
  return {
    id: 'gm_filled',
    name: "Baldur's Gate 3",
    backlogStatus: 'Playing',
    myRating: 'S — Best',
    boughtPrice: 699999,
    playPriority: 'P1 — Must Play',
    gameplayExperience: 'Epic Adventure',
    category: ['RPG', 'Story-Driven'],
    gameStore: 'Steam',
    addedAt: '2026-11-10',
    updatedAt: '2026-12-20',
    ...overrides,
  };
}

function createSoftwareGame(overrides: Partial<GameEntry> = {}): GameEntry {
  return {
    id: 'gm_soft',
    name: 'Wallpaper Engine',
    backlogStatus: 'N/A — Software',
    myRating: 'N/A — Software',
    boughtPrice: 45999,
    playPriority: 'N/A — Software',
    gameplayExperience: '',
    category: [],
    gameStore: 'Steam',
    addedAt: '2026-09-01',
    updatedAt: '2026-09-01',
    ...overrides,
  };
}

describe('stripJsonFences', () => {
  it('strips ```json markdown fences and surrounding whitespace', () => {
    const raw = '  ```json\n{\n  "games": []\n}\n```  ';
    expect(stripJsonFences(raw)).toBe('{\n  "games": []\n}');
  });

  it('strips bare ``` markdown fences cleanly', () => {
    const raw = '```\n{"games": []}\n```';
    expect(stripJsonFences(raw)).toBe('{"games": []}');
  });

  it('returns plain trimmed JSON unchanged', () => {
    const raw = '\n  {"games": []}  \n';
    expect(stripJsonFences(raw)).toBe('{"games": []}');
  });
});

describe('computeAiSyncDiff & applyApprovedFills', () => {
  it('fills only blank AI fields on playable games without overwriting existing values', () => {
    const blankGame = createPlayableBlankGame();
    const partialGame = createPopulatedGame({
      id: 'gm_partial',
      name: 'Partial Game',
      playPriority: 'P2 — High',
      gameplayExperience: '',
      category: ['Action'],
    });
    const fullGame = createPopulatedGame();
    const current = createFixture([blankGame, partialGame, fullGame]);
    const session = createAiSyncSession(current);

    const incoming = JSON.stringify({
      aiSync: session,
      games: [
        {
          ...blankGame,
          playPriority: 'P2 — High',
          gameplayExperience: 'Story-Driven',
          category: ['Horror', 'Story-Driven'],
        },
        {
          ...partialGame,
          playPriority: 'P5 — Optional',
          gameplayExperience: 'Story-Driven',
          category: ['RPG'],
        },
        {
          ...fullGame,
          playPriority: 'P4 — Low',
          gameplayExperience: 'Relaxing & Cozy',
          category: ['Horror'],
        },
      ],
    });

    const report = computeAiSyncDiff(current, incoming);

    expect(report.blocked).toEqual([]);
    expect(report.newExperiences).toEqual([]);
    expect(report.newCategories).toEqual([]);
    expect(report.fills).toEqual([
      {
        gameId: 'gm_blank',
        gameName: 'Alan Wake 2',
        playPriority: 'P2 — High',
        gameplayExperience: 'Story-Driven',
        category: ['Horror', 'Story-Driven'],
      },
      {
        gameId: 'gm_partial',
        gameName: 'Partial Game',
        gameplayExperience: 'Story-Driven',
      },
    ]);

    const merged = applyApprovedFills(current, report, new Set(), new Set());
    expect(merged.games[0]).toMatchObject({
      playPriority: 'P2 — High',
      gameplayExperience: 'Story-Driven',
      category: ['Horror', 'Story-Driven'],
      boughtPrice: 569000,
    });
    expect(merged.games[1]).toMatchObject({
      playPriority: 'P2 — High',
      gameplayExperience: 'Story-Driven',
      category: ['Action'],
    });
    expect(merged.games[2]).toMatchObject({
      playPriority: 'P1 — Must Play',
      gameplayExperience: 'Epic Adventure',
      category: ['RPG', 'Story-Driven'],
    });
  });

  it('auto-rejects read-only mutations, deleted entries, and invented entries in blocked', () => {
    const gameA = createPlayableBlankGame({ id: 'gm_a', name: 'Game A', boughtPrice: 250000 });
    const gameB = createPopulatedGame({ id: 'gm_b', name: 'Game B' });
    const current = createFixture([gameA, gameB]);
    const session = createAiSyncSession(current);

    const incoming = JSON.stringify({
      aiSync: session,
      games: [
        {
          ...gameA,
          name: 'Game A Remastered',
          backlogStatus: 'Completed',
          myRating: 'S — Best',
          boughtPrice: 0,
          gameStore: 'Steam',
          playPriority: 'P1 — Must Play',
        },
        {
          id: 'gm_invented',
          name: 'Fake Game',
          backlogStatus: 'Not Started',
          myRating: 'N/A — Not Started',
          boughtPrice: 100000,
          playPriority: 'P1 — Must Play',
          gameplayExperience: 'Epic Adventure',
          category: ['RPG'],
          gameStore: 'Steam',
        },
      ],
    });

    const report = computeAiSyncDiff(current, incoming);

    expect(report.blocked).toEqual(
      expect.arrayContaining([
        {
          gameId: 'gm_a',
          gameName: 'Game A',
          field: 'name',
          originalValue: 'Game A',
          attemptedValue: 'Game A Remastered',
        },
        {
          gameId: 'gm_a',
          gameName: 'Game A',
          field: 'backlogStatus',
          originalValue: 'Not Started',
          attemptedValue: 'Completed',
        },
        {
          gameId: 'gm_a',
          gameName: 'Game A',
          field: 'myRating',
          originalValue: 'N/A — Not Started',
          attemptedValue: 'S — Best',
        },
        {
          gameId: 'gm_a',
          gameName: 'Game A',
          field: 'boughtPrice',
          originalValue: '250000',
          attemptedValue: '0',
        },
        {
          gameId: 'gm_a',
          gameName: 'Game A',
          field: 'gameStore',
          originalValue: 'EGS',
          attemptedValue: 'Steam',
        },
        {
          gameId: 'gm_b',
          gameName: 'Game B',
          field: 'entry',
          originalValue: 'Game B',
          attemptedValue: '(deleted)',
        },
        {
          gameId: 'gm_invented',
          gameName: 'Fake Game',
          field: 'entry',
          originalValue: '(not in library)',
          attemptedValue: '(invented)',
        },
      ])
    );

    const merged = applyApprovedFills(current, report, new Set(), new Set());
    expect(merged.games).toHaveLength(2);
    expect(merged.games[0]).toMatchObject({
      id: 'gm_a',
      name: 'Game A',
      backlogStatus: 'Not Started',
      myRating: 'N/A — Not Started',
      boughtPrice: 250000,
      gameStore: 'EGS',
      playPriority: 'P1 — Must Play',
    });
    expect(merged.games[1]).toEqual(gameB);
  });

  it('skips N/A — Software entries even when AI fields are blank', () => {
    const software = createSoftwareGame();
    const current = createFixture([software]);
    const session = createAiSyncSession(current);

    const incoming = JSON.stringify({
      aiSync: session,
      games: [
        {
          ...software,
          playPriority: 'P2 — High',
          gameplayExperience: 'Relaxing & Cozy',
          category: ['Sim'],
        },
      ],
    });

    const report = computeAiSyncDiff(current, incoming);
    expect(report.fills).toEqual([]);
    expect(report.blocked).toEqual([]);
    expect(report.newExperiences).toEqual([]);
    expect(report.newCategories).toEqual([]);

    const merged = applyApprovedFills(current, report, new Set(['Relaxing & Cozy']), new Set(['Sim']));
    expect(merged.games[0]).toEqual(software);
  });

  it('parses markdown-fenced ```json responses cleanly in computeAiSyncDiff', () => {
    const blankGame = createPlayableBlankGame();
    const current = createFixture([blankGame]);
    const session = createAiSyncSession(current);

    const fencedIncoming = [
      '```json',
      JSON.stringify(
        {
          aiSync: session,
          games: [
            {
              ...blankGame,
              playPriority: 'P1 — Must Play',
              gameplayExperience: 'Story-Driven',
              category: ['Horror'],
            },
          ],
        },
        null,
        2
      ),
      '```',
    ].join('\n');

    const report = computeAiSyncDiff(current, fencedIncoming);
    expect(report.blocked).toEqual([]);
    expect(report.fills).toEqual([
      {
        gameId: 'gm_blank',
        gameName: 'Alan Wake 2',
        playPriority: 'P1 — Must Play',
        gameplayExperience: 'Story-Driven',
        category: ['Horror'],
      },
    ]);
  });

  it('surfaces new vocabulary tags and only applies approved ones', () => {
    const blankGame = createPlayableBlankGame();
    const current = createFixture([blankGame]);
    const session = createAiSyncSession(current);

    const incoming = JSON.stringify({
      aiSync: session,
      games: [
        {
          ...blankGame,
          playPriority: 'P3 — Medium',
          gameplayExperience: 'Psychological Thriller',
          category: ['Horror', 'Survival'],
        },
      ],
    });

    const report = computeAiSyncDiff(current, incoming);
    expect(report.newExperiences).toEqual(['Psychological Thriller']);
    expect(report.newCategories).toEqual(['Survival']);

    const mergedWithoutApproval = applyApprovedFills(current, report, new Set(), new Set());
    expect(mergedWithoutApproval.games[0]).toMatchObject({
      playPriority: 'P3 — Medium',
      gameplayExperience: '',
      category: ['Horror'],
    });
    expect(mergedWithoutApproval.vocabularies.experiences).not.toContain('Psychological Thriller');
    expect(mergedWithoutApproval.vocabularies.categories).not.toContain('Survival');

    const mergedWithApproval = applyApprovedFills(
      current,
      report,
      new Set(['Psychological Thriller']),
      new Set(['Survival'])
    );
    expect(mergedWithApproval.games[0]).toMatchObject({
      playPriority: 'P3 — Medium',
      gameplayExperience: 'Psychological Thriller',
      category: ['Horror', 'Survival'],
    });
    expect(mergedWithApproval.vocabularies.experiences).toContain('Psychological Thriller');
    expect(mergedWithApproval.vocabularies.categories).toContain('Survival');
  });

  it('ignores legacy S/A/B/C/D playPriority values during AI Sync', () => {
    const blankGame = createPlayableBlankGame();
    const current = createFixture([blankGame]);
    const session = createAiSyncSession(current);

    const incoming = JSON.stringify({
      aiSync: session,
      games: [
        {
          ...blankGame,
          playPriority: 'S — Must Play',
        },
      ],
    });

    const report = computeAiSyncDiff(current, incoming);
    expect(report.fills).toEqual([]);
    expect(report.blocked).toEqual([]);
  });

  it('validates versioned aiSync export identity and rejects missing/wrong/stale sessions', () => {
    const blankGame = createPlayableBlankGame();
    const current = createFixture([blankGame], 3);
    const session = createAiSyncSession(current);
    const validPayload = buildAiSyncExportPayload(
      {
        ...current,
        games: [{ ...blankGame, playPriority: 'P1 — Must Play' }],
      },
      session
    );

    const okReport = computeAiSyncDiff(current, JSON.stringify(validPayload), session);
    expect(okReport.exportId).toBe(session.exportId);
    expect(okReport.sessionId).toBe(session.sessionId);
    expect(okReport.fills).toHaveLength(1);

    // Minimized export omits sensitive/unrelated fields
    const exportedJson = validPayload as unknown as Record<string, unknown>;
    expect(exportedJson.settings).toBeUndefined();
    expect((exportedJson.vocabularies as Record<string, unknown>).stores).toBeUndefined();
    const exportedGame = validPayload.games[0] as unknown as Record<string, unknown>;
    expect(exportedGame.boughtPrice).toBeUndefined();
    expect(exportedGame.gameStore).toBeUndefined();
    expect(exportedGame.addedAt).toBeUndefined();
    expect(exportedGame.updatedAt).toBeUndefined();

    // Missing aiSync envelope is always rejected (even without explicit session arg)
    expect(() =>
      computeAiSyncDiff(current, JSON.stringify({ games: [blankGame] }), session)
    ).toThrow(/Missing "aiSync"/i);
    expect(() =>
      computeAiSyncDiff(current, JSON.stringify({ games: [blankGame] }))
    ).toThrow(/Missing "aiSync"/i);

    // Wrong datasetId
    expect(() =>
      computeAiSyncDiff(
        current,
        JSON.stringify({
          ...validPayload,
          aiSync: { ...session, datasetId: 'ds_other_library' },
        }),
        session
      )
    ).toThrow(/dataset ID/i);

    // Stale baseRevision
    expect(() =>
      computeAiSyncDiff(
        current,
        JSON.stringify({
          ...validPayload,
          aiSync: { ...session, baseRevision: 2 },
        }),
        session
      )
    ).toThrow(/Stale AI Sync revision/i);

    // Mismatched exportId
    expect(() =>
      computeAiSyncDiff(
        current,
        JSON.stringify({
          ...validPayload,
          aiSync: { ...session, exportId: 'sync_other_export' },
        }),
        session
      )
    ).toThrow(/export ID/i);

    // Mismatched sessionId
    expect(() =>
      computeAiSyncDiff(
        current,
        JSON.stringify({
          ...validPayload,
          aiSync: { ...session, sessionId: 'sess_other_session' },
        }),
        session
      )
    ).toThrow(/session ID/i);
  });

  it('rejects duplicate JSON keys, dangerous keys, and duplicate game IDs in incoming AI Sync JSON', () => {
    const blankGame = createPlayableBlankGame();
    const current = createFixture([blankGame]);
    const session = createAiSyncSession(current);

    const dupKeys =
      `{"aiSync":${JSON.stringify(session)},"games":[{"id":"gm_blank","playPriority":"P1 — Must Play","playPriority":"P5 — Optional"}]}`;
    expect(() => computeAiSyncDiff(current, dupKeys, session)).toThrow(/Duplicate JSON key/i);

    const dangerous =
      `{"aiSync":${JSON.stringify(session)},"games":[{"id":"gm_blank","__proto__":{"x":1}}]}`;
    expect(() => computeAiSyncDiff(current, dangerous, session)).toThrow(/Dangerous JSON key/i);

    const dupGameIds = JSON.stringify({
      aiSync: session,
      games: [
        { ...blankGame, playPriority: 'P1 — Must Play' },
        { ...blankGame, playPriority: 'P2 — High' },
      ],
    });
    expect(() => computeAiSyncDiff(current, dupGameIds, session)).toThrow(/Duplicate game id/i);
  });

  it('revalidates stale revisions, session identity, and non-blank fields at applyApprovedFills time', () => {
    const blankGame = createPlayableBlankGame();
    const current = createFixture([blankGame], 1);
    const session = createAiSyncSession(current);
    const payload = buildAiSyncExportPayload(
      {
        ...current,
        games: [
          {
            ...blankGame,
            playPriority: 'P1 — Must Play',
            gameplayExperience: 'Story-Driven',
            category: ['Horror'],
          },
        ],
      },
      session
    );

    const report = computeAiSyncDiff(current, JSON.stringify(payload), session);

    // Library revision moved forward before Apply -> throw stale error.
    expect(() =>
      applyApprovedFills({ ...current, revision: 2 }, report, new Set(), new Set(), session)
    ).toThrow(/modified after analysis/i);

    // Session identity changed before Apply -> throw mismatch error.
    expect(() =>
      applyApprovedFills(current, report, new Set(), new Set(), {
        ...session,
        sessionId: 'sess_different',
      })
    ).toThrow(/session identity/i);

    // Simulate field becoming non-empty without revision bump -> apply MUST protect manual value.
    const modifiedSameRev: GimerraDataFile = {
      ...current,
      games: [{ ...blankGame, playPriority: 'P4 — Low' }],
    };
    const merged = applyApprovedFills(modifiedSameRev, report, new Set(), new Set(), session);
    expect(merged.games[0].playPriority).toBe('P4 — Low');
    expect(merged.games[0].gameplayExperience).toBe('Story-Driven');
    expect(merged.games[0].category).toEqual(['Horror']);
  });
});
