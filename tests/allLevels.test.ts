import { describe, expect, it } from 'vitest';
import { getAdminLevelGuide } from '../server/adminSolutions';
import { LEVELS_BY_CATEGORY } from '../src/shared/levels';
import { simulateMazeProgram } from '../src/shared/mazeEngine';
import { GradeCategory, TestResults } from '../src/shared/types';

describe('Complete 60-Level Curriculum & Role-Separated Hint Verification', () => {
  const categories: GradeCategory[] = ['grade12', 'grade34', 'grade56'];

  for (const category of categories) {
    describe(`Category: ${category}`, () => {
      const levels = LEVELS_BY_CATEGORY[category];

      it('contains exactly 20 sequentially numbered levels with partial player hints only', () => {
        expect(levels).toHaveLength(20);
        levels.forEach((lvl, idx) => {
          expect(lvl.levelNumber).toBe(idx + 1);
          expect(lvl.map).toHaveLength(8);
          lvl.map.forEach((row) => expect(row).toHaveLength(8));

          // Player-facing LevelDef MUST ONLY show 1-2 key blocks, NEVER full solutions
          expect(lvl.playerHintBlocks.length).toBeGreaterThanOrEqual(1);
          expect(lvl.playerHintBlocks.length).toBeLessThanOrEqual(2);
          expect(lvl.playerHintNudge.length).toBeGreaterThan(10);
          expect((lvl as unknown as Record<string, unknown>).verifiedOptimalProgram).toBeUndefined();
          expect((lvl as unknown as Record<string, unknown>).hint).toBeUndefined();
        });
      });

      for (const level of levels) {
        it(`Level ${level.levelNumber} (${level.title}) admin solution solves optimally in ${level.idealUserBlocks} blocks`, () => {
          const guide = getAdminLevelGuide(category, level.levelNumber);
          expect(guide.completeHint.length).toBeGreaterThan(8);
          expect(guide.optimalBlockRecipe.length).toBeGreaterThan(5);

          const usedTypes = new Set<string>(
            level.requiredBlocks.map((r) => r.type)
          );
          const result = simulateMazeProgram(
            level,
            guide.verifiedOptimalProgram,
            {
              userBlockCount: level.idealUserBlocks,
              extraTopBlocks: false,
              hasEmptyContainerBlock: false,
              usedBlockTypes: usedTypes,
            }
          );

          expect(result.runtimeError).toBeUndefined();
          expect(result.timedOut).toBe(false);
          expect(result.crashed).toBe(false);
          expect(result.succeeded).toBe(true);
          expect(result.isOptimal).toBe(true);
          expect(result.testResult).toBe(TestResults.ALL_PASS);
        });
      }
    });
  }
});
