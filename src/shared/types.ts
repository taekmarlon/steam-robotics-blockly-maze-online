export type GradeCategory = 'grade12' | 'grade34' | 'grade56';

export type MatchTimerMode = 'per_player' | 'shared_cutoff';

export type Direction = 0 | 1 | 2 | 3; // 0: NORTH, 1: EAST, 2: SOUTH, 3: WEST

export const TileType = {
  WALL: 0,
  OPEN: 1,
  START: 2,
  GOAL: 3,
  OBSTACLE: 4,
} as const;

export type TileValue = (typeof TileType)[keyof typeof TileType];

export type ConceptTag =
  | 'sequencing'
  | 'counted_loops'
  | 'until_loops'
  | 'conditionals_if'
  | 'conditionals_ifelse';

export type RobotSkin =
  | 'spark_rover'   // Grade 1-2 cheerful rover
  | 'volt_rover'    // Grade 3-4 Act 1-3 workshop bot (maps to birds)
  | 'circuit_bot'   // Grade 3-4 Act 3-4 factory bot (maps to pvz)
  | 'cryo_bot'      // Grade 3-4 Act 4-5 cryo vault bot (maps to scrat)
  | 'mecha_drone';  // Grade 5-6 cyber autonomous drone

export type ToolboxBlockType =
  | 'maze_moveForward'
  | 'maze_turnLeft'
  | 'maze_turnRight'
  | 'controls_repeat'
  | 'maze_forever'
  | 'maze_if_left'
  | 'maze_if_right'
  | 'maze_ifElse';

export interface RequiredBlockSpec {
  type: ToolboxBlockType;
  label: string;
}

export interface LevelDef {
  id: string;                 // e.g. "grade34-1"
  category: GradeCategory;
  levelNumber: number;        // 1..20
  sourceRef?: string;         // e.g. "blockly:Maze:2_2" or "scrat 16" for grade34 parity
  title: string;
  concept: ConceptTag;
  skin: RobotSkin;
  instructions: string;
  /** Player-safe partial hint: ONLY a few key needed blocks (never the complete solution) */
  playerHintBlocks: ToolboxBlockType[];
  /** Player-safe brief conceptual nudge (never reveals step-by-step answer) */
  playerHintNudge: string;
  /** Optimal number of USER-placed blocks (excluding undeletable when_run) */
  idealUserBlocks: number;
  startDirection: Direction;
  map: number[][];            // 8x8 grid
  toolbox: ToolboxBlockType[];
  requiredBlocks: RequiredBlockSpec[];
  /** Optional Blockly XML for pre-seeded blocks */
  startBlocksXml?: string;
  hasLockedBlocks?: boolean;
  stepModeEnabled: boolean;
  stepSpeed: number;          // lower = faster animation (2..5)
}

/** Server-only Admin / Teacher / Host complete guide (never exposed to unauthenticated players) */
export interface AdminLevelGuide {
  levelId: string;
  category: GradeCategory;
  levelNumber: number;
  title: string;
  idealUserBlocks: number;
  completeHint: string;
  optimalBlockRecipe: string;
  verifiedOptimalProgram: string;
}

export interface CategoryMeta {
  id: GradeCategory;
  name: string;
  gradeLabel: string;
  subtitle: string;
  ageRange: string;
  accentColor: string;
  badgeColor: string;
  robotName: string;
  blockScale: number;
  showCodeByDefault: boolean;
  showCompass: boolean;
  description: string;
  highlights: string[];
}

export const TestResults = {
  NO_TESTS_RUN: -1,
  EMPTY_BLOCK_FAIL: 1,
  TOO_FEW_BLOCKS_FAIL: 2,
  LEVEL_INCOMPLETE_FAIL: 3,
  MISSING_BLOCK_UNFINISHED: 4,
  EXTRA_TOP_BLOCKS_FAIL: 5,
  RUNTIME_ERROR_FAIL: 6,
  MISSING_BLOCK_FINISHED: 10,
  MINIMUM_PASS_RESULT: 20,
  TOO_MANY_BLOCKS_FAIL: 20,
  ALL_PASS: 100,
} as const;

export type TestResultCode = (typeof TestResults)[keyof typeof TestResults];

export type TraceActionType =
  | 'move'
  | 'turn_left'
  | 'turn_right'
  | 'look_ahead'
  | 'look_left'
  | 'look_right'
  | 'fail_wall'
  | 'fail_obstacle'
  | 'finish'
  | 'timeout';

export interface TraceAction {
  type: TraceActionType;
  blockId: string | null;
  row: number;
  col: number;
  dir: Direction;
  lookResult?: boolean;
}

export interface SimulationOutcome {
  succeeded: boolean;
  timedOut: boolean;
  crashed: boolean;
  crashReason?: 'wall' | 'obstacle';
  runtimeError?: string;
  testResult: TestResultCode;
  isOptimal: boolean;
  isPass: boolean;
  userBlockCount: number;
  idealUserBlocks: number;
  missingRequired: string[];
  actions: TraceAction[];
  stepsExecuted: number;
  generatedCode: string;
  feedbackTitle: string;
  feedbackMessage: string;
}

// ============================================================
// Multiplayer, Leaderboard, Live Telemetry & Admin Monitoring
// ============================================================

export type LivePlayerStatus =
  | 'idle'
  | 'building'
  | 'running'
  | 'optimal'
  | 'passed'
  | 'crashed_wall'
  | 'crashed_obstacle'
  | 'timeout'
  | 'incomplete';

export interface LiveTelemetry {
  currentLevel: number;
  levelStartedAt: string;
  liveBlockCount: number;
  liveCode: string;
  liveStatus: LivePlayerStatus;
  lastErrorMessage: string | null;
  currentLevelAttempts: number;
  currentLevelHints: number;
  updatedAt: string;
}

export interface LevelProgressRecord {
  levelNumber: number;
  status: 'not_started' | 'attempted' | 'passed' | 'optimal';
  bestBlocks: number | null;
  idealBlocks: number;
  attempts: number;
  hintsUsed: number;
  bestTimeMs: number | null;
  pointsEarned: number;
  lastCode: string;
  completedAt: string | null;
  concept: ConceptTag;
}

export interface PlayerRecord {
  id: string;
  name: string;
  avatar: string;
  category: GradeCategory;
  roomCode: string;
  isBot?: boolean;
  releasedByTeacher?: boolean;
  connected: boolean;
  currentLevel: number;
  joinedAt: string;
  lastActiveAt: string;
  timerStartedAt?: string | null;
  timerBonusSeconds?: number;
  timerCompletedAt?: string | null;
  levels: Record<number, LevelProgressRecord>;
  telemetry: LiveTelemetry;
}

export const ALL_ROOMS_CODE = 'ALL-ROOMS';

export interface ActivityEvent {
  id: string;
  timestamp: string;
  playerId: string;
  playerName: string;
  avatar: string;
  category: GradeCategory;
  roomCode?: string;
  type: 'joined' | 'optimal' | 'passed' | 'completed_all' | 'attempt_failed' | 'hint_used';
  levelNumber?: number;
  pointsDelta?: number;
  message: string;
  adminOnly?: boolean;
}

export interface ConceptMasterySummary {
  concept: ConceptTag;
  label: string;
  totalLevels: number;
  passedLevels: number;
  optimalLevels: number;
  masteryPercent: number;
}

export interface LeaderboardEntry {
  rank: number;
  categoryRank: number;
  playerId: string;
  roomCode: string;
  name: string;
  avatar: string;
  category: GradeCategory;
  isBot: boolean;
  releasedByTeacher?: boolean;
  connected: boolean;
  currentLevel: number;
  levelsCompleted: number;
  optimalCount: number;
  totalPoints: number;
  totalAttempts: number;
  firstTrySolves: number;
  accuracyPercent: number;
  efficiencyPercent: number;
  totalTimeMs: number;
  lastActiveAt: string;
  timerStartedAt?: string | null;
  timerBonusSeconds?: number;
  timerCompletedAt?: string | null;
}

export interface PlayerStandingReport {
  generatedAt: string;
  roomCode: string;
  roomName: string;
  entry: LeaderboardEntry;
  totalInCategory: number;
  percentileInCategory: number;
  rankTitle: string;
  conceptMastery: ConceptMasterySummary[];
  levelMatrix: LevelProgressRecord[];
  strengths: string[];
  recommendations: string[];
}

export interface RoomBackupMeta {
  backupId: string;
  roomCode: string;
  roomName: string;
  reason: 'pre-reset' | 'manual' | 'pre-restore' | 'pre-delete';
  createdAt: string;
  playerCount: number;
  heatNumber: number;
  fileNameJson: string;
  fileNameCsv: string;
}

export interface RoomSummaryItem {
  roomCode: string;
  roomName: string;
  playerCount: number;
  onlineCount: number;
  needingHelpCount: number;
  heatNumber: number;
  lockedCategory: GradeCategory | null;
  createdAt: string;
  isActiveDefault: boolean;
  isRehearsal: boolean;
  waitForHostStart: boolean;
  hostMatchStarted: boolean;
  timerDurationMinutes?: number | null;
  timerMode?: MatchTimerMode;
  timerPaused?: boolean;
  timerPausedAt?: string | null;
  roomTimerStartedAt?: string | null;
  roomBonusSeconds?: number;
}

export interface RoomSnapshot {
  roomCode: string;
  roomName: string;
  createdAt: string;
  competitionStatus: 'open' | 'active' | 'finished';
  competitionStartedAt: string | null;
  /** True when viewing the combined All Active Rooms leaderboard */
  isMultiRoomAggregate?: boolean;
  /** Optional room-level grade division lock (e.g. Grade 1-2 Only room) */
  lockedCategory: GradeCategory | null;
  /** True if bare-URL visitors automatically join this tournament room */
  isActiveDefault: boolean;
  /** True if this is the isolated TEST-RUN system check / rehearsal room */
  isRehearsal: boolean;
  /** Optional Google Meet-style waiting lounge gate (false = Immediate Start) */
  waitForHostStart: boolean;
  /** True once students are allowed into Mission 1 (always true when waitForHostStart is false) */
  hostMatchStarted: boolean;
  /** When true (default), student stations lock into their match & division on launch */
  stationLockEnabled: boolean;
  /** Incremented whenever the teacher triggers a Next-Heat release */
  heatNumber: number;
  lastResetAt?: string | null;
  timerDurationMinutes?: number | null;
  timerMode?: MatchTimerMode;
  timerPaused?: boolean;
  timerPausedAt?: string | null;
  roomTimerStartedAt?: string | null;
  roomBonusSeconds?: number;
  serverNowMs?: number;
  leaderboard: LeaderboardEntry[];
  categoryStandings: Record<GradeCategory, LeaderboardEntry[]>;
  recentActivity: ActivityEvent[];
  lanUrls: string[];
  playerCount: number;
}

export interface AdminPlayerMonitorItem {
  entry: LeaderboardEntry;
  telemetry: LiveTelemetry;
  currentLevelTitle: string;
  currentLevelIdealBlocks: number;
  currentLevelConcept: ConceptTag;
  needsHelp: boolean;
  helpReason: string | null;
  levelStatuses: Array<'not_started' | 'attempted' | 'passed' | 'optimal'>;
  currentLevelGuide: AdminLevelGuide;
  compactBackup?: Partial<PlayerRecord>;
}

export interface AdminMonitorSnapshot {
  generatedAt: string;
  roomCode: string;
  roomName: string;
  storageMode?: 'cloud-kv' | 'serverless-tmp' | 'local-disk';
  isMultiRoomAggregate?: boolean;
  lockedCategory: GradeCategory | null;
  isActiveDefault: boolean;
  isRehearsal: boolean;
  waitForHostStart: boolean;
  hostMatchStarted: boolean;
  stationLockEnabled: boolean;
  heatNumber: number;
  lastResetAt?: string | null;
  timerDurationMinutes?: number | null;
  timerMode?: MatchTimerMode;
  timerPaused?: boolean;
  timerPausedAt?: string | null;
  roomTimerStartedAt?: string | null;
  roomBonusSeconds?: number;
  serverNowMs?: number;
  lanUrls: string[];
  summary: {
    totalPlayers: number;
    onlinePlayers: number;
    needingHelpCount: number;
    totalRunsSubmitted: number;
    avgCompletionPercent: number;
    byCategory: Record<GradeCategory, { total: number; online: number; avgCompleted: number }>;
  };
  players: AdminPlayerMonitorItem[];
  liveEvents: ActivityEvent[];
}
