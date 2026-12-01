import { CategoryMeta, ConceptTag, GradeCategory, LevelDef } from '../types';
import { GRADE_12_LEVELS } from './grade12';
import { GRADE_34_LEVELS } from './grade34';
import { GRADE_56_LEVELS } from './grade56';

export const CATEGORY_LIST: CategoryMeta[] = [
  {
    id: 'grade12',
    name: 'Spark Bots',
    gradeLabel: 'Grade 1–2',
    subtitle: 'Junior Robotics Explorers',
    ageRange: 'Ages 6–8',
    accentColor: '#F7B928',
    badgeColor: '#5BB875',
    robotName: 'Sparky Rover',
    blockScale: 1.12,
    showCodeByDefault: false,
    showCompass: true,
    description:
      'Large icon-friendly coding blocks, compass guides, step-by-step playback from Level 1, and scaffolded robotics puzzles building from sequencing into smart sensors.',
    highlights: [
      '20 Junior-tuned puzzles (Sequencing → Loops → Guided Sensors)',
      'Big tactile blocks + visual compass & Step debugger',
      'Locked helper frames on milestone levels',
    ],
  },
  {
    id: 'grade34',
    name: 'Robo Builders',
    gradeLabel: 'Grade 3–4',
    subtitle: 'Classic 20-Level Blockly Maze',
    ageRange: 'Ages 8–10',
    accentColor: '#29B5E8',
    badgeColor: '#29B5E8',
    robotName: 'Volt / Circuit / Cryo Bot',
    blockScale: 1.0,
    showCodeByDefault: false,
    showCompass: false,
    description:
      'The complete reverse-engineered 20-level Blockly Maze progression remixed for STEAM Robotics—mastering sequencing, counted loops, sentinel loops, if, and nested if-else logic.',
    highlights: [
      'Exact 20-level Classic Maze geometry & par scoring',
      '3 Robotics Arenas: Gear Workshop → Sensor Factory → Cryo Vault',
      'On-demand JavaScript Show Code & Step debugger',
    ],
  },
  {
    id: 'grade56',
    name: 'Cyber Engineers',
    gradeLabel: 'Grade 5–6',
    subtitle: 'Autonomous Robotics Challenge',
    ageRange: 'Ages 10–12',
    accentColor: '#E9356D',
    badgeColor: '#E9356D',
    robotName: 'Mecha Drone',
    blockScale: 0.94,
    showCodeByDefault: true,
    showCompass: false,
    description:
      'Competitive robotics track featuring nested counted loops, dual left/right sensors, plasma decoy grids, live JavaScript preview, and unassisted autonomous maze solvers.',
    highlights: [
      '20 Advanced missions with zero hand-holding skeletons',
      'Nested loops, dual sensors & 32-step championship labyrinth',
      'Live JavaScript preview & strict optimal efficiency par',
    ],
  },
];

export const CATEGORY_MAP: Record<GradeCategory, CategoryMeta> = {
  grade12: CATEGORY_LIST[0],
  grade34: CATEGORY_LIST[1],
  grade56: CATEGORY_LIST[2],
};

export const LEVELS_BY_CATEGORY: Record<GradeCategory, LevelDef[]> = {
  grade12: GRADE_12_LEVELS,
  grade34: GRADE_34_LEVELS,
  grade56: GRADE_56_LEVELS,
};

export const CONCEPT_LABELS: Record<ConceptTag, string> = {
  sequencing: 'Sequencing & Turns',
  counted_loops: 'Counted Loops (Repeat N)',
  until_loops: 'Goal Loops (Repeat Until)',
  conditionals_if: 'Path Sensors (If)',
  conditionals_ifelse: 'Autonomous Logic (If-Else)',
};

export function getLevelsForCategory(category: GradeCategory): LevelDef[] {
  return LEVELS_BY_CATEGORY[category];
}

export function getLevel(
  category: GradeCategory,
  levelNumber: number
): LevelDef {
  const levels = LEVELS_BY_CATEGORY[category];
  const found = levels.find((l) => l.levelNumber === levelNumber);
  if (!found) {
    throw new Error(`Level ${levelNumber} not found in category ${category}`);
  }
  return found;
}
