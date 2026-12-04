import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  Clock,
  Code2,
  FileBarChart2,
  Lightbulb,
  Lock,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  SkipForward,
  Star,
  StepForward,
  Trophy,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import {
  fetchAdminLevelGuide,
  TelemetryPayload,
} from '../network/multiplayerClient';
import { CATEGORY_MAP, CONCEPT_LABELS, getLevelsForCategory } from '../shared/levels';
import {
  computePlayerTimerState,
  formatCountdownMs,
} from '../shared/matchTimer';
import {
  constrainDirection,
  findTile,
  simulateMazeProgram,
} from '../shared/mazeEngine';
import {
  AdminLevelGuide,
  Direction,
  LevelDef,
  LivePlayerStatus,
  PlayerRecord,
  RoomSnapshot,
  SimulationOutcome,
  TileType,
  TraceAction,
} from '../shared/types';
import { BLOCK_CHIP_META } from './AdminMonitorView';
import { BlocklyEditor, BlocklyEditorHandle } from './BlocklyEditor';
import { FeedbackModal } from './FeedbackModal';
import { LookPulse, RobotArenaSVG } from './RobotArenaSVG';

interface MazeWorkspaceProps {
  player: PlayerRecord;
  currentLevelNumber: number;
  snapshot: RoomSnapshot | null;
  adminToken: string | null;
  onSelectLevel: (levelNumber: number) => void;
  onTelemetryUpdate: (payload: TelemetryPayload) => void;
  onSubmitAttempt: (params: {
    levelNumber: number;
    passed: boolean;
    optimal: boolean;
    blocksUsed: number;
    durationMs: number;
    hintsUsed: number;
    code: string;
    failureStatus?: LivePlayerStatus;
    errorMessage?: string | null;
  }) => Promise<{ pointsDelta: number; levelPoints: number }>;
  onOpenLeaderboard: () => void;
  onOpenReport: () => void;
}

export const MazeWorkspace: React.FC<MazeWorkspaceProps> = ({
  player,
  currentLevelNumber,
  snapshot,
  adminToken,
  onSelectLevel,
  onTelemetryUpdate,
  onSubmitAttempt,
  onOpenLeaderboard,
  onOpenReport,
}) => {
  const levels = getLevelsForCategory(player.category);
  const level: LevelDef =
    levels.find((l) => l.levelNumber === currentLevelNumber) ?? levels[0];
  const catMeta = CATEGORY_MAP[player.category];

  const editorRef = useRef<BlocklyEditorHandle | null>(null);
  const timersRef = useRef<number[]>([]);
  const telemetryTimerRef = useRef<number | null>(null);
  const levelStartTimeRef = useRef<number>(Date.now());

  const startPos = findTile(level.map, TileType.START);
  const [robotRow, setRobotRow] = useState(startPos.row);
  const [robotCol, setRobotCol] = useState(startPos.col);
  const [robotDir, setRobotDir] = useState<Direction>(level.startDirection);
  const [crashed, setCrashed] = useState(false);
  const [won, setWon] = useState(false);
  const [lookPulse, setLookPulse] = useState<LookPulse | null>(null);

  const [isAnimating, setIsAnimating] = useState(false);
  const [stepQueue, setStepQueue] = useState<{
    actions: TraceAction[];
    index: number;
    outcome: SimulationOutcome;
  } | null>(null);

  const [userBlockCount, setUserBlockCount] = useState(0);
  const [extraTopBlocks, setExtraTopBlocks] = useState(false);
  const [readableCode, setReadableCode] = useState('');
  const [showCodePanel, setShowCodePanel] = useState(catMeta.showCodeByDefault);
  const [showHint, setShowHint] = useState(false);
  const [hintsUsedOnLevel, setHintsUsedOnLevel] = useState(0);

  // Admin-only complete teacher hint state (only fetched when authenticated adminToken exists)
  const [showAdminGuide, setShowAdminGuide] = useState(false);
  const [adminGuide, setAdminGuide] = useState<AdminLevelGuide | null>(null);

  const [modalOutcome, setModalOutcome] = useState<SimulationOutcome | null>(
    null
  );
  const [lastPointsDelta, setLastPointsDelta] = useState(0);
  const [lastLevelPoints, setLastLevelPoints] = useState(0);

  // Authoritative server-synced match countdown timer
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [nowTickMs, setNowTickMs] = useState(() => Date.now());

  useEffect(() => {
    if (typeof snapshot?.serverNowMs === 'number') {
      setClockOffsetMs(snapshot.serverNowMs - Date.now());
      setNowTickMs(Date.now());
    }
  }, [snapshot?.serverNowMs]);

  useEffect(() => {
    if (!snapshot?.timerDurationMinutes) return;
    const id = window.setInterval(() => {
      setNowTickMs(Date.now());
    }, 250);
    return () => window.clearInterval(id);
  }, [snapshot?.timerDurationMinutes]);

  const timerState = computePlayerTimerState(
    snapshot,
    player,
    nowTickMs + clockOffsetMs
  );
  const isBuzzerBeaterFinishing = timerState.isExpired && isAnimating;
  const isFullyFrozenExpired = timerState.isExpired && !isAnimating;
  const isFrozenByPause =
    timerState.enabled &&
    timerState.isPaused &&
    !timerState.isExpired &&
    !timerState.isCompletedAll;
  const isWorkspaceLocked =
    isFullyFrozenExpired || isBuzzerBeaterFinishing || isFrozenByPause;

  useEffect(() => {
    if (isFullyFrozenExpired) {
      setStepQueue(null);
      setModalOutcome(null);
      editorRef.current?.highlightBlock(null);
    }
  }, [isFullyFrozenExpired]);

  const clearAnimationTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const resetRobotState = (targetLevel: LevelDef = level) => {
    clearAnimationTimers();
    const pos = findTile(targetLevel.map, TileType.START);
    setRobotRow(pos.row);
    setRobotCol(pos.col);
    setRobotDir(targetLevel.startDirection);
    setCrashed(false);
    setWon(false);
    setLookPulse(null);
    setIsAnimating(false);
    setStepQueue(null);
    editorRef.current?.highlightBlock(null);
  };

  useEffect(() => {
    resetRobotState(level);
    setShowHint(false);
    setShowAdminGuide(false);
    setAdminGuide(null);
    setHintsUsedOnLevel(0);
    setModalOutcome(null);
    setLastPointsDelta(0);
    setLastLevelPoints(0);
    setShowCodePanel(catMeta.showCodeByDefault);
    levelStartTimeRef.current = Date.now();
    return () => {
      clearAnimationTimers();
      if (telemetryTimerRef.current !== null) {
        window.clearTimeout(telemetryTimerRef.current);
      }
    };
  }, [level.id, catMeta.showCodeByDefault]);

  const applyTraceAction = (action: TraceAction, idx: number) => {
    editorRef.current?.highlightBlock(action.blockId);
    setRobotRow(action.row);
    setRobotCol(action.col);
    setRobotDir(action.dir);

    switch (action.type) {
      case 'move':
        setLookPulse(null);
        soundEngine.playMove();
        break;
      case 'turn_left':
      case 'turn_right':
        setLookPulse(null);
        soundEngine.playTurn();
        break;
      case 'look_ahead':
      case 'look_left':
      case 'look_right': {
        const offset =
          action.type === 'look_ahead'
            ? 0
            : action.type === 'look_right'
              ? 1
              : 3;
        setLookPulse({
          direction: constrainDirection(action.dir + offset),
          foundPath: Boolean(action.lookResult),
          key: idx + Date.now(),
        });
        soundEngine.playLook(Boolean(action.lookResult));
        break;
      }
      case 'fail_wall':
      case 'fail_obstacle':
        setCrashed(true);
        soundEngine.playCrash();
        break;
      case 'finish':
        setWon(true);
        break;
      case 'timeout':
        setCrashed(true);
        soundEngine.playCrash();
        break;
    }
  };

  const finalizeRun = async (outcome: SimulationOutcome, cleanCode: string) => {
    setIsAnimating(false);
    setStepQueue(null);
    editorRef.current?.highlightBlock(null);

    if (outcome.isPass) {
      soundEngine.playWin(outcome.isOptimal);
    } else if (!outcome.crashed && !outcome.timedOut) {
      soundEngine.playCrash();
    }

    const failureStatus: LivePlayerStatus | undefined = outcome.isPass
      ? undefined
      : outcome.timedOut
        ? 'timeout'
        : outcome.crashed && outcome.crashReason === 'obstacle'
          ? 'crashed_obstacle'
          : outcome.crashed
            ? 'crashed_wall'
            : 'incomplete';

    const durationMs = Math.max(1000, Date.now() - levelStartTimeRef.current);
    try {
      const serverRes = await onSubmitAttempt({
        levelNumber: level.levelNumber,
        passed: outcome.isPass,
        optimal: outcome.isOptimal,
        blocksUsed: outcome.userBlockCount,
        durationMs,
        hintsUsed: hintsUsedOnLevel,
        code: cleanCode,
        failureStatus,
        errorMessage: outcome.isPass ? null : outcome.feedbackTitle,
      });
      setLastPointsDelta(serverRes.pointsDelta);
      setLastLevelPoints(serverRes.levelPoints);
    } catch {
      setLastPointsDelta(0);
      setLastLevelPoints(0);
    }

    setModalOutcome(outcome);
  };

  const stepDurationMs = Math.max(90, level.stepSpeed * 70);

  const handleRun = () => {
    if (isWorkspaceLocked) return;
    soundEngine.playClick();
    resetRobotState(level);

    const payload = editorRef.current?.getCodeAndAnalysis();
    if (!payload) return;

    onTelemetryUpdate({
      currentLevel: level.levelNumber,
      liveBlockCount: payload.analysis.userBlockCount,
      liveCode: payload.readableCode,
      liveStatus: 'running',
    });

    const outcome = simulateMazeProgram(
      level,
      payload.executableCode,
      payload.analysis
    );

    if (outcome.actions.length === 0) {
      void finalizeRun(outcome, payload.readableCode);
      return;
    }

    setIsAnimating(true);
    const delayPerAction = outcome.timedOut
      ? 18
      : outcome.succeeded
        ? stepDurationMs
        : Math.round(stepDurationMs * 1.2);

    outcome.actions.forEach((act, idx) => {
      const tid = window.setTimeout(() => {
        applyTraceAction(act, idx);
      }, idx * delayPerAction);
      timersRef.current.push(tid);
    });

    const endTid = window.setTimeout(() => {
      void finalizeRun(outcome, payload.readableCode);
    }, outcome.actions.length * delayPerAction + 220);
    timersRef.current.push(endTid);
  };

  const handleStep = () => {
    if (isWorkspaceLocked) return;
    soundEngine.playClick();
    if (isAnimating) return;

    if (!stepQueue) {
      resetRobotState(level);
      const payload = editorRef.current?.getCodeAndAnalysis();
      if (!payload) return;
      onTelemetryUpdate({
        currentLevel: level.levelNumber,
        liveBlockCount: payload.analysis.userBlockCount,
        liveCode: payload.readableCode,
        liveStatus: 'running',
      });
      const outcome = simulateMazeProgram(
        level,
        payload.executableCode,
        payload.analysis
      );
      if (outcome.actions.length === 0) {
        void finalizeRun(outcome, payload.readableCode);
        return;
      }
      applyTraceAction(outcome.actions[0], 0);
      if (outcome.actions.length === 1) {
        void finalizeRun(outcome, payload.readableCode);
      } else {
        setStepQueue({ actions: outcome.actions, index: 1, outcome });
      }
      return;
    }

    const { actions, index, outcome } = stepQueue;
    const act = actions[index];
    applyTraceAction(act, index);

    if (index + 1 >= actions.length) {
      const cleanCode = editorRef.current?.getCodeAndAnalysis().readableCode ?? '';
      void finalizeRun(outcome, cleanCode);
    } else {
      setStepQueue({ actions, index: index + 1, outcome });
    }
  };

  const handleToggleHint = () => {
    if (isWorkspaceLocked) return;
    soundEngine.playClick();
    if (!showHint) {
      const nextCount = hintsUsedOnLevel + 1;
      setShowHint(true);
      setHintsUsedOnLevel(nextCount);
      onTelemetryUpdate({
        currentLevel: level.levelNumber,
        currentLevelHints: nextCount,
        hintTriggered: true,
      });
    } else {
      setShowHint(false);
    }
  };

  const handleToggleAdminGuide = async () => {
    if (!adminToken) return;
    if (showAdminGuide) {
      setShowAdminGuide(false);
      return;
    }
    try {
      const guide = await fetchAdminLevelGuide(
        level.category,
        level.levelNumber,
        adminToken
      );
      setAdminGuide(guide);
      setShowAdminGuide(true);
    } catch {
      setShowAdminGuide(false);
    }
  };

  const myStanding = snapshot?.leaderboard.find(
    (e) => e.playerId === player.id
  );
  const localTotalPoints = Object.values(player.levels).reduce(
    (acc, l) => acc + (l?.pointsEarned ?? 0),
    0
  );
  const displayedTotalPoints = Math.max(
    localTotalPoints,
    myStanding?.totalPoints ?? 0
  );
  const solvedLevelsCount = Math.max(
    Object.values(player.levels).filter(
      (l) => l.status === 'passed' || l.status === 'optimal'
    ).length,
    myStanding?.levelsCompleted ?? 0
  );
  const optimalLevelsCount = Math.max(
    Object.values(player.levels).filter((l) => l.status === 'optimal').length,
    myStanding?.optimalCount ?? 0
  );
  const categoryStandings = snapshot?.categoryStandings[player.category] ?? [];
  const overPar = userBlockCount > level.idealUserBlocks;

  return (
    <div
      className={`workspace-page cat-theme-${player.category} ${
        isWorkspaceLocked ? 'workspace-frozen-active' : ''
      }`}
    >
      {/* 20-Level Progress Strip */}
      <div className="level-strip-bar">
        <div className="level-strip-label">
          <span
            className="cat-pill-small"
            style={{ background: catMeta.accentColor }}
          >
            {catMeta.gradeLabel}
          </span>
          <strong>{catMeta.name}</strong>
          <span className="mission-counter">
            Level {level.levelNumber} / 20
          </span>
        </div>

        <div className="level-bubbles" role="navigation" aria-label="20 Levels">
          {levels.map((lvl) => {
            const prog = player.levels[lvl.levelNumber];
            const status = prog?.status ?? 'not_started';
            const isCurrent = lvl.levelNumber === level.levelNumber;
            return (
              <button
                key={lvl.levelNumber}
                type="button"
                disabled={isWorkspaceLocked}
                className={`lvl-bubble status-${status} ${isCurrent ? 'current' : ''}`}
                onClick={() => {
                  if (!isWorkspaceLocked) onSelectLevel(lvl.levelNumber);
                }}
                title={`Level ${lvl.levelNumber}: ${lvl.title} (${status.replace('_', ' ')})`}
              >
                {status === 'optimal' ? (
                  <Star size={12} fill="currentColor" />
                ) : status === 'passed' ? (
                  <Check size={12} />
                ) : (
                  lvl.levelNumber
                )}
              </button>
            );
          })}
        </div>

        <div className="level-strip-right-pills">
          {timerState.enabled && (
            <div
              className={`workspace-timer-pill ${
                timerState.isCompletedAll
                  ? 'done'
                  : timerState.isExpired
                    ? 'expired'
                    : timerState.isPaused
                      ? 'paused'
                      : (timerState.remainingMs ?? 0) <= 60_000
                        ? 'urgent'
                        : (timerState.remainingMs ?? 0) <= 5 * 60_000
                          ? 'warn'
                          : 'live'
              }`}
              title="Official Server-Synced Match Timer"
            >
              {timerState.isPaused ? (
                <Pause size={14} />
              ) : (
                <Clock size={14} />
              )}
              <span>
                {timerState.isCompletedAll
                  ? '20/20 Clear!'
                  : timerState.isExpired
                    ? '00:00 · Time Up'
                    : timerState.isPaused
                      ? `${formatCountdownMs(timerState.remainingMs ?? 0)} (Paused)`
                      : formatCountdownMs(timerState.remainingMs ?? 0)}
              </span>
            </div>
          )}

          <button
            type="button"
            className="live-rank-pill"
            onClick={onOpenLeaderboard}
            title="View live multiplayer leaderboard"
          >
            <Trophy size={14} />
            <span>
              {myStanding
                ? `Rank #${myStanding.categoryRank}/${categoryStandings.length || 1}`
                : 'Live Score'}
            </span>
            <span className="rank-pts">{displayedTotalPoints} pts</span>
          </button>
        </div>
      </div>

      {isBuzzerBeaterFinishing && (
        <div className="buzzer-beater-banner" role="status">
          <Clock size={16} />
          <strong>00:00 — Time&apos;s Up!</strong> Letting your in-progress
          robot run finish...
        </div>
      )}

      {/* Main Split Workspace */}
      <div
        className={`workspace-split ${
          isWorkspaceLocked ? 'workspace-split-locked' : ''
        }`}
      >
        <aside className="stage-column">
          <div className="mission-card">
            <div className="mission-card-header">
              <div>
                <span className="concept-tag">
                  {CONCEPT_LABELS[level.concept]}
                </span>
                <h2>
                  Level {level.levelNumber}: {level.title}
                </h2>
              </div>
              {level.sourceRef && (
                <span
                  className="source-ref-tag"
                  title="Reverse-engineered parity reference"
                >
                  Classic{' '}
                  {level.sourceRef
                    .replace('blockly:', '')
                    .replace('custom/maze/', '')
                    .replace('.level', '')}
                </span>
              )}
            </div>
            <p className="mission-instructions">{level.instructions}</p>

            {level.hasLockedBlocks && (
              <div className="locked-tip">
                <Lock size={13} />
                <span>
                  Starter helper blocks are locked so you can focus on completing
                  the missing robotics logic!
                </span>
              </div>
            )}

            {/* PLAYER-SAFE PARTIAL HINT: ONLY shows 1–2 Key Part Blocks, NEVER the complete solution */}
            {showHint && (
              <div className="hint-callout player-partial-hint">
                <div className="partial-hint-head">
                  <Lightbulb size={15} />
                  <strong>Key Blocks Hint (Partial Clue)</strong>
                </div>
                <p className="partial-hint-nudge">{level.playerHintNudge}</p>
                <div className="hint-chip-row">
                  {level.playerHintBlocks.map((blockType) => (
                    <span
                      key={blockType}
                      className={`block-hint-chip ${BLOCK_CHIP_META[blockType].colorClass}`}
                    >
                      {BLOCK_CHIP_META[blockType].label}
                    </span>
                  ))}
                </div>
                <div className="partial-hint-lock-note">
                  <Lock size={11} /> Only key building blocks are shown. Complete
                  solutions are available to Teacher / Admin only.
                </div>
              </div>
            )}

            {/* ADMIN / TEACHER COMPLETE HINT (rendered ONLY when authenticated adminToken exists) */}
            {adminToken && (
              <div className="admin-inline-bar">
                <button
                  type="button"
                  className="btn-admin-hint"
                  onClick={() => void handleToggleAdminGuide()}
                >
                  <ShieldCheck size={14} />
                  <span>
                    {showAdminGuide
                      ? 'Hide Admin Complete Solution'
                      : 'Admin: Show Complete Hint & Solution'}
                  </span>
                </button>
                {showAdminGuide && adminGuide && (
                  <div className="admin-solution-callout">
                    <div>
                      <strong>Teacher Complete Hint:</strong>{' '}
                      {adminGuide.completeHint}
                    </div>
                    <div className="admin-recipe-line">
                      <strong>Optimal Recipe (Par {adminGuide.idealUserBlocks}):</strong>{' '}
                      <code>{adminGuide.optimalBlockRecipe}</code>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <RobotArenaSVG
            map={level.map}
            skin={level.skin}
            robotRow={robotRow}
            robotCol={robotCol}
            robotDir={robotDir}
            showCompass={catMeta.showCompass}
            crashed={crashed}
            won={won}
            lookPulse={lookPulse}
            transitionMs={stepDurationMs}
          />

          <div className="stage-controls">
            <button
              type="button"
              className="btn-run"
              onClick={handleRun}
              disabled={isAnimating || isWorkspaceLocked}
            >
              <Play size={18} fill="currentColor" />
              <span>{isAnimating ? 'Running...' : 'Run Robot'}</span>
            </button>

            <button
              type="button"
              className="btn-step"
              onClick={handleStep}
              disabled={isAnimating || isWorkspaceLocked}
              title="Execute one block at a time to debug"
            >
              <StepForward size={17} />
              <span>{stepQueue ? 'Next Step' : 'Step'}</span>
            </button>

            <button
              type="button"
              className="btn-reset"
              disabled={isWorkspaceLocked}
              onClick={() => {
                if (isWorkspaceLocked) return;
                soundEngine.playClick();
                resetRobotState(level);
              }}
              title="Reset robot to starting pad"
            >
              <RotateCcw size={16} />
              <span>Reset</span>
            </button>
          </div>

          <div className="stage-utilities">
            <button
              type="button"
              className={`util-btn ${showHint ? 'active' : ''}`}
              onClick={handleToggleHint}
            >
              <Lightbulb size={15} />
              <span>{showHint ? 'Hide Key Blocks' : 'Key Blocks Hint'}</span>
            </button>

            <button
              type="button"
              className={`util-btn ${showCodePanel ? 'active' : ''}`}
              onClick={() => setShowCodePanel((v) => !v)}
            >
              <Code2 size={15} />
              <span>{showCodePanel ? 'Hide JS Code' : 'Show JS Code'}</span>
            </button>

            <button
              type="button"
              className="util-btn"
              onClick={() => {
                soundEngine.playClick();
                resetRobotState(level);
                editorRef.current?.resetWorkspace();
              }}
            >
              <SkipForward size={15} />
              <span>Start Over</span>
            </button>
          </div>

          {categoryStandings.length > 0 && (
            <div className="mini-standings-card">
              <div className="mini-standings-header">
                <span>
                  <Award size={14} /> Live {catMeta.gradeLabel} Top Coders
                </span>
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={onOpenLeaderboard}
                >
                  Full Board →
                </button>
              </div>
              <div className="mini-standings-list">
                {categoryStandings.slice(0, 4).map((e) => (
                  <div
                    key={e.playerId}
                    className={`mini-row ${e.playerId === player.id ? 'me' : ''}`}
                  >
                    <span className="mini-rank">#{e.categoryRank}</span>
                    <span className="mini-name">
                      {e.avatar} {e.name}
                    </span>
                    <span className="mini-lvl">L{e.currentLevel}</span>
                    <span className="mini-pts">{e.totalPoints} pts</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>

        <section className="editor-column">
          <div className="editor-toolbar">
            <div className="editor-toolbar-left">
              <span className="toolbar-title">Blockly Robotics Workspace</span>
              <span
                className={`block-counter-pill ${overPar ? 'over-par' : 'good-par'}`}
              >
                Blocks: <strong>{userBlockCount}</strong> / Par{' '}
                <strong>{level.idealUserBlocks}</strong>
              </span>
              {extraTopBlocks && (
                <span className="warn-pill">
                  <AlertTriangle size={13} /> Snap all blocks under &quot;when
                  run&quot;!
                </span>
              )}
            </div>

            <div className="editor-toolbar-right">
              <span className="req-hint">
                Use <strong>Key Blocks Hint</strong> if you get stuck
              </span>
            </div>
          </div>

          <div
            className={`editor-body ${showCodePanel ? 'with-code-drawer' : ''}`}
          >
            <BlocklyEditor
              ref={editorRef}
              level={level}
              onWorkspaceChange={(info) => {
                setUserBlockCount(info.userBlockCount);
                setReadableCode(info.readableCode);
                setExtraTopBlocks(info.extraTopBlocks);

                // Stream live debounced telemetry to Admin Monitor over WebSocket
                if (telemetryTimerRef.current !== null) {
                  window.clearTimeout(telemetryTimerRef.current);
                }
                telemetryTimerRef.current = window.setTimeout(() => {
                  onTelemetryUpdate({
                    currentLevel: level.levelNumber,
                    liveBlockCount: info.userBlockCount,
                    liveCode: info.readableCode,
                    liveStatus: 'building',
                  });
                }, 450);
              }}
            />

            {showCodePanel && (
              <div className="live-code-panel">
                <div className="live-code-header">
                  <Code2 size={14} />
                  <span>Generated JavaScript</span>
                </div>
                <pre className="live-code-pre">
                  <code>
                    {readableCode || '// Snap blocks under "when run"'}
                  </code>
                </pre>
              </div>
            )}
          </div>
        </section>
      </div>

      {modalOutcome && (
        <FeedbackModal
          level={level}
          outcome={modalOutcome}
          pointsDelta={lastPointsDelta}
          levelPoints={lastLevelPoints}
          readableCode={readableCode}
          onRetry={() => {
            setModalOutcome(null);
            resetRobotState(level);
          }}
          onNextLevel={() => {
            setModalOutcome(null);
            if (level.levelNumber < 20) {
              onSelectLevel(level.levelNumber + 1);
            } else {
              onOpenReport();
            }
          }}
          onViewReport={() => {
            setModalOutcome(null);
            onOpenReport();
          }}
        />
      )}

      {/* Host-Paused Match Timer Freeze Shield */}
      {isFrozenByPause && (
        <div
          className="time-up-freeze-overlay pause-variant"
          role="dialog"
          aria-modal="true"
          aria-label="Match Timer Paused"
        >
          <div className="time-up-card">
            <div className="time-up-icon-ring paused">
              <Pause size={36} />
            </div>
            <span className="time-up-eyebrow">HOST PAUSED MATCH CLOCK</span>
            <h2>Match Timer Paused</h2>
            <p className="time-up-lead">
              Stand by, <strong>{player.name}</strong>! Your Teacher / Host
              paused all station clocks. Your remaining time (
              <strong>{formatCountdownMs(timerState.remainingMs ?? 0)}</strong>)
              is safely frozen and will resume automatically!
            </p>
          </div>
        </div>
      )}

      {/* Automatic Time-Expired Client Window Freeze Overlay */}
      {isFullyFrozenExpired && (
        <div
          className="time-up-freeze-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Your Time Is Finished"
        >
          <div className="time-up-card">
            <div className="time-up-icon-ring">
              <Clock size={38} />
            </div>
            <span className="time-up-eyebrow">
              OFFICIAL {timerState.durationMinutes}-MINUTE MATCH COMPLETE
            </span>
            <h2>Your Time Is Finished!</h2>
            <p className="time-up-lead">
              Great robotics engineering,{' '}
              <strong>
                {player.avatar} {player.name}
              </strong>
              ! Your {timerState.durationMinutes}-minute coding window has ended
              and all of your earned points are safely locked onto the official
              leaderboard.
            </p>

            <div className="time-up-stats-grid">
              <div className="time-up-stat">
                <span>Final Score</span>
                <strong>{displayedTotalPoints} pts</strong>
              </div>
              <div className="time-up-stat">
                <span>Missions Cleared</span>
                <strong>{solvedLevelsCount} / 20</strong>
              </div>
              <div className="time-up-stat">
                <span>Optimal Stars</span>
                <strong>{optimalLevelsCount} ★</strong>
              </div>
              <div className="time-up-stat">
                <span>{catMeta.gradeLabel} Rank</span>
                <strong>
                  {myStanding
                    ? `#${myStanding.categoryRank} of ${
                        categoryStandings.length || 1
                      }`
                    : 'Recorded'}
                </strong>
              </div>
            </div>

            <div className="time-up-actions">
              <button
                type="button"
                className="btn-primary"
                onClick={onOpenLeaderboard}
              >
                <Trophy size={16} />
                <span>View Live Leaderboard</span>
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={onOpenReport}
              >
                <FileBarChart2 size={16} />
                <span>View My Standing Report</span>
              </button>
            </div>

            <p className="time-up-lock-note">
              <Lock size={13} /> Coding workspace is now frozen. Please wait for
              your Teacher / Host to review results or release this station for
              the next heat.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
