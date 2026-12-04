import { MatchTimerMode } from './types';

export const TIMER_PRESET_MINUTES = [0, 10, 15, 20, 30, 45, 60] as const;

/**
 * Allows an already-running robot animation started right before 00:00
 * to finish walking to the goal and record its attempt cleanly.
 */
export const BUZZER_BEATER_GRACE_MS = 12_000;

export interface RoomTimerConfigLike {
  waitForHostStart?: boolean;
  hostMatchStarted?: boolean;
  timerDurationMinutes?: number | null;
  timerMode?: MatchTimerMode;
  timerPaused?: boolean;
  timerPausedAt?: string | null;
  roomTimerStartedAt?: string | null;
  roomBonusSeconds?: number;
}

export interface PlayerTimerLike {
  joinedAt?: string;
  lastActiveAt?: string;
  timerStartedAt?: string | null;
  timerBonusSeconds?: number;
  timerCompletedAt?: string | null;
  levels?: Record<number, { status: string }>;
  levelsCompleted?: number;
}

export interface PlayerTimerState {
  enabled: boolean;
  mode: MatchTimerMode;
  durationMinutes: number;
  totalAllowedMs: number;
  remainingMs: number | null;
  elapsedMs: number;
  overtimeMs: number;
  isPaused: boolean;
  isExpired: boolean;
  isCompletedAll: boolean;
  waitingForStart: boolean;
}

export function sanitizeTimerDurationMinutes(
  value: unknown
): number | null {
  if (value === null || value === undefined || value === '' || value === false) {
    return null;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    return null;
  }
  return Math.max(1, Math.min(240, Math.round(num)));
}

export function isValidTimerMode(val: unknown): val is MatchTimerMode {
  return val === 'per_player' || val === 'shared_cutoff';
}

function hasCompletedAll20(player: PlayerTimerLike): boolean {
  if (typeof player.levelsCompleted === 'number') {
    return player.levelsCompleted >= 20;
  }
  if (player.levels) {
    let solved = 0;
    for (const rec of Object.values(player.levels)) {
      if (rec && (rec.status === 'passed' || rec.status === 'optimal')) {
        solved += 1;
      }
    }
    return solved >= 20;
  }
  return false;
}

export function computePlayerTimerState(
  room: RoomTimerConfigLike | null | undefined,
  player: PlayerTimerLike | null | undefined,
  effectiveNowMs: number = Date.now()
): PlayerTimerState {
  const durationMinutes = sanitizeTimerDurationMinutes(
    room?.timerDurationMinutes
  );
  const mode: MatchTimerMode =
    room?.timerMode === 'shared_cutoff' ? 'shared_cutoff' : 'per_player';
  const isCompletedAll = player ? hasCompletedAll20(player) : false;

  if (!durationMinutes || !player) {
    return {
      enabled: false,
      mode,
      durationMinutes: 0,
      totalAllowedMs: 0,
      remainingMs: null,
      elapsedMs: 0,
      overtimeMs: 0,
      isPaused: false,
      isExpired: false,
      isCompletedAll,
      waitingForStart: false,
    };
  }

  const bonusSec =
    (room?.roomBonusSeconds || 0) + (player.timerBonusSeconds || 0);
  const totalAllowedMs = Math.max(
    1_000,
    durationMinutes * 60_000 + bonusSec * 1_000
  );

  if (room?.waitForHostStart && !room?.hostMatchStarted) {
    return {
      enabled: true,
      mode,
      durationMinutes,
      totalAllowedMs,
      remainingMs: totalAllowedMs,
      elapsedMs: 0,
      overtimeMs: 0,
      isPaused: false,
      isExpired: false,
      isCompletedAll,
      waitingForStart: true,
    };
  }

  const isPaused = Boolean(room?.timerPaused && !isCompletedAll);
  const pausedAtMs =
    room?.timerPaused && room?.timerPausedAt
      ? Date.parse(room.timerPausedAt)
      : NaN;
  const completedAtMs =
    isCompletedAll && player.timerCompletedAt
      ? Date.parse(player.timerCompletedAt)
      : NaN;

  const clockMs = Number.isFinite(completedAtMs)
    ? completedAtMs
    : isPaused && Number.isFinite(pausedAtMs)
      ? pausedAtMs
      : effectiveNowMs;

  const anchorIso =
    mode === 'shared_cutoff'
      ? room?.roomTimerStartedAt ||
        player.timerStartedAt ||
        player.joinedAt ||
        player.lastActiveAt
      : player.timerStartedAt || player.joinedAt || player.lastActiveAt;

  const parsedStart = anchorIso ? Date.parse(anchorIso) : NaN;
  const startMs = Number.isFinite(parsedStart) ? parsedStart : clockMs;

  const elapsedMs = Math.max(0, clockMs - startMs);
  const rawDiff = totalAllowedMs - elapsedMs;
  const remainingMs = Math.max(0, rawDiff);
  const overtimeMs = rawDiff < 0 ? Math.abs(rawDiff) : 0;
  const isExpired = !isCompletedAll && remainingMs <= 0;

  return {
    enabled: true,
    mode,
    durationMinutes,
    totalAllowedMs,
    remainingMs,
    elapsedMs,
    overtimeMs,
    isPaused,
    isExpired,
    isCompletedAll,
    waitingForStart: false,
  };
}

export function formatCountdownMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '00:00';
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  if (totalSeconds >= 6000) {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
