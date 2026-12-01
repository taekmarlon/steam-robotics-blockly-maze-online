import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { LivePlayerStatus } from '../src/shared/types';
import {
  ArenaHooks,
  createArenaApp,
  DEFAULT_ADMIN_PIN,
  getLanUrls,
} from './app';
import { verifyStatelessAdminToken } from './auth';
import {
  ALL_ROOMS_CODE,
  DEFAULT_ROOM_CODE,
  normalizeRoomCode,
} from './roomStore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PERSIST_FILE = path.join(ROOT_DIR, 'data', 'rooms.json');

export function createArenaServer(options?: {
  port?: number;
  persistPath?: string | null;
  adminPin?: string;
}) {
  const port = options?.port ?? Number(process.env.PORT || 3000);
  const adminPin = options?.adminPin ?? DEFAULT_ADMIN_PIN;

  interface ClientMeta {
    ws: WebSocket;
    roomCode: string;
    playerId?: string;
    isAdmin: boolean;
  }

  const clients = new Set<ClientMeta>();
  const hooks: ArenaHooks = {};

  const { app, store } = createArenaApp({
    port,
    persistPath:
      options?.persistPath === undefined ? PERSIST_FILE : options.persistPath,
    adminPin,
    hooks,
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const broadcastRoomSummaries = () => {
    const allRooms = store.listRooms();
    const publicRooms = allRooms.filter((r) => !r.isRehearsal);
    const adminMsg = JSON.stringify({ type: 'ROOMS_SUMMARY', rooms: allRooms });
    const pubMsg = JSON.stringify({ type: 'ROOMS_SUMMARY', rooms: publicRooms });

    for (const client of clients) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;
      client.ws.send(client.isAdmin ? adminMsg : pubMsg);
    }
  };

  const broadcastRoom = (roomCode: string, adminOnlyUpdate = false) => {
    const code = normalizeRoomCode(roomCode);
    const urls = getLanUrls(port);

    if (!adminOnlyUpdate) {
      const snapshot = store.getRoomSnapshot(code, urls);
      const payload = JSON.stringify({ type: 'ROOM_SNAPSHOT', snapshot });
      for (const client of clients) {
        if (
          client.roomCode === code &&
          client.ws.readyState === WebSocket.OPEN
        ) {
          client.ws.send(payload);
        }
      }

      if (code !== ALL_ROOMS_CODE) {
        const hasAllViewers = Array.from(clients).some(
          (c) =>
            c.roomCode === ALL_ROOMS_CODE && c.ws.readyState === WebSocket.OPEN
        );
        if (hasAllViewers) {
          const allSnap = store.getRoomSnapshot(ALL_ROOMS_CODE, urls);
          const allPayload = JSON.stringify({
            type: 'ROOM_SNAPSHOT',
            snapshot: allSnap,
          });
          for (const client of clients) {
            if (
              client.roomCode === ALL_ROOMS_CODE &&
              client.ws.readyState === WebSocket.OPEN
            ) {
              client.ws.send(allPayload);
            }
          }
        }
      }
    }

    const targetAdminRooms =
      code === ALL_ROOMS_CODE ? [ALL_ROOMS_CODE] : [code, ALL_ROOMS_CODE];
    for (const adminTarget of targetAdminRooms) {
      const hasAdmins = Array.from(clients).some(
        (c) =>
          c.roomCode === adminTarget &&
          c.isAdmin &&
          c.ws.readyState === WebSocket.OPEN
      );
      if (hasAdmins) {
        const monitor = store.getAdminMonitorSnapshot(adminTarget, urls);
        const adminPayload = JSON.stringify({
          type: 'ADMIN_MONITOR_SNAPSHOT',
          monitor,
        });
        for (const client of clients) {
          if (
            client.roomCode === adminTarget &&
            client.isAdmin &&
            client.ws.readyState === WebSocket.OPEN
          ) {
            client.ws.send(adminPayload);
          }
        }
      }
    }

    broadcastRoomSummaries();
  };

  const broadcastStationRelease = (
    roomCode: string,
    opts?: { targetPlayerId?: string; heatNumber?: number }
  ) => {
    const code = normalizeRoomCode(roomCode);
    const payload = JSON.stringify({
      type: 'RELEASE_STATION',
      targetPlayerId: opts?.targetPlayerId ?? null,
      heatNumber: opts?.heatNumber ?? null,
    });
    for (const client of clients) {
      if (client.roomCode !== code || client.ws.readyState !== WebSocket.OPEN) {
        continue;
      }
      if (opts?.targetPlayerId) {
        if (client.playerId === opts.targetPlayerId) {
          client.ws.send(payload);
        }
      } else if (client.playerId) {
        client.ws.send(payload);
      }
    }
  };

  hooks.onBroadcastRoom = broadcastRoom;
  hooks.onBroadcastStationRelease = broadcastStationRelease;
  hooks.onBroadcastRoomSummaries = broadcastRoomSummaries;

  wss.on('connection', (ws, req) => {
    const reqUrl = new URL(req.url || '/ws', `http://localhost:${port}`);
    const adminToken = reqUrl.searchParams.get('adminToken') || '';
    const isAdmin = Boolean(
      adminToken && verifyStatelessAdminToken(adminToken, adminPin)
    );
    const requestedCode = normalizeRoomCode(
      reqUrl.searchParams.get('room') || store.getActiveDefaultRoom().roomCode
    );
    const roomCode = store.hasRoom(requestedCode)
      ? requestedCode
      : store.getActiveDefaultRoom().roomCode;
    const playerId = reqUrl.searchParams.get('playerId') || undefined;

    const client: ClientMeta = { ws, roomCode, playerId, isAdmin };
    clients.add(client);

    if (playerId) {
      store.setConnectionState(roomCode, playerId, true);
    }

    ws.send(
      JSON.stringify({
        type: 'ROOM_SNAPSHOT',
        snapshot: store.getRoomSnapshot(roomCode, getLanUrls(port)),
      })
    );

    if (isAdmin) {
      ws.send(
        JSON.stringify({
          type: 'ADMIN_MONITOR_SNAPSHOT',
          monitor: store.getAdminMonitorSnapshot(roomCode, getLanUrls(port)),
        })
      );
    }

    if (playerId) {
      broadcastRoom(roomCode);
    }

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as {
          type?: string;
          levelNumber?: number;
          currentLevel?: number;
          liveBlockCount?: number;
          liveCode?: string;
          liveStatus?: LivePlayerStatus;
          lastErrorMessage?: string | null;
          currentLevelHints?: number;
          hintTriggered?: boolean;
        };

        if (
          msg.type === 'SET_LEVEL' &&
          client.playerId &&
          typeof msg.levelNumber === 'number'
        ) {
          store.setCurrentLevel(client.roomCode, client.playerId, msg.levelNumber);
          broadcastRoom(client.roomCode);
        } else if (msg.type === 'TELEMETRY_UPDATE' && client.playerId) {
          store.updateLiveTelemetry({
            roomCode: client.roomCode,
            playerId: client.playerId,
            currentLevel: msg.currentLevel,
            liveBlockCount: msg.liveBlockCount,
            liveCode: msg.liveCode,
            liveStatus: msg.liveStatus,
            lastErrorMessage: msg.lastErrorMessage,
            currentLevelHints: msg.currentLevelHints,
            hintTriggered: Boolean(msg.hintTriggered),
          });
          broadcastRoom(client.roomCode, true);
        }
      } catch {
        // Ignore malformed frame
      }
    });

    ws.on('close', () => {
      clients.delete(client);
      if (client.playerId) {
        store.setConnectionState(client.roomCode, client.playerId, false);
        broadcastRoom(client.roomCode);
      }
    });
  });

  if (fs.existsSync(DIST_DIR)) {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  return { app, server, store, port, adminPin };
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMain) {
  const { server, port, adminPin } = createArenaServer();
  server.listen(port, '0.0.0.0', () => {
    console.log('\n==============================================================');
    console.log('  STEAM ROBOTICS & CODING ARENA — ONLINE + VERCEL READY       ');
    console.log('==============================================================');
    console.log(`  Default Room Code : ${DEFAULT_ROOM_CODE}`);
    console.log(`  Teacher/Admin PIN : ${adminPin}  (override with ADMIN_PIN env var)`);
    console.log('  Local / LAN URLs  :');
    for (const url of getLanUrls(port)) {
      console.log(`    -> ${url}`);
    }
    console.log('==============================================================\n');
  });
}
