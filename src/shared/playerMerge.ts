import { getLevel, getLevelsForCategory } from './levels';
import {
  GradeCategory,
  LevelProgressRecord,
  LiveTelemetry,
  PlayerRecord,
} from './types';

const STATUS_RANK: Record<LevelProgressRecord['status'], number> = {
  not_started: 0,
  attempted: 1,
  passed: 2,
  optimal: 3,
};

function isValidStatus(
  val: unknown
): val is LevelProgressRecord['status'] {
  return (
    val === 'not_started' ||
    val === 'attempted' ||
    val === 'passed' ||
    val === 'optimal'
  );
}

/**
 * Monotonically merges two LevelProgressRecord snapshots for the same level (1..20)
 * so solved missions (`passed` / `optimal`) and earned points NEVER regress across
 * multi-container serverless hops.
 */
export function mergeLevelProgressMonotonic(
  base: LevelProgressRecord,
  incoming: Partial<LevelProgressRecord> | undefined | null
): { merged: LevelProgressRecord; changed: boolean } {
  if (!incoming || typeof incoming !== 'object') {
    return { merged: base, changed: false };
  }

  const lvlNum = base.levelNumber;
  const incStatus: LevelProgressRecord['status'] = isValidStatus(incoming.status)
    ? incoming.status
    : 'not_started';

  const baseRank = STATUS_RANK[base.status];
  const incRank = STATUS_RANK[incStatus];
  const mergedStatus = incRank > baseRank ? incStatus : base.status;

  const minPointsForSolved = 100 + lvlNum * 5;
  const maxLegalPointsForLevel = 200 + lvlNum * 5;

  const rawIncPoints =
    typeof incoming.pointsEarned === 'number' &&
    Number.isFinite(incoming.pointsEarned)
      ? Math.max(0, Math.min(maxLegalPointsForLevel, Math.floor(incoming.pointsEarned)))
      : 0;

  let mergedPoints = Math.max(base.pointsEarned, rawIncPoints);
  if (
    (mergedStatus === 'passed' || mergedStatus === 'optimal') &&
    mergedPoints < minPointsForSolved
  ) {
    mergedPoints =
      mergedStatus === 'optimal'
        ? minPointsForSolved + 50
        : minPointsForSolved;
  }
  if (mergedStatus === 'not_started' || mergedStatus === 'attempted') {
    mergedPoints = 0;
  }

  const rawIncAttempts =
    typeof incoming.attempts === 'number' && Number.isFinite(incoming.attempts)
      ? Math.max(0, Math.min(999, Math.floor(incoming.attempts)))
      : 0;
  let mergedAttempts = Math.max(base.attempts, rawIncAttempts);
  if (
    (mergedStatus === 'passed' || mergedStatus === 'optimal' || mergedStatus === 'attempted') &&
    mergedAttempts < 1
  ) {
    mergedAttempts = 1;
  }

  const rawIncHints =
    typeof incoming.hintsUsed === 'number' && Number.isFinite(incoming.hintsUsed)
      ? Math.max(0, Math.min(99, Math.floor(incoming.hintsUsed)))
      : 0;
  const mergedHints = Math.max(base.hintsUsed, rawIncHints);

  const incBlocks =
    typeof incoming.bestBlocks === 'number' &&
    Number.isFinite(incoming.bestBlocks) &&
    incoming.bestBlocks > 0
      ? Math.floor(incoming.bestBlocks)
      : null;
  const mergedBestBlocks =
    base.bestBlocks !== null && incBlocks !== null
      ? Math.min(base.bestBlocks, incBlocks)
      : (base.bestBlocks ?? incBlocks);

  const incTime =
    typeof incoming.bestTimeMs === 'number' &&
    Number.isFinite(incoming.bestTimeMs) &&
    incoming.bestTimeMs > 0
      ? Math.floor(incoming.bestTimeMs)
      : null;
  const mergedBestTimeMs =
    base.bestTimeMs !== null && incTime !== null
      ? Math.min(base.bestTimeMs, incTime)
      : (base.bestTimeMs ?? incTime);

  const incCode =
    typeof incoming.lastCode === 'string'
      ? incoming.lastCode.slice(0, 4000)
      : '';
  const mergedCode =
    incRank > baseRank && incCode
      ? incCode
      : base.lastCode || incCode;

  const incCompletedAt =
    typeof incoming.completedAt === 'string' && incoming.completedAt
      ? incoming.completedAt
      : null;
  const mergedCompletedAt = base.completedAt || incCompletedAt;

  const changed =
    mergedStatus !== base.status ||
    mergedPoints !== base.pointsEarned ||
    mergedAttempts !== base.attempts ||
    mergedHints !== base.hintsUsed ||
    mergedBestBlocks !== base.bestBlocks ||
    mergedBestTimeMs !== base.bestTimeMs ||
    mergedCode !== base.lastCode ||
    mergedCompletedAt !== base.completedAt;

  if (!changed) {
    return { merged: base, changed: false };
  }

  return {
    changed: true,
    merged: {
      ...base,
      status: mergedStatus,
      pointsEarned: mergedPoints,
      attempts: mergedAttempts,
      hintsUsed: mergedHints,
      bestBlocks: mergedBestBlocks,
      bestTimeMs: mergedBestTimeMs,
      lastCode: mergedCode,
      completedAt: mergedCompletedAt,
    },
  };
}

/**
 * Merges two PlayerRecord objects monotonically across all 20 missions.
 */
export function mergePlayerRecordsMonotonic(
  base: PlayerRecord,
  incoming: Partial<PlayerRecord> | undefined | null,
  preferIncomingCurrentLevel = false
): { player: PlayerRecord; levelsChanged: boolean } {
  if (!incoming || typeof incoming !== 'object') {
    return { player: base, levelsChanged: false };
  }

  const catDefs = getLevelsForCategory(base.category);
  const nextLevels: Record<number, LevelProgressRecord> = { ...base.levels };
  let levelsChanged = false;

  for (const def of catDefs) {
    const lvl = def.levelNumber;
    const baseRec: LevelProgressRecord = nextLevels[lvl] ?? {
      levelNumber: lvl,
      status: 'not_started',
      bestBlocks: null,
      idealBlocks: def.idealUserBlocks,
      attempts: 0,
      hintsUsed: 0,
      bestTimeMs: null,
      pointsEarned: 0,
      lastCode: '',
      completedAt: null,
      concept: def.concept,
    };
    const incRec = incoming.levels?.[lvl];
    const { merged, changed } = mergeLevelProgressMonotonic(baseRec, incRec);
    nextLevels[lvl] = merged;
    if (changed) levelsChanged = true;
  }

  let highestSolved = 0;
  for (let i = 1; i <= 20; i++) {
    const st = nextLevels[i]?.status;
    if (st === 'passed' || st === 'optimal') {
      highestSolved = i;
    }
  }
  const frontierLevel =
    highestSolved >= 20 ? 20 : highestSolved > 0 ? highestSolved + 1 : 1;

  const incCurrentLvl =
    typeof incoming.currentLevel === 'number' &&
    Number.isFinite(incoming.currentLevel)
      ? Math.max(1, Math.min(20, Math.floor(incoming.currentLevel)))
      : base.currentLevel;

  const nextCurrentLevel = preferIncomingCurrentLevel
    ? incCurrentLvl
    : Math.min(20, Math.max(base.currentLevel, incCurrentLvl, frontierLevel));

  // Monotonically keep telemetry aligned with solved levels across Grade 1-2, 3-4, and 5-6!
  const baseTel = base.telemetry;
  const incTel = incoming.telemetry;
  let nextTelemetry: LiveTelemetry = baseTel;
  let telemetryChanged = false;

  const lvl20Rec = nextLevels[20];
  const isLvl20Solved =
    lvl20Rec?.status === 'optimal' || lvl20Rec?.status === 'passed';

  if (
    isLvl20Solved &&
    (baseTel.currentLevel < 20 ||
      (baseTel.liveStatus !== 'optimal' && baseTel.liveStatus !== 'passed'))
  ) {
    nextTelemetry = {
      ...baseTel,
      currentLevel: 20,
      liveStatus: lvl20Rec.status === 'optimal' ? 'optimal' : 'passed',
      liveBlockCount: lvl20Rec.bestBlocks ?? baseTel.liveBlockCount,
      liveCode: lvl20Rec.lastCode || baseTel.liveCode,
      currentLevelAttempts: lvl20Rec.attempts,
      currentLevelHints: lvl20Rec.hintsUsed,
      lastErrorMessage: null,
      updatedAt:
        incTel?.updatedAt && incTel.updatedAt > baseTel.updatedAt
          ? incTel.updatedAt
          : baseTel.updatedAt,
    };
    telemetryChanged = true;
  } else if (levelsChanged && baseTel.currentLevel < frontierLevel) {
    const focusRec = nextLevels[frontierLevel];
    const focusStatus =
      focusRec?.status === 'optimal'
        ? 'optimal'
        : focusRec?.status === 'passed'
          ? 'passed'
          : 'idle';
    nextTelemetry = {
      ...baseTel,
      currentLevel: frontierLevel,
      liveStatus: focusStatus,
      liveBlockCount: focusRec?.bestBlocks ?? 0,
      liveCode: focusRec?.lastCode || '',
      currentLevelAttempts: focusRec?.attempts ?? 0,
      currentLevelHints: focusRec?.hintsUsed ?? 0,
      lastErrorMessage: null,
    };
    telemetryChanged = true;
  } else if (
    incTel &&
    typeof incTel === 'object' &&
    incTel.updatedAt &&
    (!baseTel.updatedAt || incTel.updatedAt > baseTel.updatedAt) &&
    typeof incTel.currentLevel === 'number' &&
    incTel.currentLevel >= baseTel.currentLevel
  ) {
    nextTelemetry = {
      ...baseTel,
      ...incTel,
      currentLevel: Math.max(1, Math.min(20, Math.floor(incTel.currentLevel))),
    };
    telemetryChanged = true;
  }

  const nextTimerStartedAt = preferIncomingCurrentLevel
    ? incoming.timerStartedAt !== undefined
      ? incoming.timerStartedAt
      : base.timerStartedAt
    : base.timerStartedAt;
  const nextTimerBonusSeconds = preferIncomingCurrentLevel
    ? incoming.timerBonusSeconds !== undefined
      ? incoming.timerBonusSeconds
      : base.timerBonusSeconds
    : base.timerBonusSeconds;
  const nextTimerCompletedAt = preferIncomingCurrentLevel
    ? incoming.timerCompletedAt !== undefined
      ? incoming.timerCompletedAt
      : base.timerCompletedAt
    : isLvl20Solved && highestSolved >= 20
      ? base.timerCompletedAt ?? incoming.timerCompletedAt ?? null
      : base.timerCompletedAt;

  const timerFieldsChanged =
    nextTimerStartedAt !== base.timerStartedAt ||
    nextTimerBonusSeconds !== base.timerBonusSeconds ||
    nextTimerCompletedAt !== base.timerCompletedAt;

  if (
    !levelsChanged &&
    !telemetryChanged &&
    !timerFieldsChanged &&
    nextCurrentLevel === base.currentLevel
  ) {
    return { player: base, levelsChanged: false };
  }

  return {
    levelsChanged: levelsChanged || telemetryChanged,
    player: {
      ...base,
      currentLevel: nextCurrentLevel,
      timerStartedAt: nextTimerStartedAt,
      timerBonusSeconds: nextTimerBonusSeconds,
      timerCompletedAt: nextTimerCompletedAt,
      levels: nextLevels,
      telemetry: nextTelemetry,
    },
  };
}

/**
 * Produces a compact (~550B) backup payload containing only levels with activity
 * (`status !== 'not_started'`), safe to include on `/attempt`, `/join`, `/release`, and `/api/sync`.
 */
export function buildCompactPlayerBackup(
  player: PlayerRecord
): Partial<PlayerRecord> {
  const activeLevels: Record<number, LevelProgressRecord> = {};
  for (const [k, rec] of Object.entries(player.levels)) {
    if (rec && (rec.status !== 'not_started' || rec.attempts > 0)) {
      activeLevels[Number(k)] = rec;
    }
  }
  return {
    id: player.id,
    name: player.name,
    avatar: player.avatar,
    category: player.category,
    roomCode: player.roomCode,
    releasedByTeacher: Boolean(player.releasedByTeacher),
    currentLevel: player.currentLevel,
    joinedAt: player.joinedAt,
    timerStartedAt: player.timerStartedAt ?? null,
    timerCompletedAt: player.timerCompletedAt ?? null,
    levels: activeLevels,
    telemetry: player.telemetry,
  };
}

/**
 * Merges two compact player backups monotonically so the Admin browser accumulates
 * the highest-ever solved progress across all 3 grade divisions (`grade12`, `grade34`, `grade56`).
 */
export function mergeCompactBackupsMonotonic(
  prev: Partial<PlayerRecord> | undefined,
  next: Partial<PlayerRecord> | undefined
): Partial<PlayerRecord> | undefined {
  if (!next || !next.id) return prev;
  if (!prev || !prev.id || prev.category !== next.category) return next;

  const cat = next.category as GradeCategory;
  const catDefs = getLevelsForCategory(cat);
  const seedLevels: Record<number, LevelProgressRecord> = {};
  for (const def of catDefs) {
    seedLevels[def.levelNumber] = {
      levelNumber: def.levelNumber,
      status: 'not_started',
      bestBlocks: null,
      idealBlocks: def.idealUserBlocks,
      attempts: 0,
      hintsUsed: 0,
      bestTimeMs: null,
      pointsEarned: 0,
      lastCode: '',
      completedAt: null,
      concept: def.concept,
    };
  }

  const now = new Date().toISOString();
  const seed: PlayerRecord = {
    id: next.id,
    name: next.name || prev.name || 'Coder',
    avatar: next.avatar || prev.avatar || '🤖',
    category: cat,
    roomCode: next.roomCode || prev.roomCode || 'STEAM-101',
    isBot: false,
    releasedByTeacher: Boolean(prev.releasedByTeacher || next.releasedByTeacher),
    connected: false,
    currentLevel: prev.currentLevel || 1,
    joinedAt: prev.joinedAt || next.joinedAt || now,
    lastActiveAt: now,
    levels: seedLevels,
    telemetry:
      prev.telemetry ??
      next.telemetry ?? {
        currentLevel: 1,
        levelStartedAt: now,
        liveBlockCount: 0,
        liveCode: '',
        liveStatus: 'idle',
        lastErrorMessage: null,
        currentLevelAttempts: 0,
        currentLevelHints: 0,
        updatedAt: now,
      },
  };

  const afterPrev = mergePlayerRecordsMonotonic(seed, prev, false).player;
  const afterNext = mergePlayerRecordsMonotonic(afterPrev, next, false).player;
  return buildCompactPlayerBackup({
    ...afterNext,
    releasedByTeacher: Boolean(prev.releasedByTeacher || next.releasedByTeacher),
  });
}

/**
 * Applies a level run deterministically on the client using the exact same
 * scoring formula as `server/scoring.ts`, so even if a mobile Wi-Fi blip drops
 * an HTTP `/attempt` response, the completed star and earned points are never lost!
 */
export function applyLocalAttemptToPlayer(
  player: PlayerRecord,
  params: {
    levelNumber: number;
    passed: boolean;
    optimal: boolean;
    blocksUsed: number;
    durationMs: number;
    hintsUsed: number;
    code: string;
  }
): { player: PlayerRecord; pointsDelta: number; levelPoints: number } {
  const levelNum = Math.max(1, Math.min(20, Math.floor(params.levelNumber)));
  const levelDef = getLevel(player.category, levelNum);
  const prev: LevelProgressRecord = player.levels[levelNum] ?? {
    levelNumber: levelNum,
    status: 'not_started',
    bestBlocks: null,
    idealBlocks: levelDef.idealUserBlocks,
    attempts: 0,
    hintsUsed: 0,
    bestTimeMs: null,
    pointsEarned: 0,
    lastCode: '',
    completedAt: null,
    concept: levelDef.concept,
  };

  const nextAttempts = prev.attempts + 1;
  const totalHints = Math.max(prev.hintsUsed, Math.max(0, params.hintsUsed));
  const safeDuration = Math.max(500, Math.min(3600_000, params.durationMs));
  const safeBlocks = Math.max(0, Math.floor(params.blocksUsed));

  let earnedPoints = 0;
  if (params.passed) {
    const basePoints = 100 + levelNum * 5;
    const optimalBonus = params.optimal ? 50 : 0;
    const firstTryBonus = nextAttempts === 1 && totalHints === 0 ? 25 : 0;
    const seconds = Math.max(1, safeDuration / 1000);
    const speedBonus =
      seconds <= 20
        ? 25
        : seconds >= 180
          ? 0
          : Math.round(((180 - seconds) / 160) * 25);
    const hintPenalty = Math.min(30, totalHints * 10);
    earnedPoints = Math.max(
      basePoints,
      basePoints + optimalBonus + firstTryBonus + speedBonus - hintPenalty
    );
  }

  let nextStatus = prev.status;
  if (params.optimal && params.passed) {
    nextStatus = 'optimal';
  } else if (params.passed && prev.status !== 'optimal') {
    nextStatus = 'passed';
  } else if (!params.passed && prev.status === 'not_started') {
    nextStatus = 'attempted';
  }

  const bestPoints = Math.max(prev.pointsEarned, earnedPoints);
  const pointsDelta = Math.max(0, bestPoints - prev.pointsEarned);
  const bestBlocks = params.passed
    ? prev.bestBlocks === null
      ? safeBlocks
      : Math.min(prev.bestBlocks, safeBlocks)
    : prev.bestBlocks;
  const bestTimeMs = params.passed
    ? prev.bestTimeMs === null
      ? safeDuration
      : Math.min(prev.bestTimeMs, safeDuration)
    : prev.bestTimeMs;

  const now = new Date().toISOString();
  const updatedLevel: LevelProgressRecord = {
    ...prev,
    status: nextStatus,
    bestBlocks,
    idealBlocks: levelDef.idealUserBlocks,
    attempts: nextAttempts,
    hintsUsed: totalHints,
    bestTimeMs,
    pointsEarned: bestPoints,
    lastCode: (params.code || '').slice(0, 4000),
    completedAt: params.passed ? prev.completedAt ?? now : prev.completedAt,
    concept: levelDef.concept,
  };

  const nextLevelFocus =
    params.passed && levelNum < 20
      ? Math.max(player.currentLevel, levelNum + 1)
      : Math.max(player.currentLevel, levelNum);

  return {
    pointsDelta,
    levelPoints: bestPoints,
    player: {
      ...player,
      currentLevel: nextLevelFocus,
      lastActiveAt: now,
      levels: {
        ...player.levels,
        [levelNum]: updatedLevel,
      },
    },
  };
}
