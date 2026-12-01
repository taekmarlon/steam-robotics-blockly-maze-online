import { LevelDef } from '../types';

/**
 * GRADE 3-4: "ROBO BUILDERS — CIRCUIT TRACK"
 * 100% faithful reverse-engineering of studio.code.org/hoc/1 through /hoc/20
 * (apps/src/maze/levels.js: 2_2, 2_1, 2_2_5, 2_3..2_14 + custom scrat 16..20.level)
 * remixed into STEAM Robotics & Coding Education zones:
 *  - Levels 1–11: Gear Workshop (Volt Rover)
 *  - Levels 12–15: Sensor Factory (Circuit Bot)
 *  - Levels 16–20: Cryo-Circuit Vault (Cryo Bot)
 */
export const GRADE_34_LEVELS: LevelDef[] = [
  // HOC 1 -> blockly:Maze:2_2 (ideal=3 incl when_run -> 2 user blocks)
  {
    id: 'grade34-1',
    category: 'grade34',
    levelNumber: 1,
    sourceRef: 'blockly:Maze:2_2',
    title: 'First Drive Command',
    concept: 'sequencing',
    skin: 'volt_rover',
    instructions:
      'Power up Volt Rover! Stack 2 "move forward" blocks together and press "Run" to reach the Energy Core.',
    playerHintBlocks: ['maze_moveForward'],
    playerHintNudge:
      'Trace the circuit path from the robot headlight and check which turns keep you clear of hazards.',
    idealUserBlocks: 2,
    startDirection: 2, // SOUTH
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 2, 0, 0, 0, 0],
      [0, 0, 0, 1, 0, 0, 0, 0],
      [0, 0, 0, 3, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
    ],
    toolbox: ['maze_moveForward', 'maze_turnLeft', 'maze_turnRight'],
    requiredBlocks: [{ type: 'maze_moveForward', label: 'move forward' }],
    startBlocksXml: `<block type="maze_moveForward" />`,
    stepModeEnabled: false,
    stepSpeed: 5,
  },
  // HOC 2 -> blockly:Maze:2_1 (ideal=4 -> 3 user blocks)
  {
    id: 'grade34-2',
    category: 'grade34',
    levelNumber: 2,
    sourceRef: 'blockly:Maze:2_1',
    title: 'Straight Circuit Track',
    concept: 'sequencing',
    skin: 'volt_rover',
    instructions:
      'The Energy Core is 3 tiles straight ahead. Program Volt Rover to roll straight across the circuit track!',
    playerHintBlocks: ['maze_moveForward'],
    playerHintNudge:
      'Trace the circuit path from the robot headlight and check which turns keep you clear of hazards.',
    idealUserBlocks: 3,
    startDirection: 1, // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 2, 1, 1, 3, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
    ],
    toolbox: ['maze_moveForward', 'maze_turnLeft', 'maze_turnRight'],
    requiredBlocks: [{ type: 'maze_moveForward', label: 'move forward' }],
    startBlocksXml: `<block type="maze_moveForward" />`,
    stepModeEnabled: false,
    stepSpeed: 5,
  },
  // HOC 3 -> blockly:Maze:2_2_5 (ideal=5 -> 4 user blocks)
  {
    id: 'grade34-3',
    category: 'grade34',
    levelNumber: 3,
    sourceRef: 'blockly:Maze:2_2_5',
    title: 'Right Turn Servo',
    concept: 'sequencing',
    skin: 'volt_rover',
    instructions:
      'Trace the circuit path and steer Volt Rover to the Energy Core. Watch out for the High-Voltage Coils!',
    playerHintBlocks: ['maze_turnRight', 'maze_moveForward'],
    playerHintNudge:
      'Trace the circuit path from the robot headlight and check which turns keep you clear of hazards.',
    idealUserBlocks: 4,
    startDirection: 1, // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 4, 0, 0, 0],
      [0, 0, 2, 1, 1, 0, 0, 0],
      [0, 0, 4, 0, 3, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
    ],
    toolbox: ['maze_moveForward', 'maze_turnLeft', 'maze_turnRight'],
    requiredBlocks: [
      { type: 'maze_moveForward', label: 'move forward' },
      { type: 'maze_turnRight', label: 'turn right' },
    ],
    startBlocksXml: `<block type="maze_moveForward" />`,
    stepModeEnabled: false,
    stepSpeed: 5,
  },
  // HOC 4 -> blockly:Maze:2_3 (ideal=6 -> 5 user blocks)
  {
    id: 'grade34-4',
    category: 'grade34',
    levelNumber: 4,
    sourceRef: 'blockly:Maze:2_3',
    title: 'Zig-Zag Calibration',
    concept: 'sequencing',
    skin: 'volt_rover',
    instructions:
      'Guide Volt Rover around the High-Voltage Coil using both left and right servo turns!',
    playerHintBlocks: ['maze_turnRight', 'maze_turnLeft'],
    playerHintNudge:
      'Trace the circuit path from the robot headlight and check which turns keep you clear of hazards.',
    idealUserBlocks: 5,
    startDirection: 1, // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 4, 1, 3, 0, 0, 0],
      [0, 0, 2, 1, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
    ],
    toolbox: ['maze_moveForward', 'maze_turnLeft', 'maze_turnRight'],
    requiredBlocks: [
      { type: 'maze_moveForward', label: 'move forward' },
      { type: 'maze_turnLeft', label: 'turn left' },
      { type: 'maze_turnRight', label: 'turn right' },
    ],
    startBlocksXml: `<block type="maze_moveForward" />`,
    stepModeEnabled: false,
    stepSpeed: 5,
  },
  // HOC 5 -> blockly:Maze:2_4 (ideal=9 -> 8 user blocks)
  {
    id: 'grade34-5',
    category: 'grade34',
    levelNumber: 5,
    sourceRef: 'blockly:Maze:2_4',
    title: 'Hazard Bypass Detour',
    concept: 'sequencing',
    skin: 'volt_rover',
    instructions:
      'A High-Voltage Coil blocks the front path! Turn first and drive underneath to dock with the Energy Core.',
    playerHintBlocks: ['maze_turnRight', 'maze_turnLeft'],
    playerHintNudge:
      'Trace the circuit path from the robot headlight and check which turns keep you clear of hazards.',
    idealUserBlocks: 8,
    startDirection: 1, // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 2, 4, 0, 3, 0, 0],
      [0, 0, 1, 1, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
    ],
    toolbox: ['maze_moveForward', 'maze_turnLeft', 'maze_turnRight'],
    requiredBlocks: [
      { type: 'maze_moveForward', label: 'move forward' },
      { type: 'maze_turnLeft', label: 'turn left' },
      { type: 'maze_turnRight', label: 'turn right' },
    ],
    stepModeEnabled: false,
    stepSpeed: 5,
  },
  // HOC 6 -> blockly:Maze:2_5 (ideal=3 -> 2 user blocks)
  {
    id: 'grade34-6',
    category: 'grade34',
    levelNumber: 6,
    sourceRef: 'blockly:Maze:2_5',
    title: 'Turbo Repeat Loop',
    concept: 'counted_loops',
    skin: 'volt_rover',
    instructions:
      'There is a way to reach the Energy Core using only 2 blocks! Use the new "repeat 5 times" loop block.',
    playerHintBlocks: ['controls_repeat', 'maze_moveForward'],
    playerHintNudge:
      'Find the shortest repeating action pattern and wrap it inside a Repeat loop.',
    idealUserBlocks: 2,
    startDirection: 1, // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 2, 1, 1, 1, 1, 3, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
    ],
    toolbox: [
      'maze_moveForward',
      'maze_turnLeft',
      'maze_turnRight',
      'controls_repeat',
    ],
    requiredBlocks: [
      { type: 'maze_moveForward', label: 'move forward' },
      { type: 'controls_repeat', label: 'repeat N times' },
    ],
    stepModeEnabled: false,
    stepSpeed: 5,
  },
  // HOC 7 -> blockly:Maze:2_6 (ideal=4 -> 3 user blocks)
  {
    id: 'grade34-7',
    category: 'grade34',
    levelNumber: 7,
    sourceRef: 'blockly:Maze:2_6',
    title: 'Align and Loop',
    concept: 'counted_loops',
    skin: 'volt_rover',
    instructions:
      'Try to reach the Energy Core using only 3 blocks! Remember to face the right direction before looping.',
    playerHintBlocks: ['controls_repeat', 'maze_turnRight'],
    playerHintNudge:
      'Find the shortest repeating action pattern and wrap it inside a Repeat loop.',
    idealUserBlocks: 3,
    startDirection: 1, // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 2, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 0, 0, 3, 0, 0, 0],
    ],
    toolbox: [
      'maze_moveForward',
      'maze_turnLeft',
      'maze_turnRight',
      'controls_repeat',
    ],
    requiredBlocks: [
      { type: 'maze_turnRight', label: 'turn right' },
      { type: 'maze_moveForward', label: 'move forward' },
      { type: 'controls_repeat', label: 'repeat N times' },
    ],
    stepModeEnabled: false,
    stepSpeed: 5,
  },
  // HOC 8 -> blockly:Maze:2_7 (ideal=6 -> 5 user blocks)
  {
    id: 'grade34-8',
    category: 'grade34',
    levelNumber: 8,
    sourceRef: 'blockly:Maze:2_7',
    title: 'Double Loop Corridor',
    concept: 'counted_loops',
    skin: 'volt_rover',
    instructions:
      'Reach the Energy Core using the fewest number of blocks (5). Try using two "repeat" blocks with a turn in between!',
    playerHintBlocks: ['controls_repeat', 'maze_turnLeft'],
    playerHintNudge:
      'Find the shortest repeating action pattern and wrap it inside a Repeat loop.',
    idealUserBlocks: 5,
    startDirection: 1, // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 3, 0],
      [0, 0, 0, 0, 0, 0, 1, 0],
      [0, 0, 0, 0, 0, 0, 1, 0],
      [0, 0, 0, 0, 0, 0, 1, 0],
      [0, 0, 0, 0, 0, 0, 1, 0],
      [0, 0, 2, 1, 1, 1, 1, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
    ],
    toolbox: [
      'maze_moveForward',
      'maze_turnLeft',
      'maze_turnRight',
      'controls_repeat',
    ],
    requiredBlocks: [
      { type: 'maze_moveForward', label: 'move forward' },
      { type: 'controls_repeat', label: 'repeat N times' },
      { type: 'maze_turnLeft', label: 'turn left' },
    ],
    stepModeEnabled: false,
    stepSpeed: 5,
  },
  // HOC 9 -> blockly:Maze:2_8 (ideal=5 -> 4 user blocks, locked repeat(3) starter)
  {
    id: 'grade34-9',
    category: 'grade34',
    levelNumber: 9,
    sourceRef: 'blockly:Maze:2_8',
    title: 'Locked Loop Pattern',
    concept: 'counted_loops',
    skin: 'volt_rover',
    instructions:
      'Locked grey blocks cannot be deleted! Solve this U-track using the locked "repeat 3 times" block. Think about a repeating pattern of 2 moves and 1 turn.',
    playerHintBlocks: ['controls_repeat', 'maze_turnRight'],
    playerHintNudge:
      'Find the shortest repeating action pattern and wrap it inside a Repeat loop.',
    idealUserBlocks: 4,
    startDirection: 1, // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 2, 1, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 3, 1, 1, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
    ],
    toolbox: [
      'maze_moveForward',
      'maze_turnLeft',
      'maze_turnRight',
      'controls_repeat',
    ],
    requiredBlocks: [
      { type: 'maze_moveForward', label: 'move forward' },
      { type: 'controls_repeat', label: 'repeat N times' },
      { type: 'maze_turnRight', label: 'turn right' },
    ],
    startBlocksXml: `<block type="controls_repeat" editable="false" deletable="false"><field name="TIMES">3</field></block>`,
    hasLockedBlocks: true,
    stepModeEnabled: false,
    stepSpeed: 5,
  },
  // HOC 10 -> blockly:Maze:2_9 (ideal=3 -> 2 user blocks, identical map to HOC 6!)
  {
    id: 'grade34-10',
    category: 'grade34',
    levelNumber: 10,
    sourceRef: 'blockly:Maze:2_9',
    title: 'Repeat Until Energy Core',
    concept: 'until_loops',
    skin: 'volt_rover',
    instructions:
      'Meet the new "repeat until goal" block! It keeps repeating automatically until Volt Rover reaches the Energy Core.',
    playerHintBlocks: ['maze_forever', 'maze_moveForward'],
    playerHintNudge:
      'Find one repeating cycle that moves closer to the Energy Core until arrival.',
    idealUserBlocks: 2,
    startDirection: 1, // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 2, 1, 1, 1, 1, 3, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
    ],
    toolbox: [
      'maze_moveForward',
      'maze_turnLeft',
      'maze_turnRight',
      'maze_forever',
    ],
    requiredBlocks: [
      { type: 'maze_moveForward', label: 'move forward' },
      { type: 'maze_forever', label: 'repeat until goal' },
    ],
    stepModeEnabled: false,
    stepSpeed: 5,
  },
  // HOC 11 -> blockly:Maze:2_10 (ideal=5 -> 4 user blocks)
  {
    id: 'grade34-11',
    category: 'grade34',
    levelNumber: 11,
    sourceRef: 'blockly:Maze:2_10',
    title: 'Mirror Loop Mastery',
    concept: 'until_loops',
    skin: 'volt_rover',
    instructions:
      'One more Gear Workshop mission! Can you navigate this mirrored U-circuit in just 4 blocks?',
    playerHintBlocks: ['maze_forever', 'maze_turnLeft'],
    playerHintNudge:
      'Find one repeating cycle that moves closer to the Energy Core until arrival.',
    idealUserBlocks: 4,
    startDirection: 1, // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 3, 1, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 2, 1, 1, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
    ],
    toolbox: [
      'maze_moveForward',
      'maze_turnLeft',
      'maze_turnRight',
      'maze_forever',
    ],
    requiredBlocks: [
      { type: 'maze_moveForward', label: 'move forward' },
      { type: 'maze_turnLeft', label: 'turn left' },
      { type: 'maze_forever', label: 'repeat until goal' },
    ],
    stepModeEnabled: false,
    stepSpeed: 5,
  },
  // HOC 12 -> blockly:Maze:2_11 (ideal=6 -> 5 user blocks, pvz -> circuit_bot)
  {
    id: 'grade34-12',
    category: 'grade34',
    levelNumber: 12,
    sourceRef: 'blockly:Maze:2_11',
    title: 'Staircase Step-Cycle',
    concept: 'until_loops',
    skin: 'circuit_bot',
    instructions:
      'Welcome to the Sensor Factory! Climb the entire diagonal circuit staircase to the Power Node using only 5 blocks.',
    playerHintBlocks: ['maze_forever', 'maze_turnRight'],
    playerHintNudge:
      'Find one repeating cycle that moves closer to the Energy Core until arrival.',
    idealUserBlocks: 5,
    startDirection: 1, // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 1],
      [0, 0, 0, 0, 0, 0, 3, 1],
      [0, 0, 0, 0, 0, 1, 1, 0],
      [0, 0, 0, 0, 1, 1, 0, 0],
      [0, 0, 0, 1, 1, 0, 0, 0],
      [0, 0, 1, 1, 0, 0, 0, 0],
      [0, 1, 1, 0, 0, 0, 0, 0],
      [2, 1, 0, 0, 0, 0, 0, 0],
    ],
    toolbox: [
      'maze_moveForward',
      'maze_turnLeft',
      'maze_turnRight',
      'maze_forever',
    ],
    requiredBlocks: [
      { type: 'maze_moveForward', label: 'move forward' },
      { type: 'maze_forever', label: 'repeat until goal' },
      { type: 'maze_turnLeft', label: 'turn left' },
      { type: 'maze_turnRight', label: 'turn right' },
    ],
    stepModeEnabled: false,
    stepSpeed: 3,
  },
  // HOC 13 -> blockly:Maze:2_12 (ideal=6 -> 5 user blocks, hazard directly ahead!)
  {
    id: 'grade34-13',
    category: 'grade34',
    levelNumber: 13,
    sourceRef: 'blockly:Maze:2_12',
    title: 'Laser-Guarded Descent',
    concept: 'until_loops',
    skin: 'circuit_bot',
    instructions:
      'Similar staircase, tricky twist: a Laser Turret sits right in front of Circuit Bot! Solve it in only 5 blocks.',
    playerHintBlocks: ['maze_forever', 'maze_turnRight'],
    playerHintNudge:
      'Find one repeating cycle that moves closer to the Energy Core until arrival.',
    idealUserBlocks: 5,
    startDirection: 1, // EAST
    map: [
      [1, 0, 0, 0, 0, 0, 0, 0],
      [1, 2, 4, 0, 0, 0, 0, 0],
      [0, 1, 1, 0, 0, 0, 0, 0],
      [0, 0, 1, 1, 0, 0, 0, 0],
      [0, 0, 0, 1, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 1, 3, 0],
      [0, 0, 0, 0, 0, 0, 1, 1],
    ],
    toolbox: [
      'maze_moveForward',
      'maze_turnLeft',
      'maze_turnRight',
      'maze_forever',
    ],
    requiredBlocks: [
      { type: 'maze_moveForward', label: 'move forward' },
      { type: 'maze_forever', label: 'repeat until goal' },
      { type: 'maze_turnLeft', label: 'turn left' },
      { type: 'maze_turnRight', label: 'turn right' },
    ],
    stepModeEnabled: false,
    stepSpeed: 3,
  },
  // HOC 14 -> blockly:Maze:2_13 (ideal=5 -> 4 user blocks, locked skeleton!)
  {
    id: 'grade34-14',
    category: 'grade34',
    levelNumber: 14,
    sourceRef: 'blockly:Maze:2_13',
    title: 'Meet the Path Sensor (If)',
    concept: 'conditionals_if',
    skin: 'circuit_bot',
    instructions:
      'Use the new "if path to the left" sensor block so Circuit Bot decides when to turn! Hint: you only need 1 block here—study how the loop and sensor work together.',
    playerHintBlocks: ['maze_turnLeft'],
    playerHintNudge:
      'Combine a goal loop with a side sensor check — watch the dropdown direction carefully.',
    idealUserBlocks: 4,
    startDirection: 1, // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 3, 0, 0],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 0, 0, 2, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 4, 0, 0],
    ],
    toolbox: [
      'maze_moveForward',
      'maze_turnLeft',
      'maze_turnRight',
      'maze_forever',
      'maze_if_left',
    ],
    requiredBlocks: [{ type: 'maze_turnLeft', label: 'turn left' }],
    startBlocksXml: `<block type="maze_forever" editable="false" deletable="false"><statement name="DO"><block type="maze_moveForward" editable="false" deletable="false"><next><block type="maze_if" editable="false" deletable="false"><field name="DIR">isPathLeft</field></block></next></block></statement></block>`,
    hasLockedBlocks: true,
    stepModeEnabled: false,
    stepSpeed: 5,
  },
  // HOC 15 -> blockly:Maze:2_14 (ideal=5 -> 4 user blocks, decoy branches!)
  {
    id: 'grade34-15',
    category: 'grade34',
    levelNumber: 15,
    sourceRef: 'blockly:Maze:2_14',
    title: 'Right-Sensor Navigation',
    concept: 'conditionals_if',
    skin: 'circuit_bot',
    instructions:
      'Now build it yourself! Combine "repeat until goal" with an "if path to the right" sensor to ignore the left-side laser decoys.',
    playerHintBlocks: ['maze_if_right', 'maze_forever'],
    playerHintNudge:
      'Combine a goal loop with a side sensor check — watch the dropdown direction carefully.',
    idealUserBlocks: 4,
    startDirection: 1, // EAST
    map: [
      [0, 0, 0, 4, 0, 0, 0, 0],
      [0, 0, 0, 1, 0, 1, 0, 0],
      [0, 0, 2, 1, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 0, 0, 0, 0, 1, 1, 4],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 3, 1, 1, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
    ],
    toolbox: [
      'maze_moveForward',
      'maze_turnLeft',
      'maze_turnRight',
      'maze_forever',
      'maze_if_right',
    ],
    requiredBlocks: [
      { type: 'maze_moveForward', label: 'move forward' },
      { type: 'maze_turnRight', label: 'turn right' },
      { type: 'maze_if_right', label: 'if path to the right' },
      { type: 'maze_forever', label: 'repeat until goal' },
    ],
    stepModeEnabled: false,
    stepSpeed: 2,
  },
  // HOC 16 -> custom scrat 16.level (ideal=5 -> 4 user blocks, step_mode=1)
  {
    id: 'grade34-16',
    category: 'grade34',
    levelNumber: 16,
    sourceRef: 'custom/maze/scrat 16.level',
    title: 'Cryo Vault Spiral Left',
    concept: 'conditionals_if',
    skin: 'cryo_bot',
    instructions:
      'Enter the Cryo-Circuit Vault! Use an "if" sensor block inside a loop to spiral inward to the Quantum Chip in just 4 blocks. Step debugger is now unlocked!',
    playerHintBlocks: ['maze_if_left', 'maze_forever'],
    playerHintNudge:
      'Combine a goal loop with a side sensor check — watch the dropdown direction carefully.',
    idealUserBlocks: 4,
    startDirection: 3, // WEST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 1, 1, 1, 1, 1, 2, 0],
      [0, 1, 0, 0, 0, 0, 0, 0],
      [0, 1, 0, 0, 0, 0, 0, 0],
      [0, 1, 0, 0, 3, 1, 1, 0],
      [0, 1, 0, 0, 0, 0, 1, 0],
      [0, 1, 1, 1, 1, 1, 1, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
    ],
    toolbox: [
      'maze_moveForward',
      'maze_turnLeft',
      'maze_turnRight',
      'maze_forever',
      'maze_if_left',
    ],
    requiredBlocks: [
      { type: 'maze_forever', label: 'repeat until goal' },
      { type: 'maze_if_left', label: 'if path to the left' },
      { type: 'maze_turnLeft', label: 'turn left' },
      { type: 'maze_moveForward', label: 'move forward' },
    ],
    stepModeEnabled: true,
    stepSpeed: 2,
  },
  // HOC 17 -> custom scrat 17.level (ideal=5 -> 4 user blocks, dropdown edit test!)
  {
    id: 'grade34-17',
    category: 'grade34',
    levelNumber: 17,
    sourceRef: 'custom/maze/scrat 17.level',
    title: 'Sensor Dropdown Calibration',
    concept: 'conditionals_if',
    skin: 'cryo_bot',
    instructions:
      'Practice again—this vault spirals the opposite way! Change the "if" block dropdown to check the RIGHT sensor.',
    playerHintBlocks: ['maze_if_right', 'maze_forever'],
    playerHintNudge:
      'Combine a goal loop with a side sensor check — watch the dropdown direction carefully.',
    idealUserBlocks: 4,
    startDirection: 2, // SOUTH
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 2, 0, 0],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 1, 1, 3, 0, 1, 0, 0],
      [0, 1, 0, 0, 0, 1, 0, 0],
      [0, 1, 1, 1, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
    ],
    toolbox: [
      'maze_moveForward',
      'maze_turnLeft',
      'maze_turnRight',
      'maze_forever',
      'maze_if_left', // Authentic HOC 17 quirk: toolbox starts on isPathLeft, student switches dropdown to isPathRight!
    ],
    requiredBlocks: [
      { type: 'maze_forever', label: 'repeat until goal' },
      { type: 'maze_moveForward', label: 'move forward' },
      { type: 'maze_if_right', label: 'if path to the right' },
      { type: 'maze_turnRight', label: 'turn right' },
    ],
    stepModeEnabled: true,
    stepSpeed: 2,
  },
  // HOC 18 -> custom scrat 18.level (ideal=5 -> 4 user blocks, introduces if-else)
  {
    id: 'grade34-18',
    category: 'grade34',
    levelNumber: 18,
    sourceRef: 'custom/maze/scrat 18.level',
    title: 'If-Else Decision Engine',
    concept: 'conditionals_ifelse',
    skin: 'cryo_bot',
    instructions:
      'The "if-else" block checks a condition and does one action OR another. Use "if path ahead" to ignore the dead-end side branches!',
    playerHintBlocks: ['maze_ifElse', 'maze_forever'],
    playerHintNudge:
      'Use If-Else to keep moving forward whenever clear, and turn only when blocked.',
    idealUserBlocks: 4,
    startDirection: 1, // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 1, 0, 0, 0, 0, 0],
      [3, 1, 1, 1, 1, 1, 1, 0],
      [0, 0, 0, 1, 0, 0, 1, 0],
      [0, 0, 0, 1, 0, 0, 1, 0],
      [0, 0, 0, 0, 0, 2, 1, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
    ],
    toolbox: [
      'maze_moveForward',
      'maze_turnLeft',
      'maze_turnRight',
      'maze_forever',
      'maze_ifElse',
    ],
    requiredBlocks: [
      { type: 'maze_forever', label: 'repeat until goal' },
      { type: 'maze_ifElse', label: 'if-else path' },
      { type: 'maze_moveForward', label: 'move forward' },
      { type: 'maze_turnLeft', label: 'turn left' },
    ],
    stepModeEnabled: true,
    stepSpeed: 2,
  },
  // HOC 19 -> custom scrat 19.level (ideal=5 -> 4 user blocks, 5 decoys)
  {
    id: 'grade34-19',
    category: 'grade34',
    levelNumber: 19,
    sourceRef: 'custom/maze/scrat 19.level',
    title: 'Decoy Corridor Challenge',
    concept: 'conditionals_ifelse',
    skin: 'cryo_bot',
    instructions:
      'One more practice with "if-else"! There are 5 decoy side branches—can you pass on your first try?',
    playerHintBlocks: ['maze_ifElse', 'maze_forever'],
    playerHintNudge:
      'Use If-Else to keep moving forward whenever clear, and turn only when blocked.',
    idealUserBlocks: 4,
    startDirection: 1, // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0],
      [0, 2, 1, 1, 1, 1, 1, 0],
      [0, 0, 1, 0, 0, 0, 1, 0],
      [0, 0, 0, 0, 0, 0, 1, 0],
      [0, 0, 1, 0, 0, 1, 1, 0],
      [0, 1, 3, 1, 1, 1, 1, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
    ],
    toolbox: [
      'maze_moveForward',
      'maze_turnLeft',
      'maze_turnRight',
      'maze_forever',
      'maze_ifElse',
    ],
    requiredBlocks: [
      { type: 'maze_forever', label: 'repeat until goal' },
      { type: 'maze_ifElse', label: 'if-else path' },
      { type: 'maze_moveForward', label: 'move forward' },
      { type: 'maze_turnRight', label: 'turn right' },
    ],
    stepModeEnabled: true,
    stepSpeed: 2,
  },
  // HOC 20 -> custom scrat 20.level (ideal=7 -> 6 user blocks, locked nested if-else skeleton!)
  {
    id: 'grade34-20',
    category: 'grade34',
    levelNumber: 20,
    sourceRef: 'custom/maze/scrat 20.level',
    title: 'Autonomous Maze Solver',
    concept: 'conditionals_ifelse',
    skin: 'cryo_bot',
    instructions:
      'Final Mission! Add just 3 action blocks into the locked AI logic tree so Cryo Bot can solve ANY winding corridor with both left and right turns!',
    playerHintBlocks: ['maze_turnRight', 'maze_turnLeft'],
    playerHintNudge:
      'Use If-Else to keep moving forward whenever clear, and turn only when blocked.',
    idealUserBlocks: 6,
    startDirection: 0, // NORTH
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 3, 0, 0, 0, 0, 0],
      [0, 0, 1, 1, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 1, 1, 1, 0, 1, 0, 0],
      [0, 1, 0, 1, 1, 1, 0, 0],
      [0, 2, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
    ],
    toolbox: [
      'maze_moveForward',
      'maze_turnLeft',
      'maze_turnRight',
      'maze_forever',
      'maze_ifElse',
    ],
    requiredBlocks: [
      { type: 'maze_moveForward', label: 'move forward' },
      { type: 'maze_turnRight', label: 'turn right' },
      { type: 'maze_turnLeft', label: 'turn left' },
    ],
    startBlocksXml: `<block type="maze_forever" editable="false" deletable="false"><statement name="DO"><block type="maze_ifElse" editable="false" deletable="false"><field name="DIR">isPathForward</field><statement name="ELSE"><block type="maze_ifElse" editable="false" deletable="false"><field name="DIR">isPathRight</field></block></statement></block></statement></block>`,
    hasLockedBlocks: true,
    stepModeEnabled: true,
    stepSpeed: 2,
  },
];
