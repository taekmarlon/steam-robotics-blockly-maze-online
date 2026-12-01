import { describe, expect, it } from 'vitest';
import { getAdminLevelGuide } from '../server/adminSolutions';
import { MAX_EXECUTION_TICKS, simulateMazeProgram } from '../src/shared/mazeEngine';
import { getLevel } from '../src/shared/levels';
import { TestResults } from '../src/shared/types';

describe('MazeEngine Core Mechanics', () => {
  it('detects optimal pass (ALL_PASS = 100) on Grade 3-4 Level 1', () => {
    const level = getLevel('grade34', 1);
    const guide = getAdminLevelGuide('grade34', 1);
    const res = simulateMazeProgram(level, guide.verifiedOptimalProgram, {
      userBlockCount: 2,
      extraTopBlocks: false,
      hasEmptyContainerBlock: false,
      usedBlockTypes: new Set(['maze_moveForward']),
    });
    expect(res.succeeded).toBe(true);
    expect(res.isOptimal).toBe(true);
    expect(res.isPass).toBe(true);
    expect(res.testResult).toBe(TestResults.ALL_PASS);
    expect(res.stepsExecuted).toBe(2);
  });

  it('awards TOO_MANY_BLOCKS_FAIL (20, still passing) when user exceeds ideal blocks', () => {
    const level = getLevel('grade34', 6);
    const unrolled =
      'Maze.moveForward(); Maze.moveForward(); Maze.moveForward(); Maze.moveForward(); Maze.moveForward();';
    const res = simulateMazeProgram(level, unrolled, {
      userBlockCount: 5,
      extraTopBlocks: false,
      hasEmptyContainerBlock: false,
      usedBlockTypes: new Set(['maze_moveForward', 'controls_repeat']),
    });
    expect(res.succeeded).toBe(true);
    expect(res.isPass).toBe(true);
    expect(res.isOptimal).toBe(false);
    expect(res.testResult).toBe(TestResults.TOO_MANY_BLOCKS_FAIL);
  });

  it('fails with MISSING_BLOCK_FINISHED (10) when solved without required loop block', () => {
    const level = getLevel('grade34', 6);
    const unrolled =
      'Maze.moveForward(); Maze.moveForward(); Maze.moveForward(); Maze.moveForward(); Maze.moveForward();';
    const res = simulateMazeProgram(level, unrolled, {
      userBlockCount: 5,
      extraTopBlocks: false,
      hasEmptyContainerBlock: false,
      usedBlockTypes: new Set(['maze_moveForward']),
    });
    expect(res.succeeded).toBe(true);
    expect(res.isPass).toBe(false);
    expect(res.testResult).toBe(TestResults.MISSING_BLOCK_FINISHED);
    expect(res.missingRequired).toContain('repeat N times');
  });

  it('terminates infinite loops after MAX_EXECUTION_TICKS (1000)', () => {
    const level = getLevel('grade34', 10);
    const infiniteLoop = `while (Maze.notDone()) { Maze.checkTimeout(); Maze.turnLeft(); }`;
    const res = simulateMazeProgram(level, infiniteLoop, {
      userBlockCount: 2,
      extraTopBlocks: false,
      hasEmptyContainerBlock: false,
      usedBlockTypes: new Set(['maze_forever', 'maze_turnLeft', 'maze_moveForward']),
    });
    expect(res.succeeded).toBe(false);
    expect(res.timedOut).toBe(true);
    expect(res.stepsExecuted).toBe(MAX_EXECUTION_TICKS);
  });

  it('detects obstacle vs wall collisions accurately', () => {
    const level = getLevel('grade34', 5);
    const hitObstacle = `Maze.moveForward();`;
    const resObs = simulateMazeProgram(level, hitObstacle, {
      userBlockCount: 1,
      extraTopBlocks: false,
      hasEmptyContainerBlock: false,
      usedBlockTypes: new Set(['maze_moveForward', 'maze_turnLeft', 'maze_turnRight']),
    });
    expect(resObs.crashed).toBe(true);
    expect(resObs.crashReason).toBe('obstacle');

    const hitWall = `Maze.turnLeft(); Maze.moveForward();`;
    const resWall = simulateMazeProgram(level, hitWall, {
      userBlockCount: 2,
      extraTopBlocks: false,
      hasEmptyContainerBlock: false,
      usedBlockTypes: new Set(['maze_moveForward', 'maze_turnLeft', 'maze_turnRight']),
    });
    expect(resWall.crashed).toBe(true);
    expect(resWall.crashReason).toBe('wall');
  });

  it('blocks execution immediately when extra top-level blocks exist', () => {
    const level = getLevel('grade34', 1);
    const guide = getAdminLevelGuide('grade34', 1);
    const res = simulateMazeProgram(level, guide.verifiedOptimalProgram, {
      userBlockCount: 3,
      extraTopBlocks: true,
      hasEmptyContainerBlock: false,
      usedBlockTypes: new Set(['maze_moveForward']),
    });
    expect(res.isPass).toBe(false);
    expect(res.testResult).toBe(TestResults.EXTRA_TOP_BLOCKS_FAIL);
    expect(res.actions.length).toBe(0);
  });
});
