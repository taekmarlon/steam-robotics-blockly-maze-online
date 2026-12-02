import { describe, expect, it } from 'vitest';
import type express from 'express';
import { resolveShareUrls } from '../server/app';
import {
  issueStatelessAdminToken,
  verifyStatelessAdminToken,
} from '../server/auth';
import { RoomStore } from '../server/roomStore';
import {
  applyLocalAttemptToPlayer,
  buildCompactPlayerBackup,
  mergePlayerRecordsMonotonic,
} from '../src/shared/playerMerge';
import {
  isVercelProtectedPreviewHost,
  pickPreferredPublicOrigin,
  stripVercelProtectedSuffix,
} from '../src/shared/publicUrl';

describe('Online / Vercel Serverless Compatibility', () => {
  it('issues stateless HMAC admin tokens that verify across instances and reject tampering/expiry', () => {
    const token = issueStatelessAdminToken('2026');
    expect(verifyStatelessAdminToken(token, '2026')).toBe(true);
    // Different PIN (different signing secret) must reject
    expect(verifyStatelessAdminToken(token, '9999')).toBe(false);
    // Tampered signature rejects
    expect(verifyStatelessAdminToken(`${token.slice(0, -2)}ff`, '2026')).toBe(
      false
    );
    // Expired token rejects
    const expired = issueStatelessAdminToken('2026', -1000);
    expect(verifyStatelessAdminToken(expired, '2026')).toBe(false);
    expect(verifyStatelessAdminToken('garbage', '2026')).toBe(false);
  });

  it('tracks HTTP heartbeat presence and signals station release after Next Heat (polling transport)', () => {
    const store = new RoomStore(null);
    store.createRoom('WEB-CUP', 'Online Cup');
    const { player } = store.joinPlayer({
      roomCode: 'WEB-CUP',
      name: 'Cloud Coder',
      avatar: '🚀',
      category: 'grade34',
      requireExistingRoom: true,
    });

    expect(store.touchPlayerHeartbeat('WEB-CUP', player.id).stationReleased).toBe(
      false
    );

    // Teacher releases all stations -> polling client is told to return to Lobby
    store.advanceHeat('WEB-CUP');
    expect(store.touchPlayerHeartbeat('WEB-CUP', player.id).stationReleased).toBe(
      true
    );

    // Saved-session auto-resume is refused after release (prevents ghost rejoin)
    expect(() =>
      store.joinPlayer({
        roomCode: 'WEB-CUP',
        name: 'Cloud Coder',
        avatar: '🚀',
        category: 'grade34',
        playerId: player.id,
        isSessionResume: true,
      })
    ).toThrow(/released/);

    // Scores are preserved on the leaderboard and releasedByTeacher is exposed for Admin UI
    const snap = store.getRoomSnapshot('WEB-CUP', ['https://example.vercel.app']);
    expect(snap.playerCount).toBe(1);
    expect(snap.leaderboard[0].releasedByTeacher).toBe(true);
  });

  it('holds already-joined players in Waiting Lounge when Host enables Wait-for-Host-Start and launches them on Start Match', () => {
    const store = new RoomStore(null);
    store.createRoom('LIVE-CUP', 'Live Cup', { waitForHostStart: false });
    const { player } = store.joinPlayer({
      roomCode: 'LIVE-CUP',
      name: 'Jayden',
      avatar: '🦊',
      category: 'grade12',
      requireExistingRoom: true,
    });

    // Initially immediate start
    let snap = store.getRoomSnapshot('LIVE-CUP', ['https://example.vercel.app']);
    expect(snap.waitForHostStart).toBe(false);
    expect(snap.hostMatchStarted).toBe(true);
    expect(snap.leaderboard[0].releasedByTeacher).toBe(false);

    // Host toggles "Wait for Host Start Signal" AFTER player joined -> holds in Lounge
    store.setWaitHostStartConfig('LIVE-CUP', { waitForHostStart: true });
    snap = store.getRoomSnapshot('LIVE-CUP', ['https://example.vercel.app']);
    expect(snap.waitForHostStart).toBe(true);
    expect(snap.hostMatchStarted).toBe(false);

    // Player polls heartbeat -> never clobbers hostMatchStarted
    expect(store.touchPlayerHeartbeat('LIVE-CUP', player.id).stationReleased).toBe(
      false
    );

    // Host clicks "Start Match Now" -> snapshot flips hostMatchStarted to true
    store.setWaitHostStartConfig('LIVE-CUP', { hostMatchStarted: true });
    snap = store.getRoomSnapshot('LIVE-CUP', ['https://example.vercel.app']);
    expect(snap.waitForHostStart).toBe(true);
    expect(snap.hostMatchStarted).toBe(true);
  });

  it('protects students from false station release on cold serverless-tmp nodes', () => {
    const prevVercel = process.env.VERCEL;
    process.env.VERCEL = '1';
    try {
      const coldNodeStore = new RoomStore(null);
      expect(coldNodeStore.getStorageMode()).toBe('serverless-tmp');

      // Custom room missing on cold container -> coldNodeMiss, NOT stationReleased
      const missCustom = coldNodeStore.touchPlayerHeartbeat(
        'MEET-777',
        'p_abc123'
      );
      expect(missCustom.coldNodeMiss).toBe(true);
      expect(missCustom.stationReleased).toBe(false);

      // Default STEAM-101 empty on cold container -> coldNodeMiss, NOT stationReleased
      const missDefault = coldNodeStore.touchPlayerHeartbeat(
        'STEAM-101',
        'p_abc123'
      );
      expect(missDefault.coldNodeMiss).toBe(true);
      expect(missDefault.stationReleased).toBe(false);
    } finally {
      if (prevVercel === undefined) {
        delete process.env.VERCEL;
      } else {
        process.env.VERCEL = prevVercel;
      }
    }
  });

  it('reports serverless storage mode without KV credentials', () => {
    const store = new RoomStore(null);
    expect(['local-disk', 'serverless-tmp']).toContain(store.getStorageMode());
  });

  it('never generates protected Vercel preview hash URLs (fixes "You Need Access" restriction)', () => {
    // Exact protected preview domain from user screenshot:
    const protectedHost =
      'steam-robotics-blockly-maze-online-aftwkb7n0.vercel.app';
    expect(isVercelProtectedPreviewHost(protectedHost)).toBe(true);
    expect(
      isVercelProtectedPreviewHost(
        'steam-robotics-blockly-maze-online.vercel.app'
      )
    ).toBe(false);

    expect(
      stripVercelProtectedSuffix(`https://${protectedHost}`)
    ).toBe('https://steam-robotics-blockly-maze-online.vercel.app');
    expect(
      stripVercelProtectedSuffix(
        'https://steam-robotics-blockly-maze-online-git-main-team.vercel.app'
      )
    ).toBe('https://steam-robotics-blockly-maze-online.vercel.app');

    // Even when Host opens the protected preview URL, resolveShareUrls + pickPreferredPublicOrigin
    // MUST return the public production domain!
    const prevProd = process.env.VERCEL_PROJECT_PRODUCTION_URL;
    const prevVercel = process.env.VERCEL;
    process.env.VERCEL = '1';
    process.env.VERCEL_PROJECT_PRODUCTION_URL =
      'steam-robotics-blockly-maze-online.vercel.app';

    try {
      const mockReq = {
        headers: {
          'x-forwarded-host': protectedHost,
          'x-forwarded-proto': 'https',
          host: protectedHost,
        },
      } as unknown as express.Request;

      const urls = resolveShareUrls(mockReq, 3000);
      expect(urls[0]).toBe(
        'https://steam-robotics-blockly-maze-online.vercel.app'
      );
      expect(pickPreferredPublicOrigin(urls)).toBe(
        'https://steam-robotics-blockly-maze-online.vercel.app'
      );
    } finally {
      if (prevProd === undefined) {
        delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
      } else {
        process.env.VERCEL_PROJECT_PRODUCTION_URL = prevProd;
      }
      if (prevVercel === undefined) {
        delete process.env.VERCEL;
      } else {
        process.env.VERCEL = prevVercel;
      }
    }
  });

  it('auto-materializes custom invite rooms (e.g. SUN-CUP-G1-2) and rehydrates players on cold serverless-tmp nodes', () => {
    const prevVercel = process.env.VERCEL;
    process.env.VERCEL = '1';
    try {
      // Node A: Host creates SUN-CUP-G1-2 ("SUNDAY CUP", locked to grade12)
      // Node B (cold): Student opens ?join=SUN-CUP-G1-2&div=grade12&title=SUNDAY+CUP and joins!
      const coldNodeB = new RoomStore(null);
      expect(coldNodeB.hasRoom('SUN-CUP-G1-2')).toBe(false);

      const { room, player } = coldNodeB.joinPlayer({
        roomCode: 'SUN-CUP-G1-2',
        name: 'lonv',
        avatar: '🤖',
        category: 'grade34', // room lock must enforce grade12!
        requireExistingRoom: false,
        roomName: 'SUNDAY CUP',
        lockedCategory: 'grade12',
        waitForHostStart: false,
      });

      expect(room.roomCode).toBe('SUN-CUP-G1-2');
      expect(room.roomName).toBe('SUNDAY CUP');
      expect(room.lockedCategory).toBe('grade12');
      expect(player.category).toBe('grade12');

      // Player solves Level 1 on Node B
      const attempt = coldNodeB.recordLevelAttempt({
        roomCode: 'SUN-CUP-G1-2',
        playerId: player.id,
        levelNumber: 1,
        passed: true,
        optimal: true,
        blocksUsed: 2,
        durationMs: 9000,
        hintsUsed: 0,
        code: 'moveForward();\nmoveForward();',
      });

      // Node C (another cold node): rehydrates player seamlessly from playerBackup!
      const coldNodeC = new RoomStore(null);
      const ok = coldNodeC.rehydratePlayerOnColdNode(
        'SUN-CUP-G1-2',
        attempt.player,
        { roomName: 'SUNDAY CUP', lockedCategory: 'grade12' }
      );
      expect(ok).toBe(true);
      const snapC = coldNodeC.getRoomSnapshot('SUN-CUP-G1-2', [
        'https://steam-robotics-blockly-maze-online.vercel.app',
      ]);
      expect(snapC.playerCount).toBe(1);
      expect(snapC.leaderboard[0].name).toBe('lonv');
      expect(snapC.leaderboard[0].levelsCompleted).toBe(1);
    } finally {
      if (prevVercel === undefined) {
        delete process.env.VERCEL;
      } else {
        process.env.VERCEL = prevVercel;
      }
    }
  });

  it('never loses completed levels 1..8 or earned points when requests bounce between two containers that both already saw the player', () => {
    const prevVercel = process.env.VERCEL;
    process.env.VERCEL = '1';
    try {
      const containerA = new RoomStore(null);
      const containerB = new RoomStore(null);

      // Player ggyh joins on Container B first (so Container B ALREADY has ggyh with 0 solved levels!)
      const joinedOnB = containerB.joinPlayer({
        roomCode: 'MON-CUP1-2',
        name: 'ggyh',
        avatar: '🤖',
        category: 'grade12',
        requireExistingRoom: false,
      });
      let clientPlayer = joinedOnB.player;

      // Bounce Levels 1..8 across Container A and Container B (L1,L2 on A; L3 on B; L4..L7 on A; L8 on B)
      const targetForLevel = (lvl: number) =>
        lvl === 3 || lvl === 8 ? containerB : containerA;

      let expectedSum = 0;
      for (let lvl = 1; lvl <= 8; lvl++) {
        const store = targetForLevel(lvl);
        // Simulate POST /attempt: merge pre-attempt backup, record attempt, merge response on client
        store.rehydratePlayerOnColdNode(
          'MON-CUP1-2',
          buildCompactPlayerBackup(clientPlayer),
          { lockedCategory: 'grade12' }
        );
        const localApplied = applyLocalAttemptToPlayer(clientPlayer, {
          levelNumber: lvl,
          passed: true,
          optimal: true,
          blocksUsed: 3,
          durationMs: 10_000,
          hintsUsed: 0,
          code: 'moveForward();',
        });
        const serverRes = store.recordLevelAttempt({
          roomCode: 'MON-CUP1-2',
          playerId: clientPlayer.id,
          levelNumber: lvl,
          passed: true,
          optimal: true,
          blocksUsed: 3,
          durationMs: 10_000,
          hintsUsed: 0,
          code: 'moveForward();',
        });
        expectedSum += serverRes.levelPoints;
        clientPlayer = mergePlayerRecordsMonotonic(
          localApplied.player,
          serverRes.player,
          true
        ).player;
      }

      // Client must show ALL 8 levels (1..8) as optimal with zero white gaps!
      for (let lvl = 1; lvl <= 8; lvl++) {
        expect(clientPlayer.levels[lvl].status).toBe('optimal');
        expect(clientPlayer.levels[lvl].pointsEarned).toBeGreaterThan(150);
      }

      // Sync Container A too (simulating 1.4s /api/sync poll)
      containerA.rehydratePlayerOnColdNode(
        'MON-CUP1-2',
        buildCompactPlayerBackup(clientPlayer),
        { lockedCategory: 'grade12' }
      );

      // BOTH Container A and Container B (Admin Heatmap & Leaderboard) must report 8/20 optimal & exact 8-level sum!
      const monA = containerA.getAdminMonitorSnapshot('MON-CUP1-2', []);
      const monB = containerB.getAdminMonitorSnapshot('MON-CUP1-2', []);

      expect(monB.players[0].entry.levelsCompleted).toBe(8);
      expect(monB.players[0].entry.optimalCount).toBe(8);
      expect(monB.players[0].entry.totalPoints).toBe(expectedSum);
      expect(monB.players[0].levelStatuses.slice(0, 8)).toEqual(
        Array(8).fill('optimal')
      );

      expect(monA.players[0].entry.levelsCompleted).toBe(8);
      expect(monA.players[0].entry.totalPoints).toBe(expectedSum);
      expect(monA.players[0].levelStatuses.slice(0, 8)).toEqual(
        Array(8).fill('optimal')
      );
    } finally {
      if (prevVercel === undefined) {
        delete process.env.VERCEL;
      } else {
        process.env.VERCEL = prevVercel;
      }
    }
  });

  it('preserves Level 20 completion (20/20, L20 Optimal Solve, full points) upon Release across ALL 3 divisions (Grade 1-2, 3-4, 5-6) even when Release hits a lagging container stuck at L17', () => {
    const prevVercel = process.env.VERCEL;
    process.env.VERCEL = '1';
    try {
      const divisions: Array<{
        cat: 'grade12' | 'grade34' | 'grade56';
        room: string;
        coder: string;
      }> = [
        { cat: 'grade12', room: 'TUES-G12', coder: 'mi5ch' },
        { cat: 'grade34', room: 'TUES-G34', coder: 'robo34' },
        { cat: 'grade56', room: 'TUES-G56', coder: 'cyber56' },
      ];

      for (const div of divisions) {
        const containerA = new RoomStore(null);
        const containerB = new RoomStore(null);

        // Player solves L1..L16 on BOTH containers, and starts coding L17 on Container B!
        const { player: initialPlayer } = containerA.joinPlayer({
          roomCode: div.room,
          name: div.coder,
          avatar: '🤖',
          category: div.cat,
          lockedCategory: div.cat,
          requireExistingRoom: false,
        });
        containerB.joinPlayer({
          roomCode: div.room,
          name: div.coder,
          avatar: '🤖',
          category: div.cat,
          playerId: initialPlayer.id,
          lockedCategory: div.cat,
          requireExistingRoom: false,
        });

        let expected20Sum = 0;
        for (let lvl = 1; lvl <= 20; lvl++) {
          const resA = containerA.recordLevelAttempt({
            roomCode: div.room,
            playerId: initialPlayer.id,
            levelNumber: lvl,
            passed: true,
            optimal: true,
            blocksUsed: 4,
            durationMs: 12_000,
            hintsUsed: 0,
            code: 'moveForward();',
          });
          expected20Sum += resA.levelPoints;
          if (lvl <= 16) {
            containerB.recordLevelAttempt({
              roomCode: div.room,
              playerId: initialPlayer.id,
              levelNumber: lvl,
              passed: true,
              optimal: true,
              blocksUsed: 4,
              durationMs: 12_000,
              hintsUsed: 0,
              code: 'moveForward();',
            });
          }
        }
        // Container B is stuck at L17 "Coding Blocks" (16/20), exactly like user screenshot!
        containerB.updateLiveTelemetry({
          roomCode: div.room,
          playerId: initialPlayer.id,
          currentLevel: 17,
          liveBlockCount: 2,
          liveCode: 'moveForward();',
          liveStatus: 'building',
        });

        // Host saw 20/20 on Container A:
        const monBeforeRelease = containerA.getAdminMonitorSnapshot(div.room, []);
        expect(monBeforeRelease.players[0].entry.levelsCompleted).toBe(20);
        const knownBackupFromAdmin = [
          monBeforeRelease.players[0].compactBackup!,
        ];

        // Case A: Host clicks Release -> request lands on lagging Container B WITH Admin's knownPlayersBackup!
        containerB.mergeAdminKnownPlayers(knownBackupFromAdmin, div.room);
        containerB.releaseSinglePlayer(div.room, initialPlayer.id, false);

        const monAfterRelease = containerB.getAdminMonitorSnapshot(div.room, []);
        const item = monAfterRelease.players[0];
        expect(item.entry.category).toBe(div.cat);
        expect(item.entry.releasedByTeacher).toBe(true);
        expect(item.entry.connected).toBe(false);
        expect(item.entry.levelsCompleted).toBe(20);
        expect(item.entry.optimalCount).toBe(20);
        expect(item.entry.totalPoints).toBe(expected20Sum);
        expect(item.telemetry.currentLevel).toBe(20);
        expect(item.telemetry.liveStatus).toBe('optimal');
        expect(item.levelStatuses).toEqual(Array(20).fill('optimal'));
        expect(monAfterRelease.summary.avgCompletionPercent).toBe(100);

        // Case B: Even if Release happened BEFORE L17..L20 arrived on a 3rd container C,
        // the student's final /api/sync STILL merges L17..L20 while keeping releasedByTeacher=true!
        const containerC = new RoomStore(null);
        containerC.joinPlayer({
          roomCode: div.room,
          name: div.coder,
          avatar: '🤖',
          category: div.cat,
          playerId: initialPlayer.id,
          lockedCategory: div.cat,
          requireExistingRoom: false,
        });
        containerC.advanceHeat(div.room); // Released at Heat #2 before L1..L20 arrived!
        const stillActive = containerC.rehydratePlayerOnColdNode(
          div.room,
          knownBackupFromAdmin[0]
        );
        expect(stillActive).toBe(false); // Remains released!
        const monC = containerC.getAdminMonitorSnapshot(div.room, []);
        expect(monC.players[0].entry.releasedByTeacher).toBe(true);
        expect(monC.players[0].entry.levelsCompleted).toBe(20);
        expect(monC.players[0].entry.totalPoints).toBe(expected20Sum);
        expect(monC.players[0].telemetry.currentLevel).toBe(20);
        expect(monC.players[0].telemetry.liveStatus).toBe('optimal');
      }
    } finally {
      if (prevVercel === undefined) {
        delete process.env.VERCEL;
      } else {
        process.env.VERCEL = prevVercel;
      }
    }
  });
});
