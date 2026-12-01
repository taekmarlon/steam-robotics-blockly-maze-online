import {
  Direction,
  LevelDef,
  SimulationOutcome,
  TestResultCode,
  TestResults,
  TileType,
  TraceAction,
} from './types';

export const MAX_EXECUTION_TICKS = 1000; // Matches apps/src/maze/maze.js ExecutionInfo({ ticks: 1000 })

const DR: Record<Direction, number> = { 0: -1, 1: 0, 2: 1, 3: 0 };
const DC: Record<Direction, number> = { 0: 0, 1: 1, 2: 0, 3: -1 };

export function constrainDirection(dir: number): Direction {
  return (((dir % 4) + 4) % 4) as Direction;
}

export function findTile(
  grid: number[][],
  tileValue: number
): { row: number; col: number } {
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      if (grid[r][c] === tileValue) {
        return { row: r, col: c };
      }
    }
  }
  throw new Error(`Tile ${tileValue} not found in maze grid`);
}

export interface StaticAnalysisInput {
  userBlockCount: number;
  extraTopBlocks: boolean;
  hasEmptyContainerBlock: boolean;
  usedBlockTypes: Set<string>;
}

/**
 * Clean-room reverse-engineered Maze pre-simulator (mirrors Code.org's Maze + ExecutionInfo + FeedbackUtils).
 * Executes generated JS upfront inside a restricted Function scope with a 1,000-tick infinite-loop guard,
 * records a deterministic animation transcript, and computes exact grading results.
 */
export function simulateMazeProgram(
  level: LevelDef,
  generatedCode: string,
  analysis: StaticAnalysisInput
): SimulationOutcome {
  const start = findTile(level.map, TileType.START);
  const goal = findTile(level.map, TileType.GOAL);

  let row = start.row;
  let col = start.col;
  let dir: Direction = level.startDirection;
  let ticksRemaining = MAX_EXECUTION_TICKS;
  let terminated = false;
  const execState: {
    terminationValue: boolean | number | null;
    crashReason?: 'wall' | 'obstacle';
    runtimeError?: string;
  } = {
    terminationValue: null,
  };
  let stepsExecuted = 0;

  const actions: TraceAction[] = [];

  const getTileAt = (r: number, c: number): number | undefined => {
    if (r < 0 || r >= level.map.length) return undefined;
    if (c < 0 || c >= level.map[r].length) return undefined;
    return level.map[r][c];
  };

  const inspectDirection = (
    relativeOffset: number,
    blockId: string | null,
    recordLook: boolean
  ): boolean => {
    const effectiveDir = constrainDirection(dir + relativeOffset);
    const nr = row + DR[effectiveDir];
    const nc = col + DC[effectiveDir];
    const tile = getTileAt(nr, nc);
    const passable =
      tile !== undefined &&
      tile !== TileType.WALL &&
      tile !== TileType.OBSTACLE;

    if (recordLook && !terminated) {
      const type =
        relativeOffset === 0
          ? 'look_ahead'
          : relativeOffset === 1
            ? 'look_right'
            : 'look_left';
      actions.push({
        type,
        blockId,
        row,
        col,
        dir,
        lookResult: passable,
      });
    }
    return passable;
  };

  const api = {
    moveForward(blockId: string | null = null) {
      if (terminated) return;
      stepsExecuted++;
      const nr = row + DR[dir];
      const nc = col + DC[dir];
      const target = getTileAt(nr, nc);

      if (target === undefined || target === TileType.WALL) {
        execState.crashReason = 'wall';
        actions.push({ type: 'fail_wall', blockId, row, col, dir });
        terminated = true;
        execState.terminationValue = false;
        return;
      }
      if (target === TileType.OBSTACLE) {
        execState.crashReason = 'obstacle';
        actions.push({ type: 'fail_obstacle', blockId, row, col, dir });
        terminated = true;
        execState.terminationValue = false;
        return;
      }

      row = nr;
      col = nc;
      actions.push({ type: 'move', blockId, row, col, dir });

      if (row === goal.row && col === goal.col) {
        actions.push({ type: 'finish', blockId, row, col, dir });
        terminated = true;
        execState.terminationValue = true;
      }
    },

    turnLeft(blockId: string | null = null) {
      if (terminated) return;
      stepsExecuted++;
      dir = constrainDirection(dir - 1);
      actions.push({ type: 'turn_left', blockId, row, col, dir });
    },

    turnRight(blockId: string | null = null) {
      if (terminated) return;
      stepsExecuted++;
      dir = constrainDirection(dir + 1);
      actions.push({ type: 'turn_right', blockId, row, col, dir });
    },

    isPathForward(blockId: string | null = null): boolean {
      if (terminated) return false;
      return inspectDirection(0, blockId, true);
    },

    isPathLeft(blockId: string | null = null): boolean {
      if (terminated) return false;
      return inspectDirection(3, blockId, true);
    },

    isPathRight(blockId: string | null = null): boolean {
      if (terminated) return false;
      return inspectDirection(1, blockId, true);
    },

    notDone(): boolean {
      return !terminated;
    },

    checkTimeout() {
      if (terminated) {
        throw new Error('__MAZE_STOP__');
      }
      if (--ticksRemaining < 0) {
        terminated = true;
        execState.terminationValue = Infinity;
        actions.push({ type: 'timeout', blockId: null, row, col, dir });
        throw new Error('__MAZE_TIMEOUT__');
      }
    },
  };

  // Pre-animation check: extra disconnected top-level blocks fail immediately (matches Maze.js)
  if (!analysis.extraTopBlocks && generatedCode.trim().length > 0) {
    try {
      const runner = new Function('Maze', `"use strict";\n${generatedCode}`);
      runner(api);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg !== '__MAZE_STOP__' && msg !== '__MAZE_TIMEOUT__') {
        execState.runtimeError = msg;
        terminated = true;
        execState.terminationValue = false;
      }
    }
  }

  // Final check if robot ended on goal without early termination
  if (!terminated && row === goal.row && col === goal.col) {
    terminated = true;
    execState.terminationValue = true;
    actions.push({ type: 'finish', blockId: null, row, col, dir });
  }

  const succeeded = execState.terminationValue === true;
  const timedOut = execState.terminationValue === Infinity;
  const crashed = execState.terminationValue === false && !execState.runtimeError;
  const crashReason = execState.crashReason;
  const runtimeError = execState.runtimeError;

  const missingRequired = level.requiredBlocks
    .filter((req) => !analysis.usedBlockTypes.has(req.type))
    .map((req) => req.label);

  const testResult = computeTestResult({
    succeeded,
    runtimeError,
    analysis,
    missingRequired,
    idealUserBlocks: level.idealUserBlocks,
  });

  const isPass = testResult >= TestResults.MINIMUM_PASS_RESULT;
  const isOptimal = testResult === TestResults.ALL_PASS;

  const { feedbackTitle, feedbackMessage } = buildFeedbackMessage({
    level,
    testResult,
    succeeded,
    timedOut,
    crashed,
    crashReason,
    missingRequired,
    userBlockCount: analysis.userBlockCount,
  });

  return {
    succeeded,
    timedOut,
    crashed,
    crashReason,
    runtimeError,
    testResult,
    isOptimal,
    isPass,
    userBlockCount: analysis.userBlockCount,
    idealUserBlocks: level.idealUserBlocks,
    missingRequired,
    actions,
    stepsExecuted,
    generatedCode,
    feedbackTitle,
    feedbackMessage,
  };
}

function computeTestResult(params: {
  succeeded: boolean;
  runtimeError?: string;
  analysis: StaticAnalysisInput;
  missingRequired: string[];
  idealUserBlocks: number;
}): TestResultCode {
  const { succeeded, runtimeError, analysis, missingRequired, idealUserBlocks } =
    params;

  if (runtimeError) {
    return TestResults.RUNTIME_ERROR_FAIL;
  }
  if (analysis.hasEmptyContainerBlock && !succeeded) {
    return TestResults.EMPTY_BLOCK_FAIL;
  }
  if (analysis.extraTopBlocks) {
    return TestResults.EXTRA_TOP_BLOCKS_FAIL;
  }
  if (missingRequired.length > 0) {
    return succeeded
      ? TestResults.MISSING_BLOCK_FINISHED
      : TestResults.MISSING_BLOCK_UNFINISHED;
  }
  if (!succeeded) {
    if (analysis.userBlockCount < idealUserBlocks) {
      return TestResults.TOO_FEW_BLOCKS_FAIL;
    }
    return TestResults.LEVEL_INCOMPLETE_FAIL;
  }
  if (analysis.userBlockCount > idealUserBlocks) {
    return TestResults.TOO_MANY_BLOCKS_FAIL;
  }
  return TestResults.ALL_PASS;
}

function buildFeedbackMessage(params: {
  level: LevelDef;
  testResult: TestResultCode;
  succeeded: boolean;
  timedOut: boolean;
  crashed: boolean;
  crashReason?: 'wall' | 'obstacle';
  missingRequired: string[];
  userBlockCount: number;
}): { feedbackTitle: string; feedbackMessage: string } {
  const {
    level,
    testResult,
    timedOut,
    crashed,
    crashReason,
    missingRequired,
    userBlockCount,
  } = params;

  switch (testResult) {
    case TestResults.ALL_PASS:
      return {
        feedbackTitle: 'Mission Complete — Optimal Code!',
        feedbackMessage: `Outstanding robotics engineering! You solved Level ${level.levelNumber} in ${userBlockCount} ${userBlockCount === 1 ? 'block' : 'blocks'} (Par: ${level.idealUserBlocks}).`,
      };
    case TestResults.TOO_MANY_BLOCKS_FAIL:
      return {
        feedbackTitle: 'Mission Complete — Can You Optimize?',
        feedbackMessage: `Your robot reached the Energy Core using ${userBlockCount} blocks! Try refactoring to ${level.idealUserBlocks} blocks for an Optimal Star and bonus leaderboard points.`,
      };
    case TestResults.MISSING_BLOCK_FINISHED:
      return {
        feedbackTitle: 'Almost There — Use Required Robotics Block',
        feedbackMessage: `Your robot reached the goal, but this mission requires using: ${missingRequired.join(', ')}.`,
      };
    case TestResults.EXTRA_TOP_BLOCKS_FAIL:
      return {
        feedbackTitle: 'Unconnected Blocks Detected',
        feedbackMessage:
          'You have loose blocks floating outside the "when run" stack. Snap them in or drag unused blocks back to the toolbox.',
      };
    case TestResults.EMPTY_BLOCK_FAIL:
      return {
        feedbackTitle: 'Empty Loop or Sensor Block',
        feedbackMessage:
          'Place at least one action block inside your repeat or if-sensor block before running.',
      };
    case TestResults.MISSING_BLOCK_UNFINISHED:
      return {
        feedbackTitle: 'Keep Coding!',
        feedbackMessage: `Try incorporating the required block(s): ${missingRequired.join(', ')}.`,
      };
    case TestResults.TOO_FEW_BLOCKS_FAIL:
      if (timedOut) {
        return {
          feedbackTitle: 'Infinite Loop Guard Triggered!',
          feedbackMessage:
            'Your robot looped over 1,000 ticks without reaching the target. Check your turns or sensor checks inside the loop.',
        };
      }
      if (crashed) {
        return {
          feedbackTitle:
            crashReason === 'obstacle'
              ? 'Hazard Collision!'
              : 'Circuit Wall Bump!',
          feedbackMessage:
            crashReason === 'obstacle'
              ? 'Your robot hit a High-Voltage Hazard! Adjust your turns to steer safely around it.'
              : 'Your robot bumped into a barrier wall. Use Step mode to watch each block execute one at a time.',
        };
      }
      return {
        feedbackTitle: 'Not Quite There Yet!',
        feedbackMessage: `You used ${userBlockCount} blocks, and this puzzle needs around ${level.idealUserBlocks} blocks. Check the hint or try Step mode!`,
      };
    default:
      if (timedOut) {
        return {
          feedbackTitle: 'Infinite Loop Guard Triggered!',
          feedbackMessage:
            'Your robot ran for over 1,000 ticks without finishing. Double-check your loop condition and turns.',
        };
      }
      if (crashed) {
        return {
          feedbackTitle:
            crashReason === 'obstacle'
              ? 'Hazard Collision!'
              : 'Circuit Wall Bump!',
          feedbackMessage:
            crashReason === 'obstacle'
              ? 'Watch out for the High-Voltage Hazard! Steer around it along the glowing circuit path.'
              : 'Your robot hit a wall before reaching the Energy Core. Try Step mode to debug!',
        };
      }
      return {
        feedbackTitle: 'Keep Trying — Debug Your Program',
        feedbackMessage:
          'Your robot stopped before reaching the Energy Core. Use Step mode to inspect each command.',
      };
  }
}
