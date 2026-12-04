import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpenCheck,
  Clock,
  Code2,
  Download,
  Eye,
  FileBarChart2,
  Globe,
  KeyRound,
  Link2,
  Lock,
  LockOpen,
  LogOut,
  MonitorCheck,
  Pause,
  Play,
  Plus,
  Printer,
  RefreshCw,
  ShieldCheck,
  Star,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import {
  addAdminBonusTime,
  fetchAdminGuides,
  fetchAdminMonitor,
  fetchRooms,
  getCsvExportUrl,
  loginAdmin,
  releaseAllStationsNextHeat,
  releaseSinglePlayerStation,
  setAdminRoomTimerPaused,
  setAdminStationLock,
  setHostStartGate,
} from '../network/multiplayerClient';
import {
  CATEGORY_LIST,
  CATEGORY_MAP,
  CONCEPT_LABELS,
  getLevelsForCategory,
} from '../shared/levels';
import {
  computePlayerTimerState,
  formatCountdownMs,
} from '../shared/matchTimer';
import {
  AdminLevelGuide,
  AdminMonitorSnapshot,
  AdminPlayerMonitorItem,
  ALL_ROOMS_CODE,
  GradeCategory,
  LivePlayerStatus,
  RoomSnapshot,
  RoomSummaryItem,
  ToolboxBlockType,
} from '../shared/types';
import { AdminTournamentTab } from './AdminTournamentTab';

export const BLOCK_CHIP_META: Record<
  ToolboxBlockType,
  { label: string; colorClass: string }
> = {
  maze_moveForward: { label: '⬆ move forward', colorClass: 'chip-action' },
  maze_turnLeft: { label: '↺ turn left', colorClass: 'chip-action' },
  maze_turnRight: { label: '↻ turn right', colorClass: 'chip-action' },
  controls_repeat: { label: '🔁 repeat N times', colorClass: 'chip-loop' },
  maze_forever: { label: '🎯 repeat until Energy Core', colorClass: 'chip-loop' },
  maze_if_left: { label: '🧭 if path to the left', colorClass: 'chip-logic' },
  maze_if_right: { label: '🧭 if path to the right', colorClass: 'chip-logic' },
  maze_ifElse: { label: '🧭 if path ... else ...', colorClass: 'chip-logic' },
};

const LIVE_STATUS_LABELS: Record<
  LivePlayerStatus,
  { label: string; className: string }
> = {
  idle: { label: 'Ready', className: 'ls-idle' },
  building: { label: 'Coding Blocks', className: 'ls-building' },
  running: { label: 'Running Robot', className: 'ls-running' },
  optimal: { label: '★ Optimal Solve', className: 'ls-optimal' },
  passed: { label: '✓ Level Cleared', className: 'ls-passed' },
  crashed_wall: { label: 'Wall Bump', className: 'ls-warn' },
  crashed_obstacle: { label: 'Hazard Hit ⚡', className: 'ls-danger' },
  timeout: { label: 'Loop Timeout 🔄', className: 'ls-danger' },
  incomplete: { label: 'Incomplete Run', className: 'ls-warn' },
};

export type AdminSubTab = 'live' | 'tournament' | 'guides';
type DivisionFilter = 'all' | GradeCategory;

interface AdminMonitorViewProps {
  roomCode: string;
  adminToken: string | null;
  liveMonitor: AdminMonitorSnapshot | null;
  rooms: RoomSummaryItem[];
  lanUrls: string[];
  requestedSubTab?: AdminSubTab | null;
  onClearRequestedSubTab?: () => void;
  onSwitchRoom: (roomCode: string) => void;
  onSyncState: (payload: {
    roomCode?: string;
    rooms?: RoomSummaryItem[];
    monitor?: AdminMonitorSnapshot;
    snapshot?: RoomSnapshot;
  }) => void;
  onAdminLoginSuccess: (token: string) => void;
  onAdminLogout: () => void;
  onInspectReport: (playerId: string, playerRoomCode?: string) => void;
  onSeedDemoBots: () => Promise<void>;
  onMonitorUpdated?: (monitor: AdminMonitorSnapshot) => void;
}

export const AdminMonitorView: React.FC<AdminMonitorViewProps> = ({
  roomCode,
  adminToken,
  liveMonitor,
  rooms,
  lanUrls,
  requestedSubTab,
  onClearRequestedSubTab,
  onSwitchRoom,
  onSyncState,
  onAdminLoginSuccess,
  onAdminLogout,
  onInspectReport,
  onSeedDemoBots,
  onMonitorUpdated,
}) => {
  const [pinInput, setPinInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authenticating, setAuthenticating] = useState(false);

  const [subTab, setSubTab] = useState<AdminSubTab>('live');

  useEffect(() => {
    if (requestedSubTab) {
      setSubTab(requestedSubTab);
      onClearRequestedSubTab?.();
    }
  }, [requestedSubTab, onClearRequestedSubTab]);
  const [divisionFilter, setDivisionFilter] = useState<DivisionFilter>('all');
  const [needsHelpOnly, setNeedsHelpOnly] = useState(false);
  const [inspectedPlayerId, setInspectedPlayerId] = useState<string | null>(null);

  const [monitorData, setMonitorData] = useState<AdminMonitorSnapshot | null>(
    liveMonitor
  );
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [nowTickMs, setNowTickMs] = useState(() => Date.now());
  const [guideCategory, setGuideCategory] = useState<GradeCategory>('grade34');
  const [guides, setGuides] = useState<AdminLevelGuide[]>([]);
  const [loadingGuides, setLoadingGuides] = useState(false);

  // Extra safety confirmation modal state for Release All Stations
  const [releaseModalOpen, setReleaseModalOpen] = useState(false);
  const [releaseTargetRoom, setReleaseTargetRoom] = useState<string>(roomCode);
  const [releaseConfirmText, setReleaseConfirmText] = useState('');
  const [releasingAll, setReleasingAll] = useState(false);
  const [releaseError, setReleaseError] = useState<string | null>(null);

  // Sync live WebSocket / cloud poll monitor snapshots + authoritative server clock offset
  useEffect(() => {
    if (liveMonitor) {
      setMonitorData(liveMonitor);
      if (typeof liveMonitor.serverNowMs === 'number') {
        setClockOffsetMs(liveMonitor.serverNowMs - Date.now());
      }
    }
  }, [liveMonitor]);

  // Smooth 1s tick for real-time countdowns in Admin Monitor table
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowTickMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Initial HTTP fetch when adminToken unlocks
  useEffect(() => {
    if (!adminToken) return;
    let cancelled = false;
    fetchAdminMonitor(roomCode, adminToken)
      .then((snap) => {
        if (!cancelled) {
          setMonitorData(snap);
          if (typeof snap.serverNowMs === 'number') {
            setClockOffsetMs(snap.serverNowMs - Date.now());
          }
        }
      })
      .catch(() => {
        if (!cancelled) onAdminLogout();
      });
    return () => {
      cancelled = true;
    };
  }, [roomCode, adminToken, onAdminLogout]);

  // Fetch complete Teacher Hints & Solutions for selected grade category
  useEffect(() => {
    if (!adminToken || subTab !== 'guides') return;
    let cancelled = false;
    setLoadingGuides(true);
    fetchAdminGuides(guideCategory, adminToken)
      .then((list) => {
        if (!cancelled) {
          setGuides(list);
          setLoadingGuides(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoadingGuides(false);
      });
    return () => {
      cancelled = true;
    };
  }, [adminToken, subTab, guideCategory]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinInput.trim()) return;
    setAuthenticating(true);
    setAuthError(null);
    try {
      const token = await loginAdmin(pinInput.trim());
      setPinInput('');
      onAdminLoginSuccess(token);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Invalid Teacher / Admin PIN'
      );
    } finally {
      setAuthenticating(false);
    }
  };

  // ============================================================
  // UNAUTHENTICATED GATE: TEACHER / ADMIN / HOST PIN LOGIN
  // ============================================================
  if (!adminToken) {
    return (
      <main className="admin-login-page">
        <div className="admin-login-card">
          <div className="admin-lock-badge">
            <ShieldCheck size={34} />
          </div>
          <h1>Teacher / Admin / Host Access</h1>
          <p>
            Unlock <strong>Live Gameplay Monitoring</strong>, real-time student
            code inspection, struggling-coder alerts, and{' '}
            <strong>Admin-Only Complete Hints &amp; Answer Keys</strong> for all
            60 missions.
          </p>

          <form onSubmit={handleLogin} className="admin-pin-form">
            <label htmlFor="admin-pin-input">
              <KeyRound size={14} /> Enter Teacher / Host PIN
            </label>
            <input
              id="admin-pin-input"
              type="password"
              placeholder="Enter PIN (see host server terminal)"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              autoFocus
            />
            {authError && <div className="error-banner">{authError}</div>}
            <button
              type="submit"
              className="btn-primary"
              disabled={authenticating || !pinInput.trim()}
            >
              <Lock size={16} />
              <span>
                {authenticating ? 'Verifying...' : 'Unlock Admin Command Center'}
              </span>
            </button>
          </form>

          <div className="admin-pin-note">
            Offline classroom default PIN: <code>2026</code> (teachers can set a
            custom PIN with <code>ADMIN_PIN=xxxx npm start</code>). Players only
            see partial key-block hints and cannot access complete solutions.
          </div>
        </div>
      </main>
    );
  }

  const isMultiRoom = Boolean(
    monitorData?.isMultiRoomAggregate || roomCode === ALL_ROOMS_CODE
  );
  const activeNonRehearsalRooms = rooms.filter((r) => !r.isRehearsal);
  const totalAcrossActiveRooms = activeNonRehearsalRooms.reduce(
    (acc, r) => acc + r.playerCount,
    0
  );
  const totalHelpAcrossActiveRooms = activeNonRehearsalRooms.reduce(
    (acc, r) => acc + (r.needingHelpCount || 0),
    0
  );

  const allPlayers = monitorData?.players ?? [];
  const filteredPlayers = allPlayers.filter((p) => {
    if (divisionFilter !== 'all' && p.entry.category !== divisionFilter) {
      return false;
    }
    if (needsHelpOnly && !p.needsHelp) return false;
    return true;
  });

  const inspected: AdminPlayerMonitorItem | null =
    allPlayers.find(
      (p) =>
        `${p.entry.roomCode}:${p.entry.playerId}` === inspectedPlayerId ||
        p.entry.playerId === inspectedPlayerId
    ) ??
    allPlayers.find((p) => p.needsHelp) ??
    filteredPlayers[0] ??
    null;

  const ensureConcreteRoomSelected = () => {
    if (roomCode === ALL_ROOMS_CODE) {
      const fallback =
        rooms.find((r) => r.isActiveDefault)?.roomCode ||
        rooms[0]?.roomCode ||
        'STEAM-101';
      onSwitchRoom(fallback);
    }
  };

  return (
    <main className="admin-monitor-page">
      {/* Admin Command Banner */}
      <div className="page-banner admin-banner no-print">
        <div className="page-banner-left">
          <h1>
            <MonitorCheck size={26} /> Admin Live Gameplay Monitor &amp; Answer
            Keys
          </h1>
          <p>
            {isMultiRoom ? (
              <>
                Monitoring{' '}
                <strong>
                  All {activeNonRehearsalRooms.length} Active Simultaneous Links
                </strong>{' '}
                · Real-Time Multi-Room Coaching Stream
              </>
            ) : (
              <>
                Link <strong>{roomCode}</strong> · Teacher Mode Active ·{' '}
                {monitorData?.storageMode === 'cloud-kv'
                  ? '☁️ Vercel KV Cloud DB Connected'
                  : monitorData?.storageMode === 'serverless-tmp'
                    ? '⚡ Serverless Memory (/tmp) — Add Upstash KV in Vercel for permanent storage'
                    : '💾 Local Disk Persistence'}
              </>
            )}
          </p>
        </div>
        <div className="page-banner-actions">
          {!isMultiRoom && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => void onSeedDemoBots()}
            >
              <Users size={15} /> Add Demo Classmates
            </button>
          )}
          {adminToken && !isMultiRoom && (
            <a
              href={getCsvExportUrl(roomCode, adminToken)}
              className="btn-secondary"
              download
            >
              <Download size={15} /> Export CSV
            </a>
          )}
          <button
            type="button"
            className="btn-secondary"
            onClick={() => window.print()}
          >
            <Printer size={15} /> Print Monitor / Key
          </button>
          <button type="button" className="btn-danger" onClick={onAdminLogout}>
            <Lock size={15} /> Lock Admin
          </button>
        </div>
      </div>

      {/* Prominent Vercel Multi-Instance Redis Setup Guide when Cloud KV is not yet attached */}
      {monitorData?.storageMode === 'serverless-tmp' && (
        <div className="vercel-kv-warning-banner no-print" role="status">
          <AlertTriangle size={20} className="vercel-kv-warn-icon" />
          <div>
            <strong>
              Action Required on Vercel for Multi-Device Start Signal &amp; Live
              Sync:
            </strong>
            <p>
              Your Vercel deployment is currently running without shared Cloud
              Redis (<code>serverless-tmp</code>), so separate serverless
              instances cannot share the <strong>Start Match</strong> signal
              across player devices. Fix in 30 seconds (Free):{' '}
              <strong>
                Vercel Dashboard → Storage → Create Database → Upstash for Redis
                (Free) → Connect to Project → Redeploy
              </strong>
              .
            </p>
          </div>
        </div>
      )}

      {/* Admin Room Switcher + Sub-Tabs */}
      <div className="admin-top-controls-row no-print">
        <div className="admin-subtabs">
          <button
            type="button"
            className={`filter-tab ${subTab === 'live' ? 'active' : ''}`}
            onClick={() => setSubTab('live')}
          >
            <Activity size={15} /> Live Gameplay Monitoring ({allPlayers.length})
          </button>
          <button
            type="button"
            className={`filter-tab ${subTab === 'tournament' ? 'active' : ''}`}
            onClick={() => {
              ensureConcreteRoomSelected();
              setSubTab('tournament');
            }}
          >
            <Link2 size={15} /> Invite Links, Safe Reset &amp; Backups
          </button>
          <button
            type="button"
            className={`filter-tab ${subTab === 'guides' ? 'active' : ''}`}
            onClick={() => setSubTab('guides')}
          >
            <BookOpenCheck size={15} /> Complete Teacher Hints &amp; Answer Key
            (60 Levels)
          </button>
        </div>

        {rooms.length > 0 && (
          <div className="admin-room-pills">
            {activeNonRehearsalRooms.length > 1 && (
              <button
                type="button"
                className={`mini-room-chip ${
                  roomCode === ALL_ROOMS_CODE ? 'active' : ''
                }`}
                onClick={() => {
                  if (subTab === 'tournament') setSubTab('live');
                  onSwitchRoom(ALL_ROOMS_CODE);
                }}
                title="Monitor all active simultaneous links together on one live screen!"
              >
                <Globe size={12} /> All Links ({totalAcrossActiveRooms})
                {totalHelpAcrossActiveRooms > 0 && (
                  <span className="pill-help-dot">
                    ⚠️{totalHelpAcrossActiveRooms}
                  </span>
                )}
              </button>
            )}
            {rooms.map((r) => (
              <button
                key={r.roomCode}
                type="button"
                className={`mini-room-chip ${
                  r.roomCode === roomCode ? 'active' : ''
                }`}
                onClick={() => onSwitchRoom(r.roomCode)}
                title={`Switch Admin Monitor to ${r.roomName}`}
              >
                {r.isActiveDefault && <Star size={11} fill="currentColor" />}{' '}
                {r.roomCode} ({r.playerCount})
                {r.needingHelpCount > 0 && (
                  <span className="pill-help-dot">⚠️{r.needingHelpCount}</span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {subTab === 'live' ? (
        <>
          {/* Shared Tablet / Multi-Heat Station Control Bar (Single Room) or Multi-Room Banner */}
          {monitorData && !isMultiRoom && (
            <section className="fleet-control-bar no-print">
              <div className="fleet-control-info">
                <span className="heat-badge">
                  HEAT #{monitorData.heatNumber || 1}
                </span>
                {Boolean(monitorData.timerDurationMinutes) && (
                  <span
                    className={`timer-status-chip ${
                      monitorData.timerPaused
                        ? 'paused'
                        : monitorData.hostMatchStarted
                          ? 'live'
                          : 'armed'
                    }`}
                  >
                    <Clock size={12} />{' '}
                    {monitorData.timerPaused
                      ? `${monitorData.timerDurationMinutes}m PAUSED`
                      : monitorData.hostMatchStarted
                        ? `${monitorData.timerDurationMinutes}m Timer LIVE`
                        : `${monitorData.timerDurationMinutes}m Armed`}
                  </span>
                )}
                <div>
                  <strong>
                    {monitorData.roomName} ({monitorData.roomCode}) · Station
                    &amp; Start Controls
                  </strong>
                  <p>
                    {monitorData.waitForHostStart &&
                    !monitorData.hostMatchStarted
                      ? `🚦 WAITING LOUNGE ACTIVE — ${allPlayers.length} coders holding until you click Start Match (late joiners after Start auto-begin)!`
                      : monitorData.stationLockEnabled
                        ? 'Stations are LOCKED into their match & division (students need PIN 2026 to exit).'
                        : 'Stations are UNLOCKED — students can freely switch players right now.'}
                  </p>
                </div>
              </div>

              <div className="fleet-control-actions">
                {monitorData.waitForHostStart &&
                  !monitorData.hostMatchStarted &&
                  adminToken && (
                    <button
                      type="button"
                      className="btn-primary btn-go-match"
                      onClick={async () => {
                        const res = await setHostStartGate(
                          roomCode,
                          { hostMatchStarted: true },
                          adminToken
                        );
                        setMonitorData(res.monitor);
                        onSyncState({
                          rooms: res.rooms,
                          monitor: res.monitor,
                          snapshot: res.snapshot,
                        });
                      }}
                    >
                      <Play size={15} />
                      <span>
                        Start Match Now ({allPlayers.length} Ready)
                      </span>
                    </button>
                  )}

                {Boolean(monitorData.timerDurationMinutes) &&
                  monitorData.hostMatchStarted &&
                  adminToken && (
                    <>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={async () => {
                          const res = await setAdminRoomTimerPaused(
                            roomCode,
                            !monitorData.timerPaused,
                            adminToken
                          );
                          setMonitorData(res.monitor);
                          onSyncState({
                            rooms: res.rooms,
                            monitor: res.monitor,
                            snapshot: res.snapshot,
                          });
                        }}
                      >
                        {monitorData.timerPaused ? (
                          <>
                            <Play size={14} /> Resume Timers
                          </>
                        ) : (
                          <>
                            <Pause size={14} /> Pause Timers
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        className="btn-secondary"
                        title="Add +5 minutes bonus time to all stations in this room"
                        onClick={async () => {
                          const res = await addAdminBonusTime(
                            roomCode,
                            { addSeconds: 300 },
                            adminToken
                          );
                          setMonitorData(res.monitor);
                          onSyncState({
                            rooms: res.rooms,
                            monitor: res.monitor,
                            snapshot: res.snapshot,
                          });
                        }}
                      >
                        <Plus size={14} /> +5m All
                      </button>
                    </>
                  )}
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={async () => {
                    if (!adminToken) return;
                    const res = await setAdminStationLock(
                      roomCode,
                      !monitorData.stationLockEnabled,
                      adminToken
                    );
                    setMonitorData(res.monitor);
                    onMonitorUpdated?.(res.monitor);
                  }}
                >
                  {monitorData.stationLockEnabled ? (
                    <>
                      <LockOpen size={15} /> Temporarily Unlock Switch Button
                    </>
                  ) : (
                    <>
                      <Lock size={15} /> Re-Lock All Stations
                    </>
                  )}
                </button>

                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    setReleaseTargetRoom(roomCode);
                    setReleaseConfirmText('');
                    setReleaseError(null);
                    setReleaseModalOpen(true);
                  }}
                >
                  <RefreshCw size={15} />
                  <span>
                    Release All Stations for Next Heat (Keep All Scores)
                  </span>
                </button>
              </div>
            </section>
          )}

          {/* Multi-Room Quick Match Start & Next-Heat Release Bar when viewing All Links */}
          {isMultiRoom && activeNonRehearsalRooms.length > 0 && (
            <section className="multiroom-quick-bar no-print">
              <div className="multiroom-quick-head">
                <Globe size={16} />
                <strong>
                  Simultaneous Link Controls — Start Match or Release Next Heat
                  Per Link:
                </strong>
              </div>
              <div className="multiroom-quick-list">
                {activeNonRehearsalRooms.map((r) => (
                  <div key={r.roomCode} className="multiroom-quick-item">
                    <span className="code-tag">{r.roomCode}</span>
                    <span className="heat-badge">
                      HEAT #{r.heatNumber || 1}
                    </span>
                    <span className="multiroom-quick-meta">
                      {r.playerCount} coders
                    </span>
                    {r.waitForHostStart && !r.hostMatchStarted && adminToken && (
                      <button
                        type="button"
                        className="mini-action-btn primary"
                        onClick={async () => {
                          const res = await setHostStartGate(
                            r.roomCode,
                            { hostMatchStarted: true },
                            adminToken
                          );
                          const multiMon = await fetchAdminMonitor(
                            ALL_ROOMS_CODE,
                            adminToken
                          );
                          setMonitorData(multiMon);
                          onSyncState({
                            rooms: res.rooms,
                            monitor: multiMon,
                          });
                        }}
                      >
                        <Play size={12} /> Start Match
                      </button>
                    )}
                    <button
                      type="button"
                      className="mini-action-btn release-btn"
                      onClick={() => {
                        setReleaseTargetRoom(r.roomCode);
                        setReleaseConfirmText('');
                        setReleaseError(null);
                        setReleaseModalOpen(true);
                      }}
                    >
                      <RefreshCw size={12} /> Release Heat
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Live Classroom KPI Strip */}
          {monitorData && (
            <section className="kpi-grid">
              <div className="kpi-card primary">
                <span className="kpi-label">Online Coders</span>
                <strong className="kpi-value">
                  {monitorData.summary.onlinePlayers}{' '}
                  <small>/ {monitorData.summary.totalPlayers}</small>
                </strong>
                <span className="kpi-sub">Connected Live Over LAN</span>
              </div>

              <div
                className={`kpi-card ${
                  monitorData.summary.needingHelpCount > 0 ? 'kpi-alert' : ''
                }`}
              >
                <span className="kpi-label">Needs Help Alerts</span>
                <strong className="kpi-value">
                  {monitorData.summary.needingHelpCount}
                </strong>
                <span className="kpi-sub">Struggling / Stuck Students</span>
              </div>

              <div className="kpi-card">
                <span className="kpi-label">Class Completion</span>
                <strong className="kpi-value">
                  {monitorData.summary.avgCompletionPercent}%
                </strong>
                <span className="kpi-sub">Average Progress (/20)</span>
              </div>

              <div className="kpi-card">
                <span className="kpi-label">Total Code Runs</span>
                <strong className="kpi-value">
                  {monitorData.summary.totalRunsSubmitted}
                </strong>
                <span className="kpi-sub">Robot Executions Logged</span>
              </div>

              <div className="kpi-card">
                <span className="kpi-label">G1–2 / G3–4</span>
                <strong className="kpi-value">
                  {monitorData.summary.byCategory.grade12.total} /{' '}
                  {monitorData.summary.byCategory.grade34.total}
                </strong>
                <span className="kpi-sub">Spark &amp; Robo Builders</span>
              </div>

              <div className="kpi-card">
                <span className="kpi-label">Grade 5–6</span>
                <strong className="kpi-value">
                  {monitorData.summary.byCategory.grade56.total}
                </strong>
                <span className="kpi-sub">Cyber Engineers</span>
              </div>
            </section>
          )}

          {/* Live Filter Bar */}
          <div className="filter-tabs no-print">
            <button
              type="button"
              className={`filter-tab ${divisionFilter === 'all' ? 'active' : ''}`}
              onClick={() => setDivisionFilter('all')}
            >
              All Divisions ({allPlayers.length})
            </button>
            {CATEGORY_LIST.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`filter-tab ${divisionFilter === cat.id ? 'active' : ''}`}
                onClick={() => setDivisionFilter(cat.id)}
              >
                <span
                  className="tab-dot"
                  style={{ background: cat.accentColor }}
                />
                {cat.gradeLabel}
              </button>
            ))}
            <button
              type="button"
              className={`filter-tab ${needsHelpOnly ? 'active alert-tab' : ''}`}
              onClick={() => setNeedsHelpOnly((v) => !v)}
            >
              <AlertTriangle size={14} /> Needs Help Only (
              {monitorData?.summary.needingHelpCount ?? 0})
            </button>
          </div>

          {/* Live Split: Monitor Table + Live Coaching Inspector & Feed */}
          <div className="admin-monitor-grid">
            <section className="standings-table-card">
              <div className="card-header-row">
                <h2>Real-Time Student Gameplay Telemetry</h2>
                <span className="live-indicator">
                  <Wifi size={13} /> Streaming Live
                </span>
              </div>

              {filteredPlayers.length === 0 ? (
                <div className="empty-table-box">
                  <p>
                    No players match the current filter. Have students join Room{' '}
                    <strong>{roomCode}</strong> or click &quot;Add Demo
                    Classmates&quot;.
                  </p>
                </div>
              ) : (
                <div className="table-scroll">
                  <table className="standings-table">
                    <thead>
                      <tr>
                        <th>Coder</th>
                        <th>Active Mission</th>
                        <th>Live Status</th>
                        <th>Match Timer</th>
                        <th>Live Blocks</th>
                        <th>Runs / Hints</th>
                        <th>20-Level Heatmap</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredPlayers.map((item) => {
                        const cat = CATEGORY_MAP[item.entry.category];
                        const statusMeta =
                          LIVE_STATUS_LABELS[item.telemetry.liveStatus] ??
                          LIVE_STATUS_LABELS.idle;
                        const rowKey = `${item.entry.roomCode}:${item.entry.playerId}`;
                        const isSelected =
                          inspected &&
                          `${inspected.entry.roomCode}:${inspected.entry.playerId}` ===
                            rowKey;
                        const roomTimerCfg = isMultiRoom
                          ? rooms.find((r) => r.roomCode === item.entry.roomCode)
                          : monitorData;
                        const pTimer = computePlayerTimerState(
                          roomTimerCfg,
                          item.entry,
                          nowTickMs + clockOffsetMs
                        );

                        return (
                          <tr
                            key={rowKey}
                            className={`${isSelected ? 'row-me' : ''} ${
                              item.needsHelp ? 'row-needs-help' : ''
                            }`}
                          >
                            <td>
                              <div className="coder-cell">
                                <span className="coder-avatar">
                                  {item.entry.avatar}
                                </span>
                                <div>
                                  <div className="coder-name">
                                    {item.entry.name}
                                    {isMultiRoom && (
                                      <span className="code-tag">
                                        {item.entry.roomCode}
                                      </span>
                                    )}
                                    {item.needsHelp && (
                                      <span className="help-alert-chip">
                                        <AlertTriangle size={11} /> HELP
                                      </span>
                                    )}
                                  </div>
                                  <div className="coder-sub">
                                    <span
                                      className={`dot-live ${
                                        item.entry.connected ? 'on' : 'off'
                                      }`}
                                    />
                                    <span>{cat.gradeLabel}</span> ·{' '}
                                    <strong>{item.entry.totalPoints} pts</strong>
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td>
                              <div className="mon-level-cell">
                                <strong>L{item.telemetry.currentLevel}</strong>:{' '}
                                {item.currentLevelTitle}
                                <div className="coder-sub">
                                  {CONCEPT_LABELS[item.currentLevelConcept]}
                                </div>
                              </div>
                            </td>
                            <td>
                              <span
                                className={`live-status-pill ${statusMeta.className}`}
                              >
                                {statusMeta.label}
                              </span>
                              {item.helpReason && (
                                <div className="help-reason-sub">
                                  {item.helpReason}
                                </div>
                              )}
                            </td>
                            <td>
                              {item.entry.releasedByTeacher ? (
                                <span className="timer-table-pill muted">
                                  Released
                                </span>
                              ) : item.entry.isBot || !pTimer.enabled ? (
                                <span className="timer-table-pill muted">
                                  Unlimited
                                </span>
                              ) : pTimer.isCompletedAll ? (
                                <span className="timer-table-pill done">
                                  🏆 20/20 Done
                                </span>
                              ) : pTimer.waitingForStart ? (
                                <span className="timer-table-pill armed">
                                  ⏳ {pTimer.durationMinutes}:00
                                </span>
                              ) : pTimer.isExpired ? (
                                <span className="timer-table-pill expired">
                                  ⏰ TIME UP
                                </span>
                              ) : pTimer.isPaused ? (
                                <span className="timer-table-pill paused">
                                  ⏸ {formatCountdownMs(pTimer.remainingMs ?? 0)}
                                </span>
                              ) : (
                                <span
                                  className={`timer-table-pill ${
                                    (pTimer.remainingMs ?? 0) <= 60_000
                                      ? 'urgent'
                                      : (pTimer.remainingMs ?? 0) <= 5 * 60_000
                                        ? 'warn'
                                        : 'live'
                                  }`}
                                >
                                  ⏱ {formatCountdownMs(pTimer.remainingMs ?? 0)}
                                </span>
                              )}
                            </td>
                            <td>
                              <strong>{item.telemetry.liveBlockCount}</strong> /{' '}
                              {item.currentLevelIdealBlocks}
                            </td>
                            <td>
                              {item.telemetry.currentLevelAttempts} runs ·{' '}
                              {item.telemetry.currentLevelHints} hints
                            </td>
                            <td>
                              <div className="mini-heatmap">
                                {item.levelStatuses.map((st, idx) => (
                                  <span
                                    key={idx}
                                    className={`hm-dot hm-${st} ${
                                      idx + 1 === item.telemetry.currentLevel
                                        ? 'hm-cur'
                                        : ''
                                    }`}
                                    title={`L${idx + 1}: ${st}`}
                                  />
                                ))}
                              </div>
                            </td>
                            <td>
                              <div className="matrix-actions">
                                <button
                                  type="button"
                                  className="mini-action-btn primary"
                                  onClick={() => setInspectedPlayerId(rowKey)}
                                >
                                  <Eye size={13} /> Inspect
                                </button>
                                <button
                                  type="button"
                                  className="mini-action-btn"
                                  onClick={() =>
                                    onInspectReport(
                                      item.entry.playerId,
                                      item.entry.roomCode
                                    )
                                  }
                                >
                                  <FileBarChart2 size={13} /> Report
                                </button>
                                {!item.entry.isBot &&
                                  !item.entry.releasedByTeacher &&
                                  pTimer.enabled &&
                                  !pTimer.isCompletedAll && (
                                    <button
                                      type="button"
                                      className="mini-action-btn"
                                      title="Grant +5 minutes extra time to this student (revives frozen screen if Time Up)"
                                      onClick={async () => {
                                        if (!adminToken) return;
                                        const res = await addAdminBonusTime(
                                          item.entry.roomCode,
                                          {
                                            addSeconds: 300,
                                            playerId: item.entry.playerId,
                                          },
                                          adminToken
                                        );
                                        const roomsRes =
                                          await fetchRooms(adminToken);
                                        if (isMultiRoom) {
                                          const multiMon =
                                            await fetchAdminMonitor(
                                              ALL_ROOMS_CODE,
                                              adminToken
                                            );
                                          setMonitorData(multiMon);
                                          onSyncState({
                                            rooms: roomsRes.rooms,
                                            monitor: multiMon,
                                          });
                                        } else {
                                          setMonitorData(res.monitor);
                                          onSyncState({
                                            rooms: roomsRes.rooms,
                                            monitor: res.monitor,
                                            snapshot: res.snapshot,
                                          });
                                        }
                                      }}
                                    >
                                      <Plus size={12} /> +5m
                                    </button>
                                  )}
                                {!item.entry.isBot &&
                                  (!item.entry.releasedByTeacher ? (
                                    <button
                                      type="button"
                                      className="mini-action-btn release-btn"
                                      title="Release this student's tablet/laptop back to the Lobby for the next player (keeps score)"
                                      onClick={async () => {
                                        if (!adminToken) return;
                                        const res =
                                          await releaseSinglePlayerStation({
                                            roomCode: item.entry.roomCode,
                                            playerId: item.entry.playerId,
                                            removeRecord: false,
                                            adminToken,
                                          });
                                        const roomsRes =
                                          await fetchRooms(adminToken);
                                        if (isMultiRoom) {
                                          const multiMon =
                                            await fetchAdminMonitor(
                                              ALL_ROOMS_CODE,
                                              adminToken
                                            );
                                          setMonitorData(multiMon);
                                          onSyncState({
                                            rooms: roomsRes.rooms,
                                            monitor: multiMon,
                                          });
                                        } else {
                                          setMonitorData(res.monitor);
                                          onSyncState({
                                            rooms: roomsRes.rooms,
                                            monitor: res.monitor,
                                            snapshot: res.snapshot,
                                          });
                                        }
                                      }}
                                    >
                                      <LogOut size={12} /> Release
                                    </button>
                                  ) : (
                                    <span
                                      className="concept-chip-mini"
                                      title="Station already released back to Lobby (score preserved)"
                                    >
                                      Released
                                    </span>
                                  ))}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Right Sidebar: Live Event Stream (includes Admin-only errors & hints) */}
            <aside className="activity-feed-card">
              <div className="card-header-row">
                <h2>
                  <Activity size={17} /> Live Teacher Telemetry Log
                </h2>
              </div>
              <div className="activity-list">
                {(monitorData?.liveEvents ?? []).length === 0 ? (
                  <p className="muted-note">
                    Waiting for live student coding activity...
                  </p>
                ) : (
                  (monitorData?.liveEvents ?? []).slice(0, 30).map((ev) => (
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
            </aside>
          </div>

          {/* LIVE STUDENT CODE vs ADMIN COMPLETE SOLUTION INSPECTOR */}
          {inspected && (
            <section className="inspector-panel">
              <div className="inspector-header">
                <div>
                  <span className="concept-tag">LIVE COACHING INSPECTOR</span>
                  <h2>
                    {inspected.entry.avatar} {inspected.entry.name} — Level{' '}
                    {inspected.telemetry.currentLevel}:{' '}
                    {inspected.currentLevelTitle} (
                    {CATEGORY_MAP[inspected.entry.category].gradeLabel})
                  </h2>
                </div>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => onInspectReport(inspected.entry.playerId)}
                >
                  <FileBarChart2 size={15} /> Open Full Standing Report
                </button>
              </div>

              <div className="inspector-split">
                <div className="inspector-box">
                  <h3>
                    <Code2 size={15} /> Student&apos;s Live Workspace Code (
                    {inspected.telemetry.liveBlockCount} /{' '}
                    {inspected.currentLevelIdealBlocks} blocks)
                  </h3>
                  {inspected.telemetry.lastErrorMessage && (
                    <div className="inspector-error-note">
                      <AlertTriangle size={14} /> Last Error:{' '}
                      {inspected.telemetry.lastErrorMessage}
                    </div>
                  )}
                  <pre className="inspector-code-pre">
                    <code>
                      {inspected.telemetry.liveCode ||
                        '// Student has not snapped blocks yet'}
                    </code>
                  </pre>
                </div>

                <div className="inspector-box teacher-solution-box">
                  <h3>
                    <ShieldCheck size={15} /> Admin-Only Complete Hint &amp;
                    Optimal Solution
                  </h3>
                  <div className="teacher-hint-text">
                    <strong>Complete Step-by-Step Hint:</strong>{' '}
                    {inspected.currentLevelGuide.completeHint}
                  </div>
                  <div className="teacher-recipe">
                    <strong>Optimal Block Recipe (Par {inspected.currentLevelGuide.idealUserBlocks}):</strong>
                    <code>{inspected.currentLevelGuide.optimalBlockRecipe}</code>
                  </div>
                </div>
              </div>
            </section>
          )}
        </>
      ) : subTab === 'tournament' && adminToken ? (
        <AdminTournamentTab
          roomCode={roomCode}
          adminToken={adminToken}
          monitorData={monitorData}
          rooms={rooms}
          lanUrls={lanUrls}
          onSwitchRoom={onSwitchRoom}
          onSyncState={(payload) => {
            if (payload.monitor) {
              setMonitorData(payload.monitor);
              onMonitorUpdated?.(payload.monitor);
            }
            onSyncState(payload);
          }}
        />
      ) : (
        /* TAB B: COMPLETE TEACHER ANSWER KEY & HINT LIBRARY (ALL 60 LEVELS) */
        <section className="standings-table-card">
          <div className="card-header-row">
            <h2>
              <BookOpenCheck size={19} /> Complete Teacher Hints &amp; Answer
              Key (Admin / Host Only)
            </h2>
            <div className="filter-tabs no-print">
              {CATEGORY_LIST.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={`filter-tab ${guideCategory === cat.id ? 'active' : ''}`}
                  onClick={() => setGuideCategory(cat.id)}
                >
                  <span
                    className="tab-dot"
                    style={{ background: cat.accentColor }}
                  />
                  {cat.gradeLabel}: {cat.name}
                </button>
              ))}
            </div>
          </div>

          {loadingGuides ? (
            <div className="empty-table-box">Loading 20 teacher solutions...</div>
          ) : (
            <div className="table-scroll">
              <table className="matrix-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Mission</th>
                    <th>Par</th>
                    <th>Player Hint (Key Blocks Only)</th>
                    <th>Admin Complete Step-by-Step Hint</th>
                    <th>Optimal Block Recipe</th>
                  </tr>
                </thead>
                <tbody>
                  {guides.map((g) => {
                    const lvl = getLevelsForCategory(guideCategory).find(
                      (l) => l.levelNumber === g.levelNumber
                    );
                    return (
                      <tr key={g.levelId}>
                        <td>
                          <strong>L{g.levelNumber}</strong>
                        </td>
                        <td>{g.title}</td>
                        <td>
                          <strong>{g.idealUserBlocks}</strong>
                        </td>
                        <td>
                          <div className="hint-chip-row">
                            {(lvl?.playerHintBlocks ?? []).map((b) => (
                              <span
                                key={b}
                                className={`block-hint-chip ${BLOCK_CHIP_META[b].colorClass}`}
                              >
                                {BLOCK_CHIP_META[b].label}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td>{g.completeHint}</td>
                        <td>
                          <code className="recipe-inline">
                            {g.optimalBlockRecipe}
                          </code>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Extra-Security Type "confirm" Modal for Release All Stations */}
      {releaseModalOpen && monitorData && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card release-confirm-modal">
            <div className="modal-header-row">
              <div className="host-modal-title">
                <AlertTriangle size={20} className="warn-icon-magenta" />
                <h2>
                  Confirm Release All Stations ({releaseTargetRoom} → Heat #
                  {(
                    rooms.find((r) => r.roomCode === releaseTargetRoom)
                      ?.heatNumber ||
                    monitorData.heatNumber ||
                    1
                  ) + 1}
                  )
                </h2>
              </div>
              <button
                type="button"
                className="icon-close-btn"
                onClick={() => setReleaseModalOpen(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="release-warning-box">
              <p>
                This will immediately return{' '}
                <strong>
                  all connected student tablets &amp; laptops in Room{' '}
                  {releaseTargetRoom}
                </strong>{' '}
                back to the Join Lobby for{' '}
                <strong>
                  Heat #
                  {(
                    rooms.find((r) => r.roomCode === releaseTargetRoom)
                      ?.heatNumber ||
                    monitorData.heatNumber ||
                    1
                  ) + 1}
                </strong>
                .
              </p>
              <p className="release-safe-note">
                ✓ All previous players&apos; scores, rankings, and standing
                reports are <strong>100% preserved</strong> on the leaderboard.
              </p>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (
                  !adminToken ||
                  releaseConfirmText.trim().toLowerCase() !== 'confirm'
                ) {
                  return;
                }
                setReleasingAll(true);
                setReleaseError(null);
                try {
                  const res = await releaseAllStationsNextHeat(
                    releaseTargetRoom,
                    releaseConfirmText.trim(),
                    adminToken
                  );
                  const roomsRes = await fetchRooms(adminToken);
                  if (isMultiRoom) {
                    const multiMon = await fetchAdminMonitor(
                      ALL_ROOMS_CODE,
                      adminToken
                    );
                    setMonitorData(multiMon);
                    onSyncState({
                      rooms: roomsRes.rooms,
                      monitor: multiMon,
                    });
                  } else {
                    setMonitorData(res.monitor);
                    onSyncState({
                      rooms: roomsRes.rooms,
                      monitor: res.monitor,
                      snapshot: res.snapshot,
                    });
                  }
                  setReleaseModalOpen(false);
                  setReleaseConfirmText('');
                } catch (err) {
                  setReleaseError(
                    err instanceof Error
                      ? err.message
                      : 'Confirmation failed'
                  );
                } finally {
                  setReleasingAll(false);
                }
              }}
              className="admin-pin-form"
            >
              <label htmlFor="release-confirm-input">
                To prevent accidental release during a live match, type{' '}
                <code className="confirm-word-badge">confirm</code> below:
              </label>
              <input
                id="release-confirm-input"
                type="text"
                placeholder='Type "confirm" to unlock release button'
                value={releaseConfirmText}
                onChange={(e) => setReleaseConfirmText(e.target.value)}
                autoComplete="off"
                autoFocus
              />

              {releaseError && (
                <div className="error-banner">{releaseError}</div>
              )}

              <div className="modal-actions" style={{ marginTop: '8px' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setReleaseModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={
                    releasingAll ||
                    releaseConfirmText.trim().toLowerCase() !== 'confirm'
                  }
                >
                  <RefreshCw size={15} />
                  <span>
                    {releasingAll
                      ? 'Releasing Stations...'
                      : `Release ${releaseTargetRoom} → Heat #${
                          (rooms.find((r) => r.roomCode === releaseTargetRoom)
                            ?.heatNumber ||
                            monitorData.heatNumber ||
                            1) + 1
                        }`}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
};
