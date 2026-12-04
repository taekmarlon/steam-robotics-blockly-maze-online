import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Clock,
  Download,
  FlaskConical,
  FolderArchive,
  Layers,
  Pause,
  Play,
  Plus,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  addAdminBonusTime,
  configureRoomMatchTimer,
  createDivisionRoomsPack,
  createManualRoomBackup,
  createRoom,
  deleteAdminRoom,
  fetchAdminBackups,
  fetchRooms,
  getBackupCsvExportUrl,
  openRehearsalRoom,
  releaseAllStationsNextHeat,
  restoreAdminBackup,
  safeResetTournamentRoom,
  setActiveDefaultRoom,
  setAdminRoomTimerPaused,
  setHostStartGate,
} from '../network/multiplayerClient';
import { CATEGORY_LIST, CATEGORY_MAP } from '../shared/levels';
import { TIMER_PRESET_MINUTES } from '../shared/matchTimer';
import {
  AdminMonitorSnapshot,
  GradeCategory,
  MatchTimerMode,
  RoomBackupMeta,
  RoomSnapshot,
  RoomSummaryItem,
} from '../shared/types';
import { HostJoinLinksCard } from './HostJoinLinksCard';

interface AdminTournamentTabProps {
  roomCode: string;
  adminToken: string;
  monitorData: AdminMonitorSnapshot | null;
  rooms: RoomSummaryItem[];
  lanUrls: string[];
  onSwitchRoom: (roomCode: string) => void;
  onSyncState: (payload: {
    roomCode?: string;
    rooms?: RoomSummaryItem[];
    monitor?: AdminMonitorSnapshot;
    snapshot?: RoomSnapshot;
  }) => void;
}

export const AdminTournamentTab: React.FC<AdminTournamentTabProps> = ({
  roomCode,
  adminToken,
  monitorData,
  rooms,
  lanUrls,
  onSwitchRoom,
  onSyncState,
}) => {
  const [backups, setBackups] = useState<RoomBackupMeta[]>([]);
  const [busy, setBusy] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create new Google Meet-style room state
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomCode, setNewRoomCode] = useState('');
  const [newLockedCategory, setNewLockedCategory] = useState<
    'all' | GradeCategory
  >('all');
  const [newSetDefault, setNewSetDefault] = useState(false);
  const [newWaitHostStart, setNewWaitHostStart] = useState(false);
  const [newTimerMinutes, setNewTimerMinutes] = useState<number>(0);
  const [customTimerInput, setCustomTimerInput] = useState<string>('30');

  // Extra-Security "Release All Stations for Next Heat" Modal state
  const [releaseModalRoom, setReleaseModalRoom] = useState<string | null>(null);
  const [releaseConfirmText, setReleaseConfirmText] = useState('');
  const [releaseError, setReleaseError] = useState<string | null>(null);

  // High-Security Safe Reset Modal state
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetScope, setResetScope] = useState<'all' | GradeCategory>('all');
  const [resetPin, setResetPin] = useState('');
  const [resetConfirmPhrase, setResetConfirmPhrase] = useState('');
  const [resetEventTitle, setResetEventTitle] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);

  useEffect(() => {
    fetchAdminBackups(adminToken)
      .then(setBackups)
      .catch(() => {});
  }, [adminToken, roomCode]);

  const expectedResetPhrase = `RESET ${roomCode}`;

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    setBannerMsg(null);
    try {
      const res = await createRoom({
        roomCode: newRoomCode.trim().toUpperCase(),
        roomName: newRoomName.trim(),
        setActiveDefault: newSetDefault,
        waitForHostStart: newWaitHostStart,
        lockedCategory:
          newLockedCategory === 'all' ? null : newLockedCategory,
        timerDurationMinutes: newTimerMinutes > 0 ? newTimerMinutes : null,
        timerMode: 'per_player',
        adminToken,
      });
      setNewRoomName('');
      setNewRoomCode('');
      onSyncState({
        roomCode: res.roomCode,
        rooms: res.rooms,
        monitor: res.monitor,
        snapshot: res.snapshot,
      });
      setBannerMsg(
        `Created Tournament Session "${res.roomName}" (${res.roomCode}) — Copy your invite link above!`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create room');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateThreeDivisionPack = async () => {
    setBusy(true);
    setErrorMsg(null);
    setBannerMsg(null);
    try {
      const res = await createDivisionRoomsPack({
        eventPrefix: newRoomName.trim() || 'Saturday STEAM Cup',
        codePrefix: newRoomCode.trim() || 'CUP',
        waitForHostStart: newWaitHostStart,
        timerDurationMinutes: newTimerMinutes > 0 ? newTimerMinutes : null,
        timerMode: 'per_player',
        adminToken,
      });
      setNewRoomName('');
      setNewRoomCode('');
      onSyncState({
        roomCode: res.roomCode,
        rooms: res.rooms,
        monitor: res.monitor,
        snapshot: res.snapshot,
      });
      setBannerMsg(
        `Created 3 Simultaneous Grade Links (${res.createdCodes.join(', ')}) — Each has its own leaderboard, QR & Safe Reset!`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Failed to create 3 simultaneous division links'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleOpenRehearsal = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await openRehearsalRoom(adminToken);
      onSyncState({
        roomCode: res.roomCode,
        rooms: res.rooms,
        monitor: res.monitor,
        snapshot: res.snapshot,
      });
      setBannerMsg(
        'Switched to isolated TEST-RUN Rehearsal Room! Safe to test Demo Bots, Heats & Leaderboards without touching Saturday rooms.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not open TEST-RUN'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveManualBackup = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await createManualRoomBackup(roomCode, adminToken);
      setBackups(res.backups);
      setBannerMsg(
        `Saved Backup Snapshot (${res.backup.fileNameJson} + .csv) for ${roomCode}!`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Backup failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async (b: RoomBackupMeta) => {
    if (
      !window.confirm(
        `Restore room ${b.roomCode} from backup "${b.backupId}" (${b.playerCount} coders, Heat #${b.heatNumber})? Any current records in ${b.roomCode} will be auto-backed up first.`
      )
    ) {
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await restoreAdminBackup(b.backupId, adminToken);
      setBackups(res.backups);
      onSyncState({
        roomCode: res.roomCode,
        rooms: res.rooms,
        monitor: res.monitor,
        snapshot: res.snapshot,
      });
      setBannerMsg(
        `Restored ${res.roomCode} (${b.playerCount} coders) from backup!`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Restore failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRoom = async (targetCode: string) => {
    if (
      !window.confirm(
        `Archive & remove room "${targetCode}"? A full .json + .csv backup will be saved automatically in data/backups/ before removing it.`
      )
    ) {
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await deleteAdminRoom(targetCode, adminToken);
      setBackups(res.backups);
      onSyncState({
        roomCode:
          roomCode === targetCode ? res.activeDefaultRoomCode : roomCode,
        rooms: res.rooms,
      });
      setBannerMsg(
        `Archived (${res.backup.fileNameCsv}) and removed room "${targetCode}".`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not remove room');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="tournament-admin-stack no-print">
      {bannerMsg && (
        <div className="tournament-success-banner">
          <CheckCircle2 size={16} />
          <span>{bannerMsg}</span>
        </div>
      )}
      {errorMsg && <div className="error-banner">{errorMsg}</div>}

      {/* 1. Google Meet-Style Invite Links & Student QR */}
      <HostJoinLinksCard
        roomCode={roomCode}
        roomName={monitorData?.roomName}
        lockedCategory={monitorData?.lockedCategory ?? null}
        waitForHostStart={Boolean(monitorData?.waitForHostStart)}
        lanUrls={monitorData?.lanUrls ?? lanUrls}
      />

      {/* 2. Start Mode Gate + Rehearsal Room + Safe Tournament Reset Bar */}
      <div className="tournament-two-col">
        <section className="report-box">
          <h2>
            <Play size={17} /> Match Timer, Start Gate, Next Heat &amp; Safe
            Reset ({roomCode})
          </h2>
          <p className="muted-note" style={{ marginBottom: '12px' }}>
            Select an optional <strong>Match Timer</strong> and start anytime—even
            with <strong>0 waiting players</strong>! In Per-Player mode, the
            server automatically stamps each coder&apos;s start time the moment
            they join and freezes their screen when time finishes.
          </p>

          {/* Match Timer Selector Card */}
          <div className="timer-config-box">
            <div className="timer-config-head">
              <div className="timer-config-title">
                <Clock size={16} />
                <strong>Match Countdown Timer ({roomCode})</strong>
              </div>
              <span
                className={`timer-status-chip ${
                  monitorData?.timerDurationMinutes
                    ? monitorData.timerPaused
                      ? 'paused'
                      : monitorData.hostMatchStarted
                        ? 'live'
                        : 'armed'
                    : 'off'
                }`}
              >
                {monitorData?.timerDurationMinutes
                  ? monitorData.timerPaused
                    ? `⏸ ${monitorData.timerDurationMinutes}m PAUSED`
                    : monitorData.hostMatchStarted
                      ? `🟢 ${monitorData.timerDurationMinutes}m LIVE (${
                          monitorData.timerMode === 'shared_cutoff'
                            ? 'Shared Cutoff'
                            : 'Per-Player Start'
                        })`
                      : `⏳ ${monitorData.timerDurationMinutes}m ARMED (Waiting for Host Start)`
                  : '∞ No Timer (Unlimited)'}
              </span>
            </div>

            <div className="timer-preset-row">
              {TIMER_PRESET_MINUTES.map((mins) => {
                const currentMins = monitorData?.timerDurationMinutes ?? 0;
                const active =
                  mins === 0 ? !currentMins : currentMins === mins;
                return (
                  <button
                    key={mins}
                    type="button"
                    disabled={busy}
                    className={`timer-preset-pill ${active ? 'active' : ''}`}
                    onClick={async () => {
                      setBusy(true);
                      setErrorMsg(null);
                      try {
                        if (mins > 0) setCustomTimerInput(String(mins));
                        const res = await configureRoomMatchTimer(
                          roomCode,
                          {
                            timerDurationMinutes: mins === 0 ? null : mins,
                            timerMode: monitorData?.timerMode ?? 'per_player',
                          },
                          adminToken
                        );
                        onSyncState({
                          rooms: res.rooms,
                          monitor: res.monitor,
                          snapshot: res.snapshot,
                        });
                        setBannerMsg(
                          mins === 0
                            ? `Timer turned OFF for ${roomCode} (Unlimited coding time).`
                            : `Set ${mins}-minute timer for ${roomCode}!`
                        );
                      } catch (err) {
                        setErrorMsg(
                          err instanceof Error
                            ? err.message
                            : 'Failed to set timer'
                        );
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    {mins === 0 ? 'No Timer' : `${mins} min`}
                  </button>
                );
              })}

              <div className="timer-custom-inline">
                <input
                  type="number"
                  min={1}
                  max={240}
                  aria-label="Custom timer minutes"
                  value={customTimerInput}
                  onChange={(e) => setCustomTimerInput(e.target.value)}
                />
                <button
                  type="button"
                  className="mini-action-btn"
                  disabled={busy}
                  onClick={async () => {
                    const parsed = Math.max(
                      1,
                      Math.min(240, Math.round(Number(customTimerInput) || 30))
                    );
                    setCustomTimerInput(String(parsed));
                    setBusy(true);
                    setErrorMsg(null);
                    try {
                      const res = await configureRoomMatchTimer(
                        roomCode,
                        {
                          timerDurationMinutes: parsed,
                          timerMode: monitorData?.timerMode ?? 'per_player',
                        },
                        adminToken
                      );
                      onSyncState({
                        rooms: res.rooms,
                        monitor: res.monitor,
                        snapshot: res.snapshot,
                      });
                      setBannerMsg(
                        `Set custom ${parsed}-minute timer for ${roomCode}!`
                      );
                    } catch (err) {
                      setErrorMsg(
                        err instanceof Error
                          ? err.message
                          : 'Failed to set custom timer'
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Set Custom Min
                </button>
              </div>
            </div>

            {Boolean(monitorData?.timerDurationMinutes) && (
              <>
                <div className="timer-mode-row">
                  {(
                    [
                      {
                        id: 'per_player' as MatchTimerMode,
                        label: '⚡ Per-Player Start (Recommended)',
                        desc: 'Each student gets full time from the exact moment they join—even after Start Match!',
                      },
                      {
                        id: 'shared_cutoff' as MatchTimerMode,
                        label: '🏁 Shared Room Cutoff',
                        desc: 'Everyone in the room shares one synchronized finish clock.',
                      },
                    ] as const
                  ).map((opt) => {
                    const currentMode = monitorData?.timerMode ?? 'per_player';
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={busy}
                        className={`timer-mode-card ${
                          currentMode === opt.id ? 'active' : ''
                        }`}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            const res = await configureRoomMatchTimer(
                              roomCode,
                              { timerMode: opt.id },
                              adminToken
                            );
                            onSyncState({
                              rooms: res.rooms,
                              monitor: res.monitor,
                              snapshot: res.snapshot,
                            });
                          } finally {
                            setBusy(false);
                          }
                        }}
                      >
                        <strong>{opt.label}</strong>
                        <span>{opt.desc}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="timer-live-controls">
                  {!monitorData?.hostMatchStarted ? (
                    <button
                      type="button"
                      className="btn-primary btn-go-match"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          const res = await configureRoomMatchTimer(
                            roomCode,
                            { startMatchNow: true },
                            adminToken
                          );
                          onSyncState({
                            rooms: res.rooms,
                            monitor: res.monitor,
                            snapshot: res.snapshot,
                          });
                          setBannerMsg(
                            `Timed Match Started (${monitorData?.timerDurationMinutes} min)! Open for joining—server will auto-stamp each player's start time.`
                          );
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      <Play size={15} />
                      <span>
                        Start Timed Match Now (
                        {monitorData?.summary.totalPlayers ?? 0} Ready — New
                        Joiners Auto-Start!)
                      </span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            const nextPaused = !monitorData.timerPaused;
                            const res = await setAdminRoomTimerPaused(
                              roomCode,
                              nextPaused,
                              adminToken
                            );
                            onSyncState({
                              rooms: res.rooms,
                              monitor: res.monitor,
                              snapshot: res.snapshot,
                            });
                            setBannerMsg(
                              nextPaused
                                ? `Paused all timers in ${roomCode}.`
                                : `Resumed all timers in ${roomCode}!`
                            );
                          } finally {
                            setBusy(false);
                          }
                        }}
                      >
                        {monitorData.timerPaused ? (
                          <>
                            <Play size={14} /> Resume Room Timers
                          </>
                        ) : (
                          <>
                            <Pause size={14} /> Pause Room Timers
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            const res = await addAdminBonusTime(
                              roomCode,
                              { addSeconds: 300 },
                              adminToken
                            );
                            onSyncState({
                              rooms: res.rooms,
                              monitor: res.monitor,
                              snapshot: res.snapshot,
                            });
                            setBannerMsg(
                              `Added +5 minutes bonus time to all stations in ${roomCode}!`
                            );
                          } finally {
                            setBusy(false);
                          }
                        }}
                      >
                        <Plus size={14} /> +5 Min Bonus (Whole Room)
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>

          <div className="gate-toggle-box" style={{ marginTop: '12px' }}>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={Boolean(monitorData?.waitForHostStart)}
                disabled={busy}
                onChange={async (e) => {
                  setBusy(true);
                  try {
                    const res = await setHostStartGate(
                      roomCode,
                      { waitForHostStart: e.target.checked },
                      adminToken
                    );
                    onSyncState({
                      rooms: res.rooms,
                      monitor: res.monitor,
                      snapshot: res.snapshot,
                    });
                  } finally {
                    setBusy(false);
                  }
                }}
              />
              <span>
                <strong>Hold Early Arrivals in Waiting Lounge Before Start</strong>{' '}
                — Leave unchecked (or click Start Match anytime, even with 0
                players) so students launch immediately on join
              </span>
            </label>

            {monitorData?.waitForHostStart && (
              <div className="gate-action-row">
                {!monitorData.hostMatchStarted ? (
                  <button
                    type="button"
                    className="btn-primary btn-go-match"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        const res = await setHostStartGate(
                          roomCode,
                          { hostMatchStarted: true },
                          adminToken
                        );
                        onSyncState({
                          rooms: res.rooms,
                          monitor: res.monitor,
                          snapshot: res.snapshot,
                        });
                        setBannerMsg(
                          `Match Started! Open for joining — any student joining ${roomCode} launches immediately!`
                        );
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    <Play size={15} />
                    <span>
                      Start Match Now ({monitorData.summary.totalPlayers} Ready
                      — Open for Late Joiners)
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        const res = await setHostStartGate(
                          roomCode,
                          { hostMatchStarted: false },
                          adminToken
                        );
                        onSyncState({
                          rooms: res.rooms,
                          monitor: res.monitor,
                          snapshot: res.snapshot,
                        });
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Re-Hold Stations in Waiting Lounge
                  </button>
                )}
              </div>
            )}
          </div>

          <hr className="soft-divider" />

          <div className="next-heat-inline-callout">
            <div>
              <div className="next-heat-title-row">
                <span className="heat-badge">
                  HEAT #{monitorData?.heatNumber || 1}
                </span>
                <strong>
                  Release Stations for Next Heat ({roomCode})
                </strong>
              </div>
              <p>
                Returns all student tablets &amp; laptops in{' '}
                <strong>{roomCode}</strong> back to the Join Lobby for{' '}
                <strong>Heat #{(monitorData?.heatNumber || 1) + 1}</strong>{' '}
                while keeping 100% of previous scores on the leaderboard!
              </p>
            </div>
            <button
              type="button"
              className="btn-primary"
              disabled={busy}
              onClick={() => {
                setReleaseConfirmText('');
                setReleaseError(null);
                setReleaseModalRoom(roomCode);
              }}
            >
              <RefreshCw size={15} />
              <span>Release All Stations for Next Heat...</span>
            </button>
          </div>

          <hr className="soft-divider" />

          <div className="safe-reset-callout">
            <div>
              <strong>Reset Leaderboard for a New Tournament ({roomCode})</strong>
              <p>
                Saves a full <code>.json</code> + <code>.csv</code> backup in{' '}
                <code>data/backups/</code> before resetting either{' '}
                <strong>{roomCode}</strong> as a whole or a single division—never
                affecting your other simultaneous links!
              </p>
            </div>
            <button
              type="button"
              className="btn-danger"
              onClick={() => {
                setResetScope('all');
                setResetPin('');
                setResetConfirmPhrase('');
                setResetEventTitle(monitorData?.roomName || '');
                setResetError(null);
                setResetModalOpen(true);
              }}
            >
              <ShieldAlert size={15} />
              <span>Archive &amp; Reset {roomCode}...</span>
            </button>
          </div>
        </section>

        {/* Create New Google Meet-Style Session + 1-Click 3-Link Pack + Rehearsal Room */}
        <section className="report-box">
          <h2>
            <PlusCircle size={17} /> Create Simultaneous Session Links
          </h2>
          <form className="create-session-form" onSubmit={handleCreateSession}>
            <div className="field-group">
              <label htmlFor="new-tourney-title">
                Tournament / Session Title
              </label>
              <input
                id="new-tourney-title"
                type="text"
                placeholder="e.g., Saturday STEAM Cup"
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
                maxLength={60}
              />
            </div>

            <div className="join-fields-grid">
              <div className="field-group">
                <label htmlFor="new-tourney-code">
                  Link Code / Prefix (Optional)
                </label>
                <input
                  id="new-tourney-code"
                  type="text"
                  placeholder="e.g., SAT-G12 or CUP"
                  value={newRoomCode}
                  onChange={(e) => setNewRoomCode(e.target.value.toUpperCase())}
                  maxLength={16}
                />
              </div>

              <div className="field-group">
                <label htmlFor="new-tourney-div-lock">
                  Grade Division Lock
                </label>
                <select
                  id="new-tourney-div-lock"
                  value={newLockedCategory}
                  onChange={(e) =>
                    setNewLockedCategory(
                      e.target.value as 'all' | GradeCategory
                    )
                  }
                >
                  <option value="all">All Grades Allowed</option>
                  {CATEGORY_LIST.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.gradeLabel} Only ({cat.name})
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="new-tourney-timer">
                  Match Timer (Optional)
                </label>
                <select
                  id="new-tourney-timer"
                  value={newTimerMinutes}
                  onChange={(e) => setNewTimerMinutes(Number(e.target.value))}
                >
                  <option value={0}>No Timer (Unlimited)</option>
                  <option value={10}>10 Minutes (Per-Player)</option>
                  <option value={15}>15 Minutes (Per-Player)</option>
                  <option value={20}>20 Minutes (Per-Player)</option>
                  <option value={30}>30 Minutes (Per-Player)</option>
                  <option value={45}>45 Minutes (Per-Player)</option>
                  <option value={60}>60 Minutes (Per-Player)</option>
                </select>
              </div>
            </div>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={newSetDefault}
                onChange={(e) => setNewSetDefault(e.target.checked)}
              />
              <span>
                Set as <strong>Active Default Room</strong> (for bare-IP
                visitors)
              </span>
            </label>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={newWaitHostStart}
                onChange={(e) => setNewWaitHostStart(e.target.checked)}
              />
              <span>Enable Fair-Start Waiting Lounge on new session(s)</span>
            </label>

            <div className="create-session-actions">
              <button
                type="submit"
                className="btn-primary"
                disabled={busy || !newRoomName.trim()}
              >
                <PlusCircle size={15} /> Create Single Link
              </button>

              <button
                type="button"
                className="btn-secondary"
                disabled={busy}
                onClick={() => void handleCreateThreeDivisionPack()}
                title="Instantly creates 3 separate simultaneous links (Grade 1-2, Grade 3-4, Grade 5-6), each with its own leaderboard!"
              >
                <Layers size={15} /> Quick-Create 3 Grade Links (1-2, 3-4, 5-6)
              </button>

              <button
                type="button"
                className="btn-secondary"
                disabled={busy}
                onClick={() => void handleOpenRehearsal()}
              >
                <FlaskConical size={15} /> Open TEST-RUN Rehearsal
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* 3. All Managed Simultaneous Rooms Overview */}
      <section className="report-box">
        <div className="card-header-row">
          <h2>
            Simultaneous Hosted Links &amp; Rehearsal Rooms ({rooms.length})
          </h2>
          <span className="muted-note">
            All links below run simultaneously! Each has its own leaderboard &amp;
            independent Safe Reset.
          </span>
        </div>

        <div className="managed-rooms-grid">
          {rooms.map((r) => {
            const isCurrent = r.roomCode === roomCode;
            return (
              <div
                key={r.roomCode}
                className={`managed-room-card ${isCurrent ? 'current' : ''}`}
              >
                <div className="managed-room-top">
                  <strong>{r.roomName}</strong>
                  <div className="managed-room-badges">
                    <span className="code-tag">{r.roomCode}</span>
                    {r.lockedCategory && (
                      <span
                        className="cat-pill-small"
                        style={{
                          background: CATEGORY_MAP[r.lockedCategory].accentColor,
                        }}
                      >
                        {CATEGORY_MAP[r.lockedCategory].gradeLabel} Only
                      </span>
                    )}
                    {r.isActiveDefault && (
                      <span className="default-room-tag">
                        <Star size={11} fill="currentColor" /> Active Default
                      </span>
                    )}
                    {r.isRehearsal && (
                      <span className="rehearsal-room-tag">Rehearsal</span>
                    )}
                  </div>
                </div>

                <div className="managed-room-sub">
                  Heat #{r.heatNumber || 1} · {r.playerCount} coders (
                  {r.onlineCount} online)
                  {r.needingHelpCount > 0
                    ? ` · ⚠️ ${r.needingHelpCount} needs help`
                    : ''}{' '}
                  ·{' '}
                  {r.waitForHostStart
                    ? r.hostMatchStarted
                      ? 'Lounge Started'
                      : '🚦 Waiting for Host Start'
                    : 'Immediate Start'}
                  {r.timerDurationMinutes
                    ? ` · ⏱ ${r.timerDurationMinutes}m Timer${
                        r.timerPaused ? ' (Paused)' : ''
                      }`
                    : ''}
                </div>

                <div className="managed-room-actions">
                  {!isCurrent ? (
                    <button
                      type="button"
                      className="mini-action-btn primary"
                      onClick={() => onSwitchRoom(r.roomCode)}
                    >
                      Select &amp; Get Link / Reset
                    </button>
                  ) : (
                    <span className="selected-pill">✓ Currently Selected</span>
                  )}

                  {r.waitForHostStart && !r.hostMatchStarted && (
                    <button
                      type="button"
                      className="mini-action-btn primary"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          const res = await setHostStartGate(
                            r.roomCode,
                            { hostMatchStarted: true },
                            adminToken
                          );
                          onSyncState({
                            rooms: res.rooms,
                            monitor:
                              r.roomCode === roomCode ? res.monitor : undefined,
                            snapshot:
                              r.roomCode === roomCode
                                ? res.snapshot
                                : undefined,
                          });
                          setBannerMsg(
                            `Started Match for ${r.roomCode} — all waiting coders launched into Mission 1!`
                          );
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      <Play size={12} /> Start Match
                    </button>
                  )}

                  <button
                    type="button"
                    className="mini-action-btn"
                    disabled={busy}
                    onClick={() => {
                      setReleaseConfirmText('');
                      setReleaseError(null);
                      setReleaseModalRoom(r.roomCode);
                    }}
                    title="Release stations in this link for the Next Heat (keeps all scores)"
                  >
                    <RefreshCw size={12} /> Release Heat
                  </button>

                  {!r.isActiveDefault && !r.isRehearsal && (
                    <button
                      type="button"
                      className="mini-action-btn"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          const res = await setActiveDefaultRoom(
                            r.roomCode,
                            adminToken
                          );
                          onSyncState({
                            rooms: res.rooms,
                            monitor:
                              r.roomCode === roomCode ? res.monitor : undefined,
                            snapshot:
                              r.roomCode === roomCode ? res.snapshot : undefined,
                          });
                          setBannerMsg(
                            `${r.roomCode} is now the Active Default Room for bare-URL tablets!`
                          );
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      Set Default
                    </button>
                  )}

                  {r.roomCode !== 'STEAM-101' && (
                    <button
                      type="button"
                      className="mini-action-btn release-btn"
                      disabled={busy}
                      onClick={() => void handleDeleteRoom(r.roomCode)}
                      title="Auto-backups to CSV/JSON and removes room"
                    >
                      <Trash2 size={12} /> Archive &amp; Remove
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. Automatic Dual Backups & 1-Click Restore Archive */}
      <section className="report-box">
        <div className="card-header-row">
          <h2>
            <FolderArchive size={18} /> Tournament Backups &amp; 1-Click Restore
            (data/backups/)
          </h2>
          <button
            type="button"
            className="btn-secondary"
            disabled={busy}
            onClick={() => void handleSaveManualBackup()}
          >
            <Save size={15} /> Save Snapshot of {roomCode} Now
          </button>
        </div>

        {backups.length === 0 ? (
          <p className="muted-note">
            No archived backups yet. Backups are saved automatically every time
            you reset a room for a new tournament or click &quot;Save
            Snapshot&quot;.
          </p>
        ) : (
          <div className="table-scroll">
            <table className="standings-table">
              <thead>
                <tr>
                  <th>Saved At</th>
                  <th>Room</th>
                  <th>Event Title</th>
                  <th>Coders</th>
                  <th>Heat</th>
                  <th>Type</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {backups.map((b) => (
                  <tr key={b.backupId}>
                    <td>{new Date(b.createdAt).toLocaleString()}</td>
                    <td>
                      <strong>{b.roomCode}</strong>
                    </td>
                    <td>{b.roomName}</td>
                    <td>{b.playerCount} coders</td>
                    <td>Heat #{b.heatNumber}</td>
                    <td>
                      <span className="concept-chip-mini">{b.reason}</span>
                    </td>
                    <td>
                      <div className="matrix-actions">
                        <a
                          href={getBackupCsvExportUrl(b.backupId, adminToken)}
                          className="mini-action-btn"
                          download
                        >
                          <Download size={12} /> CSV
                        </a>
                        <button
                          type="button"
                          className="mini-action-btn primary"
                          disabled={busy}
                          onClick={() => void handleRestore(b)}
                        >
                          <RotateCcw size={12} /> Restore
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Extra-Security Type "confirm" Modal for Release All Stations (Invite Links Tab) */}
      {releaseModalRoom && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card release-confirm-modal">
            <div className="modal-header-row">
              <div className="host-modal-title">
                <AlertTriangle size={20} className="warn-icon-magenta" />
                <h2>
                  Confirm Release All Stations ({releaseModalRoom} → Heat #
                  {(
                    rooms.find((r) => r.roomCode === releaseModalRoom)
                      ?.heatNumber ||
                    monitorData?.heatNumber ||
                    1
                  ) + 1}
                  )
                </h2>
              </div>
              <button
                type="button"
                className="icon-close-btn"
                onClick={() => setReleaseModalRoom(null)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="release-warning-box">
              <p>
                This will immediately return{' '}
                <strong>
                  all student tablets &amp; laptops in {releaseModalRoom}
                </strong>{' '}
                back to the Join Lobby for the next heat.
              </p>
              <p className="release-safe-note">
                ✓ All previous players&apos; scores, rankings, and standing
                reports are <strong>100% preserved</strong> on the leaderboard.
              </p>
            </div>

            <form
              className="admin-pin-form"
              onSubmit={async (e) => {
                e.preventDefault();
                if (releaseConfirmText.trim().toLowerCase() !== 'confirm') {
                  return;
                }
                setBusy(true);
                setReleaseError(null);
                try {
                  const targetCode = releaseModalRoom;
                  const res = await releaseAllStationsNextHeat(
                    targetCode,
                    releaseConfirmText.trim(),
                    adminToken
                  );
                  const roomsRes = await fetchRooms(adminToken);
                  onSyncState({
                    rooms: roomsRes.rooms,
                    monitor:
                      targetCode === roomCode ? res.monitor : undefined,
                    snapshot:
                      targetCode === roomCode ? res.snapshot : undefined,
                  });
                  setReleaseModalRoom(null);
                  setReleaseConfirmText('');
                  setBannerMsg(
                    `Released all stations in ${targetCode} for Heat #${res.heatNumber} (all previous scores preserved)!`
                  );
                } catch (err) {
                  setReleaseError(
                    err instanceof Error ? err.message : 'Release failed'
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label htmlFor="tourney-release-confirm-input">
                To prevent accidental release during a live match, type{' '}
                <code className="confirm-word-badge">confirm</code> below:
              </label>
              <input
                id="tourney-release-confirm-input"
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
                  onClick={() => setReleaseModalRoom(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={
                    busy ||
                    releaseConfirmText.trim().toLowerCase() !== 'confirm'
                  }
                >
                  <RefreshCw size={15} />
                  <span>
                    {busy
                      ? 'Releasing Stations...'
                      : `Release ${releaseModalRoom} for Next Heat`}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* High-Security "Archive & Reset for New Tournament" Modal */}
      {resetModalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card release-confirm-modal">
            <div className="modal-header-row">
              <div className="host-modal-title">
                <AlertTriangle size={20} className="warn-icon-magenta" />
                <h2>Archive &amp; Reset {roomCode} Leaderboard</h2>
              </div>
              <button
                type="button"
                className="icon-close-btn"
                onClick={() => setResetModalOpen(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="release-warning-box">
              <p className="release-safe-note">
                <Archive size={15} style={{ verticalAlign: 'middle' }} />{' '}
                Automatic Dual Backup Enabled: All{' '}
                <strong>{monitorData?.summary.totalPlayers ?? 0} coders</strong>{' '}
                currently in <strong>{roomCode}</strong> will be saved to{' '}
                <code>data/backups/</code> (both <code>.json</code> &amp;{' '}
                <code>.csv</code>) before resetting!
              </p>
              <p>
                Other simultaneous room links will <strong>NOT</strong> be
                affected.
              </p>
            </div>

            <form
              className="admin-pin-form"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                setResetError(null);
                try {
                  const res = await safeResetTournamentRoom({
                    roomCode,
                    pin: resetPin,
                    confirmation: resetConfirmPhrase,
                    newRoomName: resetEventTitle.trim() || undefined,
                    categoryOnly: resetScope === 'all' ? null : resetScope,
                    adminToken,
                  });
                  setBackups(res.backups);
                  onSyncState({
                    rooms: res.rooms,
                    monitor: res.monitor,
                    snapshot: res.snapshot,
                  });
                  setResetModalOpen(false);
                  setBannerMsg(
                    `Reset ${
                      resetScope === 'all'
                        ? roomCode
                        : `${CATEGORY_MAP[resetScope].gradeLabel} in ${roomCode}`
                    }! Previous records backed up as ${res.backup.fileNameCsv}.`
                  );
                } catch (err) {
                  setResetError(
                    err instanceof Error ? err.message : 'Safe reset failed'
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label htmlFor="reset-scope-select">Reset Scope:</label>
              <select
                id="reset-scope-select"
                value={resetScope}
                onChange={(e) =>
                  setResetScope(e.target.value as 'all' | GradeCategory)
                }
              >
                <option value="all">
                  Entire {roomCode} Room (
                  {monitorData?.summary.totalPlayers ?? 0} coders → Heat #1)
                </option>
                {CATEGORY_LIST.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    ONLY {cat.gradeLabel}: {cat.name} (
                    {monitorData?.summary.byCategory[cat.id]?.total ?? 0}{' '}
                    coders — keep other divisions)
                  </option>
                ))}
              </select>

              <label htmlFor="reset-event-title">
                Tournament / Room Title (Optional):
              </label>
              <input
                id="reset-event-title"
                type="text"
                value={resetEventTitle}
                onChange={(e) => setResetEventTitle(e.target.value)}
                placeholder="e.g., Saturday STEAM Robotics Tournament"
                maxLength={60}
              />

              <label htmlFor="reset-admin-pin">
                Step 1 — Enter Teacher / Admin PIN:
              </label>
              <input
                id="reset-admin-pin"
                type="password"
                value={resetPin}
                onChange={(e) => setResetPin(e.target.value)}
                placeholder="Enter PIN (2026)"
                autoComplete="off"
                required
              />

              <label htmlFor="reset-phrase-input">
                Step 2 — Type{' '}
                <code className="confirm-word-badge">{expectedResetPhrase}</code>{' '}
                to confirm:
              </label>
              <input
                id="reset-phrase-input"
                type="text"
                value={resetConfirmPhrase}
                onChange={(e) => setResetConfirmPhrase(e.target.value)}
                placeholder={`Type "${expectedResetPhrase}"`}
                autoComplete="off"
                required
              />

              {resetError && <div className="error-banner">{resetError}</div>}

              <div className="modal-actions" style={{ marginTop: '8px' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setResetModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-danger"
                  disabled={
                    busy ||
                    !resetPin.trim() ||
                    resetConfirmPhrase.trim().toUpperCase() !==
                      expectedResetPhrase
                  }
                >
                  <ShieldAlert size={15} />
                  <span>
                    {busy
                      ? 'Archiving & Resetting...'
                      : `Backup & Reset ${roomCode} Now`}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
