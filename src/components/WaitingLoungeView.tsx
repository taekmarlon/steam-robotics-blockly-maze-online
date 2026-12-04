import React from 'react';
import {
  CheckCircle2,
  Clock,
  Radio,
  RefreshCw,
  Sparkles,
  Users,
} from 'lucide-react';
import { CATEGORY_MAP } from '../shared/levels';
import { PlayerRecord, RoomSnapshot } from '../shared/types';

interface WaitingLoungeViewProps {
  player: PlayerRecord;
  snapshot: RoomSnapshot | null;
  onForceSyncNow?: () => void;
}

export const WaitingLoungeView: React.FC<WaitingLoungeViewProps> = ({
  player,
  snapshot,
  onForceSyncNow,
}) => {
  const catMeta = CATEGORY_MAP[player.category];
  const readyPlayers = snapshot?.leaderboard ?? [];

  return (
    <main className="waiting-lounge-page">
      <section className="waiting-lounge-card">
        <div className="lounge-logo-ring">
          <img
            src="/steam-robotics-logo.jpg"
            alt="STEAM Robotics Logo"
            className="lounge-logo-img"
          />
        </div>

        <div className="lounge-status-pill">
          <Radio size={14} className="pulse-dot-icon" />
          <span>CONNECTED TO TOURNAMENT HOST · STANDBY</span>
          {onForceSyncNow && (
            <button
              type="button"
              className="mini-action-btn"
              style={{ marginLeft: '6px', padding: '2px 8px' }}
              onClick={onForceSyncNow}
              title="Check Host Start Signal Immediately"
            >
              <RefreshCw size={11} /> Sync
            </button>
          )}
        </div>

        <h1>You&apos;re In! Waiting for Host to Start...</h1>
        <p className="lounge-sub">
          Session:{' '}
          <strong>
            {snapshot?.roomName || player.roomCode} ({player.roomCode})
          </strong>{' '}
          · Heat #{snapshot?.heatNumber || 1}
          {snapshot?.timerDurationMinutes
            ? ` · ⏱ ${snapshot.timerDurationMinutes}-Minute Timed Match (your full timer begins when Host clicks Start!)`
            : ''}
          . Mission 1 will launch on your screen automatically the moment the
          Referee starts the match!
        </p>

        {/* Locked Coder Station Card */}
        <div
          className="lounge-coder-badge"
          style={{ borderColor: catMeta.accentColor }}
        >
          <span className="lounge-coder-avatar">{player.avatar}</span>
          <div className="lounge-coder-info">
            <strong>{player.name}</strong>
            <span
              className="cat-pill-small"
              style={{ background: catMeta.accentColor }}
            >
              {catMeta.gradeLabel} · {catMeta.name}
            </span>
          </div>
          <span className="lounge-ready-tag">
            <CheckCircle2 size={14} /> Ready
          </span>
        </div>

        {/* Live Fellow Competitors Counter */}
        <div className="lounge-roster-box">
          <div className="lounge-roster-head">
            <Users size={16} />
            <strong>
              {readyPlayers.length}{' '}
              {readyPlayers.length === 1 ? 'Coder' : 'Coders'} Ready in Arena
              Lounge
            </strong>
          </div>
          {readyPlayers.length > 0 && (
            <div className="lounge-avatar-chips">
              {readyPlayers.slice(0, 18).map((entry) => (
                <span
                  key={entry.playerId}
                  className={`lounge-mini-coder ${
                    entry.playerId === player.id ? 'is-me' : ''
                  }`}
                >
                  <span>{entry.avatar}</span>
                  <span>{entry.name}</span>
                </span>
              ))}
              {readyPlayers.length > 18 && (
                <span className="lounge-mini-coder">
                  +{readyPlayers.length - 18} more
                </span>
              )}
            </div>
          )}
        </div>

        {/* Pre-Match Warm-Up Tips */}
        <div className="lounge-tips-grid">
          <div className="lounge-tip">
            <Sparkles size={16} />
            <span>
              Snap all movement &amp; loop blocks directly underneath{' '}
              <strong>when run</strong>.
            </span>
          </div>
          <div className="lounge-tip">
            <Clock size={16} />
            <span>
              Match the <strong>Ideal Par Blocks</strong> count to earn the{' '}
              <strong>★ Optimal Bonus</strong>!
            </span>
          </div>
        </div>
      </section>
    </main>
  );
};
