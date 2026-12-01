import { describe, expect, it } from 'vitest';
import {
  issueStatelessAdminToken,
  verifyStatelessAdminToken,
} from '../server/auth';
import { RoomStore } from '../server/roomStore';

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
});
