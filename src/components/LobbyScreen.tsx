import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Eye,
  Link2,
  Lock,
  MonitorCheck,
  Radio,
  Sparkles,
  Trophy,
  Users,
  Wifi,
} from 'lucide-react';
import { CATEGORY_LIST, CATEGORY_MAP } from '../shared/levels';
import { pickPreferredPublicOrigin } from '../shared/publicUrl';
import { GradeCategory } from '../shared/types';

const AVATARS = ['🤖', '🚀', '⚡', '🦊', '🦁', '🛸', '🧠', '⚙️', '🌟', '🦖'];

interface LobbyScreenProps {
  targetRoomCode: string;
  targetRoomName: string;
  joinedViaInviteLink: boolean;
  lockedCategory: GradeCategory | null;
  waitForHostStart: boolean;
  hostMatchStarted: boolean;
  lanUrls: string[];
  joining: boolean;
  error: string | null;
  onJoin: (params: {
    name: string;
    avatar: string;
    category: GradeCategory;
    roomCode: string;
  }) => void;
  onWatchLeaderboard: (roomCode: string) => void;
  onOpenHostModal: () => void;
  onOpenAdminMonitor: () => void;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  targetRoomCode,
  targetRoomName,
  joinedViaInviteLink,
  lockedCategory,
  waitForHostStart,
  hostMatchStarted,
  lanUrls,
  joining,
  error,
  onJoin,
  onWatchLeaderboard,
  onOpenHostModal,
  onOpenAdminMonitor,
}) => {
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState('🤖');
  const [category, setCategory] = useState<GradeCategory>(
    lockedCategory ?? 'grade34'
  );

  useEffect(() => {
    if (lockedCategory) {
      setCategory(lockedCategory);
    }
  }, [lockedCategory]);

  const effectiveCategory = lockedCategory ?? category;
  const entersWaitingLounge = waitForHostStart && !hostMatchStarted;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onJoin({
      name: name.trim(),
      avatar,
      category: effectiveCategory,
      roomCode: targetRoomCode,
    });
  };

  return (
    <main className="lobby-page">
      {/* Hero Banner */}
      <section className="lobby-hero">
        <div className="lobby-hero-logo-wrap">
          <img
            src="/steam-robotics-logo.jpg"
            alt="STEAM Robotics Logo"
            className="lobby-hero-logo"
          />
        </div>
        <div className="lobby-hero-copy">
          <div className="lobby-eyebrow">
            <Wifi size={14} /> LIVE ONLINE CLOUD MULTIPLAYER ARENA
          </div>
          <h1>STEAM Robotics &amp; Coding Education</h1>
          <p>
            Compete in the <strong>20-Level Blockly Robotics Maze</strong>!
            Program your robot with visual code blocks, climb the live
            multiplayer leaderboard, and unlock your detailed engineering
            standing report.
          </p>
          <div className="lobby-hero-chips">
            <span>
              <Cpu size={14} /> 20 Verified Missions per Category
            </span>
            <span>
              <Trophy size={14} /> Live Division Leaderboards
            </span>
            <span>
              <Users size={14} /> Host-Linked Instant Join
            </span>
          </div>
          <div className="lobby-spectator-cta-row">
            <button
              type="button"
              className="btn-spectator-hero"
              onClick={() => onWatchLeaderboard(targetRoomCode)}
            >
              <Eye size={17} />
              <span>Watch Live Leaderboard (Parents &amp; Spectators)</span>
            </button>
          </div>
        </div>
      </section>

      {/* Google Meet-Style Host Session Invite Banner (Replaces manual Room Code box & room chips!) */}
      <section className="meet-invite-banner">
        <div className="meet-invite-left">
          <span className="meet-live-dot" />
          <div>
            <div className="meet-invite-eyebrow">
              <Link2 size={13} />{' '}
              {joinedViaInviteLink
                ? 'JOINING VIA OFFICIAL HOST INVITE LINK'
                : 'READY TO JOIN ACTIVE TOURNAMENT SESSION'}
            </div>
            <strong>
              {targetRoomName}{' '}
              <span className="meet-code-pill">{targetRoomCode}</span>
            </strong>
          </div>
        </div>
        <div className="meet-invite-right">
          <span className="meet-mode-pill">
            {entersWaitingLounge
              ? '🚦 Fair-Start Lounge (Waits for Host Start)'
              : '⚡ Instant Start Upon Joining'}
          </span>
        </div>
      </section>

      <form className="lobby-form" onSubmit={handleSubmit}>
        {/* Step 1: Grade Category Selection (or Pre-Locked by Division Invite Link) */}
        <section className="lobby-section">
          <div className="section-heading">
            <span className="step-num">1</span>
            <div>
              <h2>
                {lockedCategory
                  ? 'Your Assigned Competition Division'
                  : 'Select Your Grade Competition Category'}
              </h2>
              <p>
                {lockedCategory
                  ? 'Your division was pre-selected by your Teacher / Host invite link.'
                  : 'Each category features 20 custom-designed robotics puzzles, tailored block scaling, and its own fair championship leaderboard.'}
              </p>
            </div>
          </div>

          {lockedCategory ? (
            <div
              className="locked-division-banner"
              style={{
                borderColor: CATEGORY_MAP[lockedCategory].accentColor,
              }}
            >
              <span
                className="grade-badge"
                style={{ background: CATEGORY_MAP[lockedCategory].accentColor }}
              >
                {CATEGORY_MAP[lockedCategory].gradeLabel}
              </span>
              <div>
                <strong>{CATEGORY_MAP[lockedCategory].name}</strong>
                <span> · {CATEGORY_MAP[lockedCategory].subtitle}</span>
              </div>
              <span className="locked-div-tag">
                <Lock size={13} /> Pre-Set by Host Link
              </span>
            </div>
          ) : (
            <div className="category-grid">
              {CATEGORY_LIST.map((cat) => {
                const selected = effectiveCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    className={`category-card ${selected ? 'selected' : ''} cat-${cat.id}`}
                    onClick={() => setCategory(cat.id)}
                    style={
                      selected
                        ? {
                            borderColor: cat.accentColor,
                            boxShadow: `0 0 0 3px ${cat.accentColor}44, 0 12px 28px rgba(28,21,87,0.16)`,
                          }
                        : undefined
                    }
                  >
                    <div className="category-card-top">
                      <span
                        className="grade-badge"
                        style={{ background: cat.accentColor }}
                      >
                        {cat.gradeLabel}
                      </span>
                      <span className="age-pill">{cat.ageRange}</span>
                    </div>
                    <h3>{cat.name}</h3>
                    <div className="category-subtitle">{cat.subtitle}</div>
                    <p className="category-desc">{cat.description}</p>
                    <ul className="category-highlights">
                      {cat.highlights.map((item) => (
                        <li key={item}>
                          <CheckCircle2
                            size={14}
                            style={{ color: cat.accentColor }}
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="category-select-footer">
                      {selected ? '✓ Selected Division' : 'Choose this Division'}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Step 2: Clean Coder Name & Avatar Only (Zero Room Code Confusion!) */}
        <section className="lobby-section lobby-join-panel">
          <div className="section-heading">
            <span className="step-num">2</span>
            <div>
              <h2>Enter Your Coder / Team Name</h2>
              <p>
                {entersWaitingLounge
                  ? 'Join the live session now — your screen will wait in the Arena Lounge until the Host starts the match!'
                  : 'As soon as you click Join below, Mission 1 starts immediately!'}
              </p>
            </div>
          </div>

          <div className="field-group">
            <label htmlFor="player-name-input">Coder / Team Name</label>
            <input
              id="player-name-input"
              type="text"
              placeholder="e.g., Maya Robotics, Team Volt..."
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={28}
              required
            />
          </div>

          <div className="field-group avatar-group">
            <label>Choose Your Robotics Avatar</label>
            <div className="avatar-grid">
              {AVATARS.map((av) => (
                <button
                  key={av}
                  type="button"
                  className={`avatar-option ${avatar === av ? 'selected' : ''}`}
                  onClick={() => setAvatar(av)}
                >
                  {av}
                </button>
              ))}
            </div>
          </div>

          {error && <div className="error-banner">{error}</div>}

          <div className="lobby-actions">
            <button
              type="submit"
              className="btn-primary btn-launch"
              disabled={joining || !name.trim()}
            >
              <Sparkles size={18} />
              <span>
                {joining
                  ? 'Joining Session...'
                  : entersWaitingLounge
                    ? `Join ${CATEGORY_MAP[effectiveCategory].gradeLabel} Lounge (Locks Station)`
                    : `Join & Start ${CATEGORY_MAP[effectiveCategory].gradeLabel} Now (Locks Station)`}
              </span>
            </button>

            <button
              type="button"
              className="btn-secondary"
              onClick={() => onWatchLeaderboard(targetRoomCode)}
            >
              <Eye size={16} />
              <span>Watch Live Leaderboard</span>
            </button>

            <button
              type="button"
              className="btn-secondary"
              onClick={onOpenAdminMonitor}
            >
              <MonitorCheck size={16} />
              <span>Host / Teacher Admin</span>
            </button>

            <button
              type="button"
              className="btn-secondary"
              onClick={onOpenHostModal}
            >
              <Radio size={16} />
              <span>
                Share QR (
                {pickPreferredPublicOrigin(lanUrls).replace(/^https?:\/\//, '')}
                )
              </span>
            </button>
          </div>
        </section>
      </form>
    </main>
  );
};
