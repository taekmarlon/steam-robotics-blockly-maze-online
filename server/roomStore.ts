import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getLevel } from '../src/shared/levels';
import {
  BUZZER_BEATER_GRACE_MS,
  computePlayerTimerState,
  isValidTimerMode,
  sanitizeTimerDurationMinutes,
} from '../src/shared/matchTimer';
import {
  buildCompactPlayerBackup,
  mergePlayerRecordsMonotonic,
} from '../src/shared/playerMerge';
import {
  ActivityEvent,
  AdminMonitorSnapshot,
  AdminPlayerMonitorItem,
  ALL_ROOMS_CODE,
  GradeCategory,
  LivePlayerStatus,
  LiveTelemetry,
  MatchTimerMode,
  PlayerRecord,
  PlayerStandingReport,
  RoomBackupMeta,
  RoomSnapshot,
  RoomSummaryItem,
} from '../src/shared/types';
import { getAdminLevelGuide } from './adminSolutions';
import {
  isCloudKvConfigured,
  kvHDel,
  kvHGetAll,
  kvHSet,
} from './cloudKv';
import {
  buildLeaderboardEntries,
  buildPlayerStandingReport,
  buildStandingsCsv,
  calculateLevelPoints,
  createInitialLevelsMap,
} from './scoring';

export { ALL_ROOMS_CODE };

export interface RoomData {
  roomCode: string;
  roomName: string;
  createdAt: string;
  competitionStatus: 'open' | 'active' | 'finished';
  competitionStartedAt: string | null;
  lockedCategory: GradeCategory | null;
  isActiveDefault: boolean;
  isRehearsal: boolean;
  waitForHostStart: boolean;
  hostMatchStarted: boolean;
  stationLockEnabled: boolean;
  heatNumber: number;
  lastResetAt?: string;
  timerDurationMinutes: number | null;
  timerMode: MatchTimerMode;
  timerPaused: boolean;
  timerPausedAt: string | null;
  roomTimerStartedAt: string | null;
  roomBonusSeconds: number;
  players: Record<string, PlayerRecord>;
  recentActivity: ActivityEvent[];
}

interface StoredRoomBackup {
  meta: RoomBackupMeta;
  roomData: RoomData;
  csv: string;
}

export const DEFAULT_ROOM_CODE = 'STEAM-101';
export const REHEARSAL_ROOM_CODE = 'TEST-RUN';
const MAX_ACTIVITY_ITEMS = 120;

export function normalizeRoomCode(raw: string): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);
  return cleaned || DEFAULT_ROOM_CODE;
}

export function sanitizePlayerName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, 28);
}

export function isValidCategory(value: string): value is GradeCategory {
  return value === 'grade12' || value === 'grade34' || value === 'grade56';
}

function createInitialTelemetry(levelNumber = 1): LiveTelemetry {
  const now = new Date().toISOString();
  return {
    currentLevel: levelNumber,
    levelStartedAt: now,
    liveBlockCount: 0,
    liveCode: '',
    liveStatus: 'idle',
    lastErrorMessage: null,
    currentLevelAttempts: 0,
    currentLevelHints: 0,
    updatedAt: now,
  };
}

function evaluatePlayerHelp(player: PlayerRecord): {
  needsHelp: boolean;
  helpReason: string | null;
} {
  const activeLvlNum = player.telemetry?.currentLevel || player.currentLevel;
  const lvlRec = player.levels[activeLvlNum];
  const telemetry = player.telemetry ?? createInitialTelemetry(activeLvlNum);
  const isAlreadyPassed =
    lvlRec?.status === 'passed' || lvlRec?.status === 'optimal';
  const failedAttempts = isAlreadyPassed ? 0 : lvlRec?.attempts ?? 0;

  if (failedAttempts >= 3) {
    return {
      needsHelp: true,
      helpReason: `${failedAttempts} failed runs on L${activeLvlNum}`,
    };
  }
  if (!isAlreadyPassed && telemetry.liveStatus === 'timeout') {
    return {
      needsHelp: true,
      helpReason: `Infinite loop on L${activeLvlNum}`,
    };
  }
  if (
    !isAlreadyPassed &&
    failedAttempts >= 2 &&
    (telemetry.liveStatus === 'crashed_obstacle' ||
      telemetry.liveStatus === 'crashed_wall')
  ) {
    return {
      needsHelp: true,
      helpReason: `Repeated collisions on L${activeLvlNum}`,
    };
  }
  return { needsHelp: false, helpReason: null };
}

const CLOUD_KV_ROOMS_HASH = 'steam_robotics_rooms_hash_v2';
const CLOUD_KV_HEARTBEATS_HASH = 'steam_robotics_heartbeats_hash_v2';
const CLOUD_KV_BACKUPS_HASH = 'steam_robotics_backups_hash_v2';
const ONLINE_HEARTBEAT_TTL_MS = 30_000;

function isLivePlayerOnline(
  player: PlayerRecord,
  heartbeatMs?: number
): boolean {
  if (player.isBot) return true;
  if (player.releasedByTeacher) return false;
  const parsedLast = Date.parse(player.lastActiveAt);
  const effectiveMs = Math.max(
    Number.isFinite(parsedLast) ? parsedLast : 0,
    heartbeatMs ?? 0
  );
  if (effectiveMs <= 0) return player.connected;
  // On local WS / unit tests where player.connected was explicitly set false (e.g. ws close),
  // only override to online if a newer HTTP heartbeat arrived after lastActiveAt!
  if (!player.connected && (!heartbeatMs || heartbeatMs <= parsedLast)) {
    return false;
  }
  return Date.now() - effectiveMs < ONLINE_HEARTBEAT_TTL_MS;
}

function finalizeReleasedPlayerState(
  player: PlayerRecord,
  nowIso: string
): PlayerRecord {
  let highestSolved = 0;
  for (let i = 1; i <= 20; i++) {
    const st = player.levels[i]?.status;
    if (st === 'optimal' || st === 'passed') {
      highestSolved = i;
    }
  }

  const lvl20 = player.levels[20];
  const isLvl20Solved =
    lvl20?.status === 'optimal' || lvl20?.status === 'passed';

  if (isLvl20Solved) {
    return {
      ...player,
      releasedByTeacher: true,
      connected: false,
      currentLevel: 20,
      lastActiveAt: nowIso,
      telemetry: {
        ...player.telemetry,
        currentLevel: 20,
        liveStatus: lvl20.status === 'optimal' ? 'optimal' : 'passed',
        liveBlockCount: lvl20.bestBlocks ?? player.telemetry.liveBlockCount,
        liveCode: lvl20.lastCode || player.telemetry.liveCode,
        currentLevelAttempts: lvl20.attempts,
        currentLevelHints: lvl20.hintsUsed,
        lastErrorMessage: null,
      },
    };
  }

  const focusLvl = Math.min(
    20,
    Math.max(
      player.currentLevel,
      player.telemetry?.currentLevel || 1,
      highestSolved > 0 ? highestSolved + 1 : 1
    )
  );
  const focusRec = player.levels[focusLvl];
  const settledStatus: LivePlayerStatus =
    focusRec?.status === 'optimal'
      ? 'optimal'
      : focusRec?.status === 'passed'
        ? 'passed'
        : player.telemetry.liveStatus === 'building' ||
            player.telemetry.liveStatus === 'running'
          ? 'idle'
          : player.telemetry.liveStatus;

  return {
    ...player,
    releasedByTeacher: true,
    connected: false,
    currentLevel: focusLvl,
    lastActiveAt: nowIso,
    telemetry: {
      ...player.telemetry,
      currentLevel: focusLvl,
      liveStatus: settledStatus,
    },
  };
}

export class RoomStore {
  private rooms: Map<string, RoomData> = new Map();
  private persistPath: string | null;
  private backupsDir: string | null;
  private memoryBackups: Map<string, StoredRoomBackup> = new Map();
  private heartbeats: Map<string, number> = new Map();
  private dirtyRooms: Set<string> = new Set();
  private deletedRooms: Set<string> = new Set();
  private dirtyHeartbeats: Map<string, number> = new Map();
  private dirtyBackups: Set<string> = new Set();

  constructor(persistPath: string | null = null, backupsDir?: string | null) {
    this.persistPath = persistPath;
    this.backupsDir =
      backupsDir !== undefined
        ? backupsDir
        : persistPath
          ? path.join(path.dirname(persistPath), 'backups')
          : null;
    this.loadFromDisk();
    if (!this.rooms.has(DEFAULT_ROOM_CODE)) {
      this.createRoom(DEFAULT_ROOM_CODE, 'STEAM Robotics Main Arena', {
        setActiveDefault: true,
      });
    }
    this.ensureSingleActiveDefault();
    // Clear constructor's initial dirty marks until real mutations or empty KV bootstrap
    this.dirtyRooms.clear();
  }

  private withFreshOnline(player: PlayerRecord): PlayerRecord {
    const hb = this.heartbeats.get(`${player.roomCode}:${player.id}`);
    const online = isLivePlayerOnline(player, hb);
    return player.connected === online
      ? player
      : { ...player, connected: online };
  }

  getStorageMode(): 'cloud-kv' | 'serverless-tmp' | 'local-disk' {
    if (isCloudKvConfigured()) return 'cloud-kv';
    if (process.env.VERCEL) return 'serverless-tmp';
    return 'local-disk';
  }

  async hydrateFromCloudKv(): Promise<void> {
    if (!isCloudKvConfigured()) return;
    const [roomsHash, hbHash, backupsHash] = await Promise.all([
      kvHGetAll(CLOUD_KV_ROOMS_HASH),
      kvHGetAll(CLOUD_KV_HEARTBEATS_HASH),
      kvHGetAll(CLOUD_KV_BACKUPS_HASH),
    ]);

    if (hbHash) {
      this.heartbeats.clear();
      for (const [k, v] of Object.entries(hbHash)) {
        const ms = Number(v);
        if (Number.isFinite(ms) && ms > 0) {
          this.heartbeats.set(k, ms);
        }
      }
    }

    if (roomsHash && Object.keys(roomsHash).length > 0) {
      this.rooms.clear();
      for (const [code, rawJson] of Object.entries(roomsHash)) {
        try {
          const data = JSON.parse(rawJson) as RoomData;
          const waitForHostStart = Boolean(data.waitForHostStart);
          const rawLocked = String(data.lockedCategory || '');
          this.rooms.set(code, {
            ...data,
            lockedCategory: isValidCategory(rawLocked) ? rawLocked : null,
            isActiveDefault: Boolean(data.isActiveDefault),
            isRehearsal:
              Boolean(data.isRehearsal) || code === REHEARSAL_ROOM_CODE,
            waitForHostStart,
            hostMatchStarted: waitForHostStart
              ? Boolean(data.hostMatchStarted)
              : true,
            stationLockEnabled:
              data.stationLockEnabled === undefined
                ? true
                : Boolean(data.stationLockEnabled),
            heatNumber: Math.max(1, Number(data.heatNumber || 1)),
            timerDurationMinutes: sanitizeTimerDurationMinutes(
              data.timerDurationMinutes
            ),
            timerMode: isValidTimerMode(data.timerMode)
              ? data.timerMode
              : 'per_player',
            timerPaused: Boolean(data.timerPaused),
            timerPausedAt: data.timerPausedAt || null,
            roomTimerStartedAt:
              data.roomTimerStartedAt || data.competitionStartedAt || null,
            roomBonusSeconds: Math.max(0, Number(data.roomBonusSeconds || 0)),
            players: data.players ?? {},
            recentActivity: data.recentActivity ?? [],
          });
        } catch {
          // Ignore malformed field
        }
      }
      if (!this.rooms.has(DEFAULT_ROOM_CODE)) {
        this.createRoom(DEFAULT_ROOM_CODE, 'STEAM Robotics Main Arena', {
          setActiveDefault: false,
        });
      }
      this.ensureSingleActiveDefault();
      this.dirtyRooms.clear();
    } else if (roomsHash && Object.keys(roomsHash).length === 0) {
      // Bootstrap initial STEAM-101 room into empty Cloud KV once
      const def = this.rooms.get(DEFAULT_ROOM_CODE);
      if (def) {
        await kvHSet(
          CLOUD_KV_ROOMS_HASH,
          DEFAULT_ROOM_CODE,
          JSON.stringify(def)
        );
      }
    }

    if (backupsHash) {
      this.memoryBackups.clear();
      for (const [bid, rawJson] of Object.entries(backupsHash)) {
        try {
          const item = JSON.parse(rawJson) as StoredRoomBackup;
          this.memoryBackups.set(bid, item);
        } catch {
          // Ignore malformed backup
        }
      }
      this.dirtyBackups.clear();
    }
  }

  async flushToCloudKv(): Promise<void> {
    if (!isCloudKvConfigured()) return;
    const ops: Array<Promise<void>> = [];

    for (const delCode of this.deletedRooms) {
      ops.push(kvHDel(CLOUD_KV_ROOMS_HASH, delCode));
    }
    this.deletedRooms.clear();

    for (const roomCode of this.dirtyRooms) {
      const room = this.rooms.get(roomCode);
      if (room) {
        ops.push(
          kvHSet(CLOUD_KV_ROOMS_HASH, roomCode, JSON.stringify(room))
        );
      }
    }
    this.dirtyRooms.clear();

    for (const [hbKey, hbMs] of this.dirtyHeartbeats.entries()) {
      ops.push(kvHSet(CLOUD_KV_HEARTBEATS_HASH, hbKey, String(hbMs)));
    }
    this.dirtyHeartbeats.clear();

    for (const bid of this.dirtyBackups) {
      const item = this.memoryBackups.get(bid);
      if (item) {
        ops.push(kvHSet(CLOUD_KV_BACKUPS_HASH, bid, JSON.stringify(item)));
      }
    }
    this.dirtyBackups.clear();

    if (ops.length > 0) {
      await Promise.all(ops);
    }
  }

  private ensureSingleActiveDefault(): void {
    const activeRooms = Array.from(this.rooms.values()).filter(
      (r) => r.isActiveDefault && !r.isRehearsal
    );
    if (activeRooms.length === 1) return;

    const chosen =
      activeRooms[0]?.roomCode ||
      (this.rooms.has(DEFAULT_ROOM_CODE)
        ? DEFAULT_ROOM_CODE
        : Array.from(this.rooms.values()).find((r) => !r.isRehearsal)
            ?.roomCode || DEFAULT_ROOM_CODE);

    let changed = false;
    for (const [code, room] of this.rooms.entries()) {
      const shouldBeActive = code === chosen && !room.isRehearsal;
      if (room.isActiveDefault !== shouldBeActive) {
        this.rooms.set(code, { ...room, isActiveDefault: shouldBeActive });
        changed = true;
      }
    }
    if (changed) {
      this.saveToDisk();
    }
  }

  private loadFromDisk(): void {
    if (!this.persistPath) return;
    try {
      if (fs.existsSync(this.persistPath)) {
        const raw = fs.readFileSync(this.persistPath, 'utf-8');
        const parsed = JSON.parse(raw) as Record<string, RoomData>;
        for (const [code, data] of Object.entries(parsed)) {
          const players: Record<string, PlayerRecord> = {};
          for (const [pid, player] of Object.entries(data.players ?? {})) {
            players[pid] = {
              ...player,
              connected: Boolean(player.isBot),
              telemetry:
                player.telemetry ??
                createInitialTelemetry(player.currentLevel || 1),
            };
          }
          const waitForHostStart = Boolean(data.waitForHostStart);
          const hostMatchStarted = waitForHostStart
            ? Boolean(data.hostMatchStarted)
            : true;
          const rawLockedCat = String(data.lockedCategory || '');
          const lockedCategory: GradeCategory | null = isValidCategory(
            rawLockedCat
          )
            ? rawLockedCat
            : null;
          this.rooms.set(code, {
            ...data,
            lockedCategory,
            isActiveDefault: Boolean(data.isActiveDefault),
            isRehearsal:
              Boolean(data.isRehearsal) || code === REHEARSAL_ROOM_CODE,
            waitForHostStart,
            hostMatchStarted,
            stationLockEnabled:
              data.stationLockEnabled === undefined
                ? true
                : Boolean(data.stationLockEnabled),
            heatNumber: Math.max(1, Number(data.heatNumber || 1)),
            timerDurationMinutes: sanitizeTimerDurationMinutes(
              data.timerDurationMinutes
            ),
            timerMode: isValidTimerMode(data.timerMode)
              ? data.timerMode
              : 'per_player',
            timerPaused: Boolean(data.timerPaused),
            timerPausedAt: data.timerPausedAt || null,
            roomTimerStartedAt:
              data.roomTimerStartedAt || data.competitionStartedAt || null,
            roomBonusSeconds: Math.max(0, Number(data.roomBonusSeconds || 0)),
            players,
          });
        }
      }
    } catch {
      // Ignore corrupt disk state and start cleanly
    }
  }

  private saveToDisk(changedRoomCode?: string): void {
    if (changedRoomCode) {
      this.dirtyRooms.add(normalizeRoomCode(changedRoomCode));
    } else {
      for (const code of this.rooms.keys()) {
        this.dirtyRooms.add(code);
      }
    }
    if (!this.persistPath) return;
    try {
      const dir = path.dirname(this.persistPath);
      fs.mkdirSync(dir, { recursive: true });
      const obj: Record<string, RoomData> = {};
      for (const [code, room] of this.rooms.entries()) {
        obj[code] = room;
      }
      const tempPath = `${this.persistPath}.tmp`;
      fs.writeFileSync(tempPath, JSON.stringify(obj, null, 2), 'utf-8');
      fs.renameSync(tempPath, this.persistPath);
    } catch {
      // Best-effort offline persistence
    }
  }

  hasRoom(roomCodeInput: string): boolean {
    const norm = normalizeRoomCode(roomCodeInput);
    if (norm === ALL_ROOMS_CODE) return true;
    return this.rooms.has(norm);
  }

  getActiveDefaultRoom(): RoomData {
    for (const room of this.rooms.values()) {
      if (room.isActiveDefault && !room.isRehearsal) return room;
    }
    return (
      this.rooms.get(DEFAULT_ROOM_CODE) ??
      this.createRoom(DEFAULT_ROOM_CODE, 'STEAM Robotics Main Arena', {
        setActiveDefault: true,
      })
    );
  }

  setActiveDefaultRoom(roomCodeInput: string): RoomData {
    const targetCode = normalizeRoomCode(roomCodeInput);
    const target = this.rooms.get(targetCode);
    if (!target) throw new Error('Room not found');
    if (target.isRehearsal) {
      throw new Error('Rehearsal room cannot be set as the student default room');
    }

    for (const [code, room] of this.rooms.entries()) {
      this.rooms.set(code, {
        ...room,
        isActiveDefault: code === targetCode,
      });
    }
    this.saveToDisk();
    return this.rooms.get(targetCode)!;
  }

  ensureRehearsalRoom(): RoomData {
    const existing = this.rooms.get(REHEARSAL_ROOM_CODE);
    if (existing) return existing;
    return this.createRoom(
      REHEARSAL_ROOM_CODE,
      'System Check & Rehearsal Lab',
      { isRehearsal: true, setActiveDefault: false }
    );
  }

  createRoom(
    roomCodeInput: string,
    roomNameInput?: string,
    options?: {
      setActiveDefault?: boolean;
      isRehearsal?: boolean;
      waitForHostStart?: boolean;
      lockedCategory?: GradeCategory | null;
      timerDurationMinutes?: number | null;
      timerMode?: MatchTimerMode;
    }
  ): RoomData {
    const roomCode = normalizeRoomCode(roomCodeInput);
    const existing = this.rooms.get(roomCode);
    if (existing) {
      if (options?.setActiveDefault && !existing.isRehearsal) {
        return this.setActiveDefaultRoom(roomCode);
      }
      return existing;
    }

    const isRehearsal =
      Boolean(options?.isRehearsal) || roomCode === REHEARSAL_ROOM_CODE;
    const waitForHostStart = Boolean(options?.waitForHostStart);
    const lockedCategory =
      options?.lockedCategory && isValidCategory(options.lockedCategory)
        ? options.lockedCategory
        : null;
    const nowIso = new Date().toISOString();

    const room: RoomData = {
      roomCode,
      roomName: (roomNameInput?.trim() || `STEAM Arena ${roomCode}`).slice(0, 60),
      createdAt: nowIso,
      competitionStatus: 'active',
      competitionStartedAt: nowIso,
      lockedCategory,
      isActiveDefault: false,
      isRehearsal,
      waitForHostStart,
      hostMatchStarted: !waitForHostStart,
      stationLockEnabled: true,
      heatNumber: 1,
      timerDurationMinutes: sanitizeTimerDurationMinutes(
        options?.timerDurationMinutes
      ),
      timerMode: isValidTimerMode(options?.timerMode)
        ? options.timerMode
        : 'per_player',
      timerPaused: false,
      timerPausedAt: null,
      roomTimerStartedAt: !waitForHostStart ? nowIso : null,
      roomBonusSeconds: 0,
      players: {},
      recentActivity: [],
    };
    this.rooms.set(roomCode, room);

    if (options?.setActiveDefault && !isRehearsal) {
      return this.setActiveDefaultRoom(roomCode);
    }

    this.ensureSingleActiveDefault();
    this.saveToDisk(roomCode);
    return this.rooms.get(roomCode)!;
  }

  /**
   * 1-Click helper to spin up 3 simultaneous division-dedicated links/rooms:
   * Grade 1-2, Grade 3-4, and Grade 5-6 — each with its own leaderboard & safe reset.
   */
  createDivisionRoomsPack(params?: {
    eventPrefix?: string;
    codePrefix?: string;
    waitForHostStart?: boolean;
    timerDurationMinutes?: number | null;
    timerMode?: MatchTimerMode;
  }): RoomData[] {
    const cleanTitle =
      params?.eventPrefix?.trim().slice(0, 32) || 'STEAM Tournament';
    const rawPrefix =
      params?.codePrefix
        ?.trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 8) || 'CUP';

    const specs: Array<{
      suffix: string;
      cat: GradeCategory;
      label: string;
    }> = [
      { suffix: 'G12', cat: 'grade12', label: 'Grade 1–2 Spark Bots' },
      { suffix: 'G34', cat: 'grade34', label: 'Grade 3–4 Robo Builders' },
      { suffix: 'G56', cat: 'grade56', label: 'Grade 5–6 Cyber Engineers' },
    ];

    return specs.map((spec) => {
      let candidate = `${rawPrefix}-${spec.suffix}`;
      if (this.rooms.has(candidate)) {
        candidate = `${rawPrefix}${crypto.randomInt(10, 99)}-${spec.suffix}`;
      }
      return this.createRoom(candidate, `${cleanTitle} (${spec.label})`, {
        setActiveDefault: false,
        waitForHostStart: Boolean(params?.waitForHostStart),
        lockedCategory: spec.cat,
        timerDurationMinutes: params?.timerDurationMinutes,
        timerMode: params?.timerMode,
      });
    });
  }

  listRooms(): RoomSummaryItem[] {
    return Array.from(this.rooms.values()).map((r) => {
      const players = Object.values(r.players).map((p) =>
        this.withFreshOnline(p)
      );
      const onlineCount = players.filter((p) => p.connected).length;
      const needingHelpCount = players.filter(
        (p) => evaluatePlayerHelp(p).needsHelp
      ).length;
      return {
        roomCode: r.roomCode,
        roomName: r.roomName,
        playerCount: players.length,
        onlineCount,
        needingHelpCount,
        heatNumber: r.heatNumber,
        lockedCategory: r.lockedCategory,
        createdAt: r.createdAt,
        isActiveDefault: r.isActiveDefault,
        isRehearsal: r.isRehearsal,
        waitForHostStart: r.waitForHostStart,
        hostMatchStarted: r.hostMatchStarted,
        timerDurationMinutes: r.timerDurationMinutes,
        timerMode: r.timerMode,
        timerPaused: r.timerPaused,
        timerPausedAt: r.timerPausedAt,
        roomTimerStartedAt: r.roomTimerStartedAt,
        roomBonusSeconds: r.roomBonusSeconds,
      };
    });
  }

  touchPlayerHeartbeat(
    roomCodeInput: string,
    playerId: string
  ): { stationReleased: boolean; coldNodeMiss?: boolean } {
    const code = normalizeRoomCode(roomCodeInput);
    const room = this.rooms.get(code);
    if (!room) {
      if (this.getStorageMode() === 'serverless-tmp') {
        return { stationReleased: false, coldNodeMiss: true };
      }
      return { stationReleased: true };
    }
    const existing = room.players[playerId];
    if (!existing) {
      if (
        this.getStorageMode() === 'serverless-tmp' &&
        !room.lastResetAt &&
        Object.keys(room.players).length === 0
      ) {
        return { stationReleased: false, coldNodeMiss: true };
      }
      return { stationReleased: true };
    }
    if (existing.releasedByTeacher) {
      return { stationReleased: true };
    }

    const nowMs = Date.now();
    const hbKey = `${code}:${playerId}`;
    const prevHb = this.heartbeats.get(hbKey) ?? Date.parse(existing.lastActiveAt);
    this.heartbeats.set(hbKey, nowMs);

    if (!Number.isFinite(prevHb) || nowMs - prevHb > 6000 || !existing.connected) {
      this.dirtyHeartbeats.set(hbKey, nowMs);
      // Only write room JSON locally when Cloud KV is NOT active — on Cloud KV,
      // heartbeats live in their own atomic Redis hash so they NEVER overwrite room flags!
      if (!isCloudKvConfigured()) {
        const updated: PlayerRecord = {
          ...existing,
          connected: true,
          lastActiveAt: new Date(nowMs).toISOString(),
        };
        this.rooms.set(code, {
          ...room,
          players: { ...room.players, [playerId]: updated },
        });
        this.saveToDisk(code);
      }
    }
    return { stationReleased: false };
  }

  getOrCreateRoom(
    roomCodeInput: string,
    hintOpts?: {
      roomName?: string;
      lockedCategory?: GradeCategory | null;
      waitForHostStart?: boolean;
    }
  ): RoomData {
    const code = normalizeRoomCode(roomCodeInput);
    const existing = this.rooms.get(code);
    if (existing) return existing;
    return this.createRoom(code, hintOpts?.roomName, {
      setActiveDefault: false,
      waitForHostStart: Boolean(hintOpts?.waitForHostStart),
      lockedCategory: hintOpts?.lockedCategory ?? null,
    });
  }

  /**
   * Monotonically merges a student's solved levels & points onto this serverless node
   * (or rehydrates a missing player on a cold `serverless-tmp` container) so completed
   * levels and points NEVER regress even across multiple containers!
   */
  rehydratePlayerOnColdNode(
    roomCodeInput: string,
    backup: Partial<PlayerRecord> | undefined | null,
    roomHints?: {
      roomName?: string;
      lockedCategory?: GradeCategory | null;
      waitForHostStart?: boolean;
    }
  ): boolean {
    if (!backup || typeof backup.id !== 'string' || !backup.id.trim()) {
      return false;
    }
    const code = normalizeRoomCode(roomCodeInput);
    const roomExisted = this.rooms.has(code);
    if (!roomExisted && this.getStorageMode() !== 'serverless-tmp') {
      return false;
    }

    const room = this.getOrCreateRoom(code, roomHints);
    if (
      room.lastResetAt &&
      (!backup.joinedAt || backup.joinedAt < room.lastResetAt)
    ) {
      return false;
    }

    const existing = room.players[backup.id];
    if (existing) {
      // CRITICAL: Even if `releasedByTeacher` is ALREADY true on this container,
      // STILL monotonically merge any solved levels (e.g. L17..L20) and points so
      // releasing a station NEVER drops a student's completed levels back to L17!
      const { player: mergedPlayer, levelsChanged } =
        mergePlayerRecordsMonotonic(existing, backup, false);

      if (existing.releasedByTeacher) {
        if (levelsChanged) {
          const settled = finalizeReleasedPlayerState(
            mergedPlayer,
            existing.lastActiveAt
          );
          this.rooms.set(room.roomCode, {
            ...room,
            players: { ...room.players, [settled.id]: settled },
          });
          this.saveToDisk(room.roomCode);
        }
        return false;
      }

      const incomingReleased = Boolean(backup.releasedByTeacher);
      if (levelsChanged || incomingReleased) {
        const nextPlayer = incomingReleased
          ? finalizeReleasedPlayerState(mergedPlayer, new Date().toISOString())
          : mergedPlayer;
        this.rooms.set(room.roomCode, {
          ...room,
          players: { ...room.players, [nextPlayer.id]: nextPlayer },
        });
        this.saveToDisk(room.roomCode);
      }
      return !incomingReleased;
    }

    // Player does not exist on this container yet — only recreate in serverless-tmp mode
    if (this.getStorageMode() !== 'serverless-tmp' || room.lastResetAt) {
      return false;
    }
    if (!backup.name || !backup.category || !isValidCategory(backup.category)) {
      return false;
    }
    const cleanName = sanitizePlayerName(backup.name);
    if (!cleanName) return false;

    const enforcedCategory = room.lockedCategory ?? backup.category;
    const now = new Date().toISOString();
    const clampedLvl =
      typeof backup.currentLevel === 'number'
        ? Math.max(1, Math.min(20, Math.floor(backup.currentLevel)))
        : 1;

    const seedPlayer: PlayerRecord = {
      id: backup.id,
      name: cleanName,
      avatar: (backup.avatar || '🤖').slice(0, 8),
      category: enforcedCategory,
      roomCode: room.roomCode,
      isBot: false,
      releasedByTeacher: Boolean(backup.releasedByTeacher),
      connected: !backup.releasedByTeacher,
      currentLevel: clampedLvl,
      joinedAt: typeof backup.joinedAt === 'string' ? backup.joinedAt : now,
      lastActiveAt: now,
      timerStartedAt:
        typeof backup.timerStartedAt === 'string'
          ? backup.timerStartedAt
          : !room.waitForHostStart || room.hostMatchStarted
            ? typeof backup.joinedAt === 'string'
              ? backup.joinedAt
              : now
            : null,
      timerBonusSeconds: 0,
      timerCompletedAt:
        typeof backup.timerCompletedAt === 'string'
          ? backup.timerCompletedAt
          : null,
      levels: createInitialLevelsMap(enforcedCategory),
      telemetry: createInitialTelemetry(clampedLvl),
    };

    const { player: mergedSeed } = mergePlayerRecordsMonotonic(
      seedPlayer,
      backup,
      false
    );
    const restored = backup.releasedByTeacher
      ? finalizeReleasedPlayerState(mergedSeed, now)
      : mergedSeed;

    this.rooms.set(room.roomCode, {
      ...room,
      players: { ...room.players, [restored.id]: restored },
    });
    if (!restored.releasedByTeacher) {
      this.heartbeats.set(`${room.roomCode}:${restored.id}`, Date.now());
    }
    this.saveToDisk(room.roomCode);
    return !restored.releasedByTeacher;
  }

  /**
   * Merges an array of best-known player backups relayed by the authenticated
   * Admin / Host browser across all rooms & all 3 grade divisions (`grade12`, `grade34`, `grade56`).
   */
  mergeAdminKnownPlayers(
    backupsInput: unknown,
    fallbackRoomCode?: string
  ): void {
    if (!Array.isArray(backupsInput)) return;
    for (const raw of backupsInput) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as Partial<PlayerRecord>;
      const targetCode =
        typeof item.roomCode === 'string' && item.roomCode.trim()
          ? item.roomCode
          : fallbackRoomCode;
      if (targetCode && targetCode !== ALL_ROOMS_CODE) {
        this.rehydratePlayerOnColdNode(targetCode, item);
      }
    }
  }

  joinPlayer(
    params: {
      roomCode: string;
      name: string;
      avatar: string;
      category: GradeCategory;
      playerId?: string;
      isBot?: boolean;
      allowCategorySwitch?: boolean;
      requireExistingRoom?: boolean;
      isSessionResume?: boolean;
      roomName?: string;
      lockedCategory?: GradeCategory | null;
      waitForHostStart?: boolean;
    },
    nowMsOverride?: number
  ): { room: RoomData; player: PlayerRecord } {
    const normalizedCode = normalizeRoomCode(params.roomCode);
    if (params.requireExistingRoom && !this.rooms.has(normalizedCode)) {
      throw new Error(
        `Room "${normalizedCode}" does not exist. Please open the Host's official invite link.`
      );
    }
    const roomExistedBefore = this.rooms.has(normalizedCode);
    const room = this.getOrCreateRoom(normalizedCode, {
      roomName: params.roomName,
      lockedCategory: params.lockedCategory ?? null,
      waitForHostStart: params.waitForHostStart,
    });
    if (params.isSessionResume && params.playerId) {
      const existing = room.players[params.playerId];
      if (existing?.releasedByTeacher) {
        throw new Error('Station session was released by Host');
      }
      if (!existing) {
        const isColdTmpNode =
          this.getStorageMode() === 'serverless-tmp' &&
          !room.lastResetAt &&
          (!roomExistedBefore || Object.keys(room.players).length === 0);
        if (!isColdTmpNode) {
          throw new Error('Station session was released by Host');
        }
      }
    }
    const enforcedCategory = room.lockedCategory ?? params.category;
    const cleanName = sanitizePlayerName(params.name);
    if (!cleanName) {
      throw new Error('Player name is required');
    }
    const avatar = (params.avatar || '🤖').slice(0, 8);
    const nowMs = nowMsOverride ?? Date.now();
    const now = new Date(nowMs).toISOString();
    const isMatchLive = !room.waitForHostStart || room.hostMatchStarted;
    const effectiveStartAnchor =
      room.timerPaused && room.timerPausedAt ? room.timerPausedAt : now;

    if (params.playerId && room.players[params.playerId]) {
      const existing = room.players[params.playerId];
      // Server-enforced division lock: once launched while stationLockEnabled is ON,
      // an active player's grade category cannot be switched without Teacher override.
      const effectiveCategory = room.lockedCategory
        ? room.lockedCategory
        : room.stationLockEnabled && !params.allowCategorySwitch
          ? existing.category
          : enforcedCategory;
      const categoryChanged = existing.category !== effectiveCategory;
      const nextLevel = categoryChanged ? 1 : existing.currentLevel;
      const preservedTimerStartedAt = categoryChanged
        ? isMatchLive
          ? effectiveStartAnchor
          : null
        : existing.timerStartedAt ?? (isMatchLive ? effectiveStartAnchor : null);
      const updated: PlayerRecord = {
        ...existing,
        name: room.stationLockEnabled && !params.allowCategorySwitch ? existing.name : cleanName,
        avatar,
        category: effectiveCategory,
        releasedByTeacher: false,
        connected: true,
        lastActiveAt: now,
        timerStartedAt: preservedTimerStartedAt,
        timerBonusSeconds: categoryChanged ? 0 : existing.timerBonusSeconds ?? 0,
        timerCompletedAt: categoryChanged ? null : existing.timerCompletedAt ?? null,
        levels: categoryChanged
          ? createInitialLevelsMap(effectiveCategory)
          : existing.levels,
        currentLevel: nextLevel,
        telemetry: categoryChanged
          ? createInitialTelemetry(1)
          : { ...existing.telemetry, updatedAt: now },
      };
      const nextRoom: RoomData = {
        ...room,
        roomTimerStartedAt:
          isMatchLive && !room.roomTimerStartedAt
            ? effectiveStartAnchor
            : room.roomTimerStartedAt,
        players: { ...room.players, [updated.id]: updated },
      };
      this.rooms.set(room.roomCode, nextRoom);
      this.saveToDisk(room.roomCode);
      return { room: nextRoom, player: updated };
    }

    const id = params.playerId || `p_${crypto.randomBytes(6).toString('hex')}`;
    const player: PlayerRecord = {
      id,
      name: cleanName,
      avatar,
      category: enforcedCategory,
      roomCode: room.roomCode,
      isBot: Boolean(params.isBot),
      releasedByTeacher: false,
      connected: true,
      currentLevel: 1,
      joinedAt: now,
      lastActiveAt: now,
      timerStartedAt: isMatchLive ? effectiveStartAnchor : null,
      timerBonusSeconds: 0,
      timerCompletedAt: null,
      levels: createInitialLevelsMap(enforcedCategory),
      telemetry: createInitialTelemetry(1),
    };

    const event: ActivityEvent = {
      id: `ev_${crypto.randomBytes(5).toString('hex')}`,
      timestamp: now,
      playerId: player.id,
      playerName: player.name,
      avatar: player.avatar,
      category: player.category,
      type: 'joined',
      message: `${player.name} joined the arena!`,
    };

    const nextRoom: RoomData = {
      ...room,
      roomTimerStartedAt:
        isMatchLive && !room.roomTimerStartedAt
          ? effectiveStartAnchor
          : room.roomTimerStartedAt,
      players: { ...room.players, [player.id]: player },
      recentActivity: [event, ...room.recentActivity].slice(
        0,
        MAX_ACTIVITY_ITEMS
      ),
    };
    this.rooms.set(room.roomCode, nextRoom);
    this.saveToDisk(room.roomCode);
    return { room: nextRoom, player };
  }

  setCurrentLevel(
    roomCodeInput: string,
    playerId: string,
    levelNumber: number
  ): void {
    const room = this.rooms.get(normalizeRoomCode(roomCodeInput));
    if (!room || !room.players[playerId]) return;
    const clamped = Math.max(1, Math.min(20, Math.floor(levelNumber)));
    const player = room.players[playerId];
    const now = new Date().toISOString();
    const levelChanged = player.telemetry.currentLevel !== clamped;
    const lvlRec = player.levels[clamped];

    const updated: PlayerRecord = {
      ...player,
      currentLevel: clamped,
      lastActiveAt: now,
      telemetry: {
        ...player.telemetry,
        currentLevel: clamped,
        levelStartedAt: levelChanged ? now : player.telemetry.levelStartedAt,
        liveStatus: 'building',
        lastErrorMessage: levelChanged ? null : player.telemetry.lastErrorMessage,
        currentLevelAttempts: lvlRec?.attempts ?? 0,
        currentLevelHints: lvlRec?.hintsUsed ?? 0,
        updatedAt: now,
      },
    };
    this.rooms.set(room.roomCode, {
      ...room,
      players: { ...room.players, [playerId]: updated },
    });
    this.saveToDisk(room.roomCode);
  }

  updateLiveTelemetry(params: {
    roomCode: string;
    playerId: string;
    currentLevel?: number;
    liveBlockCount?: number;
    liveCode?: string;
    liveStatus?: LivePlayerStatus;
    lastErrorMessage?: string | null;
    currentLevelHints?: number;
    hintTriggered?: boolean;
  }): void {
    const room = this.rooms.get(normalizeRoomCode(params.roomCode));
    if (!room || !room.players[params.playerId]) return;

    const player = room.players[params.playerId];
    const now = new Date().toISOString();
    const nextLevel =
      typeof params.currentLevel === 'number'
        ? Math.max(1, Math.min(20, Math.floor(params.currentLevel)))
        : player.telemetry.currentLevel;

    const levelChanged = nextLevel !== player.telemetry.currentLevel;
    const lvlRec = player.levels[nextLevel];

    const updatedTelemetry: LiveTelemetry = {
      ...player.telemetry,
      currentLevel: nextLevel,
      levelStartedAt: levelChanged ? now : player.telemetry.levelStartedAt,
      liveBlockCount:
        typeof params.liveBlockCount === 'number'
          ? Math.max(0, Math.floor(params.liveBlockCount))
          : player.telemetry.liveBlockCount,
      liveCode:
        typeof params.liveCode === 'string'
          ? params.liveCode.slice(0, 4000)
          : player.telemetry.liveCode,
      liveStatus: params.liveStatus ?? player.telemetry.liveStatus,
      lastErrorMessage:
        params.lastErrorMessage !== undefined
          ? params.lastErrorMessage
          : player.telemetry.lastErrorMessage,
      currentLevelAttempts: lvlRec?.attempts ?? player.telemetry.currentLevelAttempts,
      currentLevelHints:
        typeof params.currentLevelHints === 'number'
          ? Math.max(0, Math.floor(params.currentLevelHints))
          : player.telemetry.currentLevelHints,
      updatedAt: now,
    };

    const extraEvents: ActivityEvent[] = [];
    if (params.hintTriggered) {
      extraEvents.push({
        id: `ev_${crypto.randomBytes(5).toString('hex')}`,
        timestamp: now,
        playerId: player.id,
        playerName: player.name,
        avatar: player.avatar,
        category: player.category,
        type: 'hint_used',
        levelNumber: nextLevel,
        message: `${player.name} viewed Key Blocks Hint on L${nextLevel}`,
        adminOnly: true,
      });
    }

    const updatedPlayer: PlayerRecord = {
      ...player,
      currentLevel: nextLevel,
      connected: true,
      lastActiveAt: now,
      telemetry: updatedTelemetry,
    };

    this.rooms.set(room.roomCode, {
      ...room,
      players: { ...room.players, [player.id]: updatedPlayer },
      recentActivity: [...extraEvents, ...room.recentActivity].slice(
        0,
        MAX_ACTIVITY_ITEMS
      ),
    });
    this.dirtyRooms.add(room.roomCode);
  }

  setConnectionState(
    roomCodeInput: string,
    playerId: string,
    connected: boolean
  ): void {
    const room = this.rooms.get(normalizeRoomCode(roomCodeInput));
    if (!room || !room.players[playerId]) return;
    const player = room.players[playerId];
    const updated: PlayerRecord = {
      ...player,
      connected,
      lastActiveAt: new Date().toISOString(),
    };
    this.rooms.set(room.roomCode, {
      ...room,
      players: { ...room.players, [playerId]: updated },
    });
  }

  recordLevelAttempt(
    params: {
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
    },
    nowMsOverride?: number
  ): {
    player: PlayerRecord;
    pointsDelta: number;
    levelPoints: number;
  } {
    const room = this.rooms.get(normalizeRoomCode(params.roomCode));
    if (!room) throw new Error('Room not found');
    const player = room.players[params.playerId];
    if (!player) throw new Error('Player not found in room');

    const nowMs = nowMsOverride ?? Date.now();
    if (!player.isBot) {
      const timerState = computePlayerTimerState(room, player, nowMs);
      if (
        timerState.enabled &&
        timerState.isExpired &&
        timerState.overtimeMs > BUZZER_BEATER_GRACE_MS
      ) {
        throw new Error('Your match time is finished!');
      }
    }

    const levelNum = Math.max(1, Math.min(20, Math.floor(params.levelNumber)));
    const levelDef = getLevel(player.category, levelNum);
    const prev = player.levels[levelNum] ?? {
      levelNumber: levelNum,
      status: 'not_started' as const,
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

    const now = new Date(nowMs).toISOString();
    const nextAttempts = prev.attempts + 1;
    const totalHints = Math.max(prev.hintsUsed, Math.max(0, params.hintsUsed));
    const safeDuration = Math.max(500, Math.min(3600_000, params.durationMs));
    const safeBlocks = Math.max(0, Math.floor(params.blocksUsed));

    const earnedPoints = calculateLevelPoints({
      levelNumber: levelNum,
      passed: params.passed,
      optimal: params.optimal,
      attemptsOnLevel: nextAttempts,
      hintsUsed: totalHints,
      durationMs: safeDuration,
    });

    const bestPoints = Math.max(prev.pointsEarned, earnedPoints);
    const pointsDelta = Math.max(0, bestPoints - prev.pointsEarned);

    const nextStatus = params.optimal
      ? 'optimal'
      : params.passed
        ? prev.status === 'optimal'
          ? 'optimal'
          : 'passed'
        : prev.status === 'not_started'
          ? 'attempted'
          : prev.status;

    const nextBestBlocks = params.passed
      ? prev.bestBlocks === null
        ? safeBlocks
        : Math.min(prev.bestBlocks, safeBlocks)
      : prev.bestBlocks;

    const nextBestTime = params.passed
      ? prev.bestTimeMs === null
        ? safeDuration
        : Math.min(prev.bestTimeMs, safeDuration)
      : prev.bestTimeMs;

    const updatedLevel = {
      ...prev,
      status: nextStatus,
      bestBlocks: nextBestBlocks,
      attempts: nextAttempts,
      hintsUsed: totalHints,
      bestTimeMs: nextBestTime,
      pointsEarned: bestPoints,
      lastCode: params.code.slice(0, 4000),
      completedAt: params.passed ? prev.completedAt ?? now : prev.completedAt,
    };

    const nextLevels = { ...player.levels, [levelNum]: updatedLevel };
    const completedTotal = Object.values(nextLevels).filter(
      (l) => l.status === 'passed' || l.status === 'optimal'
    ).length;

    const liveStatus: LivePlayerStatus = params.optimal
      ? 'optimal'
      : params.passed
        ? 'passed'
        : params.failureStatus ?? 'incomplete';

    const updatedPlayer: PlayerRecord = {
      ...player,
      currentLevel:
        params.passed && levelNum < 20
          ? Math.max(player.currentLevel, levelNum + 1)
          : player.currentLevel,
      lastActiveAt: now,
      timerCompletedAt:
        completedTotal === 20
          ? player.timerCompletedAt ?? now
          : player.timerCompletedAt ?? null,
      levels: nextLevels,
      telemetry: {
        ...player.telemetry,
        currentLevel: levelNum,
        liveBlockCount: safeBlocks,
        liveCode: params.code.slice(0, 4000),
        liveStatus,
        lastErrorMessage: params.passed
          ? null
          : params.errorMessage ?? 'Did not reach Energy Core',
        currentLevelAttempts: nextAttempts,
        currentLevelHints: totalHints,
        updatedAt: now,
      },
    };

    const newEvents: ActivityEvent[] = [];
    if (params.passed) {
      newEvents.push({
        id: `ev_${crypto.randomBytes(5).toString('hex')}`,
        timestamp: now,
        playerId: player.id,
        playerName: player.name,
        avatar: player.avatar,
        category: player.category,
        type: params.optimal ? 'optimal' : 'passed',
        levelNumber: levelNum,
        pointsDelta,
        message: params.optimal
          ? `${player.name} solved L${levelNum} Optimally! (+${pointsDelta} pts)`
          : `${player.name} cleared L${levelNum} (+${pointsDelta} pts)`,
      });
      if (completedTotal === 20 && prev.completedAt === null) {
        newEvents.push({
          id: `ev_${crypto.randomBytes(5).toString('hex')}`,
          timestamp: now,
          playerId: player.id,
          playerName: player.name,
          avatar: player.avatar,
          category: player.category,
          type: 'completed_all',
          levelNumber: 20,
          message: `🏆 ${player.name} completed ALL 20 levels!`,
        });
      }
    } else {
      newEvents.push({
        id: `ev_${crypto.randomBytes(5).toString('hex')}`,
        timestamp: now,
        playerId: player.id,
        playerName: player.name,
        avatar: player.avatar,
        category: player.category,
        type: 'attempt_failed',
        levelNumber: levelNum,
        message: `${player.name} run #${nextAttempts} on L${levelNum}: ${params.errorMessage || liveStatus}`,
        adminOnly: true,
      });
    }

    const nextRoom: RoomData = {
      ...room,
      players: { ...room.players, [player.id]: updatedPlayer },
      recentActivity: [...newEvents, ...room.recentActivity].slice(
        0,
        MAX_ACTIVITY_ITEMS
      ),
    };
    this.rooms.set(room.roomCode, nextRoom);
    this.saveToDisk(room.roomCode);

    return {
      player: updatedPlayer,
      pointsDelta,
      levelPoints: bestPoints,
    };
  }

  getMultiRoomSnapshot(lanUrls: string[]): RoomSnapshot {
    const publicRooms = Array.from(this.rooms.values()).filter(
      (r) => !r.isRehearsal
    );
    const allPlayers: PlayerRecord[] = [];
    const combinedActivity: ActivityEvent[] = [];

    for (const r of publicRooms) {
      for (const p of Object.values(r.players)) {
        allPlayers.push(this.withFreshOnline(p));
      }
      for (const ev of r.recentActivity) {
        if (!ev.adminOnly) {
          combinedActivity.push({ ...ev, roomCode: r.roomCode });
        }
      }
    }

    combinedActivity.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    const leaderboard = buildLeaderboardEntries(allPlayers);

    return {
      roomCode: ALL_ROOMS_CODE,
      roomName: `All Active Tournament Sessions (${publicRooms.length} Rooms)`,
      createdAt: new Date().toISOString(),
      competitionStatus: 'active',
      competitionStartedAt: null,
      isMultiRoomAggregate: true,
      lockedCategory: null,
      isActiveDefault: false,
      isRehearsal: false,
      waitForHostStart: false,
      hostMatchStarted: true,
      stationLockEnabled: true,
      heatNumber: 1,
      timerDurationMinutes: null,
      timerMode: 'per_player',
      timerPaused: false,
      timerPausedAt: null,
      roomTimerStartedAt: null,
      roomBonusSeconds: 0,
      serverNowMs: Date.now(),
      leaderboard,
      categoryStandings: {
        grade12: leaderboard.filter((e) => e.category === 'grade12'),
        grade34: leaderboard.filter((e) => e.category === 'grade34'),
        grade56: leaderboard.filter((e) => e.category === 'grade56'),
      },
      recentActivity: combinedActivity.slice(0, 40),
      lanUrls,
      playerCount: allPlayers.length,
    };
  }

  getRoomSnapshot(roomCodeInput: string, lanUrls: string[]): RoomSnapshot {
    const norm = normalizeRoomCode(roomCodeInput);
    if (norm === ALL_ROOMS_CODE) {
      return this.getMultiRoomSnapshot(lanUrls);
    }
    const room = this.getOrCreateRoom(norm);
    const players = Object.values(room.players).map((p) =>
      this.withFreshOnline(p)
    );
    const leaderboard = buildLeaderboardEntries(players);

    return {
      roomCode: room.roomCode,
      roomName: room.roomName,
      createdAt: room.createdAt,
      competitionStatus: room.competitionStatus,
      competitionStartedAt: room.competitionStartedAt,
      lockedCategory: room.lockedCategory,
      isActiveDefault: room.isActiveDefault,
      isRehearsal: room.isRehearsal,
      waitForHostStart: room.waitForHostStart,
      hostMatchStarted: room.hostMatchStarted,
      stationLockEnabled: room.stationLockEnabled,
      heatNumber: room.heatNumber,
      lastResetAt: room.lastResetAt ?? null,
      timerDurationMinutes: room.timerDurationMinutes,
      timerMode: room.timerMode,
      timerPaused: room.timerPaused,
      timerPausedAt: room.timerPausedAt,
      roomTimerStartedAt: room.roomTimerStartedAt,
      roomBonusSeconds: room.roomBonusSeconds,
      serverNowMs: Date.now(),
      leaderboard,
      categoryStandings: {
        grade12: leaderboard.filter((e) => e.category === 'grade12'),
        grade34: leaderboard.filter((e) => e.category === 'grade34'),
        grade56: leaderboard.filter((e) => e.category === 'grade56'),
      },
      // Public snapshot hides admin-only error/hint diagnostics
      recentActivity: room.recentActivity
        .filter((ev) => !ev.adminOnly)
        .map((ev) => ({ ...ev, roomCode: room.roomCode }))
        .slice(0, 40),
      lanUrls,
      playerCount: players.length,
    };
  }

  private buildMonitorDataFromPlayers(params: {
    roomCode: string;
    roomName: string;
    isMultiRoomAggregate?: boolean;
    lockedCategory: GradeCategory | null;
    isActiveDefault: boolean;
    isRehearsal: boolean;
    waitForHostStart: boolean;
    hostMatchStarted: boolean;
    stationLockEnabled: boolean;
    heatNumber: number;
    lastResetAt?: string | null;
    timerDurationMinutes?: number | null;
    timerMode?: MatchTimerMode;
    timerPaused?: boolean;
    timerPausedAt?: string | null;
    roomTimerStartedAt?: string | null;
    roomBonusSeconds?: number;
    playerList: PlayerRecord[];
    liveEvents: ActivityEvent[];
    lanUrls: string[];
  }): AdminMonitorSnapshot {
    const freshPlayers = params.playerList.map((p) =>
      this.withFreshOnline(p)
    );
    const leaderboard = buildLeaderboardEntries(freshPlayers);
    // Map by composite roomCode+id so multi-room demo bots with same bot id don't collide!
    const playerByKey = new Map(
      freshPlayers.map((p) => [`${p.roomCode}:${p.id}`, p])
    );

    const monitorPlayers: AdminPlayerMonitorItem[] = leaderboard.map((entry) => {
      const player = playerByKey.get(`${entry.roomCode}:${entry.playerId}`)!;
      const lvl20Status = player.levels[20]?.status;
      const isLvl20Done =
        lvl20Status === 'optimal' || lvl20Status === 'passed';
      const activeLvlNum = isLvl20Done
        ? 20
        : player.telemetry?.currentLevel || player.currentLevel;
      const lvlDef = getLevel(player.category, activeLvlNum);
      const baseTel =
        player.telemetry ?? createInitialTelemetry(activeLvlNum);
      const telemetry: LiveTelemetry = isLvl20Done
        ? {
            ...baseTel,
            currentLevel: 20,
            liveStatus: lvl20Status === 'optimal' ? 'optimal' : 'passed',
            liveBlockCount:
              player.levels[20].bestBlocks ?? baseTel.liveBlockCount,
            liveCode: player.levels[20].lastCode || baseTel.liveCode,
            currentLevelAttempts: player.levels[20].attempts,
            currentLevelHints: player.levels[20].hintsUsed,
            lastErrorMessage: null,
          }
        : baseTel;
      const { needsHelp, helpReason } = evaluatePlayerHelp(player);

      const levelStatuses: Array<
        'not_started' | 'attempted' | 'passed' | 'optimal'
      > = [];
      for (let i = 1; i <= 20; i++) {
        levelStatuses.push(player.levels[i]?.status ?? 'not_started');
      }

      return {
        entry,
        telemetry,
        currentLevelTitle: lvlDef.title,
        currentLevelIdealBlocks: lvlDef.idealUserBlocks,
        currentLevelConcept: lvlDef.concept,
        needsHelp,
        helpReason,
        levelStatuses,
        currentLevelGuide: getAdminLevelGuide(player.category, activeLvlNum),
        compactBackup: player.isBot
          ? undefined
          : buildCompactPlayerBackup(player),
      };
    });

    const totalPlayers = monitorPlayers.length;
    const onlinePlayers = monitorPlayers.filter((p) => p.entry.connected).length;
    const needingHelpCount = monitorPlayers.filter((p) => p.needsHelp).length;
    const totalRunsSubmitted = monitorPlayers.reduce(
      (acc, p) => acc + p.entry.totalAttempts,
      0
    );
    const avgCompletionPercent =
      totalPlayers > 0
        ? Math.round(
            (monitorPlayers.reduce(
              (acc, p) => acc + p.entry.levelsCompleted / 20,
              0
            ) /
              totalPlayers) *
              100
          )
        : 0;

    const calcCat = (cat: GradeCategory) => {
      const subset = monitorPlayers.filter((p) => p.entry.category === cat);
      return {
        total: subset.length,
        online: subset.filter((p) => p.entry.connected).length,
        avgCompleted:
          subset.length > 0
            ? Math.round(
                (subset.reduce((a, p) => a + p.entry.levelsCompleted, 0) /
                  subset.length) *
                  10
              ) / 10
            : 0,
      };
    };

    return {
      generatedAt: new Date().toISOString(),
      roomCode: params.roomCode,
      roomName: params.roomName,
      storageMode: this.getStorageMode(),
      isMultiRoomAggregate: params.isMultiRoomAggregate,
      lockedCategory: params.lockedCategory,
      isActiveDefault: params.isActiveDefault,
      isRehearsal: params.isRehearsal,
      waitForHostStart: params.waitForHostStart,
      hostMatchStarted: params.hostMatchStarted,
      stationLockEnabled: params.stationLockEnabled,
      heatNumber: params.heatNumber,
      lastResetAt: params.lastResetAt ?? null,
      timerDurationMinutes: params.timerDurationMinutes ?? null,
      timerMode: params.timerMode ?? 'per_player',
      timerPaused: Boolean(params.timerPaused),
      timerPausedAt: params.timerPausedAt ?? null,
      roomTimerStartedAt: params.roomTimerStartedAt ?? null,
      roomBonusSeconds: params.roomBonusSeconds ?? 0,
      serverNowMs: Date.now(),
      lanUrls: params.lanUrls,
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
      players: monitorPlayers,
      liveEvents: params.liveEvents.slice(0, 60),
    };
  }

  getMultiRoomAdminMonitorSnapshot(lanUrls: string[]): AdminMonitorSnapshot {
    const activeRooms = Array.from(this.rooms.values()).filter(
      (r) => !r.isRehearsal
    );
    const playerList: PlayerRecord[] = [];
    const liveEvents: ActivityEvent[] = [];

    for (const r of activeRooms) {
      for (const p of Object.values(r.players)) {
        playerList.push(p);
      }
      for (const ev of r.recentActivity) {
        liveEvents.push({ ...ev, roomCode: r.roomCode });
      }
    }
    liveEvents.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

    return this.buildMonitorDataFromPlayers({
      roomCode: ALL_ROOMS_CODE,
      roomName: `All Active Tournament Rooms (${activeRooms.length} Simultaneous Links)`,
      isMultiRoomAggregate: true,
      lockedCategory: null,
      isActiveDefault: false,
      isRehearsal: false,
      waitForHostStart: false,
      hostMatchStarted: true,
      stationLockEnabled: true,
      heatNumber: 1,
      playerList,
      liveEvents,
      lanUrls,
    });
  }

  getAdminMonitorSnapshot(
    roomCodeInput: string,
    lanUrls: string[]
  ): AdminMonitorSnapshot {
    const norm = normalizeRoomCode(roomCodeInput);
    if (norm === ALL_ROOMS_CODE) {
      return this.getMultiRoomAdminMonitorSnapshot(lanUrls);
    }
    const room = this.getOrCreateRoom(norm);
    return this.buildMonitorDataFromPlayers({
      roomCode: room.roomCode,
      roomName: room.roomName,
      lockedCategory: room.lockedCategory,
      isActiveDefault: room.isActiveDefault,
      isRehearsal: room.isRehearsal,
      waitForHostStart: room.waitForHostStart,
      hostMatchStarted: room.hostMatchStarted,
      stationLockEnabled: room.stationLockEnabled,
      heatNumber: room.heatNumber,
      lastResetAt: room.lastResetAt ?? null,
      timerDurationMinutes: room.timerDurationMinutes,
      timerMode: room.timerMode,
      timerPaused: room.timerPaused,
      timerPausedAt: room.timerPausedAt,
      roomTimerStartedAt: room.roomTimerStartedAt,
      roomBonusSeconds: room.roomBonusSeconds,
      playerList: Object.values(room.players),
      liveEvents: room.recentActivity.map((ev) => ({
        ...ev,
        roomCode: room.roomCode,
      })),
      lanUrls,
    });
  }

  getPlayerReport(
    roomCodeInput: string,
    playerId: string,
    options?: { includeCode?: boolean }
  ): PlayerStandingReport {
    const room = this.rooms.get(normalizeRoomCode(roomCodeInput));
    if (!room) throw new Error('Room not found');
    const player = room.players[playerId];
    if (!player) throw new Error('Player not found');
    const report = buildPlayerStandingReport({
      roomCode: room.roomCode,
      roomName: room.roomName,
      player,
      allPlayers: Object.values(room.players),
    });

    // Anti-cheat protection: strip raw solved code for public/spectator/student requests
    if (!options?.includeCode) {
      return {
        ...report,
        levelMatrix: report.levelMatrix.map((row) => ({
          ...row,
          lastCode: '',
        })),
      };
    }

    return report;
  }

  exportRoomCsv(roomCodeInput: string): string {
    const room = this.getOrCreateRoom(roomCodeInput);
    return buildStandingsCsv(room.roomCode, Object.values(room.players));
  }

  setStationLock(roomCodeInput: string, enabled: boolean): RoomData {
    const room = this.getOrCreateRoom(roomCodeInput);
    const nextRoom: RoomData = {
      ...room,
      stationLockEnabled: enabled,
    };
    this.rooms.set(room.roomCode, nextRoom);
    this.saveToDisk(room.roomCode);
    return nextRoom;
  }

  setWaitHostStartConfig(
    roomCodeInput: string,
    params: { waitForHostStart?: boolean; hostMatchStarted?: boolean },
    nowMsOverride?: number
  ): RoomData {
    const room = this.getOrCreateRoom(roomCodeInput);
    const nextWait =
      params.waitForHostStart !== undefined
        ? Boolean(params.waitForHostStart)
        : room.waitForHostStart;

    let nextStarted = room.hostMatchStarted;
    if (!nextWait) {
      nextStarted = true;
    } else if (params.hostMatchStarted !== undefined) {
      nextStarted = Boolean(params.hostMatchStarted);
    } else if (!room.waitForHostStart && nextWait) {
      // Newly enabling Wait-for-Host-Start opens the waiting lounge gate
      nextStarted = false;
    }

    const nowMs = nowMsOverride ?? Date.now();
    const now = new Date(nowMs).toISOString();
    const events = [...room.recentActivity];
    const nextPlayers: Record<string, PlayerRecord> = { ...room.players };

    if (!room.hostMatchStarted && nextStarted) {
      for (const [pid, p] of Object.entries(nextPlayers)) {
        if (!p.releasedByTeacher && !p.timerStartedAt) {
          nextPlayers[pid] = {
            ...p,
            timerStartedAt: now,
            timerBonusSeconds: p.timerBonusSeconds ?? 0,
          };
        }
      }
      events.unshift({
        id: `ev_${crypto.randomBytes(5).toString('hex')}`,
        timestamp: now,
        playerId: 'admin',
        playerName: 'Tournament Host',
        avatar: '🚦',
        category: 'grade34',
        type: 'joined',
        message: room.timerDurationMinutes
          ? `Host started the match (${room.timerDurationMinutes}m timer live) — All stations GO!`
          : 'Host started the match — All stations GO!',
      });
    } else if (room.hostMatchStarted && !nextStarted) {
      for (const [pid, p] of Object.entries(nextPlayers)) {
        const solvedAny = Object.values(p.levels).some(
          (l) => l.status === 'passed' || l.status === 'optimal'
        );
        if (!p.releasedByTeacher && !solvedAny) {
          nextPlayers[pid] = { ...p, timerStartedAt: null };
        }
      }
    }

    const nextRoom: RoomData = {
      ...room,
      waitForHostStart: nextWait,
      hostMatchStarted: nextStarted,
      competitionStartedAt:
        !room.hostMatchStarted && nextStarted ? now : room.competitionStartedAt,
      roomTimerStartedAt:
        !room.hostMatchStarted && nextStarted
          ? now
          : !nextStarted
            ? null
            : room.roomTimerStartedAt || now,
      timerPaused: !nextStarted ? false : room.timerPaused,
      timerPausedAt: !nextStarted ? null : room.timerPausedAt,
      players: nextPlayers,
      recentActivity: events.slice(0, MAX_ACTIVITY_ITEMS),
    };
    this.rooms.set(room.roomCode, nextRoom);
    this.saveToDisk(room.roomCode);
    return nextRoom;
  }

  configureRoomTimer(
    roomCodeInput: string,
    params: {
      timerDurationMinutes?: number | null;
      timerMode?: MatchTimerMode;
      startMatchNow?: boolean;
      holdBeforeStart?: boolean;
    },
    nowMsOverride?: number
  ): RoomData {
    const room = this.getOrCreateRoom(roomCodeInput);
    const nowMs = nowMsOverride ?? Date.now();
    const now = new Date(nowMs).toISOString();

    const nextDuration =
      params.timerDurationMinutes !== undefined
        ? sanitizeTimerDurationMinutes(params.timerDurationMinutes)
        : room.timerDurationMinutes;
    const nextMode: MatchTimerMode = isValidTimerMode(params.timerMode)
      ? params.timerMode
      : room.timerMode || 'per_player';

    let nextWait = room.waitForHostStart;
    let nextStarted = room.hostMatchStarted;
    let nextRoomTimerStartedAt = room.roomTimerStartedAt;
    let nextPaused = room.timerPaused;
    let nextPausedAt = room.timerPausedAt;
    let nextRoomBonus = room.roomBonusSeconds;

    if (params.holdBeforeStart) {
      nextWait = true;
      nextStarted = false;
      nextRoomTimerStartedAt = null;
      nextPaused = false;
      nextPausedAt = null;
      nextRoomBonus = 0;
    } else if (params.startMatchNow) {
      nextStarted = true;
      nextPaused = false;
      nextPausedAt = null;
      nextRoomBonus = 0;
      nextRoomTimerStartedAt = now;
    } else if (nextStarted && nextDuration && !nextRoomTimerStartedAt) {
      nextRoomTimerStartedAt = now;
    }

    if (!nextDuration) {
      nextPaused = false;
      nextPausedAt = null;
      nextRoomBonus = 0;
    }

    const nextPlayers: Record<string, PlayerRecord> = { ...room.players };
    if (nextDuration && nextStarted) {
      const anchor = nextPaused && nextPausedAt ? nextPausedAt : now;
      for (const [pid, p] of Object.entries(nextPlayers)) {
        if (!p.releasedByTeacher && !p.timerStartedAt) {
          nextPlayers[pid] = {
            ...p,
            timerStartedAt: anchor,
            timerBonusSeconds: p.timerBonusSeconds ?? 0,
          };
        }
      }
    } else if (params.holdBeforeStart) {
      for (const [pid, p] of Object.entries(nextPlayers)) {
        const solvedAny = Object.values(p.levels).some(
          (l) => l.status === 'passed' || l.status === 'optimal'
        );
        if (!p.releasedByTeacher && !solvedAny) {
          nextPlayers[pid] = { ...p, timerStartedAt: null };
        }
      }
    }

    const events = [...room.recentActivity];
    if (params.startMatchNow && !room.hostMatchStarted) {
      events.unshift({
        id: `ev_${crypto.randomBytes(5).toString('hex')}`,
        timestamp: now,
        playerId: 'admin',
        playerName: 'Tournament Host',
        avatar: '⏱️',
        category: 'grade34',
        type: 'joined',
        message: nextDuration
          ? `Host started ${nextDuration}-min timed match (${nextMode === 'per_player' ? 'Per-Player Start' : 'Shared Cutoff'})!`
          : 'Host started the match — Open for joining!',
      });
    } else if (nextDuration !== room.timerDurationMinutes) {
      events.unshift({
        id: `ev_${crypto.randomBytes(5).toString('hex')}`,
        timestamp: now,
        playerId: 'admin',
        playerName: 'Tournament Host',
        avatar: '⏱️',
        category: 'grade34',
        type: 'joined',
        message: nextDuration
          ? `Host set match timer to ${nextDuration} min (${nextMode === 'per_player' ? 'Per-Player Start' : 'Shared Cutoff'})`
          : 'Host switched match timer to Unlimited (No Timer)',
        adminOnly: true,
      });
    }

    const nextRoom: RoomData = {
      ...room,
      waitForHostStart: nextWait,
      hostMatchStarted: nextStarted,
      competitionStartedAt:
        params.startMatchNow && !room.hostMatchStarted
          ? now
          : room.competitionStartedAt,
      timerDurationMinutes: nextDuration,
      timerMode: nextMode,
      timerPaused: nextPaused,
      timerPausedAt: nextPausedAt,
      roomTimerStartedAt: nextRoomTimerStartedAt,
      roomBonusSeconds: nextRoomBonus,
      players: nextPlayers,
      recentActivity: events.slice(0, MAX_ACTIVITY_ITEMS),
    };
    this.rooms.set(room.roomCode, nextRoom);
    this.saveToDisk(room.roomCode);
    return nextRoom;
  }

  setRoomTimerPaused(
    roomCodeInput: string,
    paused: boolean,
    nowMsOverride?: number
  ): RoomData {
    const room = this.getOrCreateRoom(roomCodeInput);
    if (!room.timerDurationMinutes) return room;

    const nowMs = nowMsOverride ?? Date.now();
    const nowIso = new Date(nowMs).toISOString();

    if (paused && !room.timerPaused) {
      const nextRoom: RoomData = {
        ...room,
        timerPaused: true,
        timerPausedAt: nowIso,
      };
      this.rooms.set(room.roomCode, nextRoom);
      this.saveToDisk(room.roomCode);
      return nextRoom;
    }

    if (!paused && room.timerPaused) {
      const pausedAtMs = room.timerPausedAt
        ? Date.parse(room.timerPausedAt)
        : nowMs;
      const deltaMs = Math.max(
        0,
        nowMs - (Number.isFinite(pausedAtMs) ? pausedAtMs : nowMs)
      );

      const shiftIso = (iso: string | null | undefined): string | null => {
        if (!iso) return null;
        const parsed = Date.parse(iso);
        if (!Number.isFinite(parsed)) return iso;
        return new Date(parsed + deltaMs).toISOString();
      };

      const nextPlayers: Record<string, PlayerRecord> = {};
      for (const [pid, p] of Object.entries(room.players)) {
        if (p.releasedByTeacher || p.timerCompletedAt || !p.timerStartedAt) {
          nextPlayers[pid] = p;
        } else {
          nextPlayers[pid] = {
            ...p,
            timerStartedAt: shiftIso(p.timerStartedAt),
          };
        }
      }

      const nextRoom: RoomData = {
        ...room,
        timerPaused: false,
        timerPausedAt: null,
        roomTimerStartedAt: shiftIso(room.roomTimerStartedAt),
        players: nextPlayers,
      };
      this.rooms.set(room.roomCode, nextRoom);
      this.saveToDisk(room.roomCode);
      return nextRoom;
    }

    return room;
  }

  addBonusTime(
    roomCodeInput: string,
    params: { addSeconds: number; playerId?: string },
    nowMsOverride?: number
  ): RoomData {
    const room = this.getOrCreateRoom(roomCodeInput);
    if (!room.timerDurationMinutes) return room;

    const addSec = Math.max(-3600, Math.min(7200, Math.round(params.addSeconds)));
    if (addSec === 0) return room;
    const nowMs = nowMsOverride ?? Date.now();

    if (params.playerId) {
      const target = room.players[params.playerId];
      if (!target) return room;
      const st = computePlayerTimerState(room, target, nowMs);
      let nextPlayerBonus = target.timerBonusSeconds ?? 0;

      if (addSec > 0 && st.enabled && st.isExpired) {
        const neededMs = st.overtimeMs + addSec * 1_000;
        nextPlayerBonus += Math.ceil(neededMs / 1_000);
      } else {
        nextPlayerBonus = Math.max(0, nextPlayerBonus + addSec);
      }

      const nextRoom: RoomData = {
        ...room,
        players: {
          ...room.players,
          [target.id]: {
            ...target,
            timerBonusSeconds: nextPlayerBonus,
          },
        },
      };
      this.rooms.set(room.roomCode, nextRoom);
      this.saveToDisk(room.roomCode);
      return nextRoom;
    }

    const nextRoomBonus = Math.max(0, (room.roomBonusSeconds || 0) + addSec);
    const tempRoom: RoomData = { ...room, roomBonusSeconds: nextRoomBonus };
    const nextPlayers: Record<string, PlayerRecord> = {};

    for (const [pid, p] of Object.entries(room.players)) {
      if (p.releasedByTeacher || p.isBot || addSec <= 0) {
        nextPlayers[pid] = p;
        continue;
      }
      const stAfterRoomBonus = computePlayerTimerState(tempRoom, p, nowMs);
      if (
        stAfterRoomBonus.enabled &&
        (stAfterRoomBonus.remainingMs ?? 0) < addSec * 1_000 &&
        computePlayerTimerState(room, p, nowMs).isExpired
      ) {
        const deficitMs =
          addSec * 1_000 - (stAfterRoomBonus.remainingMs ?? 0) + stAfterRoomBonus.overtimeMs;
        nextPlayers[pid] = {
          ...p,
          timerBonusSeconds:
            (p.timerBonusSeconds ?? 0) + Math.ceil(deficitMs / 1_000),
        };
      } else {
        nextPlayers[pid] = p;
      }
    }

    const nextRoom: RoomData = {
      ...tempRoom,
      players: nextPlayers,
    };
    this.rooms.set(room.roomCode, nextRoom);
    this.saveToDisk(room.roomCode);
    return nextRoom;
  }

  /**
   * Releases all connected student tablets/laptops for the Next Heat / Next Class
   * WITHOUT deleting previous players' scores or standing reports.
   */
  advanceHeat(roomCodeInput: string): RoomData {
    const room = this.getOrCreateRoom(roomCodeInput);
    const now = new Date().toISOString();
    const nextHeat = (room.heatNumber || 1) + 1;

    const updatedPlayers: Record<string, PlayerRecord> = {};
    for (const [pid, player] of Object.entries(room.players)) {
      updatedPlayers[pid] = player.isBot
        ? { ...player, connected: true }
        : finalizeReleasedPlayerState(player, now);
    }

    const event: ActivityEvent = {
      id: `ev_${crypto.randomBytes(5).toString('hex')}`,
      timestamp: now,
      playerId: 'admin',
      playerName: 'Teacher Host',
      avatar: '🛡️',
      category: 'grade34',
      type: 'joined',
      message: `Released all stations for Heat #${nextHeat} (previous scores preserved)`,
      adminOnly: true,
    };

    const nextRoom: RoomData = {
      ...room,
      heatNumber: nextHeat,
      stationLockEnabled: true,
      // If Wait-for-Host-Start is ON, re-arm the waiting lounge for the next heat!
      hostMatchStarted: !room.waitForHostStart,
      timerPaused: false,
      timerPausedAt: null,
      roomTimerStartedAt: !room.waitForHostStart ? now : null,
      roomBonusSeconds: 0,
      players: updatedPlayers,
      recentActivity: [event, ...room.recentActivity].slice(
        0,
        MAX_ACTIVITY_ITEMS
      ),
    };
    this.rooms.set(room.roomCode, nextRoom);
    this.saveToDisk(room.roomCode);
    return nextRoom;
  }

  /**
   * Releases or removes a single student record (e.g., wrong division mistake).
   */
  releaseSinglePlayer(
    roomCodeInput: string,
    playerId: string,
    removeRecord = false
  ): RoomData {
    const room = this.getOrCreateRoom(roomCodeInput);
    if (!room.players[playerId]) return room;

    const nextPlayers = { ...room.players };
    if (removeRecord) {
      delete nextPlayers[playerId];
    } else {
      nextPlayers[playerId] = finalizeReleasedPlayerState(
        nextPlayers[playerId],
        new Date().toISOString()
      );
    }

    const nextRoom: RoomData = {
      ...room,
      players: nextPlayers,
    };
    this.rooms.set(room.roomCode, nextRoom);
    this.saveToDisk(room.roomCode);
    return nextRoom;
  }

  /**
   * Creates an automatic Dual Backup (.json full restore + .csv spreadsheet)
   * before resetting or deleting any room leaderboard.
   */
  createRoomBackup(
    roomCodeInput: string,
    reason: RoomBackupMeta['reason'] = 'manual'
  ): RoomBackupMeta {
    const code = normalizeRoomCode(roomCodeInput);
    const room = this.getOrCreateRoom(code);
    const now = new Date();
    const stamp = now
      .toISOString()
      .replace(/[:.]/g, '-')
      .replace('T', '_')
      .slice(0, 19);
    const shortId = crypto.randomBytes(3).toString('hex');
    const backupId = `${code}_${stamp}_${shortId}`;
    const fileNameJson = `${backupId}.json`;
    const fileNameCsv = `${backupId}.csv`;
    const csv = buildStandingsCsv(room.roomCode, Object.values(room.players));

    const meta: RoomBackupMeta = {
      backupId,
      roomCode: room.roomCode,
      roomName: room.roomName,
      reason,
      createdAt: now.toISOString(),
      playerCount: Object.keys(room.players).length,
      heatNumber: room.heatNumber,
      fileNameJson,
      fileNameCsv,
    };

    const clonedRoom: RoomData = JSON.parse(JSON.stringify(room)) as RoomData;
    this.memoryBackups.set(backupId, { meta, roomData: clonedRoom, csv });
    this.dirtyBackups.add(backupId);

    if (this.backupsDir) {
      fs.mkdirSync(this.backupsDir, { recursive: true });
      fs.writeFileSync(
        path.join(this.backupsDir, fileNameJson),
        JSON.stringify({ meta, roomData: clonedRoom }, null, 2),
        'utf-8'
      );
      fs.writeFileSync(path.join(this.backupsDir, fileNameCsv), csv, 'utf-8');
    }

    return meta;
  }

  listBackups(roomCodeFilter?: string): RoomBackupMeta[] {
    const normalizedFilter = roomCodeFilter
      ? normalizeRoomCode(roomCodeFilter)
      : null;
    const byId = new Map<string, RoomBackupMeta>();

    for (const item of this.memoryBackups.values()) {
      byId.set(item.meta.backupId, item.meta);
    }

    if (this.backupsDir && fs.existsSync(this.backupsDir)) {
      const files = fs
        .readdirSync(this.backupsDir)
        .filter((f) => f.endsWith('.json'));
      for (const file of files) {
        try {
          const raw = fs.readFileSync(path.join(this.backupsDir, file), 'utf-8');
          const parsed = JSON.parse(raw) as { meta?: RoomBackupMeta };
          if (parsed.meta) {
            byId.set(parsed.meta.backupId, parsed.meta);
          }
        } catch {
          // Ignore malformed backup file
        }
      }
    }

    return Array.from(byId.values())
      .filter((m) => !normalizedFilter || m.roomCode === normalizedFilter)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getBackupCsv(backupId: string): { fileName: string; csv: string } {
    const cleanId = backupId.replace(/[^A-Za-z0-9_-]/g, '');
    if (this.backupsDir) {
      const csvPath = path.join(this.backupsDir, `${cleanId}.csv`);
      if (fs.existsSync(csvPath)) {
        return {
          fileName: `${cleanId}.csv`,
          csv: fs.readFileSync(csvPath, 'utf-8'),
        };
      }
      const jsonPath = path.join(this.backupsDir, `${cleanId}.json`);
      if (fs.existsSync(jsonPath)) {
        const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf-8')) as {
          roomData: RoomData;
        };
        return {
          fileName: `${cleanId}.csv`,
          csv: buildStandingsCsv(
            parsed.roomData.roomCode,
            Object.values(parsed.roomData.players ?? {})
          ),
        };
      }
      throw new Error('Backup not found');
    }

    const mem = this.memoryBackups.get(cleanId);
    if (!mem) throw new Error('Backup not found');
    return { fileName: mem.meta.fileNameCsv, csv: mem.csv };
  }

  restoreRoomBackup(backupId: string): RoomData {
    const cleanId = backupId.replace(/[^A-Za-z0-9_-]/g, '');
    let restoredRoom: RoomData | null = null;

    if (this.backupsDir) {
      const jsonPath = path.join(this.backupsDir, `${cleanId}.json`);
      if (!fs.existsSync(jsonPath)) {
        throw new Error('Backup archive not found');
      }
      const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf-8')) as {
        roomData: RoomData;
      };
      restoredRoom = parsed.roomData;
    } else {
      const mem = this.memoryBackups.get(cleanId);
      if (!mem) throw new Error('Backup archive not found');
      restoredRoom = JSON.parse(JSON.stringify(mem.roomData)) as RoomData;
    }

    const code = normalizeRoomCode(restoredRoom.roomCode);
    const current = this.rooms.get(code);
    if (current && Object.keys(current.players).length > 0) {
      this.createRoomBackup(code, 'pre-restore');
    }

    const sanitizedPlayers: Record<string, PlayerRecord> = {};
    for (const [pid, p] of Object.entries(restoredRoom.players ?? {})) {
      sanitizedPlayers[pid] = {
        ...p,
        connected: Boolean(p.isBot),
      };
    }

    const rawLocked = String(restoredRoom.lockedCategory || '');
    const nextRoom: RoomData = {
      ...restoredRoom,
      roomCode: code,
      lockedCategory: isValidCategory(rawLocked) ? rawLocked : null,
      isActiveDefault: current?.isActiveDefault ?? Boolean(restoredRoom.isActiveDefault),
      isRehearsal: Boolean(restoredRoom.isRehearsal) || code === REHEARSAL_ROOM_CODE,
      waitForHostStart: Boolean(restoredRoom.waitForHostStart),
      hostMatchStarted: restoredRoom.waitForHostStart
        ? Boolean(restoredRoom.hostMatchStarted)
        : true,
      stationLockEnabled:
        restoredRoom.stationLockEnabled === undefined
          ? true
          : Boolean(restoredRoom.stationLockEnabled),
      heatNumber: Math.max(1, Number(restoredRoom.heatNumber || 1)),
      timerDurationMinutes: sanitizeTimerDurationMinutes(
        restoredRoom.timerDurationMinutes
      ),
      timerMode: isValidTimerMode(restoredRoom.timerMode)
        ? restoredRoom.timerMode
        : 'per_player',
      timerPaused: Boolean(restoredRoom.timerPaused),
      timerPausedAt: restoredRoom.timerPausedAt || null,
      roomTimerStartedAt:
        restoredRoom.roomTimerStartedAt ||
        restoredRoom.competitionStartedAt ||
        null,
      roomBonusSeconds: Math.max(0, Number(restoredRoom.roomBonusSeconds || 0)),
      players: sanitizedPlayers,
    };

    this.rooms.set(code, nextRoom);
    this.ensureSingleActiveDefault();
    this.saveToDisk();
    return this.rooms.get(code)!;
  }

  archiveAndResetRoom(
    roomCodeInput: string,
    options?:
      | string
      | { newRoomName?: string; categoryOnly?: GradeCategory | null }
  ): {
    room: RoomData;
    backup: RoomBackupMeta;
    releasedPlayerIds: string[] | null;
  } {
    const code = normalizeRoomCode(roomCodeInput);
    const parsedOpts =
      typeof options === 'string'
        ? { newRoomName: options, categoryOnly: null }
        : options ?? {};

    const backup = this.createRoomBackup(code, 'pre-reset');

    if (parsedOpts.categoryOnly && isValidCategory(parsedOpts.categoryOnly)) {
      const current = this.getOrCreateRoom(code);
      const nextPlayers: Record<string, PlayerRecord> = {};
      const releasedPlayerIds: string[] = [];

      for (const [pid, p] of Object.entries(current.players)) {
        if (p.category === parsedOpts.categoryOnly) {
          releasedPlayerIds.push(pid);
        } else {
          nextPlayers[pid] = p;
        }
      }

      const nextRoom: RoomData = {
        ...current,
        roomName: (parsedOpts.newRoomName?.trim() || current.roomName).slice(
          0,
          60
        ),
        players: nextPlayers,
        recentActivity: current.recentActivity.filter(
          (ev) => ev.category !== parsedOpts.categoryOnly
        ),
      };
      this.rooms.set(code, nextRoom);
      this.saveToDisk();
      return { room: nextRoom, backup, releasedPlayerIds };
    }

    const room = this.resetRoom(code, parsedOpts.newRoomName);
    return { room, backup, releasedPlayerIds: null };
  }

  resetRoom(roomCodeInput: string, newRoomName?: string): RoomData {
    const code = normalizeRoomCode(roomCodeInput);
    const existing = this.rooms.get(code);
    const waitForHostStart = Boolean(existing?.waitForHostStart);
    const now = new Date().toISOString();
    const room: RoomData = {
      roomCode: code,
      roomName: (
        newRoomName?.trim() ||
        existing?.roomName ||
        `STEAM Arena ${code}`
      ).slice(0, 60),
      createdAt: now,
      competitionStatus: 'active',
      competitionStartedAt: now,
      lockedCategory: existing?.lockedCategory ?? null,
      isActiveDefault: Boolean(existing?.isActiveDefault),
      isRehearsal: Boolean(existing?.isRehearsal) || code === REHEARSAL_ROOM_CODE,
      waitForHostStart,
      hostMatchStarted: !waitForHostStart,
      stationLockEnabled: true,
      heatNumber: 1,
      lastResetAt: now,
      timerDurationMinutes: existing?.timerDurationMinutes ?? null,
      timerMode: existing?.timerMode ?? 'per_player',
      timerPaused: false,
      timerPausedAt: null,
      roomTimerStartedAt: !waitForHostStart ? now : null,
      roomBonusSeconds: 0,
      players: {},
      recentActivity: [],
    };
    this.rooms.set(code, room);
    this.ensureSingleActiveDefault();
    this.saveToDisk(code);
    return this.rooms.get(code)!;
  }

  deleteRoom(roomCodeInput: string): {
    backup: RoomBackupMeta;
    activeDefaultRoomCode: string;
  } {
    const code = normalizeRoomCode(roomCodeInput);
    if (code === DEFAULT_ROOM_CODE) {
      throw new Error('Main default room STEAM-101 cannot be deleted (use Safe Reset instead)');
    }
    const existing = this.rooms.get(code);
    if (!existing) {
      throw new Error('Room not found');
    }
    const backup = this.createRoomBackup(code, 'pre-delete');
    this.rooms.delete(code);
    this.dirtyRooms.delete(code);
    this.deletedRooms.add(code);
    this.ensureSingleActiveDefault();
    this.saveToDisk();
    return {
      backup,
      activeDefaultRoomCode: this.getActiveDefaultRoom().roomCode,
    };
  }

  seedDemoCompetitors(roomCodeInput: string): RoomData {
    const code = normalizeRoomCode(roomCodeInput);
    const demos: Array<{
      id: string;
      name: string;
      avatar: string;
      category: GradeCategory;
      solvedUpTo: number;
      optimalRate: number;
      strugglingNext?: boolean;
    }> = [
      {
        id: 'bot_g12_1',
        name: 'Mia Spark',
        avatar: '🦊',
        category: 'grade12',
        solvedUpTo: 14,
        optimalRate: 0.85,
      },
      {
        id: 'bot_g12_2',
        name: 'Leo Gears',
        avatar: '🦁',
        category: 'grade12',
        solvedUpTo: 10,
        optimalRate: 0.7,
        strugglingNext: true,
      },
      {
        id: 'bot_g34_1',
        name: 'Aiden Volt',
        avatar: '🤖',
        category: 'grade34',
        solvedUpTo: 17,
        optimalRate: 0.9,
      },
      {
        id: 'bot_g34_2',
        name: 'Sofia Circuit',
        avatar: '🚀',
        category: 'grade34',
        solvedUpTo: 13,
        optimalRate: 0.75,
        strugglingNext: true,
      },
      {
        id: 'bot_g56_1',
        name: 'Lucas Quantum',
        avatar: '⚡',
        category: 'grade56',
        solvedUpTo: 19,
        optimalRate: 0.95,
      },
      {
        id: 'bot_g56_2',
        name: 'Chloe Cyber',
        avatar: '🛸',
        category: 'grade56',
        solvedUpTo: 15,
        optimalRate: 0.8,
      },
    ];

    for (const bot of demos) {
      const { player } = this.joinPlayer({
        roomCode: code,
        name: bot.name,
        avatar: bot.avatar,
        category: bot.category,
        playerId: bot.id,
        isBot: true,
      });
      for (let lvl = 1; lvl <= bot.solvedUpTo; lvl++) {
        const def = getLevel(bot.category, lvl);
        const guide = getAdminLevelGuide(bot.category, lvl);
        const optimal = ((lvl * 7) % 10) / 10 < bot.optimalRate;
        const blocksUsed = optimal
          ? def.idealUserBlocks
          : def.idealUserBlocks + 2;
        this.recordLevelAttempt({
          roomCode: code,
          playerId: player.id,
          levelNumber: lvl,
          passed: true,
          optimal,
          blocksUsed,
          durationMs: 14_000 + lvl * 2800,
          hintsUsed: optimal ? 0 : 1,
          code: guide.verifiedOptimalProgram,
        });
      }

      // Give demo students who are struggling on their next level realistic failed runs
      // so the Admin Live Gameplay Monitor immediately shows coaching alerts!
      if (bot.strugglingNext && bot.solvedUpTo < 20) {
        const nextLvl = bot.solvedUpTo + 1;
        this.setCurrentLevel(code, player.id, nextLvl);
        for (let a = 0; a < 3; a++) {
          this.recordLevelAttempt({
            roomCode: code,
            playerId: player.id,
            levelNumber: nextLvl,
            passed: false,
            optimal: false,
            blocksUsed: 3,
            durationMs: 18_000,
            hintsUsed: 1,
            code: 'moveForward();\nmoveForward();\nturnRight();',
            failureStatus: a === 2 ? 'crashed_obstacle' : 'crashed_wall',
            errorMessage:
              a === 2 ? 'Hit High-Voltage Hazard' : 'Bumped circuit wall',
          });
        }
      }
    }

    return this.getOrCreateRoom(code);
  }
}
