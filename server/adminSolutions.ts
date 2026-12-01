import { AdminLevelGuide, GradeCategory } from '../src/shared/types';

/**
 * SERVER-ONLY Admin / Teacher / Host Complete Hints & Optimal Solutions.
 * NEVER import this file from browser client code (src/).
 * Served exclusively through PIN-authenticated /api/admin/* endpoints.
 */
export const ADMIN_LEVEL_GUIDES: Record<string, AdminLevelGuide> = {
  "grade12-1": {
    "levelId": "grade12-1",
    "category": "grade12",
    "levelNumber": 1,
    "title": "Wake Up Sparky!",
    "idealUserBlocks": 2,
    "completeHint": "Drag \"move forward\" and connect it under the first block, then tap Run!",
    "optimalBlockRecipe": "move forward; move forward;",
    "verifiedOptimalProgram": "Maze.moveForward(); Maze.moveForward();"
  },
  "grade12-2": {
    "levelId": "grade12-2",
    "category": "grade12",
    "levelNumber": 2,
    "title": "Three Steps Across",
    "idealUserBlocks": 3,
    "completeHint": "Add 2 more \"move forward\" blocks so there are 3 in a row.",
    "optimalBlockRecipe": "move forward; move forward; move forward;",
    "verifiedOptimalProgram": "Maze.moveForward(); Maze.moveForward(); Maze.moveForward();"
  },
  "grade12-3": {
    "levelId": "grade12-3",
    "category": "grade12",
    "levelNumber": 3,
    "title": "First Right Turn",
    "idealUserBlocks": 4,
    "completeHint": "Move forward, move forward, turn right, move forward.",
    "optimalBlockRecipe": "move forward; move forward; turn right; move forward;",
    "verifiedOptimalProgram": "Maze.moveForward(); Maze.moveForward(); Maze.turnRight(); Maze.moveForward();"
  },
  "grade12-4": {
    "levelId": "grade12-4",
    "category": "grade12",
    "levelNumber": 4,
    "title": "First Left Turn",
    "idealUserBlocks": 5,
    "completeHint": "Move forward \u00d72, turn left, move forward \u00d72 (5 blocks).",
    "optimalBlockRecipe": "move forward; move forward; turn left; move forward; move forward;",
    "verifiedOptimalProgram": "Maze.moveForward(); Maze.moveForward(); Maze.turnLeft(); Maze.moveForward(); Maze.moveForward();"
  },
  "grade12-5": {
    "levelId": "grade12-5",
    "category": "grade12",
    "levelNumber": 5,
    "title": "Watch Out for the Zapper!",
    "idealUserBlocks": 5,
    "completeHint": "Move forward \u00d72, turn right, move forward \u00d72.",
    "optimalBlockRecipe": "move forward; move forward; turn right; move forward; move forward;",
    "verifiedOptimalProgram": "Maze.moveForward(); Maze.moveForward(); Maze.turnRight(); Maze.moveForward(); Maze.moveForward();"
  },
  "grade12-6": {
    "levelId": "grade12-6",
    "category": "grade12",
    "levelNumber": 6,
    "title": "Step-Up Zig-Zag",
    "idealUserBlocks": 5,
    "completeHint": "Move forward, turn left, move forward, turn right, move forward.",
    "optimalBlockRecipe": "move forward; turn left; move forward; turn right; move forward;",
    "verifiedOptimalProgram": "Maze.moveForward(); Maze.turnLeft(); Maze.moveForward(); Maze.turnRight(); Maze.moveForward();"
  },
  "grade12-7": {
    "levelId": "grade12-7",
    "category": "grade12",
    "levelNumber": 7,
    "title": "Over the Bridge",
    "idealUserBlocks": 7,
    "completeHint": "Move \u00d72, turn right, move \u00d72, turn right, move \u00d71 (7 blocks).",
    "optimalBlockRecipe": "move forward; move forward; turn right; move forward; move forward; turn right; move forward;",
    "verifiedOptimalProgram": "Maze.moveForward(); Maze.moveForward(); Maze.turnRight(); Maze.moveForward(); Maze.moveForward(); Maze.turnRight(); Maze.moveForward();"
  },
  "grade12-8": {
    "levelId": "grade12-8",
    "category": "grade12",
    "levelNumber": 8,
    "title": "Under the Zapper",
    "idealUserBlocks": 8,
    "completeHint": "Turn right, move, turn left, move \u00d73, turn left, move (8 blocks).",
    "optimalBlockRecipe": "turn right; move forward; turn left; move forward; move forward; move forward; turn left; move forward;",
    "verifiedOptimalProgram": "Maze.turnRight(); Maze.moveForward(); Maze.turnLeft(); Maze.moveForward(); Maze.moveForward(); Maze.moveForward(); Maze.turnLeft(); Maze.moveForward();"
  },
  "grade12-9": {
    "levelId": "grade12-9",
    "category": "grade12",
    "levelNumber": 9,
    "title": "Magic Repeat Block!",
    "idealUserBlocks": 2,
    "completeHint": "Snap \"move forward\" inside the repeat 4 times mouth!",
    "optimalBlockRecipe": "repeat 4 times { move forward; }",
    "verifiedOptimalProgram": "for (let i = 0; i < 4; i++) { Maze.checkTimeout(); Maze.moveForward(); }"
  },
  "grade12-10": {
    "levelId": "grade12-10",
    "category": "grade12",
    "levelNumber": 10,
    "title": "Five-Tile Dash",
    "idealUserBlocks": 2,
    "completeHint": "Drag \"repeat 5 times\" and put \"move forward\" inside it.",
    "optimalBlockRecipe": "repeat 5 times { move forward; }",
    "verifiedOptimalProgram": "for (let i = 0; i < 5; i++) { Maze.checkTimeout(); Maze.moveForward(); }"
  },
  "grade12-11": {
    "levelId": "grade12-11",
    "category": "grade12",
    "levelNumber": 11,
    "title": "Turn Right, Then Zoom!",
    "idealUserBlocks": 3,
    "completeHint": "Put \"turn right\" above \"repeat 4 times { move forward }\" (3 blocks).",
    "optimalBlockRecipe": "turn right; repeat 4 times { move forward; }",
    "verifiedOptimalProgram": "Maze.turnRight(); for (let i = 0; i < 4; i++) { Maze.checkTimeout(); Maze.moveForward(); }"
  },
  "grade12-12": {
    "levelId": "grade12-12",
    "category": "grade12",
    "levelNumber": 12,
    "title": "Turn Left, Then Zoom!",
    "idealUserBlocks": 3,
    "completeHint": "Put \"turn left\" first, then \"repeat 5 times { move forward }\".",
    "optimalBlockRecipe": "turn left; repeat 5 times { move forward; }",
    "verifiedOptimalProgram": "Maze.turnLeft(); for (let i = 0; i < 5; i++) { Maze.checkTimeout(); Maze.moveForward(); }"
  },
  "grade12-13": {
    "levelId": "grade12-13",
    "category": "grade12",
    "levelNumber": 13,
    "title": "Two-Loop Corner",
    "idealUserBlocks": 5,
    "completeHint": "Repeat 3 times (move), turn left, repeat 3 times (move).",
    "optimalBlockRecipe": "repeat 3 times { move forward; } turn left; repeat 3 times { move forward; }",
    "verifiedOptimalProgram": "for (let i = 0; i < 3; i++) { Maze.checkTimeout(); Maze.moveForward(); } Maze.turnLeft(); for (let i = 0; i < 3; i++) { Maze.checkTimeout(); Maze.moveForward(); }"
  },
  "grade12-14": {
    "levelId": "grade12-14",
    "category": "grade12",
    "levelNumber": 14,
    "title": "U-Turn Loop Pattern",
    "idealUserBlocks": 4,
    "completeHint": "Inside repeat 3 times: move forward, move forward, turn right.",
    "optimalBlockRecipe": "repeat 3 times { move forward; move forward; turn right; }",
    "verifiedOptimalProgram": "for (let i = 0; i < 3; i++) { Maze.checkTimeout(); Maze.moveForward(); Maze.moveForward(); Maze.turnRight(); }"
  },
  "grade12-15": {
    "levelId": "grade12-15",
    "category": "grade12",
    "levelNumber": 15,
    "title": "Auto-Stop Loop!",
    "idealUserBlocks": 2,
    "completeHint": "Put \"move forward\" inside the locked \"repeat until goal\" block.",
    "optimalBlockRecipe": "repeat until Energy Core { move forward; }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); }"
  },
  "grade12-16": {
    "levelId": "grade12-16",
    "category": "grade12",
    "levelNumber": 16,
    "title": "Turn and Auto-Cruise",
    "idealUserBlocks": 3,
    "completeHint": "Turn right first, then \"repeat until goal { move forward }\" (3 blocks).",
    "optimalBlockRecipe": "turn right; repeat until Energy Core { move forward; }",
    "verifiedOptimalProgram": "Maze.turnRight(); while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); }"
  },
  "grade12-17": {
    "levelId": "grade12-17",
    "category": "grade12",
    "levelNumber": 17,
    "title": "Left-Turn U-Loop",
    "idealUserBlocks": 4,
    "completeHint": "Inside \"repeat until goal\": move forward, move forward, turn left.",
    "optimalBlockRecipe": "repeat until Energy Core { move forward; move forward; turn left; }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); Maze.moveForward(); Maze.turnLeft(); }"
  },
  "grade12-18": {
    "levelId": "grade12-18",
    "category": "grade12",
    "levelNumber": 18,
    "title": "Mini Robot Stairs",
    "idealUserBlocks": 5,
    "completeHint": "Inside \"repeat until goal\": move forward, turn left, move forward, turn right.",
    "optimalBlockRecipe": "repeat until Energy Core { move forward; turn left; move forward; turn right; }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); Maze.turnLeft(); Maze.moveForward(); Maze.turnRight(); }"
  },
  "grade12-19": {
    "levelId": "grade12-19",
    "category": "grade12",
    "levelNumber": 19,
    "title": "Sparky Smart Left Sensor!",
    "idealUserBlocks": 4,
    "completeHint": "Drag \"turn left\" into the green \"if path to the left\" slot!",
    "optimalBlockRecipe": "repeat until Energy Core { move forward; if (path left) { turn left; } }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); if (Maze.isPathLeft()) { Maze.turnLeft(); } }"
  },
  "grade12-20": {
    "levelId": "grade12-20",
    "category": "grade12",
    "levelNumber": 20,
    "title": "Grand Spark Bot Champion!",
    "idealUserBlocks": 4,
    "completeHint": "Snap \"turn right\" inside the locked \"if path to the right\" block.",
    "optimalBlockRecipe": "repeat until Energy Core { move forward; if (path right) { turn right; } }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); if (Maze.isPathRight()) { Maze.turnRight(); } }"
  },
  "grade34-1": {
    "levelId": "grade34-1",
    "category": "grade34",
    "levelNumber": 1,
    "title": "First Drive Command",
    "idealUserBlocks": 2,
    "completeHint": "Snap one more \"move forward\" block below the starter block.",
    "optimalBlockRecipe": "moveForward; moveForward;",
    "verifiedOptimalProgram": "Maze.moveForward('b1'); Maze.moveForward('b2');"
  },
  "grade34-2": {
    "levelId": "grade34-2",
    "category": "grade34",
    "levelNumber": 2,
    "title": "Straight Circuit Track",
    "idealUserBlocks": 3,
    "completeHint": "Use 3 \"move forward\" blocks in a row.",
    "optimalBlockRecipe": "moveForward; moveForward; moveForward;",
    "verifiedOptimalProgram": "Maze.moveForward('b1'); Maze.moveForward('b2'); Maze.moveForward('b3');"
  },
  "grade34-3": {
    "levelId": "grade34-3",
    "category": "grade34",
    "levelNumber": 3,
    "title": "Right Turn Servo",
    "idealUserBlocks": 4,
    "completeHint": "Move forward twice, turn right, then move forward once.",
    "optimalBlockRecipe": "move forward; move forward; turn right; move forward;",
    "verifiedOptimalProgram": "Maze.moveForward(); Maze.moveForward(); Maze.turnRight(); Maze.moveForward();"
  },
  "grade34-4": {
    "levelId": "grade34-4",
    "category": "grade34",
    "levelNumber": 4,
    "title": "Zig-Zag Calibration",
    "idealUserBlocks": 5,
    "completeHint": "Move forward, turn left, move forward, turn right, then move forward.",
    "optimalBlockRecipe": "move forward; turn left; move forward; turn right; move forward;",
    "verifiedOptimalProgram": "Maze.moveForward(); Maze.turnLeft(); Maze.moveForward(); Maze.turnRight(); Maze.moveForward();"
  },
  "grade34-5": {
    "levelId": "grade34-5",
    "category": "grade34",
    "levelNumber": 5,
    "title": "Hazard Bypass Detour",
    "idealUserBlocks": 8,
    "completeHint": "Start with turn right, move forward, turn left, move forward 3 times, turn left, move forward.",
    "optimalBlockRecipe": "turn right; move forward; turn left; move forward; move forward; move forward; turn left; move forward;",
    "verifiedOptimalProgram": "Maze.turnRight(); Maze.moveForward(); Maze.turnLeft(); Maze.moveForward(); Maze.moveForward(); Maze.moveForward(); Maze.turnLeft(); Maze.moveForward();"
  },
  "grade34-6": {
    "levelId": "grade34-6",
    "category": "grade34",
    "levelNumber": 6,
    "title": "Turbo Repeat Loop",
    "idealUserBlocks": 2,
    "completeHint": "Place a single \"move forward\" block inside a \"repeat 5 times\" block.",
    "optimalBlockRecipe": "repeat 5 times { move forward; }",
    "verifiedOptimalProgram": "for (let i = 0; i < 5; i++) { Maze.checkTimeout(); Maze.moveForward(); }"
  },
  "grade34-7": {
    "levelId": "grade34-7",
    "category": "grade34",
    "levelNumber": 7,
    "title": "Align and Loop",
    "idealUserBlocks": 3,
    "completeHint": "Put \"turn right\" first, then \"repeat 5 times\" with \"move forward\" inside.",
    "optimalBlockRecipe": "turn right; repeat 5 times { move forward; }",
    "verifiedOptimalProgram": "Maze.turnRight(); for (let i = 0; i < 5; i++) { Maze.checkTimeout(); Maze.moveForward(); }"
  },
  "grade34-8": {
    "levelId": "grade34-8",
    "category": "grade34",
    "levelNumber": 8,
    "title": "Double Loop Corridor",
    "idealUserBlocks": 5,
    "completeHint": "Repeat 4 times (move forward), turn left, then repeat 5 times (move forward).",
    "optimalBlockRecipe": "repeat 4 times { move forward; } turn left; repeat 5 times { move forward; }",
    "verifiedOptimalProgram": "for (let i = 0; i < 4; i++) { Maze.checkTimeout(); Maze.moveForward(); } Maze.turnLeft(); for (let i = 0; i < 5; i++) { Maze.checkTimeout(); Maze.moveForward(); }"
  },
  "grade34-9": {
    "levelId": "grade34-9",
    "category": "grade34",
    "levelNumber": 9,
    "title": "Locked Loop Pattern",
    "idealUserBlocks": 4,
    "completeHint": "Place move forward, move forward, turn right inside the locked \"repeat 3 times\" block. An extra turn at the end is okay!",
    "optimalBlockRecipe": "repeat 3 times { move forward; move forward; turn right; }",
    "verifiedOptimalProgram": "for (let i = 0; i < 3; i++) { Maze.checkTimeout(); Maze.moveForward(); Maze.moveForward(); Maze.turnRight(); }"
  },
  "grade34-10": {
    "levelId": "grade34-10",
    "category": "grade34",
    "levelNumber": 10,
    "title": "Repeat Until Energy Core",
    "idealUserBlocks": 2,
    "completeHint": "Put \"move forward\" inside \"repeat until goal\" (2 blocks total).",
    "optimalBlockRecipe": "repeat until Energy Core { move forward; }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); }"
  },
  "grade34-11": {
    "levelId": "grade34-11",
    "category": "grade34",
    "levelNumber": 11,
    "title": "Mirror Loop Mastery",
    "idealUserBlocks": 4,
    "completeHint": "Use \"repeat until goal\" containing: move forward, move forward, turn left.",
    "optimalBlockRecipe": "repeat until Energy Core { move forward; move forward; turn left; }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); Maze.moveForward(); Maze.turnLeft(); }"
  },
  "grade34-12": {
    "levelId": "grade34-12",
    "category": "grade34",
    "levelNumber": 12,
    "title": "Staircase Step-Cycle",
    "idealUserBlocks": 5,
    "completeHint": "Inside \"repeat until goal\": move forward, turn left, move forward, turn right.",
    "optimalBlockRecipe": "repeat until Energy Core { move forward; turn left; move forward; turn right; }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); Maze.turnLeft(); Maze.moveForward(); Maze.turnRight(); }"
  },
  "grade34-13": {
    "levelId": "grade34-13",
    "category": "grade34",
    "levelNumber": 13,
    "title": "Laser-Guarded Descent",
    "idealUserBlocks": 5,
    "completeHint": "You cannot move forward first! Start the loop with: turn right, move forward, turn left, move forward.",
    "optimalBlockRecipe": "repeat until Energy Core { turn right; move forward; turn left; move forward; }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.turnRight(); Maze.moveForward(); Maze.turnLeft(); Maze.moveForward(); }"
  },
  "grade34-14": {
    "levelId": "grade34-14",
    "category": "grade34",
    "levelNumber": 14,
    "title": "Meet the Path Sensor (If)",
    "idealUserBlocks": 4,
    "completeHint": "Snap \"turn left\" inside the locked \"if path to the left\" block.",
    "optimalBlockRecipe": "repeat until Energy Core { move forward; if (path left) { turn left; } }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); if (Maze.isPathLeft()) { Maze.turnLeft(); } }"
  },
  "grade34-15": {
    "levelId": "grade34-15",
    "category": "grade34",
    "levelNumber": 15,
    "title": "Right-Sensor Navigation",
    "idealUserBlocks": 4,
    "completeHint": "Inside \"repeat until goal\": move forward, then \"if path to the right\" do \"turn right\".",
    "optimalBlockRecipe": "repeat until Energy Core { move forward; if (path right) { turn right; } }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); if (Maze.isPathRight()) { Maze.turnRight(); } }"
  },
  "grade34-16": {
    "levelId": "grade34-16",
    "category": "grade34",
    "levelNumber": 16,
    "title": "Cryo Vault Spiral Left",
    "idealUserBlocks": 4,
    "completeHint": "Repeat until goal: move forward, then if path to the left -> turn left.",
    "optimalBlockRecipe": "repeat until Energy Core { move forward; if (path left) { turn left; } }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); if (Maze.isPathLeft()) { Maze.turnLeft(); } }"
  },
  "grade34-17": {
    "levelId": "grade34-17",
    "category": "grade34",
    "levelNumber": 17,
    "title": "Sensor Dropdown Calibration",
    "idealUserBlocks": 4,
    "completeHint": "Drag \"if path...\" and switch its dropdown to \"to the right\", then place \"turn right\" inside.",
    "optimalBlockRecipe": "repeat until Energy Core { move forward; if (path right) { turn right; } }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); if (Maze.isPathRight()) { Maze.turnRight(); } }"
  },
  "grade34-18": {
    "levelId": "grade34-18",
    "category": "grade34",
    "levelNumber": 18,
    "title": "If-Else Decision Engine",
    "idealUserBlocks": 4,
    "completeHint": "Repeat until goal: if path ahead -> move forward, else -> turn left.",
    "optimalBlockRecipe": "repeat until Energy Core { if (path ahead) { move forward; } else { turn left; } }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); if (Maze.isPathForward()) { Maze.moveForward(); } else { Maze.turnLeft(); } }"
  },
  "grade34-19": {
    "levelId": "grade34-19",
    "category": "grade34",
    "levelNumber": 19,
    "title": "Decoy Corridor Challenge",
    "idealUserBlocks": 4,
    "completeHint": "Repeat until goal: if path ahead -> move forward, else -> turn right.",
    "optimalBlockRecipe": "repeat until Energy Core { if (path ahead) { move forward; } else { turn right; } }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); if (Maze.isPathForward()) { Maze.moveForward(); } else { Maze.turnRight(); } }"
  },
  "grade34-20": {
    "levelId": "grade34-20",
    "category": "grade34",
    "levelNumber": 20,
    "title": "Autonomous Maze Solver",
    "idealUserBlocks": 6,
    "completeHint": "If path ahead -> move forward; else if path right -> turn right; else -> turn left.",
    "optimalBlockRecipe": "repeat until Energy Core { if (path ahead) { move forward; } else { if (path right) { turn right; } else { turn left; } } }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); if (Maze.isPathForward()) { Maze.moveForward(); } else { if (Maze.isPathRight()) { Maze.turnRight(); } else { Maze.turnLeft(); } } }"
  },
  "grade56-1": {
    "levelId": "grade56-1",
    "category": "grade56",
    "levelNumber": 1,
    "title": "Plasma Chicane Sprint",
    "idealUserBlocks": 7,
    "completeHint": "Move \u00d72, turn right, move, turn left, move \u00d72.",
    "optimalBlockRecipe": "move forward; move forward; turn right; move forward; turn left; move forward; move forward;",
    "verifiedOptimalProgram": "Maze.moveForward(); Maze.moveForward(); Maze.turnRight(); Maze.moveForward(); Maze.turnLeft(); Maze.moveForward(); Maze.moveForward();"
  },
  "grade56-2": {
    "levelId": "grade56-2",
    "category": "grade56",
    "levelNumber": 2,
    "title": "Firewall Bypass Maneuver",
    "idealUserBlocks": 8,
    "completeHint": "Turn right, move, turn left, move \u00d73, turn left, move.",
    "optimalBlockRecipe": "turn right; move forward; turn left; move forward; move forward; move forward; turn left; move forward;",
    "verifiedOptimalProgram": "Maze.turnRight(); Maze.moveForward(); Maze.turnLeft(); Maze.moveForward(); Maze.moveForward(); Maze.moveForward(); Maze.turnLeft(); Maze.moveForward();"
  },
  "grade56-3": {
    "levelId": "grade56-3",
    "category": "grade56",
    "levelNumber": 3,
    "title": "Tight Sector S-Curve",
    "idealUserBlocks": 9,
    "completeHint": "Move, turn left, move \u00d72, turn right, move \u00d72, turn right, move.",
    "optimalBlockRecipe": "move forward; turn left; move forward; move forward; turn right; move forward; move forward; turn right; move forward;",
    "verifiedOptimalProgram": "Maze.moveForward(); Maze.turnLeft(); Maze.moveForward(); Maze.moveForward(); Maze.turnRight(); Maze.moveForward(); Maze.moveForward(); Maze.turnRight(); Maze.moveForward();"
  },
  "grade56-4": {
    "levelId": "grade56-4",
    "category": "grade56",
    "levelNumber": 4,
    "title": "Dual Vector Loops",
    "idealUserBlocks": 5,
    "completeHint": "Repeat 5 times (move), turn right, repeat 4 times (move).",
    "optimalBlockRecipe": "repeat 5 times { move forward; } turn right; repeat 4 times { move forward; }",
    "verifiedOptimalProgram": "for (let i = 0; i < 5; i++) { Maze.checkTimeout(); Maze.moveForward(); } Maze.turnRight(); for (let i = 0; i < 4; i++) { Maze.checkTimeout(); Maze.moveForward(); }"
  },
  "grade56-5": {
    "levelId": "grade56-5",
    "category": "grade56",
    "levelNumber": 5,
    "title": "Nested Loop Perimeter",
    "idealUserBlocks": 4,
    "completeHint": "Repeat 3 times { repeat 4 times { move forward }; turn right }.",
    "optimalBlockRecipe": "repeat 3 times { repeat 4 times { move forward; } turn right; }",
    "verifiedOptimalProgram": "for (let a = 0; a < 3; a++) { Maze.checkTimeout(); for (let b = 0; b < 4; b++) { Maze.checkTimeout(); Maze.moveForward(); } Maze.turnRight(); }"
  },
  "grade56-6": {
    "levelId": "grade56-6",
    "category": "grade56",
    "levelNumber": 6,
    "title": "Nested Square Telemetry",
    "idealUserBlocks": 4,
    "completeHint": "Repeat 3 times { repeat 5 times { move forward }; turn left }.",
    "optimalBlockRecipe": "repeat 3 times { repeat 5 times { move forward; } turn left; }",
    "verifiedOptimalProgram": "for (let a = 0; a < 3; a++) { Maze.checkTimeout(); for (let b = 0; b < 5; b++) { Maze.checkTimeout(); Maze.moveForward(); } Maze.turnLeft(); }"
  },
  "grade56-7": {
    "levelId": "grade56-7",
    "category": "grade56",
    "levelNumber": 7,
    "title": "Counted Zig-Zag Calibration",
    "idealUserBlocks": 6,
    "completeHint": "Repeat 3 times { move, turn left, move, turn right }, then 1 final move forward.",
    "optimalBlockRecipe": "repeat 3 times { move forward; turn left; move forward; turn right; } move forward;",
    "verifiedOptimalProgram": "for (let i = 0; i < 3; i++) { Maze.checkTimeout(); Maze.moveForward(); Maze.turnLeft(); Maze.moveForward(); Maze.turnRight(); } Maze.moveForward();"
  },
  "grade56-8": {
    "levelId": "grade56-8",
    "category": "grade56",
    "levelNumber": 8,
    "title": "Full-Grid Diagonal Ascent",
    "idealUserBlocks": 5,
    "completeHint": "Repeat until goal { move, turn left, move, turn right }.",
    "optimalBlockRecipe": "repeat until Energy Core { move forward; turn left; move forward; turn right; }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); Maze.turnLeft(); Maze.moveForward(); Maze.turnRight(); }"
  },
  "grade56-9": {
    "levelId": "grade56-9",
    "category": "grade56",
    "levelNumber": 9,
    "title": "Hazard-Blocked Descent",
    "idealUserBlocks": 5,
    "completeHint": "Repeat until goal { turn right, move, turn left, move }.",
    "optimalBlockRecipe": "repeat until Energy Core { turn right; move forward; turn left; move forward; }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.turnRight(); Maze.moveForward(); Maze.turnLeft(); Maze.moveForward(); }"
  },
  "grade56-10": {
    "levelId": "grade56-10",
    "category": "grade56",
    "levelNumber": 10,
    "title": "Asymmetric 2\u00d71 Step Wave",
    "idealUserBlocks": 6,
    "completeHint": "Repeat until goal { move, move, turn right, move, turn left }.",
    "optimalBlockRecipe": "repeat until Energy Core { move forward; move forward; turn right; move forward; turn left; }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); Maze.moveForward(); Maze.turnRight(); Maze.moveForward(); Maze.turnLeft(); }"
  },
  "grade56-11": {
    "levelId": "grade56-11",
    "category": "grade56",
    "levelNumber": 11,
    "title": "Three-Tile Orbit Loop",
    "idealUserBlocks": 5,
    "completeHint": "Repeat until goal { move, move, move, turn left }.",
    "optimalBlockRecipe": "repeat until Energy Core { move forward; move forward; move forward; turn left; }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); Maze.moveForward(); Maze.moveForward(); Maze.turnLeft(); }"
  },
  "grade56-12": {
    "levelId": "grade56-12",
    "category": "grade56",
    "levelNumber": 12,
    "title": "Left-Sensor Decoy Filter",
    "idealUserBlocks": 4,
    "completeHint": "Repeat until goal { move forward; if path to the left { turn left } }.",
    "optimalBlockRecipe": "repeat until Energy Core { move forward; if (path left) { turn left; } }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); if (Maze.isPathLeft()) { Maze.turnLeft(); } }"
  },
  "grade56-13": {
    "levelId": "grade56-13",
    "category": "grade56",
    "levelNumber": 13,
    "title": "Clockwise Plasma Spiral",
    "idealUserBlocks": 4,
    "completeHint": "Repeat until goal { move forward; if path to the right { turn right } }.",
    "optimalBlockRecipe": "repeat until Energy Core { move forward; if (path right) { turn right; } }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); if (Maze.isPathRight()) { Maze.turnRight(); } }"
  },
  "grade56-14": {
    "levelId": "grade56-14",
    "category": "grade56",
    "levelNumber": 14,
    "title": "Deep Reactor Vortex",
    "idealUserBlocks": 4,
    "completeHint": "Repeat until goal { move forward; if path to the left { turn left } }.",
    "optimalBlockRecipe": "repeat until Energy Core { move forward; if (path left) { turn left; } }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); if (Maze.isPathLeft()) { Maze.turnLeft(); } }"
  },
  "grade56-15": {
    "levelId": "grade56-15",
    "category": "grade56",
    "levelNumber": 15,
    "title": "Dual-Sensor S-Corridor",
    "idealUserBlocks": 6,
    "completeHint": "Repeat until goal { move; if pathLeft { turnLeft }; if pathRight { turnRight } }.",
    "optimalBlockRecipe": "repeat until Energy Core { move forward; if (path left) { turn left; } if (path right) { turn right; } }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); if (Maze.isPathLeft()) { Maze.turnLeft(); } if (Maze.isPathRight()) { Maze.turnRight(); } }"
  },
  "grade56-16": {
    "levelId": "grade56-16",
    "category": "grade56",
    "levelNumber": 16,
    "title": "If-Else Decoy Matrix (Left)",
    "idealUserBlocks": 4,
    "completeHint": "Repeat until goal { if path ahead { move forward } else { turn left } }.",
    "optimalBlockRecipe": "repeat until Energy Core { if (path ahead) { move forward; } else { turn left; } }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); if (Maze.isPathForward()) { Maze.moveForward(); } else { Maze.turnLeft(); } }"
  },
  "grade56-17": {
    "levelId": "grade56-17",
    "category": "grade56",
    "levelNumber": 17,
    "title": "If-Else Decoy Matrix (Right)",
    "idealUserBlocks": 4,
    "completeHint": "Repeat until goal { if path ahead { move forward } else { turn right } }.",
    "optimalBlockRecipe": "repeat until Energy Core { if (path ahead) { move forward; } else { turn right; } }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); if (Maze.isPathForward()) { Maze.moveForward(); } else { Maze.turnRight(); } }"
  },
  "grade56-18": {
    "levelId": "grade56-18",
    "category": "grade56",
    "levelNumber": 18,
    "title": "Build Nested AI From Scratch",
    "idealUserBlocks": 6,
    "completeHint": "Repeat until goal { if path ahead { move } else { if path right { turnRight } else { turnLeft } } }.",
    "optimalBlockRecipe": "repeat until Energy Core { if (path ahead) { move forward; } else { if (path right) { turn right; } else { turn left; } } }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); if (Maze.isPathForward()) { Maze.moveForward(); } else { if (Maze.isPathRight()) { Maze.turnRight(); } else { Maze.turnLeft(); } } }"
  },
  "grade56-19": {
    "levelId": "grade56-19",
    "category": "grade56",
    "levelNumber": 19,
    "title": "Full-Edge Serpent Corridor",
    "idealUserBlocks": 6,
    "completeHint": "Same 6-block general corridor solver works on ANY non-branching maze!",
    "optimalBlockRecipe": "repeat until Energy Core { if (path ahead) { move forward; } else { if (path right) { turn right; } else { turn left; } } }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); if (Maze.isPathForward()) { Maze.moveForward(); } else { if (Maze.isPathRight()) { Maze.turnRight(); } else { Maze.turnLeft(); } } }"
  },
  "grade56-20": {
    "levelId": "grade56-20",
    "category": "grade56",
    "levelNumber": 20,
    "title": "Grand Autonomous Championship",
    "idealUserBlocks": 6,
    "completeHint": "If path ahead -> move; else if path right -> turn right; else -> turn left (all inside repeat until goal).",
    "optimalBlockRecipe": "repeat until Energy Core { if (path ahead) { move forward; } else { if (path right) { turn right; } else { turn left; } } }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); if (Maze.isPathForward()) { Maze.moveForward(); } else { if (Maze.isPathRight()) { Maze.turnRight(); } else { Maze.turnLeft(); } } }"
  },
};

export function getAdminLevelGuide(category: GradeCategory, levelNumber: number): AdminLevelGuide {
  const id = `${category}-${levelNumber}`;
  const guide = ADMIN_LEVEL_GUIDES[id];
  if (!guide) {
    throw new Error(`Admin guide not found for ${id}`);
  }
  return guide;
}

export function getAdminGuidesForCategory(category: GradeCategory): AdminLevelGuide[] {
  return Object.values(ADMIN_LEVEL_GUIDES)
    .filter((g) => g.category === category)
    .sort((a, b) => a.levelNumber - b.levelNumber);
}
