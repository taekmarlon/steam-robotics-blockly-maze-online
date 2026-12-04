import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Cpu,
  Eye,
  Link2,
  Lock,
  MonitorCheck,
  Radio,
  Sparkles,
  Star,
  Trophy,
  Users,
  Wifi,
} from 'lucide-react';
import { CATEGORY_LIST, CATEGORY_MAP } from '../shared/levels';
import { pickPreferredPublicOrigin } from '../shared/publicUrl';
import { GradeCategory, RoomSummaryItem } from '../shared/types';

const AVATARS = ['🤖', '🚀', '⚡', '🦊', '🦁', '🛸', '🧠', '⚙️', '🌟', '🦖'];

export function inferSuggestedCategoryFromRoom(
  roomCode: string,
  roomName?: string | null,
  lockedCategory?: GradeCategory | null
): GradeCategory | null {
  if (lockedCategory) return lockedCategory;
  const combined = `${roomCode} ${roomName || ''}`.toUpperCase();
  if (/G12|1-2|1–2|GRADE\s*1/.test(combined)) return 'grade12';
  if (/G34|3-4|3–4|GRADE\s*3/.test(combined)) return 'grade34';
  if (/G56|5-6|5–6|GRADE\s*5/.test(combined)) return 'grade56';
  return null;
}

interface LobbyScreenProps {
  availableRooms?: RoomSummaryItem[];
  targetRoomCode: string;
  targetRoomName: string;
  joinedViaInviteLink: boolean;
  lockedCategory: GradeCategory | null;
  waitForHostStart: boolean;
  hostMatchStarted: boolean;
  timerDurationMinutes?: number | null;
  lanUrls: string[];
  joining: boolean;
  error: string | null;
  onSelectRoom?: (roomCode: string) => void;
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
  availableRooms = [],
  targetRoomCode,
  targetRoomName,
  joinedViaInviteLink,
  lockedCategory,
  waitForHostStart,
  hostMatchStarted,
  timerDurationMinutes,
  lanUrls,
  joining,
  error,
  onSelectRoom,
  onJoin,
  onWatchLeaderboard,
  onOpenHostModal,
  onOpenAdminMonitor,
}) => {
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState('🤖');
  const [category, setCategory] = useState<GradeCategory>(
    () =>
      inferSuggestedCategoryFromRoom(
        targetRoomCode,
        targetRoomName,
        lockedCategory
      ) ?? 'grade34'
  );

  useEffect(() => {
    const suggested = inferSuggestedCategoryFromRoom(
      targetRoomCode,
      targetRoomName,
      lockedCategory
    );
    if (suggested) {
      setCategory(suggested);
    }
  }, [targetRoomCode, targetRoomName, lockedCategory]);

  const effectiveCategory = lockedCategory ?? category;
  const entersWaitingLounge = waitForHostStart && !hostMatchStarted;

  const displayedRooms: RoomSummaryItem[] =
    availableRooms.length > 0
      ? availableRooms.some((r) => r.roomCode === targetRoomCode)
        ? availableRooms
        : [
            {
              roomCode: targetRoomCode,
              roomName: targetRoomName,
              playerCount: 0,
              onlineCount: 0,
              needingHelpCount: 0,
              heatNumber: 1,
              lockedCategory,
              createdAt: new Date().toISOString(),
              isActiveDefault: false,
              isRehearsal: false,
              waitForHostStart,
              hostMatchStarted,
              timerDurationMinutes: timerDurationMinutes ?? null,
            },
            ...availableRooms,
          ]
      : [
          {
            roomCode: targetRoomCode,
            roomName: targetRoomName,
            playerCount: 0,
            onlineCount: 0,
            needingHelpCount: 0,
            heatNumber: 1,
            lockedCategory,
            createdAt: new Date().toISOString(),
            isActiveDefault: true,
            isRehearsal: false,
            waitForHostStart,
            hostMatchStarted,
            timerDurationMinutes: timerDurationMinutes ?? null,
          },
        ];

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

      {/* All Active Host-Created Session Links Selector */}
      <section
        className="lobby-links-selector-card"
        aria-label="Active Host Tournament Links"
      >
        <div className="lobby-links-header">
          <div className="lobby-links-title-wrap">
            <div className="meet-invite-eyebrow">
              <Link2 size={14} />{' '}
              {joinedViaInviteLink
                ? 'JOINING VIA OFFICIAL HOST INVITE LINK (OR SWITCH LINK BELOW)'
                : `SELECT YOUR ACTIVE TOURNAMENT / GRADE LINK (${displayedRooms.length} AVAILABLE)`}
            </div>
            <h2>Choose Your Host Session &amp; Grade Link</h2>
            <p>
              All active links created on the Host Server appear here
              automatically—click your matching session or grade level below:
            </p>
          </div>

          <div className="meet-invite-right">
            {Boolean(timerDurationMinutes) && (
              <span className="meet-timer-pill">
                <Clock size={13} /> {timerDurationMinutes}-Min Timed Session
              </span>
            )}
            <span className="meet-mode-pill">
              {entersWaitingLounge
                ? '🚦 Fair-Start Lounge (Waits for Host Start)'
                : '⚡ Instant Start Upon Joining'}
            </span>
          </div>
        </div>

        <div className="lobby-links-grid">
          {displayedRooms.map((r) => {
            const isSelected = r.roomCode === targetRoomCode;
            const suggestedCat = inferSuggestedCategoryFromRoom(
              r.roomCode,
              r.roomName,
              r.lockedCategory
            );
            const accentColor = suggestedCat
              ? CATEGORY_MAP[suggestedCat].accentColor
              : '#16a34a';
            const roomHoldsInLounge =
              r.waitForHostStart && !r.hostMatchStarted;

            return (
              <button
                key={r.roomCode}
                type="button"
                className={`lobby-link-card ${isSelected ? 'selected' : ''}`}
                style={
                  isSelected
                    ? {
                        borderColor: accentColor,
                        boxShadow: `0 0 0 3px ${accentColor}38, 0 10px 24px rgba(15, 29, 77, 0.14)`,
                      }
                    : undefined
                }
                onClick={() => {
                  onSelectRoom?.(r.roomCode);
                  if (suggestedCat) {
                    setCategory(suggestedCat);
                  }
                }}
              >
                <div className="lobby-link-card-top">
                  {r.lockedCategory ? (
                    <span
                      className="grade-badge"
                      style={{
                        background: CATEGORY_MAP[r.lockedCategory].accentColor,
                      }}
                    >
                      {CATEGORY_MAP[r.lockedCategory].gradeLabel} Only
                    </span>
                  ) : suggestedCat ? (
                    <span
                      className="grade-badge"
                      style={{
                        background: CATEGORY_MAP[suggestedCat].accentColor,
                      }}
                    >
                      {CATEGORY_MAP[suggestedCat].gradeLabel}
                    </span>
                  ) : (
                    <span className="grade-badge all-grades-badge">
                      All Grades (1–6)
                    </span>
                  )}

                  {isSelected ? (
                    <span className="lobby-link-selected-chip">
                      <CheckCircle2 size={13} /> Selected
                    </span>
                  ) : r.isActiveDefault ? (
                    <span className="lobby-link-default-chip">
                      <Star size={11} fill="currentColor" /> Main Arena
                    </span>
                  ) : null}
                </div>

                <div className="lobby-link-card-title">{r.roomName}</div>

                <div className="lobby-link-card-code-row">
                  <span className="meet-code-pill">{r.roomCode}</span>
                  <span className="lobby-link-heat">
                    Heat #{r.heatNumber || 1} · {r.playerCount}{' '}
                    {r.playerCount === 1 ? 'coder' : 'coders'}
                  </span>
                </div>

                <div className="lobby-link-card-meta">
                  {Boolean(r.timerDurationMinutes) && (
                    <span className="lobby-link-mini-tag timer">
                      <Clock size={11} /> {r.timerDurationMinutes}m Timer
                    </span>
                  )}
                  <span className="lobby-link-mini-tag">
                    {roomHoldsInLounge
                      ? '🚦 Waiting Lounge'
                      : '⚡ Instant Start'}
                  </span>
                </div>
              </button>
            );
          })}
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
                  ? `Automatically locked to ${CATEGORY_MAP[lockedCategory].gradeLabel} by link ${targetRoomCode}. Click another link above if you need a different grade!`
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
                <Lock size={13} /> Matched to {targetRoomCode}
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

        {/* Step 2: Clean Coder Name & Avatar Only */}
        <section className="lobby-section lobby-join-panel">
          <div className="section-heading">
            <span className="step-num">2</span>
            <div>
              <h2>
                Enter Your Coder / Team Name for{' '}
                <span className="meet-code-pill">{targetRoomCode}</span>
              </h2>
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
                    ? `Join ${targetRoomCode} · ${CATEGORY_MAP[effectiveCategory].gradeLabel} Lounge`
                    : `Join ${targetRoomCode} · Start ${CATEGORY_MAP[effectiveCategory].gradeLabel} Now`}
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
