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

    // Scores are preserved on the leaderboard
    const snap = store.getRoomSnapshot('WEB-CUP', ['https://example.vercel.app']);
    expect(snap.playerCount).toBe(1);
  });

  it('reports serverless storage mode without KV credentials', () => {
    const store = new RoomStore(null);
    expect(['local-disk', 'serverless-tmp']).toContain(store.getStorageMode());
  });
});
