import {
  CATEGORY_MAP,
  CONCEPT_LABELS,
  getLevelsForCategory,
} from '../src/shared/levels';
import {
  ConceptMasterySummary,
  ConceptTag,
  GradeCategory,
  LeaderboardEntry,
  LevelProgressRecord,
  PlayerRecord,
  PlayerStandingReport,
} from '../src/shared/types';

export interface ScoreCalculationInput {
  levelNumber: number;
  passed: boolean;
  optimal: boolean;
  attemptsOnLevel: number;
  hintsUsed: number;
  durationMs: number;
}

/**
 * Deterministic competitive scoring formula for STEAM Robotics Coding Arena.
 * Rewards correctness & optimal block engineering first, with bonus points
 * for first-try accuracy and quick problem solving.
 */
export function calculateLevelPoints(input: ScoreCalculationInput): number {
  if (!input.passed) return 0;

  const basePoints = 100 + input.levelNumber * 5;
  const optimalBonus = input.optimal ? 50 : 0;
  const firstTryBonus =
    input.attemptsOnLevel === 1 && input.hintsUsed === 0 ? 25 : 0;

  // Speed bonus: max 25 pts if solved under 20s, tapers smoothly down to 0 at 180s
  const seconds = Math.max(1, input.durationMs / 1000);
  const speedBonus =
    seconds <= 20
      ? 25
      : seconds >= 180
        ? 0
        : Math.round(((180 - seconds) / 160) * 25);

  const hintPenalty = Math.min(30, Math.max(0, input.hintsUsed) * 10);

  return Math.max(
    basePoints,
    basePoints + optimalBonus + firstTryBonus + speedBonus - hintPenalty
  );
}

export function createInitialLevelsMap(
  category: GradeCategory
): Record<number, LevelProgressRecord> {
  const levels = getLevelsForCategory(category);
  const record: Record<number, LevelProgressRecord> = {};
  for (const lvl of levels) {
    record[lvl.levelNumber] = {
      levelNumber: lvl.levelNumber,
      status: 'not_started',
      bestBlocks: null,
      idealBlocks: lvl.idealUserBlocks,
      attempts: 0,
      hintsUsed: 0,
      bestTimeMs: null,
      pointsEarned: 0,
      lastCode: '',
      completedAt: null,
      concept: lvl.concept,
    };
  }
  return record;
}

export function buildLeaderboardEntries(
  players: PlayerRecord[]
): LeaderboardEntry[] {
  const raw = players.map((player) => {
    const levelList = Object.values(player.levels);
    const completed = levelList.filter(
      (l) => l.status === 'passed' || l.status === 'optimal'
    );
    const optimal = levelList.filter((l) => l.status === 'optimal');
    const totalPoints = levelList.reduce((acc, l) => acc + l.pointsEarned, 0);
    const totalAttempts = levelList.reduce((acc, l) => acc + l.attempts, 0);
    const firstTrySolves = completed.filter((l) => l.attempts === 1).length;
    const totalTimeMs = completed.reduce(
      (acc, l) => acc + (l.bestTimeMs ?? 0),
      0
    );

    const accuracyPercent =
      totalAttempts > 0
        ? Math.min(100, Math.round((completed.length / totalAttempts) * 100))
        : 0;

    // Efficiency: ratio of ideal blocks / bestBlocks averaged across completed levels
    const efficiencyPercent =
      completed.length > 0
        ? Math.round(
            (completed.reduce((acc, l) => {
              if (!l.bestBlocks || l.bestBlocks <= 0) return acc + 1;
              return acc + Math.min(1, l.idealBlocks / l.bestBlocks);
            }, 0) /
              completed.length) *
              100
          )
        : 0;

    return {
      rank: 0,
      categoryRank: 0,
      playerId: player.id,
      roomCode: player.roomCode,
      name: player.name,
      avatar: player.avatar,
      category: player.category,
      isBot: Boolean(player.isBot),
      releasedByTeacher: Boolean(player.releasedByTeacher),
      connected: player.connected,
      currentLevel: player.currentLevel,
      levelsCompleted: completed.length,
      optimalCount: optimal.length,
      totalPoints,
      totalAttempts,
      firstTrySolves,
      accuracyPercent,
      efficiencyPercent,
      totalTimeMs,
      lastActiveAt: player.lastActiveAt,
      timerStartedAt: player.timerStartedAt ?? null,
      timerBonusSeconds: player.timerBonusSeconds ?? 0,
      timerCompletedAt: player.timerCompletedAt ?? null,
    };
  });

  const comparator = (a: LeaderboardEntry, b: LeaderboardEntry): number => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.levelsCompleted !== a.levelsCompleted)
      return b.levelsCompleted - a.levelsCompleted;
    if (b.optimalCount !== a.optimalCount)
      return b.optimalCount - a.optimalCount;
    if (a.levelsCompleted > 0 && b.levelsCompleted > 0) {
      if (a.totalTimeMs !== b.totalTimeMs) return a.totalTimeMs - b.totalTimeMs;
    }
    return a.name.localeCompare(b.name);
  };

  const sortedOverall = [...raw].sort(comparator);
  const categoryCounters: Record<GradeCategory, number> = {
    grade12: 0,
    grade34: 0,
    grade56: 0,
  };

  return sortedOverall.map((entry, index) => {
    categoryCounters[entry.category] += 1;
    return {
      ...entry,
      rank: index + 1,
      categoryRank: categoryCounters[entry.category],
    };
  });
}

export function getRankTitle(
  levelsCompleted: number,
  optimalCount: number,
  category: GradeCategory
): string {
  const trackLabel = CATEGORY_MAP[category].name;
  if (levelsCompleted === 20 && optimalCount >= 18) {
    return `Grand ${trackLabel} Champion`;
  }
  if (levelsCompleted === 20) {
    return `${trackLabel} Finisher`;
  }
  if (levelsCompleted >= 15) {
    return 'Autonomous Logic Architect';
  }
  if (levelsCompleted >= 10) {
    return 'Robotics Loop Specialist';
  }
  if (levelsCompleted >= 5) {
    return 'Circuit Navigator';
  }
  if (levelsCompleted >= 1) {
    return 'Junior Bot Coder';
  }
  return 'STEAM Robotics Cadet';
}

export function buildConceptMastery(
  player: PlayerRecord
): ConceptMasterySummary[] {
  const levels = Object.values(player.levels);
  const conceptsInOrder: ConceptTag[] = [
    'sequencing',
    'counted_loops',
    'until_loops',
    'conditionals_if',
    'conditionals_ifelse',
  ];

  return conceptsInOrder
    .map((concept) => {
      const matching = levels.filter((l) => l.concept === concept);
      if (matching.length === 0) return null;
      const passed = matching.filter(
        (l) => l.status === 'passed' || l.status === 'optimal'
      ).length;
      const optimal = matching.filter((l) => l.status === 'optimal').length;
      // Weighted mastery: 70% completion + 30% optimality
      const masteryPercent = Math.round(
        ((passed * 0.7 + optimal * 0.3) / matching.length) * 100
      );
      return {
        concept,
        label: CONCEPT_LABELS[concept],
        totalLevels: matching.length,
        passedLevels: passed,
        optimalLevels: optimal,
        masteryPercent,
      };
    })
    .filter((item): item is ConceptMasterySummary => item !== null);
}

export function buildPlayerStandingReport(params: {
  roomCode: string;
  roomName: string;
  player: PlayerRecord;
  allPlayers: PlayerRecord[];
}): PlayerStandingReport {
  const { roomCode, roomName, player, allPlayers } = params;
  const leaderboard = buildLeaderboardEntries(allPlayers);
  const entry = leaderboard.find((e) => e.playerId === player.id);
  if (!entry) {
    throw new Error(`Player ${player.id} not found in leaderboard`);
  }

  const categoryEntries = leaderboard.filter(
    (e) => e.category === player.category
  );
  const totalInCategory = categoryEntries.length;
  const percentileInCategory =
    totalInCategory <= 1
      ? 100
      : Math.max(
          1,
          Math.round(
            ((totalInCategory - entry.categoryRank + 1) / totalInCategory) * 100
          )
        );

  const conceptMastery = buildConceptMastery(player);
  const levelMatrix = Object.values(player.levels).sort(
    (a, b) => a.levelNumber - b.levelNumber
  );

  const strengths: string[] = [];
  const recommendations: string[] = [];

  if (entry.optimalCount >= 5 && entry.efficiencyPercent >= 90) {
    strengths.push(
      `High code efficiency (${entry.efficiencyPercent}%) — consistently writes concise solutions at or near ideal block par.`
    );
  }
  if (entry.firstTrySolves >= 3) {
    strengths.push(
      `Strong planning accuracy with ${entry.firstTrySolves} first-try level completions.`
    );
  }
  const topConcepts = conceptMastery.filter((c) => c.masteryPercent >= 80);
  if (topConcepts.length > 0) {
    strengths.push(
      `Mastered ${topConcepts.map((c) => c.label).join(', ')}.`
    );
  }
  if (strengths.length === 0) {
    strengths.push(
      `Active participant in the ${CATEGORY_MAP[player.category].gradeLabel} (${CATEGORY_MAP[player.category].name}) division.`
    );
  }

  const suboptimalLevels = levelMatrix.filter((l) => l.status === 'passed');
  if (suboptimalLevels.length > 0) {
    const nums = suboptimalLevels
      .slice(0, 4)
      .map((l) => `L${l.levelNumber}`)
      .join(', ');
    recommendations.push(
      `Revisit ${nums} to trim extra blocks down to par for +50 Optimal Star bonus points each.`
    );
  }
  const weakConcepts = conceptMastery.filter(
    (c) => c.passedLevels < c.totalLevels
  );
  if (weakConcepts.length > 0) {
    recommendations.push(
      `Focus next on ${weakConcepts[0].label} (${weakConcepts[0].passedLevels}/${weakConcepts[0].totalLevels} completed). Use Step mode to trace each block.`
    );
  }
  if (entry.levelsCompleted === 20 && suboptimalLevels.length === 0) {
    recommendations.push(
      player.category !== 'grade56'
        ? `Ready to level up! Try competing in the next grade category for tougher autonomous robotics challenges.`
        : `Perfect 20/20 Optimal Championship run! Try improving speed runs or mentoring classmates.`
    );
  }

  return {
    generatedAt: new Date().toISOString(),
    roomCode,
    roomName,
    entry,
    totalInCategory,
    percentileInCategory,
    rankTitle: getRankTitle(
      entry.levelsCompleted,
      entry.optimalCount,
      player.category
    ),
    conceptMastery,
    levelMatrix,
    strengths,
    recommendations,
  };
}

function escapeCsvCell(value: string | number | boolean | null): string {
  const str = value === null || value === undefined ? '' : String(value);
  // Prevent CSV formula injection when opened in Excel/Sheets
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildStandingsCsv(
  roomCode: string,
  players: PlayerRecord[]
): string {
  const entries = buildLeaderboardEntries(players);
  const playerMap = new Map(players.map((p) => [p.id, p]));

  const headers = [
    'Room Code',
    'Overall Rank',
    'Category Rank',
    'Category',
    'Player Name',
    'Status',
    'Levels Completed (/20)',
    'Optimal Stars',
    'Total Score',
    'Efficiency %',
    'Accuracy %',
    'First-Try Solves',
    'Total Attempts',
    'Total Solve Time (s)',
    'Rank Title',
    'Sequencing %',
    'Counted Loops %',
    'Until Loops %',
    'Conditionals If %',
    'Conditionals If-Else %',
  ];

  const rows = entries.map((e) => {
    const player = playerMap.get(e.playerId)!;
    const mastery = buildConceptMastery(player);
    const masteryByTag = new Map(mastery.map((m) => [m.concept, m.masteryPercent]));

    return [
      roomCode,
      e.rank,
      e.categoryRank,
      CATEGORY_MAP[e.category].gradeLabel,
      e.name,
      e.connected ? 'Online' : 'Offline',
      e.levelsCompleted,
      e.optimalCount,
      e.totalPoints,
      e.efficiencyPercent,
      e.accuracyPercent,
      e.firstTrySolves,
      e.totalAttempts,
      (e.totalTimeMs / 1000).toFixed(1),
      getRankTitle(e.levelsCompleted, e.optimalCount, e.category),
      masteryByTag.get('sequencing') ?? '',
      masteryByTag.get('counted_loops') ?? '',
      masteryByTag.get('until_loops') ?? '',
      masteryByTag.get('conditionals_if') ?? '',
      masteryByTag.get('conditionals_ifelse') ?? '',
    ].map(escapeCsvCell);
  });

  return [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join(
    '\r\n'
  );
}
