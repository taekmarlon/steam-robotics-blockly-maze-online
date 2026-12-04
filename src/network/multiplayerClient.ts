import { CATEGORY_MAP, getLevel } from '../shared/levels';
import {
  buildCompactPlayerBackup,
  mergeCompactBackupsMonotonic,
} from '../shared/playerMerge';
import {
  AdminLevelGuide,
  AdminMonitorSnapshot,
  AdminPlayerMonitorItem,
  ALL_ROOMS_CODE,
  GradeCategory,
  LeaderboardEntry,
  LivePlayerStatus,
  MatchTimerMode,
  PlayerRecord,
  PlayerStandingReport,
  RoomBackupMeta,
  RoomSnapshot,
  RoomSummaryItem,
} from '../shared/types';

// Monotonic Admin & Leaderboard cache across Grade 1-2, Grade 3-4, and Grade 5-6 so completed
// levels (1..20) & points never drop backward on Release or multi-container polls!
const adminKnownBackupsCache = new Map<string, Partial<PlayerRecord>>();
const adminKnownItemCache = new Map<string, AdminPlayerMonitorItem>();
const knownLeaderboardEntryCache = new Map<string, LeaderboardEntry>();
const adminKnownResetByRoom = new Map<string, string>();

function clearAdminKnownCacheForRoom(
  roomCode: string,
  categoryOnly?: GradeCategory | null
): void {
  const prefix = `${roomCode.trim().toUpperCase()}:`;
  for (const [k, v] of adminKnownBackupsCache.entries()) {
    if (k.startsWith(prefix) && (!categoryOnly || v.category === categoryOnly)) {
      adminKnownBackupsCache.delete(k);
      adminKnownItemCache.delete(k);
    }
  }
  for (const [k, e] of knownLeaderboardEntryCache.entries()) {
    if (k.startsWith(prefix) && (!categoryOnly || e.category === categoryOnly)) {
      knownLeaderboardEntryCache.delete(k);
    }
  }
}

function getKnownAdminBackupsPayload(
  roomCode?: string
): Array<Partial<PlayerRecord>> {
  const norm = roomCode?.trim().toUpperCase();
  const out: Array<Partial<PlayerRecord>> = [];
  for (const [k, backup] of adminKnownBackupsCache.entries()) {
    if (!norm || norm === ALL_ROOMS_CODE || k.startsWith(`${norm}:`)) {
      out.push(backup);
    }
  }
  return out;
}

function ingestAndStabilizeMonitor(
  monitor: AdminMonitorSnapshot
): AdminMonitorSnapshot {
  if (
    !monitor.isMultiRoomAggregate &&
    monitor.lastResetAt &&
    adminKnownResetByRoom.get(monitor.roomCode) !== monitor.lastResetAt
  ) {
    adminKnownResetByRoom.set(monitor.roomCode, monitor.lastResetAt);
    clearAdminKnownCacheForRoom(monitor.roomCode);
  }

  let anyUpgraded = false;
  const seenKeys = new Set<string>();
  const stabilizedPlayers: AdminPlayerMonitorItem[] = monitor.players.map(
    (item) => {
      const key = `${item.entry.roomCode}:${item.entry.playerId}`;
      seenKeys.add(key);
      if (item.entry.isBot) return item;

      const prevBackup = adminKnownBackupsCache.get(key);
      const mergedBackup = mergeCompactBackupsMonotonic(
        prevBackup,
        item.compactBackup
      );
      if (mergedBackup) {
        adminKnownBackupsCache.set(key, mergedBackup);
      }

      const prevItem = adminKnownItemCache.get(key);
      if (
        !prevItem ||
        item.entry.levelsCompleted > prevItem.entry.levelsCompleted ||
        (item.entry.levelsCompleted === prevItem.entry.levelsCompleted &&
          item.entry.totalPoints >= prevItem.entry.totalPoints)
      ) {
        adminKnownItemCache.set(key, item);
        return item;
      }

      // Server node lagged behind what Admin already saw (e.g. L17 vs L20) -> preserve monotonic best!
      anyUpgraded = true;
      const mergedStatuses = item.levelStatuses.map((st, idx) => {
        const pSt = prevItem.levelStatuses[idx] ?? 'not_started';
        const rank = (s: string) =>
          s === 'optimal' ? 3 : s === 'passed' ? 2 : s === 'attempted' ? 1 : 0;
        return rank(pSt) > rank(st) ? pSt : st;
      });
      const isReleased = Boolean(
        item.entry.releasedByTeacher || prevItem.entry.releasedByTeacher
      );
      const bestLvlNum = Math.max(
        item.telemetry.currentLevel,
        prevItem.telemetry.currentLevel
      );
      const bestDef = getLevel(item.entry.category, bestLvlNum);

      const upgraded: AdminPlayerMonitorItem = {
        ...prevItem,
        entry: {
          ...prevItem.entry,
          connected: isReleased ? false : item.entry.connected,
          releasedByTeacher: isReleased,
          totalPoints: Math.max(
            prevItem.entry.totalPoints,
            item.entry.totalPoints
          ),
          levelsCompleted: Math.max(
            prevItem.entry.levelsCompleted,
            item.entry.levelsCompleted
          ),
          optimalCount: Math.max(
            prevItem.entry.optimalCount,
            item.entry.optimalCount
          ),
          totalAttempts: Math.max(
            prevItem.entry.totalAttempts,
            item.entry.totalAttempts
          ),
          timerStartedAt:
            item.entry.timerStartedAt ?? prevItem.entry.timerStartedAt ?? null,
          timerBonusSeconds: Math.max(
            item.entry.timerBonusSeconds ?? 0,
            prevItem.entry.timerBonusSeconds ?? 0
          ),
          timerCompletedAt:
            item.entry.timerCompletedAt ??
            prevItem.entry.timerCompletedAt ??
            null,
        },
        telemetry:
          prevItem.telemetry.currentLevel >= item.telemetry.currentLevel
            ? prevItem.telemetry
            : item.telemetry,
        currentLevelTitle: bestDef.title,
        currentLevelIdealBlocks: bestDef.idealUserBlocks,
        currentLevelConcept: bestDef.concept,
        levelStatuses: mergedStatuses,
        compactBackup: mergedBackup,
      };
      adminKnownItemCache.set(key, upgraded);
      return upgraded;
    }
  );

  // Also include cached players for this room if a cold serverless-tmp node missed them momentarily
  if (!monitor.lastResetAt) {
    for (const [key, cachedItem] of adminKnownItemCache.entries()) {
      const matchesRoom =
        monitor.isMultiRoomAggregate ||
        key.startsWith(`${monitor.roomCode}:`);
      if (matchesRoom && !seenKeys.has(key)) {
        anyUpgraded = true;
        stabilizedPlayers.push(cachedItem);
      }
    }
  }

  if (!anyUpgraded) return monitor;

  stabilizedPlayers.sort((a, b) => b.entry.totalPoints - a.entry.totalPoints);
  const totalPlayers = stabilizedPlayers.length;
  const onlinePlayers = stabilizedPlayers.filter(
    (p) => p.entry.connected
  ).length;
  const needingHelpCount = stabilizedPlayers.filter((p) => p.needsHelp).length;
  const totalRunsSubmitted = stabilizedPlayers.reduce(
    (acc, p) => acc + p.entry.totalAttempts,
    0
  );
  const avgCompletionPercent =
    totalPlayers > 0
      ? Math.round(
          (stabilizedPlayers.reduce(
            (acc, p) => acc + p.entry.levelsCompleted / 20,
            0
          ) /
            totalPlayers) *
            100
        )
      : 0;
  const calcCat = (cat: GradeCategory) => {
    const sub = stabilizedPlayers.filter((p) => p.entry.category === cat);
    return {
      total: sub.length,
      online: sub.filter((p) => p.entry.connected).length,
      avgCompleted:
        sub.length > 0
          ? Math.round(
              (sub.reduce((a, p) => a + p.entry.levelsCompleted, 0) /
                sub.length) *
                10
            ) / 10
          : 0,
    };
  };
  void CATEGORY_MAP;

  return {
    ...monitor,
    summary: {
      totalPlayers,
      onlinePlayers,
      needingHelpCount,
      totalRunsSubmitted,
      avgCompletionPercent,
      byCategory: {
        grade12: calcCat('grade12'),
        grade34: calcCat('grade34'),
        grade56: calcCat('grade56'),
      },
    },
    players: stabilizedPlayers,
  };
}

function ingestAndStabilizeSnapshot(snapshot: RoomSnapshot): RoomSnapshot {
  if (
    !snapshot.isMultiRoomAggregate &&
    snapshot.lastResetAt &&
    adminKnownResetByRoom.get(snapshot.roomCode) !== snapshot.lastResetAt
  ) {
    adminKnownResetByRoom.set(snapshot.roomCode, snapshot.lastResetAt);
    clearAdminKnownCacheForRoom(snapshot.roomCode);
  }

  let changed = false;
  const seen = new Set<string>();
  const mergedBoard: LeaderboardEntry[] = snapshot.leaderboard.map((entry) => {
    const key = `${entry.roomCode}:${entry.playerId}`;
    seen.add(key);
    if (entry.isBot) return entry;
    const prev = knownLeaderboardEntryCache.get(key);
    if (
      !prev ||
      entry.levelsCompleted > prev.levelsCompleted ||
      (entry.levelsCompleted === prev.levelsCompleted &&
        entry.totalPoints >= prev.totalPoints)
    ) {
      knownLeaderboardEntryCache.set(key, entry);
      return entry;
    }
    changed = true;
    const isReleased = Boolean(entry.releasedByTeacher || prev.releasedByTeacher);
    const upgraded: LeaderboardEntry = {
      ...prev,
      connected: isReleased ? false : entry.connected,
      releasedByTeacher: isReleased,
      levelsCompleted: Math.max(prev.levelsCompleted, entry.levelsCompleted),
      optimalCount: Math.max(prev.optimalCount, entry.optimalCount),
      totalPoints: Math.max(prev.totalPoints, entry.totalPoints),
      totalAttempts: Math.max(prev.totalAttempts, entry.totalAttempts),
      currentLevel: Math.max(prev.currentLevel, entry.currentLevel),
      timerStartedAt: entry.timerStartedAt ?? prev.timerStartedAt ?? null,
      timerBonusSeconds: Math.max(
        entry.timerBonusSeconds ?? 0,
        prev.timerBonusSeconds ?? 0
      ),
      timerCompletedAt: entry.timerCompletedAt ?? prev.timerCompletedAt ?? null,
    };
    knownLeaderboardEntryCache.set(key, upgraded);
    return upgraded;
  });

  if (!snapshot.lastResetAt) {
    for (const [key, cached] of knownLeaderboardEntryCache.entries()) {
      const matches =
        snapshot.isMultiRoomAggregate ||
        key.startsWith(`${snapshot.roomCode}:`);
      if (matches && !seen.has(key)) {
        changed = true;
        mergedBoard.push(cached);
      }
    }
  }

  if (!changed) return snapshot;

  mergedBoard.sort((a, b) => b.totalPoints - a.totalPoints);
  const catCounts: Record<GradeCategory, number> = {
    grade12: 0,
    grade34: 0,
    grade56: 0,
  };
  const ranked = mergedBoard.map((e, i) => {
    catCounts[e.category] += 1;
    return {
      ...e,
      rank: i + 1,
      categoryRank: catCounts[e.category],
    };
  });

  return {
    ...snapshot,
    playerCount: ranked.length,
    leaderboard: ranked,
    categoryStandings: {
      grade12: ranked.filter((e) => e.category === 'grade12'),
      grade34: ranked.filter((e) => e.category === 'grade34'),
      grade56: ranked.filter((e) => e.category === 'grade56'),
    },
  };
}

export interface JoinResponse {
  player: PlayerRecord;
  snapshot: RoomSnapshot;
}

export interface AttemptResponse {
  player: PlayerRecord;
  pointsDelta: number;
  levelPoints: number;
  snapshot: RoomSnapshot;
}

export async function fetchRooms(adminToken?: string | null): Promise<{
  rooms: RoomSummaryItem[];
  activeDefaultRoom: {
    roomCode: string;
    roomName: string;
    waitForHostStart: boolean;
    hostMatchStarted: boolean;
  };
  lanUrls: string[];
}> {
  const headers: Record<string, string> = {};
  if (adminToken) {
    headers.Authorization = `Bearer ${adminToken}`;
  }
  const res = await fetch('/api/rooms', { headers, cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to load rooms');
  return res.json();
}

export async function createRoom(params: {
  roomCode?: string;
  roomName: string;
  setActiveDefault?: boolean;
  waitForHostStart?: boolean;
  lockedCategory?: GradeCategory | null;
  timerDurationMinutes?: number | null;
  timerMode?: MatchTimerMode;
  adminToken: string;
}): Promise<{
  roomCode: string;
  roomName: string;
  rooms: RoomSummaryItem[];
  snapshot: RoomSnapshot;
  monitor: AdminMonitorSnapshot;
}> {
  const res = await fetch('/api/rooms', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.adminToken}`,
    },
    body: JSON.stringify({
      roomCode: params.roomCode || '',
      roomName: params.roomName,
      setActiveDefault: params.setActiveDefault ?? true,
      waitForHostStart: Boolean(params.waitForHostStart),
      lockedCategory: params.lockedCategory ?? null,
      timerDurationMinutes: params.timerDurationMinutes ?? null,
      timerMode: params.timerMode ?? 'per_player',
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Failed to create room' }));
    throw new Error(err.error || 'Failed to create room');
  }
  return res.json();
}

export async function createDivisionRoomsPack(params: {
  eventPrefix?: string;
  codePrefix?: string;
  waitForHostStart?: boolean;
  timerDurationMinutes?: number | null;
  timerMode?: MatchTimerMode;
  adminToken: string;
}): Promise<{
  createdCodes: string[];
  roomCode: string;
  rooms: RoomSummaryItem[];
  snapshot: RoomSnapshot;
  monitor: AdminMonitorSnapshot;
}> {
  const res = await fetch('/api/admin/rooms-pack', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.adminToken}`,
    },
    body: JSON.stringify({
      eventPrefix: params.eventPrefix,
      codePrefix: params.codePrefix,
      waitForHostStart: Boolean(params.waitForHostStart),
      timerDurationMinutes: params.timerDurationMinutes ?? null,
      timerMode: params.timerMode ?? 'per_player',
    }),
  });
  if (!res.ok) {
    const err = await res
      .json()
      .catch(() => ({ error: 'Failed to create 3 division links' }));
    throw new Error(err.error || 'Failed to create 3 division links');
  }
  return res.json();
}

export async function joinRoom(params: {
  roomCode: string;
  name: string;
  avatar: string;
  category: GradeCategory;
  playerId?: string;
  isSessionResume?: boolean;
  roomName?: string;
  lockedCategory?: GradeCategory | null;
  waitForHostStart?: boolean;
  playerBackup?: Partial<PlayerRecord>;
}): Promise<JoinResponse> {
  const res = await fetch(
    `/api/rooms/${encodeURIComponent(params.roomCode)}/join`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: params.name,
        avatar: params.avatar,
        category: params.category,
        playerId: params.playerId,
        isSessionResume: Boolean(params.isSessionResume),
        roomName: params.roomName,
        lockedCategory: params.lockedCategory ?? null,
        waitForHostStart: params.waitForHostStart,
        playerBackup: params.playerBackup,
      }),
    }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Join failed' }));
    throw new Error(err.error || 'Join failed');
  }
  return res.json();
}

export async function fetchRoomSnapshot(
  roomCode: string,
  hints?: {
    roomName?: string | null;
    lockedCategory?: GradeCategory | null;
    waitForHostStart?: boolean;
  }
): Promise<RoomSnapshot> {
  const qs = new URLSearchParams();
  if (hints?.roomName?.trim()) qs.set('title', hints.roomName.trim());
  if (hints?.lockedCategory) qs.set('div', hints.lockedCategory);
  if (hints?.waitForHostStart) qs.set('gate', '1');
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await fetch(
    `/api/rooms/${encodeURIComponent(roomCode)}/snapshot${suffix}`,
    { cache: 'no-store' }
  );
  if (!res.ok) throw new Error('Failed to load room snapshot');
  const snap = (await res.json()) as RoomSnapshot;
  return ingestAndStabilizeSnapshot(snap);
}

export async function submitLevelAttempt(params: {
  roomCode: string;
  playerId: string;
  levelNumber: number;
  passed: boolean;
  optimal: boolean;
  blocksUsed: number;
  durationMs: number;
  hintsUsed: number;
  code: string;
  failureStatus?: LivePlayerStatus;
  errorMessage?: string | null;
  playerBackup?: PlayerRecord;
}): Promise<AttemptResponse> {
  const res = await fetch(
    `/api/rooms/${encodeURIComponent(params.roomCode)}/attempt`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId: params.playerId,
        levelNumber: params.levelNumber,
        passed: params.passed,
        optimal: params.optimal,
        blocksUsed: params.blocksUsed,
        durationMs: params.durationMs,
        hintsUsed: params.hintsUsed,
        code: params.code,
        failureStatus: params.failureStatus,
        errorMessage: params.errorMessage,
        playerBackup: params.playerBackup,
      }),
    }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Submit failed' }));
    throw new Error(err.error || 'Submit failed');
  }
  return res.json();
}

export async function fetchPlayerReport(
  roomCode: string,
  playerId: string,
  adminToken?: string | null
): Promise<PlayerStandingReport> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (adminToken) {
    headers.Authorization = `Bearer ${adminToken}`;
  }
  const knownPlayersBackup = adminToken
    ? getKnownAdminBackupsPayload(roomCode)
    : undefined;
  let localPlayerBackup: Partial<PlayerRecord> | undefined;
  if (!adminToken && typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem('steam_robotics_arena_session_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as {
          playerId?: string;
          playerBackup?: Partial<PlayerRecord>;
        };
        if (parsed.playerId === playerId && parsed.playerBackup) {
          localPlayerBackup = parsed.playerBackup;
        }
      }
    } catch {
      // Ignore storage read error
    }
  }
  const res = await fetch(
    `/api/rooms/${encodeURIComponent(roomCode)}/players/${encodeURIComponent(playerId)}/report`,
    {
      method: 'POST',
      headers,
      cache: 'no-store',
      body: JSON.stringify({
        knownPlayersBackup:
          knownPlayersBackup && knownPlayersBackup.length > 0
            ? knownPlayersBackup
            : undefined,
        playerBackup: localPlayerBackup,
      }),
    }
  );
  if (!res.ok) throw new Error('Failed to load standing report');
  return res.json();
}

export async function seedDemoBots(
  roomCode: string,
  adminToken: string
): Promise<RoomSnapshot> {
  const res = await fetch(
    `/api/rooms/${encodeURIComponent(roomCode)}/demo-bots`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    }
  );
  if (!res.ok) throw new Error('Admin PIN required to seed demo competitors');
  const data = await res.json();
  return data.snapshot;
}

export async function resetRoomScores(
  roomCode: string,
  adminToken: string
): Promise<RoomSnapshot> {
  const res = await fetch(
    `/api/rooms/${encodeURIComponent(roomCode)}/reset`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    }
  );
  if (!res.ok) throw new Error('Admin PIN required to reset room');
  clearAdminKnownCacheForRoom(roomCode);
  const data = await res.json();
  return data.snapshot;
}

export function getCsvExportUrl(
  roomCode: string,
  adminToken: string
): string {
  return `/api/rooms/${encodeURIComponent(roomCode)}/export.csv?token=${encodeURIComponent(adminToken)}`;
}

// ============================================================
// Admin / Teacher / Host Authenticated Client API
// ============================================================

export async function loginAdmin(pin: string): Promise<string> {
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Invalid PIN' }));
    throw new Error(err.error || 'Invalid Teacher / Admin PIN');
  }
  const data = (await res.json()) as { token: string };
  return data.token;
}

export async function verifyAdminToken(token: string): Promise<boolean> {
  const res = await fetch('/api/admin/verify', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.ok;
}

export async function fetchAdminMonitor(
  roomCode: string,
  adminToken: string
): Promise<AdminMonitorSnapshot> {
  const res = await fetch(
    `/api/admin/rooms/${encodeURIComponent(roomCode)}/monitor`,
    {
      headers: { Authorization: `Bearer ${adminToken}` },
      cache: 'no-store',
    }
  );
  if (!res.ok) {
    throw new Error('Admin authentication required');
  }
  const mon = (await res.json()) as AdminMonitorSnapshot;
  return ingestAndStabilizeMonitor(mon);
}

export async function fetchAdminGuides(
  category: GradeCategory,
  adminToken: string
): Promise<AdminLevelGuide[]> {
  const res = await fetch(
    `/api/admin/guides/${encodeURIComponent(category)}`,
    {
      headers: { Authorization: `Bearer ${adminToken}` },
    }
  );
  if (!res.ok) {
    throw new Error('Unable to load teacher answer guide');
  }
  const data = (await res.json()) as { guides: AdminLevelGuide[] };
  return data.guides;
}

export async function fetchAdminLevelGuide(
  category: GradeCategory,
  levelNumber: number,
  adminToken: string
): Promise<AdminLevelGuide> {
  const res = await fetch(
    `/api/admin/guides/${encodeURIComponent(category)}/${levelNumber}`,
    {
      headers: { Authorization: `Bearer ${adminToken}` },
    }
  );
  if (!res.ok) {
    throw new Error('Unable to load complete teacher hint');
  }
  return res.json();
}

export async function unlockStationWithPin(params: {
  roomCode: string;
  pin: string;
  playerId: string;
  removeRecord?: boolean;
}): Promise<RoomSnapshot> {
  const res = await fetch(
    `/api/rooms/${encodeURIComponent(params.roomCode)}/station-unlock`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pin: params.pin,
        playerId: params.playerId,
        removeRecord: Boolean(params.removeRecord),
      }),
    }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Invalid Teacher PIN' }));
    throw new Error(err.error || 'Invalid Teacher / Admin PIN');
  }
  const data = (await res.json()) as { snapshot: RoomSnapshot };
  return data.snapshot;
}

export async function setAdminStationLock(
  roomCode: string,
  enabled: boolean,
  adminToken: string
): Promise<{ monitor: AdminMonitorSnapshot; snapshot: RoomSnapshot }> {
  const res = await fetch(
    `/api/admin/rooms/${encodeURIComponent(roomCode)}/station-lock`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ enabled }),
    }
  );
  if (!res.ok) throw new Error('Failed to update station lock');
  return res.json();
}

export async function releaseAllStationsNextHeat(
  roomCode: string,
  confirmation: string,
  adminToken: string
): Promise<{
  heatNumber: number;
  monitor: AdminMonitorSnapshot;
  snapshot: RoomSnapshot;
}> {
  const knownPlayersBackup = getKnownAdminBackupsPayload(roomCode);
  const res = await fetch(
    `/api/admin/rooms/${encodeURIComponent(roomCode)}/release-all-stations`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ confirmation, knownPlayersBackup }),
    }
  );
  if (!res.ok) {
    const err = await res
      .json()
      .catch(() => ({ error: 'Failed to release stations for next heat' }));
    throw new Error(err.error || 'Failed to release stations for next heat');
  }
  const data = (await res.json()) as {
    heatNumber: number;
    monitor: AdminMonitorSnapshot;
    snapshot: RoomSnapshot;
  };
  return {
    ...data,
    monitor: ingestAndStabilizeMonitor(data.monitor),
  };
}

export async function releaseSinglePlayerStation(params: {
  roomCode: string;
  playerId: string;
  removeRecord?: boolean;
  adminToken: string;
}): Promise<{ monitor: AdminMonitorSnapshot; snapshot: RoomSnapshot }> {
  if (params.removeRecord) {
    const key = `${params.roomCode.trim().toUpperCase()}:${params.playerId}`;
    adminKnownBackupsCache.delete(key);
    adminKnownItemCache.delete(key);
  }
  const knownPlayersBackup = params.removeRecord
    ? undefined
    : getKnownAdminBackupsPayload(params.roomCode);
  const res = await fetch(
    `/api/admin/rooms/${encodeURIComponent(params.roomCode)}/players/${encodeURIComponent(params.playerId)}/release`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.adminToken}`,
      },
      body: JSON.stringify({
        removeRecord: Boolean(params.removeRecord),
        knownPlayersBackup,
      }),
    }
  );
  if (!res.ok) throw new Error('Failed to release player station');
  const data = (await res.json()) as {
    monitor: AdminMonitorSnapshot;
    snapshot: RoomSnapshot;
  };
  return {
    ...data,
    monitor: ingestAndStabilizeMonitor(data.monitor),
  };
}

export async function setActiveDefaultRoom(
  roomCode: string,
  adminToken: string
): Promise<{
  rooms: RoomSummaryItem[];
  monitor: AdminMonitorSnapshot;
  snapshot: RoomSnapshot;
}> {
  const res = await fetch(
    `/api/admin/rooms/${encodeURIComponent(roomCode)}/set-default`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    }
  );
  if (!res.ok) {
    const err = await res
      .json()
      .catch(() => ({ error: 'Unable to set active default room' }));
    throw new Error(err.error || 'Unable to set active default room');
  }
  return res.json();
}

export async function setHostStartGate(
  roomCode: string,
  params: { waitForHostStart?: boolean; hostMatchStarted?: boolean },
  adminToken: string
): Promise<{
  rooms: RoomSummaryItem[];
  monitor: AdminMonitorSnapshot;
  snapshot: RoomSnapshot;
}> {
  const res = await fetch(
    `/api/admin/rooms/${encodeURIComponent(roomCode)}/host-start-gate`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(params),
    }
  );
  if (!res.ok) throw new Error('Failed to update Host Start Gate');
  return res.json();
}

export async function configureRoomMatchTimer(
  roomCode: string,
  params: {
    timerDurationMinutes?: number | null;
    timerMode?: MatchTimerMode;
    startMatchNow?: boolean;
    holdBeforeStart?: boolean;
  },
  adminToken: string
): Promise<{
  rooms: RoomSummaryItem[];
  monitor: AdminMonitorSnapshot;
  snapshot: RoomSnapshot;
}> {
  const knownPlayersBackup = getKnownAdminBackupsPayload(roomCode);
  const res = await fetch(
    `/api/admin/rooms/${encodeURIComponent(roomCode)}/timer`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ ...params, knownPlayersBackup }),
    }
  );
  if (!res.ok) throw new Error('Failed to update match timer');
  const data = (await res.json()) as {
    rooms: RoomSummaryItem[];
    monitor: AdminMonitorSnapshot;
    snapshot: RoomSnapshot;
  };
  return {
    ...data,
    monitor: ingestAndStabilizeMonitor(data.monitor),
    snapshot: ingestAndStabilizeSnapshot(data.snapshot),
  };
}

export async function setAdminRoomTimerPaused(
  roomCode: string,
  paused: boolean,
  adminToken: string
): Promise<{
  rooms: RoomSummaryItem[];
  monitor: AdminMonitorSnapshot;
  snapshot: RoomSnapshot;
}> {
  const knownPlayersBackup = getKnownAdminBackupsPayload(roomCode);
  const res = await fetch(
    `/api/admin/rooms/${encodeURIComponent(roomCode)}/timer-pause`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ paused, knownPlayersBackup }),
    }
  );
  if (!res.ok) throw new Error('Failed to pause/resume match timer');
  const data = (await res.json()) as {
    rooms: RoomSummaryItem[];
    monitor: AdminMonitorSnapshot;
    snapshot: RoomSnapshot;
  };
  return {
    ...data,
    monitor: ingestAndStabilizeMonitor(data.monitor),
    snapshot: ingestAndStabilizeSnapshot(data.snapshot),
  };
}

export async function addAdminBonusTime(
  roomCode: string,
  params: { addSeconds: number; playerId?: string },
  adminToken: string
): Promise<{
  rooms: RoomSummaryItem[];
  monitor: AdminMonitorSnapshot;
  snapshot: RoomSnapshot;
}> {
  const knownPlayersBackup = getKnownAdminBackupsPayload(roomCode);
  const res = await fetch(
    `/api/admin/rooms/${encodeURIComponent(roomCode)}/timer-bonus`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ ...params, knownPlayersBackup }),
    }
  );
  if (!res.ok) throw new Error('Failed to add bonus time');
  const data = (await res.json()) as {
    rooms: RoomSummaryItem[];
    monitor: AdminMonitorSnapshot;
    snapshot: RoomSnapshot;
  };
  return {
    ...data,
    monitor: ingestAndStabilizeMonitor(data.monitor),
    snapshot: ingestAndStabilizeSnapshot(data.snapshot),
  };
}

export async function openRehearsalRoom(adminToken: string): Promise<{
  roomCode: string;
  rooms: RoomSummaryItem[];
  monitor: AdminMonitorSnapshot;
  snapshot: RoomSnapshot;
}> {
  const res = await fetch('/api/admin/rehearsal-room', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  if (!res.ok) throw new Error('Failed to open rehearsal room');
  return res.json();
}

export async function safeResetTournamentRoom(params: {
  roomCode: string;
  pin: string;
  confirmation: string;
  newRoomName?: string;
  categoryOnly?: GradeCategory | null;
  adminToken: string;
}): Promise<{
  backup: RoomBackupMeta;
  rooms: RoomSummaryItem[];
  backups: RoomBackupMeta[];
  monitor: AdminMonitorSnapshot;
  snapshot: RoomSnapshot;
}> {
  const res = await fetch(
    `/api/admin/rooms/${encodeURIComponent(params.roomCode)}/safe-reset`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.adminToken}`,
      },
      body: JSON.stringify({
        pin: params.pin,
        confirmation: params.confirmation,
        newRoomName: params.newRoomName,
        categoryOnly: params.categoryOnly ?? null,
      }),
    }
  );
  if (!res.ok) {
    const err = await res
      .json()
      .catch(() => ({ error: 'Failed to reset room safely' }));
    throw new Error(err.error || 'Failed to reset room safely');
  }
  clearAdminKnownCacheForRoom(params.roomCode, params.categoryOnly);
  return res.json();
}

export async function createManualRoomBackup(
  roomCode: string,
  adminToken: string
): Promise<{ backup: RoomBackupMeta; backups: RoomBackupMeta[] }> {
  const res = await fetch(
    `/api/admin/rooms/${encodeURIComponent(roomCode)}/backup`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    }
  );
  if (!res.ok) throw new Error('Failed to create backup');
  return res.json();
}

export async function fetchAdminBackups(
  adminToken: string,
  roomCodeFilter?: string
): Promise<RoomBackupMeta[]> {
  const qs = roomCodeFilter
    ? `?room=${encodeURIComponent(roomCodeFilter)}`
    : '';
  const res = await fetch(`/api/admin/backups${qs}`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  if (!res.ok) throw new Error('Failed to load backups');
  const data = (await res.json()) as { backups: RoomBackupMeta[] };
  return data.backups;
}

export function getBackupCsvExportUrl(
  backupId: string,
  adminToken: string
): string {
  return `/api/admin/backups/${encodeURIComponent(backupId)}/export.csv?token=${encodeURIComponent(adminToken)}`;
}

export async function restoreAdminBackup(
  backupId: string,
  adminToken: string
): Promise<{
  roomCode: string;
  rooms: RoomSummaryItem[];
  backups: RoomBackupMeta[];
  monitor: AdminMonitorSnapshot;
  snapshot: RoomSnapshot;
}> {
  const res = await fetch(
    `/api/admin/backups/${encodeURIComponent(backupId)}/restore`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    }
  );
  if (!res.ok) {
    const err = await res
      .json()
      .catch(() => ({ error: 'Failed to restore backup' }));
    throw new Error(err.error || 'Failed to restore backup');
  }
  return res.json();
}

export async function deleteAdminRoom(
  roomCode: string,
  adminToken: string
): Promise<{
  backup: RoomBackupMeta;
  activeDefaultRoomCode: string;
  rooms: RoomSummaryItem[];
  backups: RoomBackupMeta[];
}> {
  const res = await fetch(`/api/admin/rooms/${encodeURIComponent(roomCode)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  if (!res.ok) {
    const err = await res
      .json()
      .catch(() => ({ error: 'Failed to delete room' }));
    throw new Error(err.error || 'Failed to delete room');
  }
  return res.json();
}

export interface TelemetryPayload {
  currentLevel?: number;
  liveBlockCount?: number;
  liveCode?: string;
  liveStatus?: LivePlayerStatus;
  lastErrorMessage?: string | null;
  currentLevelHints?: number;
  hintTriggered?: boolean;
}

function shouldPreferCloudHttpSync(): boolean {
  if (typeof window === 'undefined') return true;
  if (window.location.protocol === 'https:') return true;
  const params = new URLSearchParams(window.location.search);
  if (params.get('cloud') === '1') return true;
  const host = window.location.hostname;
  const isLocal =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.startsWith('192.168.') ||
    host.startsWith('10.') ||
    host.startsWith('172.');
  return !isLocal;
}

export class ArenaSocketClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private pollIntervalId: number | null = null;
  private quickFlushTimer: number | null = null;
  private syncInFlight = false;
  private closedManually = false;
  private usingCloudHttp = false;
  private pendingLevel: number | undefined = undefined;
  private pendingTelemetry: TelemetryPayload | undefined = undefined;
  private sendPlayerBackupNextTick = false;
  private visibilityListener: (() => void) | null = null;

  constructor(
    private roomCode: string,
    private playerId: string | undefined,
    private adminToken: string | null,
    private onSnapshot: (snapshot: RoomSnapshot) => void,
    private onAdminMonitor?: (monitor: AdminMonitorSnapshot) => void,
    private onConnectionChange?: (connected: boolean) => void,
    private onStationReleased?: () => void,
    private onRoomsSummary?: (rooms: RoomSummaryItem[]) => void,
    private getPlayerBackup?: () => PlayerRecord | null,
    private getRoomHints?: () => {
      roomName?: string;
      lockedCategory?: GradeCategory | null;
      waitForHostStart?: boolean;
    }
  ) {}

  connect(): void {
    this.closedManually = false;
    if (shouldPreferCloudHttpSync()) {
      this.startCloudHttpSync();
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const params = new URLSearchParams({ room: this.roomCode });
    if (this.playerId) params.set('playerId', this.playerId);
    if (this.adminToken) params.set('adminToken', this.adminToken);
    const url = `${protocol}//${window.location.host}/ws?${params.toString()}`;

    try {
      const socket = new WebSocket(url);
      this.ws = socket;

      socket.onopen = () => {
        this.onConnectionChange?.(true);
      };

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string;
            snapshot?: RoomSnapshot;
            monitor?: AdminMonitorSnapshot;
            rooms?: RoomSummaryItem[];
            targetPlayerId?: string | null;
          };
          if (msg.type === 'ROOM_SNAPSHOT' && msg.snapshot) {
            this.onSnapshot(msg.snapshot);
          } else if (msg.type === 'ADMIN_MONITOR_SNAPSHOT' && msg.monitor) {
            this.onAdminMonitor?.(msg.monitor);
          } else if (msg.type === 'ROOMS_SUMMARY' && msg.rooms) {
            this.onRoomsSummary?.(msg.rooms);
          } else if (msg.type === 'RELEASE_STATION') {
            if (
              !msg.targetPlayerId ||
              (this.playerId && msg.targetPlayerId === this.playerId)
            ) {
              this.onStationReleased?.();
            }
          }
        } catch {
          // Ignore malformed frame
        }
      };

      socket.onclose = () => {
        if (this.closedManually) return;
        // Seamlessly fall back to serverless HTTP Cloud Sync if WebSockets are unavailable
        this.startCloudHttpSync();
      };

      socket.onerror = () => {
        socket.close();
      };
    } catch {
      this.startCloudHttpSync();
    }
  }

  private startCloudHttpSync(): void {
    if (this.usingCloudHttp || this.closedManually) return;
    this.usingCloudHttp = true;
    this.ws = null;

    let hiddenTickCounter = 0;
    void this.runCloudSyncTick();
    this.pollIntervalId = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) {
        hiddenTickCounter += 1;
        if (hiddenTickCounter % 3 !== 0) return;
      } else {
        hiddenTickCounter = 0;
      }
      void this.runCloudSyncTick();
    }, 1400);

    if (typeof document !== 'undefined') {
      this.visibilityListener = () => {
        if (!document.hidden && !this.closedManually) {
          void this.runCloudSyncTick();
        }
      };
      document.addEventListener('visibilitychange', this.visibilityListener);
      window.addEventListener('focus', this.visibilityListener);
    }
  }

  forceSyncNow(): void {
    void this.runCloudSyncTick();
  }

  private scheduleQuickCloudFlush(): void {
    if (this.quickFlushTimer !== null || this.closedManually) return;
    this.quickFlushTimer = window.setTimeout(() => {
      this.quickFlushTimer = null;
      void this.runCloudSyncTick();
    }, 280);
  }

  private async runCloudSyncTick(): Promise<void> {
    if (this.syncInFlight || this.closedManually) return;
    this.syncInFlight = true;

    const levelToSend = this.pendingLevel;
    const telemetryToSend = this.pendingTelemetry;
    const includeBackup = this.sendPlayerBackupNextTick;
    this.pendingLevel = undefined;
    this.pendingTelemetry = undefined;
    this.sendPlayerBackupNextTick = false;

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (this.adminToken) {
        headers.Authorization = `Bearer ${this.adminToken}`;
      }

      const livePlayer = this.getPlayerBackup?.();
      const playerBackup = livePlayer
        ? buildCompactPlayerBackup(livePlayer)
        : undefined;
      const roomHints = includeBackup || livePlayer
        ? this.getRoomHints?.()
        : undefined;

      const knownPlayersBackup = this.adminToken
        ? getKnownAdminBackupsPayload(this.roomCode)
        : undefined;

      const res = await fetch('/api/sync', {
        method: 'POST',
        headers,
        cache: 'no-store',
        body: JSON.stringify({
          room: this.roomCode,
          playerId: this.playerId,
          levelNumber: levelToSend,
          telemetry: telemetryToSend,
          playerBackup,
          roomHints,
          knownPlayersBackup:
            knownPlayersBackup && knownPlayersBackup.length > 0
              ? knownPlayersBackup
              : undefined,
        }),
      });

      if (!res.ok) {
        this.onConnectionChange?.(false);
        return;
      }

      const data = (await res.json()) as {
        ok?: boolean;
        transientNodeMiss?: boolean;
        stationReleased?: boolean;
        rooms?: RoomSummaryItem[];
        snapshot?: RoomSnapshot;
        monitor?: AdminMonitorSnapshot | null;
      };

      if (this.closedManually) return;
      this.onConnectionChange?.(true);

      if (data.transientNodeMiss) {
        if (!includeBackup && this.getPlayerBackup?.()) {
          this.sendPlayerBackupNextTick = true;
          this.scheduleQuickCloudFlush();
        }
        return;
      }

      if (data.rooms) {
        this.onRoomsSummary?.(data.rooms);
      }
      if (data.snapshot) {
        this.onSnapshot(ingestAndStabilizeSnapshot(data.snapshot));
      }
      if (data.monitor) {
        this.onAdminMonitor?.(ingestAndStabilizeMonitor(data.monitor));
      }
      if (data.stationReleased && this.playerId) {
        this.onStationReleased?.();
      }
    } catch {
      if (!this.closedManually) {
        this.onConnectionChange?.(false);
      }
    } finally {
      this.syncInFlight = false;
    }
  }

  sendCurrentLevel(levelNumber: number): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'SET_LEVEL', levelNumber }));
      return;
    }
    this.pendingLevel = levelNumber;
    this.scheduleQuickCloudFlush();
  }

  sendTelemetry(payload: TelemetryPayload): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'TELEMETRY_UPDATE', ...payload }));
      return;
    }
    this.pendingTelemetry = {
      ...(this.pendingTelemetry ?? {}),
      ...payload,
    };
    this.scheduleQuickCloudFlush();
  }

  disconnect(): void {
    this.closedManually = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pollIntervalId !== null) {
      window.clearInterval(this.pollIntervalId);
      this.pollIntervalId = null;
    }
    if (this.quickFlushTimer !== null) {
      window.clearTimeout(this.quickFlushTimer);
      this.quickFlushTimer = null;
    }
    if (this.visibilityListener && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityListener);
      window.removeEventListener('focus', this.visibilityListener);
      this.visibilityListener = null;
    }
    this.ws?.close();
    this.ws = null;
  }
}
