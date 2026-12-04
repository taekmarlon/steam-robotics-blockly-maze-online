import { describe, expect, it } from 'vitest';
import { createArenaApp } from '../server/app';
import { RoomStore } from '../server/roomStore';
import { calculateLevelPoints } from '../server/scoring';
import { buildStudentJoinUrl } from '../src/components/HostJoinLinksCard';
import { inferSuggestedCategoryFromRoom } from '../src/components/LobbyScreen';
import { pickBestSpectatorUrl } from '../src/components/SpectatorQrCard';
import {
  computePlayerTimerState,
  formatCountdownMs,
} from '../src/shared/matchTimer';

describe('Competitive Scoring, Live Telemetry & Admin Monitoring', () => {
  it('awards base + optimal + first-try + speed bonuses cleanly', () => {
    const ptsOptimalFast = calculateLevelPoints({
      levelNumber: 10,
      passed: true,
      optimal: true,
      attemptsOnLevel: 1,
      hintsUsed: 0,
      durationMs: 12_000,
    });
    expect(ptsOptimalFast).toBe(250);

    const ptsSuboptimalSlow = calculateLevelPoints({
      levelNumber: 10,
      passed: true,
      optimal: false,
      attemptsOnLevel: 3,
      hintsUsed: 1,
      durationMs: 190_000,
    });
    expect(ptsSuboptimalSlow).toBe(150);

    const ptsFailed = calculateLevelPoints({
      levelNumber: 10,
      passed: false,
      optimal: false,
      attemptsOnLevel: 1,
      hintsUsed: 0,
      durationMs: 5_000,
    });
    expect(ptsFailed).toBe(0);
  });

  it('tracks multi-category players, live admin monitoring, struggling alerts, and safe CSV export', () => {
    const store = new RoomStore(null);
    const { player: p1 } = store.joinPlayer({
      roomCode: 'CLASS-A',
      name: 'Maya',
      avatar: '🤖',
      category: 'grade34',
    });
    const { player: p2 } = store.joinPlayer({
      roomCode: 'CLASS-A',
      name: '=HYPERLINK("bad")',
      avatar: '🚀',
      category: 'grade34',
    });
    const { player: p3 } = store.joinPlayer({
      roomCode: 'CLASS-A',
      name: 'Liam',
      avatar: '🦊',
      category: 'grade12',
    });

    store.recordLevelAttempt({
      roomCode: 'CLASS-A',
      playerId: p1.id,
      levelNumber: 1,
      passed: true,
      optimal: true,
      blocksUsed: 2,
      durationMs: 10_000,
      hintsUsed: 0,
      code: 'moveForward(); moveForward();',
    });
    store.recordLevelAttempt({
      roomCode: 'CLASS-A',
      playerId: p1.id,
      levelNumber: 2,
      passed: true,
      optimal: false,
      blocksUsed: 5,
      durationMs: 25_000,
      hintsUsed: 0,
      code: 'moveForward();',
    });

    // Simulate p2 struggling on Level 1 (3 failed attempts + live telemetry + hint)
    store.updateLiveTelemetry({
      roomCode: 'CLASS-A',
      playerId: p2.id,
      currentLevel: 1,
      liveBlockCount: 1,
      liveCode: 'moveForward();',
      liveStatus: 'building',
      currentLevelHints: 1,
      hintTriggered: true,
    });
    for (let i = 0; i < 3; i++) {
      store.recordLevelAttempt({
        roomCode: 'CLASS-A',
        playerId: p2.id,
        levelNumber: 1,
        passed: false,
        optimal: false,
        blocksUsed: 1,
        durationMs: 9_000,
        hintsUsed: 1,
        code: 'moveForward();',
        failureStatus: 'crashed_wall',
        errorMessage: 'Bumped circuit wall',
      });
    }

    store.recordLevelAttempt({
      roomCode: 'CLASS-A',
      playerId: p3.id,
      levelNumber: 1,
      passed: true,
      optimal: true,
      blocksUsed: 2,
      durationMs: 15_000,
      hintsUsed: 0,
      code: 'moveForward(); moveForward();',
    });

    // Public room snapshot hides adminOnly failure/hint events
    const snap = store.getRoomSnapshot('CLASS-A', ['http://localhost:3000']);
    expect(snap.playerCount).toBe(3);
    expect(snap.leaderboard[0].playerId).toBe(p1.id);
    expect(snap.recentActivity.every((ev) => !ev.adminOnly)).toBe(true);

    // Admin monitor exposes struggling alert, live code, admin events, and complete level guide
    const monitor = store.getAdminMonitorSnapshot('CLASS-A', ['http://localhost:3000']);
    expect(monitor.summary.totalPlayers).toBe(3);
    expect(monitor.summary.needingHelpCount).toBe(1);
    const p2Mon = monitor.players.find((p) => p.entry.playerId === p2.id)!;
    expect(p2Mon.needsHelp).toBe(true);
    expect(p2Mon.helpReason).toContain('3 failed runs');
    expect(p2Mon.telemetry.liveCode).toBe('moveForward();');
    expect(p2Mon.currentLevelGuide.completeHint.length).toBeGreaterThan(10);
    expect(monitor.liveEvents.some((ev) => ev.type === 'attempt_failed')).toBe(true);
    expect(monitor.liveEvents.some((ev) => ev.type === 'hint_used')).toBe(true);

    // Public / Spectator standing report strips raw lastCode (anti-cheat)
    const report = store.getPlayerReport('CLASS-A', p1.id);
    expect(report.entry.levelsCompleted).toBe(2);
    expect(report.recommendations.some((r) => r.includes('L2'))).toBe(true);
    expect(report.levelMatrix.every((row) => row.lastCode === '')).toBe(true);

    // Admin standing report preserves raw lastCode for teacher review
    const adminReport = store.getPlayerReport('CLASS-A', p1.id, {
      includeCode: true,
    });
    expect(adminReport.levelMatrix[0].lastCode).toBe(
      'moveForward(); moveForward();'
    );
    expect(adminReport.levelMatrix[1].lastCode).toBe('moveForward();');

    const csv = store.exportRoomCsv('CLASS-A');
    expect(csv).toContain(`"'=HYPERLINK(""bad"")"`);
  });

  it('seeds classroom demo competitors across all 3 categories with realistic live coaching alerts', () => {
    const store = new RoomStore(null);
    store.seedDemoCompetitors('DEMO-1');
    const monitor = store.getAdminMonitorSnapshot('DEMO-1', ['http://localhost:3000']);
    expect(monitor.summary.totalPlayers).toBe(6);
    expect(monitor.summary.needingHelpCount).toBe(2);
  });

  it('enforces server-side division lock and preserves Heat 1 scores during Next-Heat station release', () => {
    const store = new RoomStore(null);
    const { player: heat1Player } = store.joinPlayer({
      roomCode: 'TABLET-LAB',
      name: 'Ethan Heat1',
      avatar: '🤖',
      category: 'grade12',
    });

    store.recordLevelAttempt({
      roomCode: 'TABLET-LAB',
      playerId: heat1Player.id,
      levelNumber: 1,
      passed: true,
      optimal: true,
      blocksUsed: 2,
      durationMs: 12_000,
      hintsUsed: 0,
      code: 'moveForward(); moveForward();',
    });

    // Attempting to switch grade category with the same playerId while stationLockEnabled is true stays locked in grade12!
    const { player: spoofAttempt } = store.joinPlayer({
      roomCode: 'TABLET-LAB',
      name: 'Changed Name',
      avatar: '🚀',
      category: 'grade56',
      playerId: heat1Player.id,
    });
    expect(spoofAttempt.category).toBe('grade12');
    expect(spoofAttempt.name).toBe('Ethan Heat1');

    // Teacher advances to Heat #2 for shared tablets — Heat 1 player disconnects, score stays intact!
    const afterHeat = store.advanceHeat('TABLET-LAB');
    expect(afterHeat.heatNumber).toBe(2);
    expect(afterHeat.stationLockEnabled).toBe(true);

    // Heat 2 student joins on the newly released tablet
    const { player: heat2Player } = store.joinPlayer({
      roomCode: 'TABLET-LAB',
      name: 'Zoe Heat2',
      avatar: '🌟',
      category: 'grade56',
    });
    expect(heat2Player.category).toBe('grade56');

    const snap = store.getRoomSnapshot('TABLET-LAB', ['http://localhost:3000']);
    expect(snap.heatNumber).toBe(2);
    expect(snap.playerCount).toBe(2);
    const ethanBoard = snap.leaderboard.find((e) => e.playerId === heat1Player.id)!;
    expect(ethanBoard.levelsCompleted).toBe(1);
    expect(ethanBoard.connected).toBe(false);

    // Mistake entry removal deletes only that mistake record
    store.releaseSinglePlayer('TABLET-LAB', heat2Player.id, true);
    const afterRemove = store.getRoomSnapshot('TABLET-LAB', ['http://localhost:3000']);
    expect(afterRemove.playerCount).toBe(1);
    expect(afterRemove.leaderboard[0].playerId).toBe(heat1Player.id);
  });

  it('picks preferred classroom Wi-Fi LAN IP for offline spectator QR links', () => {
    const url = pickBestSpectatorUrl('STEAM-101', [
      'http://localhost:3000',
      'http://172.24.0.1:3000',
      'http://192.168.254.110:3000',
    ]);
    expect(url).toBe('http://192.168.254.110:3000/?spectate=STEAM-101');

    const joinDivUrl = buildStudentJoinUrl(
      'SAT-CUP',
      ['http://localhost:3000', 'http://192.168.254.110:3000'],
      'grade12'
    );
    expect(joinDivUrl).toBe(
      'http://192.168.254.110:3000/?join=SAT-CUP&div=grade12'
    );
  });

  it('prevents accidental student room creation, isolates TEST-RUN rehearsal room, and supports Wait-for-Host-Start lounge', () => {
    const store = new RoomStore(null);

    // Uncreated mistyped room throws when requireExistingRoom is enforced
    expect(() =>
      store.joinPlayer({
        roomCode: 'ACCIDENTAL-ROOM',
        name: 'Student',
        avatar: '🤖',
        category: 'grade12',
        requireExistingRoom: true,
      })
    ).toThrow(/does not exist/);

    // Rehearsal room TEST-RUN is isolated and cannot become student default
    const rehearsal = store.ensureRehearsalRoom();
    expect(rehearsal.roomCode).toBe('TEST-RUN');
    expect(rehearsal.isRehearsal).toBe(true);
    expect(rehearsal.isActiveDefault).toBe(false);
    expect(() => store.setActiveDefaultRoom('TEST-RUN')).toThrow();

    // Optional Wait-for-Host-Start Lounge Gate + Heat #2 re-arming
    const satRoom = store.createRoom('SAT-CUP', 'Saturday Championship', {
      setActiveDefault: true,
      waitForHostStart: true,
    });
    expect(satRoom.isActiveDefault).toBe(true);
    expect(satRoom.waitForHostStart).toBe(true);
    expect(satRoom.hostMatchStarted).toBe(false);

    const started = store.setWaitHostStartConfig('SAT-CUP', {
      hostMatchStarted: true,
    });
    expect(started.hostMatchStarted).toBe(true);

    // Advancing to Heat #2 automatically re-arms the waiting lounge!
    const heat2 = store.advanceHeat('SAT-CUP');
    expect(heat2.heatNumber).toBe(2);
    expect(heat2.hostMatchStarted).toBe(false);
  });

  it('creates automatic dual backups (JSON + CSV) before safe reset and restores cleanly with 1 click', () => {
    const store = new RoomStore(null);
    store.createRoom('SAT-CUP', 'Friday Rehearsal');
    const { player } = store.joinPlayer({
      roomCode: 'SAT-CUP',
      name: 'Champion Ava',
      avatar: '🚀',
      category: 'grade56',
      requireExistingRoom: true,
    });
    store.recordLevelAttempt({
      roomCode: 'SAT-CUP',
      playerId: player.id,
      levelNumber: 1,
      passed: true,
      optimal: true,
      blocksUsed: 2,
      durationMs: 11_000,
      hintsUsed: 0,
      code: 'moveForward(); moveForward();',
    });

    // Archive & Reset for Saturday Tournament
    const { room: resetAfter, backup } = store.archiveAndResetRoom(
      'SAT-CUP',
      'Saturday Grand Finals'
    );
    expect(Object.keys(resetAfter.players).length).toBe(0);
    expect(resetAfter.heatNumber).toBe(1);
    expect(resetAfter.roomName).toBe('Saturday Grand Finals');
    expect(backup.playerCount).toBe(1);
    expect(backup.reason).toBe('pre-reset');

    // Verify CSV backup content
    const csvExport = store.getBackupCsv(backup.backupId);
    expect(csvExport.csv).toContain('Champion Ava');

    // 1-Click Restore recovers all players & scores
    const restored = store.restoreRoomBackup(backup.backupId);
    expect(Object.keys(restored.players).length).toBe(1);
    expect(restored.players[player.id].name).toBe('Champion Ava');
  });

  it('hosts 3+ simultaneous grade-locked links, aggregates ALL-ROOMS live monitor/leaderboard, and supports per-division safe reset', () => {
    const store = new RoomStore(null);
    store.ensureRehearsalRoom();
    store.seedDemoCompetitors('TEST-RUN'); // Rehearsal bots must NOT leak into ALL-ROOMS!

    const created = store.createDivisionRoomsPack({
      eventPrefix: 'Saturday Cup',
      codePrefix: 'SAT',
    });
    expect(created.map((r) => r.roomCode)).toEqual([
      'SAT-G12',
      'SAT-G34',
      'SAT-G56',
    ]);

    // Room-level grade lock enforces Grade 1-2 even if client sends grade56
    const { player: p12 } = store.joinPlayer({
      roomCode: 'SAT-G12',
      name: 'Spark Kid',
      avatar: '🦊',
      category: 'grade56',
      requireExistingRoom: true,
    });
    expect(p12.category).toBe('grade12');

    const { player: p34 } = store.joinPlayer({
      roomCode: 'SAT-G34',
      name: 'Builder Kid',
      avatar: '🤖',
      category: 'grade34',
      requireExistingRoom: true,
    });
    expect(p34.category).toBe('grade34');

    // ALL-ROOMS combines SAT-G12 and SAT-G34 while excluding TEST-RUN rehearsal room
    const allSnap = store.getRoomSnapshot('ALL-ROOMS', ['http://localhost:3000']);
    expect(allSnap.isMultiRoomAggregate).toBe(true);
    expect(allSnap.playerCount).toBe(2);
    expect(
      allSnap.leaderboard.some((e) => e.roomCode === 'TEST-RUN')
    ).toBe(false);

    const allMon = store.getAdminMonitorSnapshot('ALL-ROOMS', [
      'http://localhost:3000',
    ]);
    expect(allMon.summary.totalPlayers).toBe(2);

    // Per-division safe reset inside a mixed room keeps other divisions intact
    const mixed = store.createRoom('MIXED-1', 'Mixed Arena');
    const { player: m12 } = store.joinPlayer({
      roomCode: mixed.roomCode,
      name: 'Mixed G12',
      avatar: '🌟',
      category: 'grade12',
    });
    const { player: m56 } = store.joinPlayer({
      roomCode: mixed.roomCode,
      name: 'Mixed G56',
      avatar: '🚀',
      category: 'grade56',
    });

    const divReset = store.archiveAndResetRoom('MIXED-1', {
      categoryOnly: 'grade12',
    });
    expect(divReset.releasedPlayerIds).toEqual([m12.id]);
    expect(Object.keys(divReset.room.players)).toEqual([m56.id]);
    expect(divReset.backup.playerCount).toBe(2);
  });

  it('supports Host starting a 30m timer with 0 players, stamps per-player start time on join, handles pause/resume & +5m bonus, enforces expiry, and exposes all Host links on Lobby', async () => {
    const store = new RoomStore(null);
    const t0 = Date.parse('2026-12-04T09:00:00.000Z');

    store.createRoom('TIMER-30', 'Online Timed Heat', {
      waitForHostStart: true,
    });
    store.configureRoomTimer(
      'TIMER-30',
      {
        timerDurationMinutes: 30,
        timerMode: 'per_player',
        startMatchNow: true,
      },
      t0
    );

    const tJoinA = t0 + 2 * 60_000;
    const { room: roomA, player: pA } = store.joinPlayer(
      {
        roomCode: 'TIMER-30',
        name: 'OnlineAlice',
        avatar: '🤖',
        category: 'grade12',
      },
      tJoinA
    );
    expect(pA.timerStartedAt).toBe(new Date(tJoinA).toISOString());
    expect(
      formatCountdownMs(computePlayerTimerState(roomA, pA, tJoinA).remainingMs!)
    ).toBe('30:00');

    // Pause for 5m -> Resume -> 0ms lost
    const tPause = tJoinA + 10 * 60_000;
    store.setRoomTimerPaused('TIMER-30', true, tPause);
    const resumed = store.setRoomTimerPaused(
      'TIMER-30',
      false,
      tPause + 5 * 60_000
    );
    expect(
      computePlayerTimerState(
        resumed,
        resumed.players[pA.id],
        tPause + 5 * 60_000
      ).remainingMs
    ).toBe(20 * 60_000);

    // Expired past buzzer-beater grace -> throws
    const tLate = tPause + 30 * 60_000;
    expect(() =>
      store.recordLevelAttempt(
        {
          roomCode: 'TIMER-30',
          playerId: pA.id,
          levelNumber: 1,
          passed: true,
          optimal: true,
          blocksUsed: 3,
          durationMs: 8_000,
          hintsUsed: 0,
          code: 'moveForward();',
        },
        tLate
      )
    ).toThrow(/time is finished/i);

    // +5m bonus revives expired player to 5:00
    const revived = store.addBonusTime(
      'TIMER-30',
      { addSeconds: 300, playerId: pA.id },
      tLate
    );
    expect(
      computePlayerTimerState(revived, revived.players[pA.id], tLate)
        .remainingMs
    ).toBe(5 * 60_000);

    // Multi-link Lobby visibility + auto grade matching
    store.createDivisionRoomsPack({
      eventPrefix: 'Online Cup',
      codePrefix: 'ONCUP',
      waitForHostStart: true,
    });
    store.ensureRehearsalRoom();
    const publicCodes = store
      .listRooms()
      .filter((r) => !r.isRehearsal)
      .map((r) => r.roomCode);
    expect(publicCodes).toContain('ONCUP-G12');
    expect(publicCodes).toContain('ONCUP-G34');
    expect(publicCodes).toContain('ONCUP-G56');
    expect(publicCodes).not.toContain('TEST-RUN');
    expect(
      inferSuggestedCategoryFromRoom('ONCUP-G12', 'Online Cup', 'grade12')
    ).toBe('grade12');
    expect(
      inferSuggestedCategoryFromRoom('GRADE1-2LEVEL', 'Classroom', null)
    ).toBe('grade12');

    // Verify online Express app REST timer endpoint
    const http = await import('node:http');
    const { app } = createArenaApp({ persistPath: null, adminPin: '2026' });
    const srv = http.createServer(app);
    await new Promise<void>((resolve) => srv.listen(0, resolve));
    const addr = srv.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    try {
      const loginRes = await fetch(`http://127.0.0.1:${port}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: '2026' }),
      });
      const { token } = (await loginRes.json()) as { token: string };
      const timerRes = await fetch(
        `http://127.0.0.1:${port}/api/admin/rooms/STEAM-101/timer`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            timerDurationMinutes: 30,
            timerMode: 'per_player',
            startMatchNow: true,
          }),
        }
      );
      expect(timerRes.status).toBe(200);
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });
});
