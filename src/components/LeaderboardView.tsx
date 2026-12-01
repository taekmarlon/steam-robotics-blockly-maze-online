import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Download,
  Eye,
  FileBarChart2,
  Globe,
  Medal,
  Minimize2,
  Pause,
  Play,
  QrCode,
  Search,
  Sparkles,
  Star,
  Trophy,
  Tv,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { getCsvExportUrl } from '../network/multiplayerClient';
import { CATEGORY_LIST, CATEGORY_MAP } from '../shared/levels';
import {
  ActivityEvent,
  ALL_ROOMS_CODE,
  GradeCategory,
  LeaderboardEntry,
  RoomSnapshot,
  RoomSummaryItem,
} from '../shared/types';
import { SpectatorQrCard } from './SpectatorQrCard';

interface LeaderboardViewProps {
  snapshot: RoomSnapshot | null;
  publicRooms: RoomSummaryItem[];
  selectedRoomCode: string;
  hasLockedPlayer: boolean;
  currentPlayerId: string | null;
  currentCategory: GradeCategory | null;
  adminToken: string | null;
  tvMode: boolean;
  onToggleTvMode: (enabled: boolean) => void;
  onSelectRoomCode: (roomCode: string) => void;
  onInspectPlayer: (playerId: string, playerRoomCode?: string) => void;
  onSeedDemoBots: () => void;
}

type FilterTab = 'all' | GradeCategory;
const ROTATION_ORDER: FilterTab[] = ['all', 'grade12', 'grade34', 'grade56'];
const ROTATION_INTERVAL_MS = 10_000;

function formatDuration(ms: number): string {
  if (ms <= 0) return '—';
  const totalSec = Math.round(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  snapshot,
  publicRooms,
  selectedRoomCode,
  hasLockedPlayer,
  currentPlayerId,
  currentCategory,
  adminToken,
  tvMode,
  onToggleTvMode,
  onSelectRoomCode,
  onInspectPlayer,
  onSeedDemoBots,
}) => {
  const [filter, setFilter] = useState<FilterTab>(currentCategory ?? 'all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showQrDrawer, setShowQrDrawer] = useState(false);
  const [autoRotatePaused, setAutoRotatePaused] = useState(false);
  const [celebrationEvent, setCelebrationEvent] =
    useState<ActivityEvent | null>(null);

  const lastSeenEventIdRef = useRef<string | null>(null);
  const isAdmin = Boolean(adminToken);
  const isSpectator = !currentPlayerId && !isAdmin;
  const isMultiRoom = Boolean(
    snapshot?.isMultiRoomAggregate || selectedRoomCode === ALL_ROOMS_CODE
  );

  // If room is locked to a single grade category, default filter to 'all' so all its coders show cleanly
  useEffect(() => {
    if (snapshot?.lockedCategory) {
      setFilter('all');
    }
  }, [snapshot?.roomCode, snapshot?.lockedCategory]);

  // TV / Projector auto-rotation:
  // - If 2+ active public tournament links exist, cycle across All Active Rooms -> Room 1 -> Room 2 -> ...
  // - Otherwise cycle across All -> Grade 1-2 -> Grade 3-4 -> Grade 5-6 within the room
  useEffect(() => {
    if (!tvMode || autoRotatePaused) return;
    const id = window.setInterval(() => {
      if (!hasLockedPlayer && publicRooms.length > 1) {
        const roomOrder = [
          ALL_ROOMS_CODE,
          ...publicRooms.map((r) => r.roomCode),
        ];
        const currIdx = roomOrder.indexOf(selectedRoomCode);
        const nextRoom = roomOrder[(currIdx + 1) % roomOrder.length];
        setFilter('all');
        onSelectRoomCode(nextRoom);
      } else {
        setFilter((prev) => {
          const idx = ROTATION_ORDER.indexOf(prev);
          return ROTATION_ORDER[(idx + 1) % ROTATION_ORDER.length];
        });
      }
    }, ROTATION_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [
    tvMode,
    autoRotatePaused,
    hasLockedPlayer,
    publicRooms,
    selectedRoomCode,
    onSelectRoomCode,
  ]);

  // Live celebration banner when a new Optimal solve or 20/20 finish arrives
  useEffect(() => {
    const latest = snapshot?.recentActivity[0];
    if (!latest) return;
    if (lastSeenEventIdRef.current === null) {
      lastSeenEventIdRef.current = latest.id;
      return;
    }
    if (latest.id !== lastSeenEventIdRef.current) {
      lastSeenEventIdRef.current = latest.id;
      if (latest.type === 'optimal' || latest.type === 'completed_all') {
        setCelebrationEvent(latest);
        const timer = window.setTimeout(() => {
          setCelebrationEvent((curr) =>
            curr?.id === latest.id ? null : curr
          );
        }, 5500);
        return () => window.clearTimeout(timer);
      }
    }
  }, [snapshot?.recentActivity]);

  const entries: LeaderboardEntry[] = useMemo(() => {
    if (!snapshot) return [];
    const base =
      filter === 'all'
        ? snapshot.leaderboard
        : snapshot.categoryStandings[filter] ?? [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter((e) => e.name.toLowerCase().includes(q));
  }, [snapshot, filter, searchQuery]);

  if (!snapshot) {
    return (
      <div className="empty-state">
        <Trophy size={40} />
        <p>Connecting to offline competition leaderboard...</p>
      </div>
    );
  }

  const podium = searchQuery.trim() ? [] : entries.slice(0, 3);

  return (
    <main className={`leaderboard-page ${tvMode ? 'tv-projector-mode' : ''}`}>
      {/* Live Celebration Toast Banner */}
      {celebrationEvent && (
        <div className="celebration-toast" role="status" aria-live="polite">
          <Sparkles size={20} />
          <span className="cel-avatar">{celebrationEvent.avatar}</span>
          <strong>{celebrationEvent.message}</strong>
          <span className="cel-div">
            {CATEGORY_MAP[celebrationEvent.category].gradeLabel}
          </span>
        </div>
      )}

      {/* Top Banner */}
      <div className="page-banner">
        <div className="page-banner-left">
          {tvMode && (
            <img
              src="/steam-robotics-logo.jpg"
              alt="STEAM Robotics Logo"
              className="tv-banner-logo"
            />
          )}
          <div>
            <div className="spectator-banner-eyebrow">
              {isSpectator ? (
                <>
                  <Eye size={13} /> LIVE SPECTATOR &amp; PARENT SCOREBOARD
                  (VIEW-ONLY)
                </>
              ) : tvMode ? (
                <>
                  <Tv size={13} /> LIVE ARENA PROJECTOR DISPLAY · AUTO-ROTATING
                  DIVISIONS
                </>
              ) : (
                <>
                  <Wifi size={13} /> REAL-TIME MULTIPLAYER TOURNAMENT STANDINGS
                </>
              )}
            </div>
            <h1>
              <Trophy size={26} />{' '}
              {isMultiRoom
                ? 'All Active Tournament Links — Combined Live Leaderboard'
                : filter === 'all'
                  ? `${snapshot.roomName} Leaderboard`
                  : `${CATEGORY_MAP[filter].gradeLabel}: ${CATEGORY_MAP[filter].name} Division`}
            </h1>
            <p>
              {isMultiRoom ? (
                <>
                  Monitoring <strong>{publicRooms.length} Active Links</strong>{' '}
                  Simultaneously · {snapshot.playerCount} Total Registered
                  Coders
                </>
              ) : (
                <>
                  Link Code <strong>{snapshot.roomCode}</strong> · Heat #
                  {snapshot.heatNumber || 1} · {snapshot.playerCount} Registered
                  Coders
                </>
              )}
            </p>
          </div>
        </div>

        <div className="page-banner-actions">
          {!tvMode && (
            <button
              type="button"
              className={`btn-secondary ${showQrDrawer ? 'active-qr-btn' : ''}`}
              onClick={() => setShowQrDrawer((v) => !v)}
            >
              <QrCode size={15} />
              <span>{showQrDrawer ? 'Hide Parent QR' : 'Parent Scan QR'}</span>
            </button>
          )}

          {tvMode ? (
            <>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setAutoRotatePaused((p) => !p)}
              >
                {autoRotatePaused ? <Play size={15} /> : <Pause size={15} />}
                <span>
                  {autoRotatePaused ? 'Resume Auto-Rotate' : 'Pause Rotation'}
                </span>
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => onToggleTvMode(false)}
              >
                <Minimize2 size={15} />
                <span>Exit TV Mode</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setSearchQuery('');
                setAutoRotatePaused(false);
                onToggleTvMode(true);
              }}
              title="Full-screen projector mode that auto-rotates active rooms & divisions"
            >
              <Tv size={15} />
              <span>TV / Projector Mode</span>
            </button>
          )}

          {/* Admin-only controls — hidden from Spectators, Parents & Students */}
          {isAdmin && adminToken && !tvMode && !isMultiRoom && (
            <>
              <button
                type="button"
                className="btn-secondary"
                onClick={onSeedDemoBots}
              >
                <Users size={15} />
                <span>Add Demo Classmates</span>
              </button>
              <a
                href={getCsvExportUrl(snapshot.roomCode, adminToken)}
                className="btn-primary"
                download
              >
                <Download size={15} />
                <span>Export CSV</span>
              </a>
            </>
          )}
        </div>
      </div>

      {/* Multi-Session Tournament Switcher Bar (Simultaneous Links + Combined View!) */}
      {!hasLockedPlayer && publicRooms.length > 1 && (
        <div className="session-switcher-bar" role="navigation" aria-label="Tournament Sessions">
          <span className="session-switcher-label">Live Links:</span>
          <button
            type="button"
            className={`filter-tab session-tab ${
              selectedRoomCode === ALL_ROOMS_CODE ? 'active' : ''
            }`}
            onClick={() => onSelectRoomCode(ALL_ROOMS_CODE)}
          >
            <Globe size={14} /> All Active Links (
            {publicRooms.reduce((acc, r) => acc + r.playerCount, 0)})
          </button>
          {publicRooms.map((r) => (
            <button
              key={r.roomCode}
              type="button"
              className={`filter-tab session-tab ${
                selectedRoomCode === r.roomCode ? 'active' : ''
              }`}
              onClick={() => onSelectRoomCode(r.roomCode)}
            >
              {r.lockedCategory && (
                <span
                  className="tab-dot"
                  style={{
                    background: CATEGORY_MAP[r.lockedCategory].accentColor,
                  }}
                />
              )}
              <span>
                {r.roomName} ({r.roomCode} · {r.playerCount})
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Expandable Parent / Spectator QR Share Drawer */}
      {showQrDrawer && !tvMode && (
        <SpectatorQrCard
          roomCode={snapshot.roomCode}
          lanUrls={snapshot.lanUrls}
        />
      )}

      {/* Division Tabs + "Find My Child" Search Input */}
      <div className="leaderboard-controls-row">
        <div className="filter-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            className={`filter-tab ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
          >
            All Divisions ({snapshot.leaderboard.length})
          </button>
          {CATEGORY_LIST.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={filter === cat.id}
              className={`filter-tab ${filter === cat.id ? 'active' : ''}`}
              onClick={() => setFilter(cat.id)}
            >
              <span
                className="tab-dot"
                style={{ background: cat.accentColor }}
              />
              {cat.gradeLabel}: {cat.name} (
              {snapshot.categoryStandings[cat.id]?.length ?? 0})
            </button>
          ))}
        </div>

        {!tvMode && (
          <div className="coder-search-box">
            <Search size={15} className="search-icon" />
            <input
              type="search"
              placeholder="Find child / coder name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Find child or coder by name"
            />
            {searchQuery && (
              <button
                type="button"
                className="clear-search-btn"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Top 3 Championship Podium */}
      {podium.length > 0 && (
        <section className="podium-grid">
          {podium.map((entry, index) => {
            const cat = CATEGORY_MAP[entry.category];
            const place = index + 1;
            return (
              <div
                key={`${entry.roomCode}:${entry.playerId}`}
                className={`podium-card place-${place} ${
                  entry.playerId === currentPlayerId ? 'is-me' : ''
                }`}
              >
                <div className="podium-medal">
                  <Medal size={22} /> #{place}
                </div>
                <div className="podium-avatar">{entry.avatar}</div>
                <h3>{entry.name}</h3>
                <div className="podium-badges-row">
                  <span
                    className="cat-pill-small"
                    style={{ background: cat.accentColor }}
                  >
                    {cat.gradeLabel} · {cat.name}
                  </span>
                  {isMultiRoom && (
                    <span className="code-tag">{entry.roomCode}</span>
                  )}
                </div>
                <div className="podium-score">{entry.totalPoints} pts</div>
                <div className="podium-meta">
                  <span>{entry.levelsCompleted}/20 Levels</span>
                  <span>★ {entry.optimalCount} Optimal</span>
                  <span>{entry.efficiencyPercent}% Eff.</span>
                </div>
                {!tvMode && (
                  <button
                    type="button"
                    className="btn-report-mini"
                    onClick={() =>
                      onInspectPlayer(entry.playerId, entry.roomCode)
                    }
                  >
                    <FileBarChart2 size={14} /> Standing Report
                  </button>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* Main Leaderboard + Live Feed (+ Compact QR in TV Mode) */}
      <div className="leaderboard-main-grid">
        <section className="standings-table-card">
          <div className="card-header-row">
            <h2>
              {filter === 'all'
                ? 'Overall Academy Standings'
                : `${CATEGORY_MAP[filter].gradeLabel} — ${CATEGORY_MAP[filter].name} Standings`}
              {searchQuery.trim() ? ` (Matching "${searchQuery.trim()}")` : ''}
            </h2>
            <span className="live-indicator">
              <Wifi size={13} /> Live Sync
            </span>
          </div>

          {entries.length === 0 ? (
            <div className="empty-table-box">
              <p>
                {searchQuery.trim()
                  ? `No coder found matching "${searchQuery.trim()}".`
                  : 'No coders registered in this division yet.'}
              </p>
            </div>
          ) : (
            <div className="table-scroll">
              <table className="standings-table">
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Coder</th>
                    <th>Division</th>
                    <th>Progress</th>
                    <th>Optimal</th>
                    <th>Efficiency</th>
                    <th>Accuracy</th>
                    <th>Solve Time</th>
                    <th>Score</th>
                    {!tvMode && <th>Report</th>}
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => {
                    const cat = CATEGORY_MAP[entry.category];
                    const shownRank =
                      filter === 'all' ? entry.rank : entry.categoryRank;
                    return (
                      <tr
                        key={`${entry.roomCode}:${entry.playerId}`}
                        className={
                          entry.playerId === currentPlayerId ? 'row-me' : ''
                        }
                      >
                        <td className="col-rank">#{shownRank}</td>
                        <td>
                          <div className="coder-cell">
                            <span className="coder-avatar">{entry.avatar}</span>
                            <div>
                              <div className="coder-name">
                                {entry.name}
                                {isMultiRoom && (
                                  <span className="code-tag">
                                    {entry.roomCode}
                                  </span>
                                )}
                                {entry.playerId === currentPlayerId && (
                                  <span className="you-tag">YOU</span>
                                )}
                                {entry.isBot && (
                                  <span className="bot-tag">DEMO</span>
                                )}
                              </div>
                              <div className="coder-sub">
                                <span
                                  className={`dot-live ${
                                    entry.connected ? 'on' : 'off'
                                  }`}
                                />
                                {entry.connected
                                  ? `Active on Level ${entry.currentLevel}`
                                  : `Completed Heat · L${entry.currentLevel}`}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span
                            className="cat-pill-small"
                            style={{ background: cat.accentColor }}
                          >
                            {cat.gradeLabel}
                          </span>
                        </td>
                        <td>
                          <div className="prog-cell">
                            <span>{entry.levelsCompleted}/20</span>
                            <div className="prog-track">
                              <div
                                className="prog-fill"
                                style={{
                                  width: `${(entry.levelsCompleted / 20) * 100}%`,
                                  background: cat.accentColor,
                                }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="col-opt">
                          <Star size={13} fill="currentColor" />{' '}
                          {entry.optimalCount}
                        </td>
                        <td>{entry.efficiencyPercent}%</td>
                        <td>{entry.accuracyPercent}%</td>
                        <td>{formatDuration(entry.totalTimeMs)}</td>
                        <td className="col-score">{entry.totalPoints}</td>
                        {!tvMode && (
                          <td>
                            <button
                              type="button"
                              className="btn-inspect"
                              onClick={() =>
                                onInspectPlayer(entry.playerId, entry.roomCode)
                              }
                            >
                              <FileBarChart2 size={14} /> View
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right Column: Compact Scan-to-Watch QR in TV Mode + Live Arena Feed */}
        <aside className="leaderboard-side-stack">
          {tvMode && (
            <SpectatorQrCard
              roomCode={snapshot.roomCode}
              lanUrls={snapshot.lanUrls}
              compact
            />
          )}

          <div className="activity-feed-card">
            <div className="card-header-row">
              <h2>
                <Activity size={17} /> Live Arena Feed
              </h2>
            </div>
            <div className="activity-list">
              {snapshot.recentActivity.length === 0 ? (
                <p className="muted-note">
                  Live level completions and optimal stars appear here in real
                  time!
                </p>
              ) : (
                snapshot.recentActivity.slice(0, 20).map((ev) => (
                  <div key={ev.id} className={`activity-item ev-${ev.type}`}>
                    <span className="ev-avatar">{ev.avatar}</span>
                    <div className="ev-body">
                      <div className="ev-msg">{ev.message}</div>
                      <div className="ev-meta">
                        {CATEGORY_MAP[ev.category].gradeLabel} ·{' '}
                        {new Date(ev.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
};
