import crypto from 'node:crypto';
import express from 'express';
import os from 'node:os';
import {
  isValidTimerMode,
  sanitizeTimerDurationMinutes,
} from '../src/shared/matchTimer';
import {
  isVercelProtectedPreviewHost,
  stripVercelProtectedSuffix,
} from '../src/shared/publicUrl';
import { LivePlayerStatus } from '../src/shared/types';
import { getAdminGuidesForCategory, getAdminLevelGuide } from './adminSolutions';
import { issueStatelessAdminToken, verifyStatelessAdminToken } from './auth';
import {
  ALL_ROOMS_CODE,
  DEFAULT_ROOM_CODE,
  isValidCategory,
  normalizeRoomCode,
  RoomStore,
} from './roomStore';

export const DEFAULT_ADMIN_PIN = process.env.ADMIN_PIN || '2026';

export function getLanUrls(port: number): string[] {
  const urls: string[] = [`http://localhost:${port}`];
  const interfaces = os.networkInterfaces();
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal) {
        urls.push(`http://${info.address}:${port}`);
      }
    }
  }
  return urls;
}

/**
 * Computes shareable public URLs for QR codes & Google Meet-style links:
 * ALWAYS prioritizes PUBLIC_APP_URL, custom domains, and VERCEL_PROJECT_PRODUCTION_URL
 * AHEAD of deployment-specific `.vercel.app` preview hashes so students & parents
 * NEVER hit Vercel's "You Need Access" deployment protection screen!
 */
export function resolveShareUrls(
  req: express.Request | undefined,
  port: number
): string[] {
  const urls: string[] = [];
  const pushUnique = (rawUrl: string) => {
    const clean = rawUrl.trim().replace(/\/$/, '');
    if (clean && !urls.includes(clean)) {
      urls.push(clean);
    }
  };

  // 1. Explicit public app URL override (if configured)
  if (process.env.PUBLIC_APP_URL?.trim()) {
    const raw = process.env.PUBLIC_APP_URL.trim();
    pushUnique(
      raw.startsWith('http://') || raw.startsWith('https://')
        ? raw
        : `https://${raw}`
    );
  }

  const forwardedHost = req?.headers['x-forwarded-host'];
  const rawHost =
    (Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost) ||
    req?.headers.host ||
    '';
  const host = rawHost.split(',')[0].trim();

  // 2. Custom non-Vercel domain (e.g., school domain attached to Vercel)
  if (
    host &&
    !host.startsWith('localhost') &&
    !host.startsWith('127.0.0.1') &&
    !host.toLowerCase().endsWith('.vercel.app')
  ) {
    const forwardedProto = req?.headers['x-forwarded-proto'];
    const proto = (
      (Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto) ||
      (process.env.VERCEL ? 'https' : 'http')
    )
      .split(',')[0]
      .trim();
    pushUnique(`${proto}://${host}`);
  }

  // 3. Vercel's public Production Domain verbatim (100% public — NO "You Need Access" gate!)
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()) {
    const prodHost = process.env.VERCEL_PROJECT_PRODUCTION_URL.trim()
      .replace(/^https?:\/\//i, '')
      .replace(/\/$/, '');
    pushUnique(`https://${prodHost}`);
  }

  // 4. Incoming host fallback (sanitizes protected `*-<hash>.vercel.app` to `<project>.vercel.app`!)
  if (host) {
    const forwardedProto = req?.headers['x-forwarded-proto'];
    const proto = (
      (Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto) ||
      (process.env.VERCEL || !host.startsWith('localhost') ? 'https' : 'http')
    )
      .split(',')[0]
      .trim();

    if (host.toLowerCase().endsWith('.vercel.app')) {
      pushUnique(stripVercelProtectedSuffix(`${proto}://${host}`));
    } else if (!isVercelProtectedPreviewHost(host)) {
      pushUnique(`${proto}://${host}`);
    }
  }

  // 5. VERCEL_URL fallback (also sanitized to public production domain)
  if (process.env.VERCEL_URL?.trim()) {
    const deployHost = process.env.VERCEL_URL.trim()
      .replace(/^https?:\/\//i, '')
      .replace(/\/$/, '');
    pushUnique(stripVercelProtectedSuffix(`https://${deployHost}`));
  }

  if (!process.env.VERCEL) {
    for (const lan of getLanUrls(port)) {
      pushUnique(lan);
    }
  }

  return urls.length > 0 ? urls : [`http://localhost:${port}`];
}

function timingSafePinMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf-8');
  const b = Buffer.from(expected, 'utf-8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface ArenaHooks {
  onBroadcastRoom?: (roomCode: string, adminOnlyUpdate?: boolean) => void;
  onBroadcastStationRelease?: (
    roomCode: string,
    options?: { targetPlayerId?: string; heatNumber?: number }
  ) => void;
  onBroadcastRoomSummaries?: () => void;
}

export function createArenaApp(options?: {
  port?: number;
  persistPath?: string | null;
  adminPin?: string;
  hooks?: ArenaHooks;
}) {
  const port = options?.port ?? Number(process.env.PORT || 3000);
  const adminPin = options?.adminPin ?? DEFAULT_ADMIN_PIN;
  const hooks = options?.hooks ?? {};

  const store = new RoomStore(
    options?.persistPath === undefined ? null : options.persistPath
  );

  const app = express();
  app.use(express.json({ limit: '128kb' }));

  // Cloud KV auto-hydration before /api/*, strict no-cache headers, and guaranteed flush before response ends
  app.use('/api', async (_req, res, next) => {
    res.setHeader(
      'Cache-Control',
      'no-store, no-cache, must-revalidate, proxy-revalidate'
    );
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    try {
      await store.hydrateFromCloudKv();
    } catch {
      // Continue with warm memory / tmp state
    }

    const origJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      void store.flushToCloudKv().finally(() => {
        origJson(body);
      });
      return res;
    }) as typeof res.json;

    next();
  });

  const extractBearerToken = (req: express.Request): string | null => {
    const auth = req.headers.authorization;
    if (auth && auth.startsWith('Bearer ')) {
      return auth.slice(7).trim();
    }
    if (typeof req.query?.token === 'string' && req.query.token.trim()) {
      return req.query.token.trim();
    }
    return null;
  };

  const isAdminAuthenticated = (req: express.Request): boolean => {
    const token = extractBearerToken(req);
    return Boolean(token && verifyStatelessAdminToken(token, adminPin));
  };

  const requireAdmin: express.RequestHandler = (req, res, next) => {
    if (!isAdminAuthenticated(req)) {
      res.status(401).json({ error: 'Teacher / Admin authentication required' });
      return;
    }
    next();
  };

  // ============================================================
  // REAL-TIME CLOUD SYNC ENDPOINT (VERCEL SERVERLESS COMPATIBLE)
  // ============================================================
  const handleLiveSync: express.RequestHandler = (req, res) => {
    const urls = resolveShareUrls(req, port);
    const isAdmin = isAdminAuthenticated(req);
    const explicitRawRoom =
      (typeof req.body?.room === 'string' && req.body.room.trim()
        ? req.body.room
        : null) ||
      (typeof req.query.room === 'string' && req.query.room.trim()
        ? req.query.room
        : null);

    const rawRoom = explicitRawRoom || store.getActiveDefaultRoom().roomCode;
    const requestedCode = normalizeRoomCode(rawRoom);

    // If a client retried /api/sync with playerBackup after a cold-container miss,
    // rehydrate the room & player seamlessly onto this serverless node!
    if (
      explicitRawRoom &&
      requestedCode !== ALL_ROOMS_CODE &&
      req.body?.playerBackup &&
      typeof req.body.playerBackup === 'object'
    ) {
      const hints =
        req.body?.roomHints && typeof req.body.roomHints === 'object'
          ? (req.body.roomHints as {
              roomName?: string;
              lockedCategory?: string;
              waitForHostStart?: boolean;
            })
          : undefined;
      store.rehydratePlayerOnColdNode(requestedCode, req.body.playerBackup, {
        roomName:
          typeof hints?.roomName === 'string' ? hints.roomName : undefined,
        lockedCategory:
          typeof hints?.lockedCategory === 'string' &&
          isValidCategory(hints.lockedCategory)
            ? hints.lockedCategory
            : null,
        waitForHostStart: Boolean(hints?.waitForHostStart),
      });
    }

    if (isAdmin && Array.isArray(req.body?.knownPlayersBackup)) {
      store.mergeAdminKnownPlayers(
        req.body.knownPlayersBackup,
        requestedCode !== ALL_ROOMS_CODE ? requestedCode : undefined
      );
    }

    // If a client explicitly synced a custom room that isn't on this isolated tmp node yet,
    // never kick the student out or overwrite their screen with STEAM-101!
    if (
      explicitRawRoom &&
      requestedCode !== ALL_ROOMS_CODE &&
      !store.hasRoom(requestedCode)
    ) {
      res.json({
        ok: true,
        storageMode: store.getStorageMode(),
        transientNodeMiss: true,
      });
      return;
    }

    const roomCode = store.hasRoom(requestedCode)
      ? requestedCode
      : store.getActiveDefaultRoom().roomCode;

    const playerId =
      (typeof req.body?.playerId === 'string' ? req.body.playerId : null) ||
      (typeof req.query.playerId === 'string' ? req.query.playerId : null) ||
      undefined;

    let stationReleased = false;
    if (playerId && roomCode !== ALL_ROOMS_CODE) {
      const hb = store.touchPlayerHeartbeat(roomCode, playerId);
      if (hb.coldNodeMiss) {
        res.json({
          ok: true,
          storageMode: store.getStorageMode(),
          transientNodeMiss: true,
        });
        return;
      }
      stationReleased = hb.stationReleased;

      if (!stationReleased) {
        if (typeof req.body?.levelNumber === 'number') {
          store.setCurrentLevel(roomCode, playerId, req.body.levelNumber);
          hooks.onBroadcastRoom?.(roomCode);
        }
        if (req.body?.telemetry && typeof req.body.telemetry === 'object') {
          const t = req.body.telemetry as Record<string, unknown>;
          store.updateLiveTelemetry({
            roomCode,
            playerId,
            currentLevel:
              typeof t.currentLevel === 'number' ? t.currentLevel : undefined,
            liveBlockCount:
              typeof t.liveBlockCount === 'number'
                ? t.liveBlockCount
                : undefined,
            liveCode: typeof t.liveCode === 'string' ? t.liveCode : undefined,
            liveStatus:
              typeof t.liveStatus === 'string'
                ? (t.liveStatus as LivePlayerStatus)
                : undefined,
            lastErrorMessage:
              typeof t.lastErrorMessage === 'string' ||
              t.lastErrorMessage === null
                ? t.lastErrorMessage
                : undefined,
            currentLevelHints:
              typeof t.currentLevelHints === 'number'
                ? t.currentLevelHints
                : undefined,
            hintTriggered: Boolean(t.hintTriggered),
          });
          hooks.onBroadcastRoom?.(roomCode, true);
        }
      }
    }

    const allRooms = store.listRooms();
    res.json({
      ok: true,
      storageMode: store.getStorageMode(),
      stationReleased,
      rooms: isAdmin ? allRooms : allRooms.filter((r) => !r.isRehearsal),
      snapshot: store.getRoomSnapshot(roomCode, urls),
      monitor: isAdmin ? store.getAdminMonitorSnapshot(roomCode, urls) : null,
    });
  };

  app.get('/api/sync', handleLiveSync);
  app.post('/api/sync', handleLiveSync);

  // ============================================================
  // PUBLIC PLAYER & LEADERBOARD REST API
  // ============================================================

  app.get('/api/health', (req, res) => {
    res.json({
      ok: true,
      mode: process.env.VERCEL ? 'vercel-cloud' : 'online-hybrid',
      storageMode: store.getStorageMode(),
      lanUrls: resolveShareUrls(req, port),
      defaultRoom: DEFAULT_ROOM_CODE,
    });
  });

  app.get('/api/rooms', (req, res) => {
    const isAdmin = isAdminAuthenticated(req);
    const allRooms = store.listRooms();
    const activeDefault = store.getActiveDefaultRoom();
    res.json({
      rooms: isAdmin ? allRooms : allRooms.filter((r) => !r.isRehearsal),
      activeDefaultRoom: {
        roomCode: activeDefault.roomCode,
        roomName: activeDefault.roomName,
        waitForHostStart: activeDefault.waitForHostStart,
        hostMatchStarted: activeDefault.hostMatchStarted,
      },
      lanUrls: resolveShareUrls(req, port),
    });
  });

  app.post('/api/rooms', requireAdmin, (req, res) => {
    const urls = resolveShareUrls(req, port);
    const {
      roomCode,
      roomName,
      setActiveDefault,
      waitForHostStart,
      lockedCategory,
      timerDurationMinutes,
      timerMode,
    } = req.body ?? {};
    const generatedCode =
      typeof roomCode === 'string' && roomCode.trim()
        ? roomCode.trim()
        : `MEET-${crypto.randomInt(100, 999)}`;
    const validLock =
      typeof lockedCategory === 'string' && isValidCategory(lockedCategory)
        ? lockedCategory
        : null;
    const room = store.createRoom(generatedCode, roomName, {
      setActiveDefault:
        setActiveDefault === undefined ? true : Boolean(setActiveDefault),
      waitForHostStart: Boolean(waitForHostStart),
      lockedCategory: validLock,
      timerDurationMinutes: sanitizeTimerDurationMinutes(timerDurationMinutes),
      timerMode: isValidTimerMode(timerMode) ? timerMode : 'per_player',
    });
    hooks.onBroadcastRoomSummaries?.();
    res.status(201).json({
      roomCode: room.roomCode,
      roomName: room.roomName,
      rooms: store.listRooms(),
      snapshot: store.getRoomSnapshot(room.roomCode, urls),
      monitor: store.getAdminMonitorSnapshot(room.roomCode, urls),
    });
  });

  app.post('/api/admin/rooms-pack', requireAdmin, (req, res) => {
    const urls = resolveShareUrls(req, port);
    const {
      eventPrefix,
      codePrefix,
      waitForHostStart,
      timerDurationMinutes,
      timerMode,
    } = req.body ?? {};
    const created = store.createDivisionRoomsPack({
      eventPrefix: typeof eventPrefix === 'string' ? eventPrefix : undefined,
      codePrefix: typeof codePrefix === 'string' ? codePrefix : undefined,
      waitForHostStart: Boolean(waitForHostStart),
      timerDurationMinutes: sanitizeTimerDurationMinutes(timerDurationMinutes),
      timerMode: isValidTimerMode(timerMode) ? timerMode : 'per_player',
    });
    hooks.onBroadcastRoomSummaries?.();
    const firstCode = created[0].roomCode;
    res.status(201).json({
      ok: true,
      createdCodes: created.map((r) => r.roomCode),
      roomCode: firstCode,
      rooms: store.listRooms(),
      snapshot: store.getRoomSnapshot(firstCode, urls),
      monitor: store.getAdminMonitorSnapshot(firstCode, urls),
    });
  });

  app.get('/api/rooms/:code/snapshot', (req, res) => {
    const code = normalizeRoomCode(req.params.code);
    if (code !== ALL_ROOMS_CODE && !store.hasRoom(code)) {
      const rawTitle =
        typeof req.query.title === 'string' ? req.query.title.trim() : undefined;
      const rawDiv =
        typeof req.query.div === 'string' ? req.query.div.trim() : '';
      const rawGate = req.query.gate === '1' || req.query.gate === 'true';
      store.getOrCreateRoom(code, {
        roomName: rawTitle || undefined,
        lockedCategory: isValidCategory(rawDiv) ? rawDiv : null,
        waitForHostStart: rawGate,
      });
    }
    const snapshot = store.getRoomSnapshot(code, resolveShareUrls(req, port));
    res.json(snapshot);
  });

  app.post('/api/rooms/:code/join', (req, res) => {
    try {
      const urls = resolveShareUrls(req, port);
      const {
        name,
        avatar,
        category,
        playerId,
        isSessionResume,
        roomName,
        lockedCategory,
        waitForHostStart,
        playerBackup,
      } = req.body ?? {};
      if (typeof name !== 'string' || !name.trim()) {
        res.status(400).json({ error: 'Player name is required' });
        return;
      }
      if (typeof category !== 'string' || !isValidCategory(category)) {
        res
          .status(400)
          .json({ error: 'Category must be grade12, grade34, or grade56' });
        return;
      }

      const validLockedCategory =
        typeof lockedCategory === 'string' && isValidCategory(lockedCategory)
          ? lockedCategory
          : null;

      let { room, player } = store.joinPlayer({
        roomCode: req.params.code,
        name,
        avatar: typeof avatar === 'string' ? avatar : '🤖',
        category,
        playerId: typeof playerId === 'string' ? playerId : undefined,
        // Never fail invite-link joins with "Room does not exist" across serverless containers!
        requireExistingRoom: false,
        isSessionResume: Boolean(isSessionResume),
        roomName: typeof roomName === 'string' ? roomName : undefined,
        lockedCategory: validLockedCategory,
        waitForHostStart:
          typeof waitForHostStart === 'boolean' ? waitForHostStart : undefined,
      });

      if (playerBackup && typeof playerBackup === 'object') {
        store.rehydratePlayerOnColdNode(room.roomCode, {
          ...playerBackup,
          id: player.id,
        });
        const refreshedRoom = store.getOrCreateRoom(room.roomCode);
        if (refreshedRoom.players[player.id]) {
          player = refreshedRoom.players[player.id];
          room = refreshedRoom;
        }
      }

      hooks.onBroadcastRoom?.(room.roomCode);
      res.json({
        player,
        snapshot: store.getRoomSnapshot(room.roomCode, urls),
      });
    } catch (err) {
      res
        .status(400)
        .json({ error: err instanceof Error ? err.message : 'Join failed' });
    }
  });

  app.post('/api/rooms/:code/attempt', (req, res) => {
    try {
      const urls = resolveShareUrls(req, port);
      const normalized = normalizeRoomCode(req.params.code);
      if (req.body?.playerBackup && typeof req.body.playerBackup === 'object') {
        store.rehydratePlayerOnColdNode(normalized, req.body.playerBackup);
      }
      if (!store.hasRoom(normalized)) {
        res.status(404).json({ error: 'Competition room not found' });
        return;
      }
      const targetRoom = store.getOrCreateRoom(normalized);
      if (targetRoom.waitForHostStart && !targetRoom.hostMatchStarted) {
        res.status(403).json({
          error: 'Match has not started yet — waiting for Host start signal!',
        });
        return;
      }

      const {
        playerId,
        levelNumber,
        passed,
        optimal,
        blocksUsed,
        durationMs,
        hintsUsed,
        code,
        failureStatus,
        errorMessage,
      } = req.body ?? {};

      if (typeof playerId !== 'string' || !playerId) {
        res.status(400).json({ error: 'playerId is required' });
        return;
      }
      if (typeof levelNumber !== 'number') {
        res.status(400).json({ error: 'levelNumber is required' });
        return;
      }

      const result = store.recordLevelAttempt({
        roomCode: normalized,
        playerId,
        levelNumber,
        passed: Boolean(passed),
        optimal: Boolean(optimal),
        blocksUsed: Number(blocksUsed || 0),
        durationMs: Number(durationMs || 5000),
        hintsUsed: Number(hintsUsed || 0),
        code: typeof code === 'string' ? code : '',
        failureStatus:
          typeof failureStatus === 'string'
            ? (failureStatus as LivePlayerStatus)
            : undefined,
        errorMessage:
          typeof errorMessage === 'string' ? errorMessage : undefined,
      });

      hooks.onBroadcastRoom?.(normalized);
      res.json({
        ...result,
        snapshot: store.getRoomSnapshot(normalized, urls),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Attempt failed';
      const status = /time is finished/i.test(msg) ? 403 : 400;
      res.status(status).json({ error: msg });
    }
  });

  const handlePlayerReport: express.RequestHandler = (req, res) => {
    try {
      const isAdmin = isAdminAuthenticated(req);
      const code = normalizeRoomCode(String(req.params.code));
      if (isAdmin && Array.isArray(req.body?.knownPlayersBackup)) {
        store.mergeAdminKnownPlayers(req.body.knownPlayersBackup, code);
      } else if (
        req.body?.playerBackup &&
        typeof req.body.playerBackup === 'object'
      ) {
        store.rehydratePlayerOnColdNode(code, req.body.playerBackup);
      }
      const report = store.getPlayerReport(
        code,
        String(req.params.playerId),
        { includeCode: isAdmin }
      );
      res.json(report);
    } catch (err) {
      res.status(404).json({
        error: err instanceof Error ? err.message : 'Report not found',
      });
    }
  };

  app.get('/api/rooms/:code/players/:playerId/report', handlePlayerReport);
  app.post('/api/rooms/:code/players/:playerId/report', handlePlayerReport);

  app.get('/api/rooms/:code/export.csv', requireAdmin, (req, res) => {
    const code = normalizeRoomCode(String(req.params.code));
    const csv = store.exportRoomCsv(code);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="steam-robotics-${code}-standings.csv"`
    );
    res.send(csv);
  });

  app.post('/api/rooms/:code/demo-bots', requireAdmin, (req, res) => {
    const room = store.seedDemoCompetitors(String(req.params.code));
    hooks.onBroadcastRoom?.(room.roomCode);
    res.json({
      snapshot: store.getRoomSnapshot(
        room.roomCode,
        resolveShareUrls(req, port)
      ),
    });
  });

  app.post('/api/rooms/:code/reset', requireAdmin, (req, res) => {
    const { room, backup } = store.archiveAndResetRoom(String(req.params.code));
    hooks.onBroadcastStationRelease?.(room.roomCode);
    hooks.onBroadcastRoom?.(room.roomCode);
    res.json({
      backup,
      snapshot: store.getRoomSnapshot(
        room.roomCode,
        resolveShareUrls(req, port)
      ),
    });
  });

  app.post('/api/rooms/:code/station-unlock', (req, res) => {
    const { pin, playerId, removeRecord } = req.body ?? {};
    if (typeof pin !== 'string' || !timingSafePinMatch(pin.trim(), adminPin)) {
      res.status(401).json({ error: 'Invalid Teacher / Admin PIN' });
      return;
    }
    const code = normalizeRoomCode(req.params.code);
    if (typeof playerId === 'string' && playerId) {
      store.releaseSinglePlayer(code, playerId, Boolean(removeRecord));
      hooks.onBroadcastStationRelease?.(code, { targetPlayerId: playerId });
    }
    hooks.onBroadcastRoom?.(code);
    res.json({
      ok: true,
      snapshot: store.getRoomSnapshot(code, resolveShareUrls(req, port)),
    });
  });

  // ============================================================
  // ADMIN / TEACHER / HOST PROTECTED ENDPOINTS
  // ============================================================

  app.post('/api/admin/login', (req, res) => {
    const { pin } = req.body ?? {};
    if (typeof pin !== 'string' || !timingSafePinMatch(pin.trim(), adminPin)) {
      res.status(401).json({ error: 'Invalid Teacher / Admin PIN' });
      return;
    }
    const token = issueStatelessAdminToken(adminPin);
    res.json({ ok: true, token });
  });

  app.get('/api/admin/verify', requireAdmin, (_req, res) => {
    res.json({ ok: true, storageMode: store.getStorageMode() });
  });

  app.get('/api/admin/rooms/:code/monitor', requireAdmin, (req, res) => {
    const monitor = store.getAdminMonitorSnapshot(
      String(req.params.code),
      resolveShareUrls(req, port)
    );
    res.json(monitor);
  });

  app.post('/api/admin/rooms/:code/station-lock', requireAdmin, (req, res) => {
    const urls = resolveShareUrls(req, port);
    const code = normalizeRoomCode(String(req.params.code));
    const enabled = Boolean(req.body?.enabled);
    store.setStationLock(code, enabled);
    hooks.onBroadcastRoom?.(code);
    res.json({
      ok: true,
      monitor: store.getAdminMonitorSnapshot(code, urls),
      snapshot: store.getRoomSnapshot(code, urls),
    });
  });

  app.post(
    '/api/admin/rooms/:code/release-all-stations',
    requireAdmin,
    (req, res) => {
      const urls = resolveShareUrls(req, port);
      const confirmation = String(req.body?.confirmation || '')
        .trim()
        .toLowerCase();
      if (confirmation !== 'confirm') {
        res.status(400).json({
          error:
            'Please type "confirm" to release all stations for the next heat.',
        });
        return;
      }
      const code = normalizeRoomCode(String(req.params.code));
      if (Array.isArray(req.body?.knownPlayersBackup)) {
        store.mergeAdminKnownPlayers(req.body.knownPlayersBackup, code);
      }
      const room = store.advanceHeat(code);
      hooks.onBroadcastStationRelease?.(code, { heatNumber: room.heatNumber });
      hooks.onBroadcastRoom?.(code);
      res.json({
        ok: true,
        heatNumber: room.heatNumber,
        monitor: store.getAdminMonitorSnapshot(code, urls),
        snapshot: store.getRoomSnapshot(code, urls),
      });
    }
  );

  app.post(
    '/api/admin/rooms/:code/players/:playerId/release',
    requireAdmin,
    (req, res) => {
      const urls = resolveShareUrls(req, port);
      const code = normalizeRoomCode(String(req.params.code));
      const playerId = String(req.params.playerId);
      const removeRecord = Boolean(req.body?.removeRecord);
      if (!removeRecord && Array.isArray(req.body?.knownPlayersBackup)) {
        store.mergeAdminKnownPlayers(req.body.knownPlayersBackup, code);
      }
      store.releaseSinglePlayer(code, playerId, removeRecord);
      hooks.onBroadcastStationRelease?.(code, { targetPlayerId: playerId });
      hooks.onBroadcastRoom?.(code);
      res.json({
        ok: true,
        monitor: store.getAdminMonitorSnapshot(code, urls),
        snapshot: store.getRoomSnapshot(code, urls),
      });
    }
  );

  app.post('/api/admin/rooms/:code/set-default', requireAdmin, (req, res) => {
    try {
      const urls = resolveShareUrls(req, port);
      const code = normalizeRoomCode(String(req.params.code));
      store.setActiveDefaultRoom(code);
      hooks.onBroadcastRoom?.(code);
      res.json({
        ok: true,
        rooms: store.listRooms(),
        monitor: store.getAdminMonitorSnapshot(code, urls),
        snapshot: store.getRoomSnapshot(code, urls),
      });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error ? err.message : 'Unable to set default room',
      });
    }
  });

  app.post(
    '/api/admin/rooms/:code/host-start-gate',
    requireAdmin,
    (req, res) => {
      const urls = resolveShareUrls(req, port);
      const code = normalizeRoomCode(String(req.params.code));
      const { waitForHostStart, hostMatchStarted } = req.body ?? {};
      store.setWaitHostStartConfig(code, {
        waitForHostStart:
          waitForHostStart === undefined ? undefined : Boolean(waitForHostStart),
        hostMatchStarted:
          hostMatchStarted === undefined ? undefined : Boolean(hostMatchStarted),
      });
      hooks.onBroadcastRoom?.(code);
      res.json({
        ok: true,
        rooms: store.listRooms(),
        monitor: store.getAdminMonitorSnapshot(code, urls),
        snapshot: store.getRoomSnapshot(code, urls),
      });
    }
  );

  app.post('/api/admin/rooms/:code/timer', requireAdmin, (req, res) => {
    const urls = resolveShareUrls(req, port);
    const code = normalizeRoomCode(String(req.params.code));
    const {
      timerDurationMinutes,
      timerMode,
      startMatchNow,
      holdBeforeStart,
      knownPlayersBackup,
    } = req.body ?? {};
    if (Array.isArray(knownPlayersBackup)) {
      store.mergeAdminKnownPlayers(knownPlayersBackup, code);
    }
    store.configureRoomTimer(code, {
      timerDurationMinutes:
        timerDurationMinutes === undefined
          ? undefined
          : sanitizeTimerDurationMinutes(timerDurationMinutes),
      timerMode: isValidTimerMode(timerMode) ? timerMode : undefined,
      startMatchNow:
        startMatchNow === undefined ? undefined : Boolean(startMatchNow),
      holdBeforeStart:
        holdBeforeStart === undefined ? undefined : Boolean(holdBeforeStart),
    });
    hooks.onBroadcastRoom?.(code);
    res.json({
      ok: true,
      rooms: store.listRooms(),
      monitor: store.getAdminMonitorSnapshot(code, urls),
      snapshot: store.getRoomSnapshot(code, urls),
    });
  });

  app.post('/api/admin/rooms/:code/timer-pause', requireAdmin, (req, res) => {
    const urls = resolveShareUrls(req, port);
    const code = normalizeRoomCode(String(req.params.code));
    if (Array.isArray(req.body?.knownPlayersBackup)) {
      store.mergeAdminKnownPlayers(req.body.knownPlayersBackup, code);
    }
    const paused = Boolean(req.body?.paused);
    store.setRoomTimerPaused(code, paused);
    hooks.onBroadcastRoom?.(code);
    res.json({
      ok: true,
      rooms: store.listRooms(),
      monitor: store.getAdminMonitorSnapshot(code, urls),
      snapshot: store.getRoomSnapshot(code, urls),
    });
  });

  app.post('/api/admin/rooms/:code/timer-bonus', requireAdmin, (req, res) => {
    const urls = resolveShareUrls(req, port);
    const code = normalizeRoomCode(String(req.params.code));
    if (Array.isArray(req.body?.knownPlayersBackup)) {
      store.mergeAdminKnownPlayers(req.body.knownPlayersBackup, code);
    }
    const addSeconds = Number(req.body?.addSeconds || 0);
    const playerId =
      typeof req.body?.playerId === 'string' && req.body.playerId.trim()
        ? req.body.playerId.trim()
        : undefined;
    store.addBonusTime(code, { addSeconds, playerId });
    hooks.onBroadcastRoom?.(code);
    res.json({
      ok: true,
      rooms: store.listRooms(),
      monitor: store.getAdminMonitorSnapshot(code, urls),
      snapshot: store.getRoomSnapshot(code, urls),
    });
  });

  app.post('/api/admin/rehearsal-room', requireAdmin, (req, res) => {
    const urls = resolveShareUrls(req, port);
    const room = store.ensureRehearsalRoom();
    hooks.onBroadcastRoomSummaries?.();
    res.json({
      ok: true,
      roomCode: room.roomCode,
      rooms: store.listRooms(),
      monitor: store.getAdminMonitorSnapshot(room.roomCode, urls),
      snapshot: store.getRoomSnapshot(room.roomCode, urls),
    });
  });

  app.post('/api/admin/rooms/:code/safe-reset', requireAdmin, (req, res) => {
    const urls = resolveShareUrls(req, port);
    const code = normalizeRoomCode(String(req.params.code));
    if (code === ALL_ROOMS_CODE) {
      res.status(400).json({
        error: 'Select a specific room pill to reset its leaderboard safely.',
      });
      return;
    }
    const { pin, confirmation, newRoomName, categoryOnly } = req.body ?? {};

    if (typeof pin !== 'string' || !timingSafePinMatch(pin.trim(), adminPin)) {
      res.status(401).json({ error: 'Invalid Teacher / Admin PIN' });
      return;
    }

    const expectedPhrase = `RESET ${code}`;
    if (
      typeof confirmation !== 'string' ||
      confirmation.trim().toUpperCase() !== expectedPhrase
    ) {
      res.status(400).json({
        error: `Please type "${expectedPhrase}" exactly to confirm resetting the leaderboard.`,
      });
      return;
    }

    const validCategoryOnly =
      typeof categoryOnly === 'string' && isValidCategory(categoryOnly)
        ? categoryOnly
        : null;

    const { room, backup, releasedPlayerIds } = store.archiveAndResetRoom(code, {
      newRoomName: typeof newRoomName === 'string' ? newRoomName : undefined,
      categoryOnly: validCategoryOnly,
    });

    if (releasedPlayerIds === null) {
      hooks.onBroadcastStationRelease?.(room.roomCode);
    } else {
      for (const pid of releasedPlayerIds) {
        hooks.onBroadcastStationRelease?.(room.roomCode, {
          targetPlayerId: pid,
        });
      }
    }
    hooks.onBroadcastRoom?.(room.roomCode);

    res.json({
      ok: true,
      backup,
      rooms: store.listRooms(),
      backups: store.listBackups(),
      monitor: store.getAdminMonitorSnapshot(room.roomCode, urls),
      snapshot: store.getRoomSnapshot(room.roomCode, urls),
    });
  });

  app.post('/api/admin/rooms/:code/backup', requireAdmin, (req, res) => {
    const code = normalizeRoomCode(String(req.params.code));
    const backup = store.createRoomBackup(code, 'manual');
    res.json({
      ok: true,
      backup,
      backups: store.listBackups(),
    });
  });

  app.get('/api/admin/backups', requireAdmin, (req, res) => {
    const filter =
      typeof req.query.room === 'string' && req.query.room.trim()
        ? req.query.room
        : undefined;
    res.json({
      backups: store.listBackups(filter),
    });
  });

  app.get('/api/admin/backups/:backupId/export.csv', requireAdmin, (req, res) => {
    try {
      const { fileName, csv } = store.getBackupCsv(String(req.params.backupId));
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${fileName}"`
      );
      res.send(csv);
    } catch (err) {
      res.status(404).json({
        error: err instanceof Error ? err.message : 'Backup not found',
      });
    }
  });

  app.post('/api/admin/backups/:backupId/restore', requireAdmin, (req, res) => {
    try {
      const urls = resolveShareUrls(req, port);
      const restored = store.restoreRoomBackup(String(req.params.backupId));
      hooks.onBroadcastRoom?.(restored.roomCode);
      res.json({
        ok: true,
        roomCode: restored.roomCode,
        rooms: store.listRooms(),
        backups: store.listBackups(),
        monitor: store.getAdminMonitorSnapshot(restored.roomCode, urls),
        snapshot: store.getRoomSnapshot(restored.roomCode, urls),
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to restore backup',
      });
    }
  });

  app.delete('/api/admin/rooms/:code', requireAdmin, (req, res) => {
    try {
      const code = normalizeRoomCode(String(req.params.code));
      hooks.onBroadcastStationRelease?.(code);
      const { backup, activeDefaultRoomCode } = store.deleteRoom(code);
      hooks.onBroadcastRoomSummaries?.();
      res.json({
        ok: true,
        backup,
        activeDefaultRoomCode,
        rooms: store.listRooms(),
        backups: store.listBackups(),
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to delete room',
      });
    }
  });

  app.get('/api/admin/guides/:category', requireAdmin, (req, res) => {
    const category = String(req.params.category);
    if (!isValidCategory(category)) {
      res.status(400).json({ error: 'Invalid grade category' });
      return;
    }
    res.json({ guides: getAdminGuidesForCategory(category) });
  });

  app.get('/api/admin/guides/:category/:level', requireAdmin, (req, res) => {
    const category = String(req.params.category);
    const level = String(req.params.level);
    if (!isValidCategory(category)) {
      res.status(400).json({ error: 'Invalid grade category' });
      return;
    }
    const lvlNum = Number(level);
    if (!Number.isInteger(lvlNum) || lvlNum < 1 || lvlNum > 20) {
      res.status(400).json({ error: 'Level must be between 1 and 20' });
      return;
    }
    res.json(getAdminLevelGuide(category, lvlNum));
  });

  return { app, store, port, adminPin };
}
