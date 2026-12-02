import { buildCompactPlayerBackup } from '../shared/playerMerge';
import {
  AdminLevelGuide,
  AdminMonitorSnapshot,
  GradeCategory,
  LivePlayerStatus,
  PlayerRecord,
  PlayerStandingReport,
  RoomBackupMeta,
  RoomSnapshot,
  RoomSummaryItem,
} from '../shared/types';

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
  return res.json();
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
  const headers: Record<string, string> = {};
  if (adminToken) {
    headers.Authorization = `Bearer ${adminToken}`;
  }
  const res = await fetch(
    `/api/rooms/${encodeURIComponent(roomCode)}/players/${encodeURIComponent(playerId)}/report`,
    { headers }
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
  return res.json();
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
  const res = await fetch(
    `/api/admin/rooms/${encodeURIComponent(roomCode)}/release-all-stations`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ confirmation }),
    }
  );
  if (!res.ok) {
    const err = await res
      .json()
      .catch(() => ({ error: 'Failed to release stations for next heat' }));
    throw new Error(err.error || 'Failed to release stations for next heat');
  }
  return res.json();
}

export async function releaseSinglePlayerStation(params: {
  roomCode: string;
  playerId: string;
  removeRecord?: boolean;
  adminToken: string;
}): Promise<{ monitor: AdminMonitorSnapshot; snapshot: RoomSnapshot }> {
  const res = await fetch(
    `/api/admin/rooms/${encodeURIComponent(params.roomCode)}/players/${encodeURIComponent(params.playerId)}/release`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.adminToken}`,
      },
      body: JSON.stringify({ removeRecord: Boolean(params.removeRecord) }),
    }
  );
  if (!res.ok) throw new Error('Failed to release player station');
  return res.json();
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
        this.onSnapshot(data.snapshot);
      }
      if (data.monitor) {
        this.onAdminMonitor?.(data.monitor);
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
