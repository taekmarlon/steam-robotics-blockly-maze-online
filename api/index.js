// server/vercelEntry.ts
import os2 from "node:os";
import path2 from "node:path";

// server/app.ts
import crypto3 from "node:crypto";
import express from "express";
import os from "node:os";

// src/shared/matchTimer.ts
var BUZZER_BEATER_GRACE_MS = 12e3;
function sanitizeTimerDurationMinutes(value) {
  if (value === null || value === void 0 || value === "" || value === false) {
    return null;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    return null;
  }
  return Math.max(1, Math.min(240, Math.round(num)));
}
function isValidTimerMode(val) {
  return val === "per_player" || val === "shared_cutoff";
}
function hasCompletedAll20(player) {
  if (typeof player.levelsCompleted === "number") {
    return player.levelsCompleted >= 20;
  }
  if (player.levels) {
    let solved = 0;
    for (const rec of Object.values(player.levels)) {
      if (rec && (rec.status === "passed" || rec.status === "optimal")) {
        solved += 1;
      }
    }
    return solved >= 20;
  }
  return false;
}
function computePlayerTimerState(room, player, effectiveNowMs = Date.now()) {
  const durationMinutes = sanitizeTimerDurationMinutes(
    room?.timerDurationMinutes
  );
  const mode = room?.timerMode === "shared_cutoff" ? "shared_cutoff" : "per_player";
  const isCompletedAll = player ? hasCompletedAll20(player) : false;
  if (!durationMinutes || !player) {
    return {
      enabled: false,
      mode,
      durationMinutes: 0,
      totalAllowedMs: 0,
      remainingMs: null,
      elapsedMs: 0,
      overtimeMs: 0,
      isPaused: false,
      isExpired: false,
      isCompletedAll,
      waitingForStart: false
    };
  }
  const bonusSec = (room?.roomBonusSeconds || 0) + (player.timerBonusSeconds || 0);
  const totalAllowedMs = Math.max(
    1e3,
    durationMinutes * 6e4 + bonusSec * 1e3
  );
  if (room?.waitForHostStart && !room?.hostMatchStarted) {
    return {
      enabled: true,
      mode,
      durationMinutes,
      totalAllowedMs,
      remainingMs: totalAllowedMs,
      elapsedMs: 0,
      overtimeMs: 0,
      isPaused: false,
      isExpired: false,
      isCompletedAll,
      waitingForStart: true
    };
  }
  const isPaused = Boolean(room?.timerPaused && !isCompletedAll);
  const pausedAtMs = room?.timerPaused && room?.timerPausedAt ? Date.parse(room.timerPausedAt) : NaN;
  const completedAtMs = isCompletedAll && player.timerCompletedAt ? Date.parse(player.timerCompletedAt) : NaN;
  const clockMs = Number.isFinite(completedAtMs) ? completedAtMs : isPaused && Number.isFinite(pausedAtMs) ? pausedAtMs : effectiveNowMs;
  const anchorIso = mode === "shared_cutoff" ? room?.roomTimerStartedAt || player.timerStartedAt || player.joinedAt || player.lastActiveAt : player.timerStartedAt || player.joinedAt || player.lastActiveAt;
  const parsedStart = anchorIso ? Date.parse(anchorIso) : NaN;
  const startMs = Number.isFinite(parsedStart) ? parsedStart : clockMs;
  const elapsedMs = Math.max(0, clockMs - startMs);
  const rawDiff = totalAllowedMs - elapsedMs;
  const remainingMs = Math.max(0, rawDiff);
  const overtimeMs = rawDiff < 0 ? Math.abs(rawDiff) : 0;
  const isExpired = !isCompletedAll && remainingMs <= 0;
  return {
    enabled: true,
    mode,
    durationMinutes,
    totalAllowedMs,
    remainingMs,
    elapsedMs,
    overtimeMs,
    isPaused,
    isExpired,
    isCompletedAll,
    waitingForStart: false
  };
}

// src/shared/publicUrl.ts
function isVercelProtectedPreviewHost(hostname) {
  const host = hostname.trim().toLowerCase();
  if (!host.endsWith(".vercel.app")) return false;
  if (/^[a-z0-9-]+?-git-[a-z0-9-]+\.vercel\.app$/i.test(host)) {
    return true;
  }
  if (/^[a-z0-9-]+?-(?=[a-z0-9]*\d)[a-z0-9]{8,10}(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(
    host
  )) {
    return true;
  }
  return false;
}
function stripVercelProtectedSuffix(originOrUrl) {
  const trimmed = originOrUrl.trim().replace(/\/$/, "");
  if (!trimmed) return trimmed;
  try {
    const parsed = new URL(
      trimmed.startsWith("http://") || trimmed.startsWith("https://") ? trimmed : `https://${trimmed}`
    );
    const host = parsed.hostname.toLowerCase();
    const gitMatch = host.match(/^([a-z0-9-]+?)-git-[a-z0-9-]+\.vercel\.app$/i);
    if (gitMatch?.[1]) {
      parsed.hostname = `${gitMatch[1]}.vercel.app`;
      return parsed.origin.replace(/\/$/, "");
    }
    const hashMatch = host.match(
      /^([a-z0-9-]+?)-(?=[a-z0-9]*\d)[a-z0-9]{8,10}(?:-[a-z0-9-]+)?\.vercel\.app$/i
    );
    if (hashMatch?.[1]) {
      parsed.hostname = `${hashMatch[1]}.vercel.app`;
      return parsed.origin.replace(/\/$/, "");
    }
    return parsed.origin.replace(/\/$/, "");
  } catch {
    return trimmed;
  }
}

// server/adminSolutions.ts
var ADMIN_LEVEL_GUIDES = {
  "grade12-1": {
    "levelId": "grade12-1",
    "category": "grade12",
    "levelNumber": 1,
    "title": "Wake Up Sparky!",
    "idealUserBlocks": 2,
    "completeHint": 'Drag "move forward" and connect it under the first block, then tap Run!',
    "optimalBlockRecipe": "move forward; move forward;",
    "verifiedOptimalProgram": "Maze.moveForward(); Maze.moveForward();"
  },
  "grade12-2": {
    "levelId": "grade12-2",
    "category": "grade12",
    "levelNumber": 2,
    "title": "Three Steps Across",
    "idealUserBlocks": 3,
    "completeHint": 'Add 2 more "move forward" blocks so there are 3 in a row.',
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
    "completeHint": "Move forward \xD72, turn left, move forward \xD72 (5 blocks).",
    "optimalBlockRecipe": "move forward; move forward; turn left; move forward; move forward;",
    "verifiedOptimalProgram": "Maze.moveForward(); Maze.moveForward(); Maze.turnLeft(); Maze.moveForward(); Maze.moveForward();"
  },
  "grade12-5": {
    "levelId": "grade12-5",
    "category": "grade12",
    "levelNumber": 5,
    "title": "Watch Out for the Zapper!",
    "idealUserBlocks": 5,
    "completeHint": "Move forward \xD72, turn right, move forward \xD72.",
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
    "completeHint": "Move \xD72, turn right, move \xD72, turn right, move \xD71 (7 blocks).",
    "optimalBlockRecipe": "move forward; move forward; turn right; move forward; move forward; turn right; move forward;",
    "verifiedOptimalProgram": "Maze.moveForward(); Maze.moveForward(); Maze.turnRight(); Maze.moveForward(); Maze.moveForward(); Maze.turnRight(); Maze.moveForward();"
  },
  "grade12-8": {
    "levelId": "grade12-8",
    "category": "grade12",
    "levelNumber": 8,
    "title": "Under the Zapper",
    "idealUserBlocks": 8,
    "completeHint": "Turn right, move, turn left, move \xD73, turn left, move (8 blocks).",
    "optimalBlockRecipe": "turn right; move forward; turn left; move forward; move forward; move forward; turn left; move forward;",
    "verifiedOptimalProgram": "Maze.turnRight(); Maze.moveForward(); Maze.turnLeft(); Maze.moveForward(); Maze.moveForward(); Maze.moveForward(); Maze.turnLeft(); Maze.moveForward();"
  },
  "grade12-9": {
    "levelId": "grade12-9",
    "category": "grade12",
    "levelNumber": 9,
    "title": "Magic Repeat Block!",
    "idealUserBlocks": 2,
    "completeHint": 'Snap "move forward" inside the repeat 4 times mouth!',
    "optimalBlockRecipe": "repeat 4 times { move forward; }",
    "verifiedOptimalProgram": "for (let i = 0; i < 4; i++) { Maze.checkTimeout(); Maze.moveForward(); }"
  },
  "grade12-10": {
    "levelId": "grade12-10",
    "category": "grade12",
    "levelNumber": 10,
    "title": "Five-Tile Dash",
    "idealUserBlocks": 2,
    "completeHint": 'Drag "repeat 5 times" and put "move forward" inside it.',
    "optimalBlockRecipe": "repeat 5 times { move forward; }",
    "verifiedOptimalProgram": "for (let i = 0; i < 5; i++) { Maze.checkTimeout(); Maze.moveForward(); }"
  },
  "grade12-11": {
    "levelId": "grade12-11",
    "category": "grade12",
    "levelNumber": 11,
    "title": "Turn Right, Then Zoom!",
    "idealUserBlocks": 3,
    "completeHint": 'Put "turn right" above "repeat 4 times { move forward }" (3 blocks).',
    "optimalBlockRecipe": "turn right; repeat 4 times { move forward; }",
    "verifiedOptimalProgram": "Maze.turnRight(); for (let i = 0; i < 4; i++) { Maze.checkTimeout(); Maze.moveForward(); }"
  },
  "grade12-12": {
    "levelId": "grade12-12",
    "category": "grade12",
    "levelNumber": 12,
    "title": "Turn Left, Then Zoom!",
    "idealUserBlocks": 3,
    "completeHint": 'Put "turn left" first, then "repeat 5 times { move forward }".',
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
    "completeHint": 'Put "move forward" inside the locked "repeat until goal" block.',
    "optimalBlockRecipe": "repeat until Energy Core { move forward; }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); }"
  },
  "grade12-16": {
    "levelId": "grade12-16",
    "category": "grade12",
    "levelNumber": 16,
    "title": "Turn and Auto-Cruise",
    "idealUserBlocks": 3,
    "completeHint": 'Turn right first, then "repeat until goal { move forward }" (3 blocks).',
    "optimalBlockRecipe": "turn right; repeat until Energy Core { move forward; }",
    "verifiedOptimalProgram": "Maze.turnRight(); while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); }"
  },
  "grade12-17": {
    "levelId": "grade12-17",
    "category": "grade12",
    "levelNumber": 17,
    "title": "Left-Turn U-Loop",
    "idealUserBlocks": 4,
    "completeHint": 'Inside "repeat until goal": move forward, move forward, turn left.',
    "optimalBlockRecipe": "repeat until Energy Core { move forward; move forward; turn left; }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); Maze.moveForward(); Maze.turnLeft(); }"
  },
  "grade12-18": {
    "levelId": "grade12-18",
    "category": "grade12",
    "levelNumber": 18,
    "title": "Mini Robot Stairs",
    "idealUserBlocks": 5,
    "completeHint": 'Inside "repeat until goal": move forward, turn left, move forward, turn right.',
    "optimalBlockRecipe": "repeat until Energy Core { move forward; turn left; move forward; turn right; }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); Maze.turnLeft(); Maze.moveForward(); Maze.turnRight(); }"
  },
  "grade12-19": {
    "levelId": "grade12-19",
    "category": "grade12",
    "levelNumber": 19,
    "title": "Sparky Smart Left Sensor!",
    "idealUserBlocks": 4,
    "completeHint": 'Drag "turn left" into the green "if path to the left" slot!',
    "optimalBlockRecipe": "repeat until Energy Core { move forward; if (path left) { turn left; } }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); if (Maze.isPathLeft()) { Maze.turnLeft(); } }"
  },
  "grade12-20": {
    "levelId": "grade12-20",
    "category": "grade12",
    "levelNumber": 20,
    "title": "Grand Spark Bot Champion!",
    "idealUserBlocks": 4,
    "completeHint": 'Snap "turn right" inside the locked "if path to the right" block.',
    "optimalBlockRecipe": "repeat until Energy Core { move forward; if (path right) { turn right; } }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); if (Maze.isPathRight()) { Maze.turnRight(); } }"
  },
  "grade34-1": {
    "levelId": "grade34-1",
    "category": "grade34",
    "levelNumber": 1,
    "title": "First Drive Command",
    "idealUserBlocks": 2,
    "completeHint": 'Snap one more "move forward" block below the starter block.',
    "optimalBlockRecipe": "moveForward; moveForward;",
    "verifiedOptimalProgram": "Maze.moveForward('b1'); Maze.moveForward('b2');"
  },
  "grade34-2": {
    "levelId": "grade34-2",
    "category": "grade34",
    "levelNumber": 2,
    "title": "Straight Circuit Track",
    "idealUserBlocks": 3,
    "completeHint": 'Use 3 "move forward" blocks in a row.',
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
    "completeHint": 'Place a single "move forward" block inside a "repeat 5 times" block.',
    "optimalBlockRecipe": "repeat 5 times { move forward; }",
    "verifiedOptimalProgram": "for (let i = 0; i < 5; i++) { Maze.checkTimeout(); Maze.moveForward(); }"
  },
  "grade34-7": {
    "levelId": "grade34-7",
    "category": "grade34",
    "levelNumber": 7,
    "title": "Align and Loop",
    "idealUserBlocks": 3,
    "completeHint": 'Put "turn right" first, then "repeat 5 times" with "move forward" inside.',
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
    "completeHint": 'Place move forward, move forward, turn right inside the locked "repeat 3 times" block. An extra turn at the end is okay!',
    "optimalBlockRecipe": "repeat 3 times { move forward; move forward; turn right; }",
    "verifiedOptimalProgram": "for (let i = 0; i < 3; i++) { Maze.checkTimeout(); Maze.moveForward(); Maze.moveForward(); Maze.turnRight(); }"
  },
  "grade34-10": {
    "levelId": "grade34-10",
    "category": "grade34",
    "levelNumber": 10,
    "title": "Repeat Until Energy Core",
    "idealUserBlocks": 2,
    "completeHint": 'Put "move forward" inside "repeat until goal" (2 blocks total).',
    "optimalBlockRecipe": "repeat until Energy Core { move forward; }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); }"
  },
  "grade34-11": {
    "levelId": "grade34-11",
    "category": "grade34",
    "levelNumber": 11,
    "title": "Mirror Loop Mastery",
    "idealUserBlocks": 4,
    "completeHint": 'Use "repeat until goal" containing: move forward, move forward, turn left.',
    "optimalBlockRecipe": "repeat until Energy Core { move forward; move forward; turn left; }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); Maze.moveForward(); Maze.turnLeft(); }"
  },
  "grade34-12": {
    "levelId": "grade34-12",
    "category": "grade34",
    "levelNumber": 12,
    "title": "Staircase Step-Cycle",
    "idealUserBlocks": 5,
    "completeHint": 'Inside "repeat until goal": move forward, turn left, move forward, turn right.',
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
    "completeHint": 'Snap "turn left" inside the locked "if path to the left" block.',
    "optimalBlockRecipe": "repeat until Energy Core { move forward; if (path left) { turn left; } }",
    "verifiedOptimalProgram": "while (Maze.notDone()) { Maze.checkTimeout(); Maze.moveForward(); if (Maze.isPathLeft()) { Maze.turnLeft(); } }"
  },
  "grade34-15": {
    "levelId": "grade34-15",
    "category": "grade34",
    "levelNumber": 15,
    "title": "Right-Sensor Navigation",
    "idealUserBlocks": 4,
    "completeHint": 'Inside "repeat until goal": move forward, then "if path to the right" do "turn right".',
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
    "completeHint": 'Drag "if path..." and switch its dropdown to "to the right", then place "turn right" inside.',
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
    "completeHint": "Move \xD72, turn right, move, turn left, move \xD72.",
    "optimalBlockRecipe": "move forward; move forward; turn right; move forward; turn left; move forward; move forward;",
    "verifiedOptimalProgram": "Maze.moveForward(); Maze.moveForward(); Maze.turnRight(); Maze.moveForward(); Maze.turnLeft(); Maze.moveForward(); Maze.moveForward();"
  },
  "grade56-2": {
    "levelId": "grade56-2",
    "category": "grade56",
    "levelNumber": 2,
    "title": "Firewall Bypass Maneuver",
    "idealUserBlocks": 8,
    "completeHint": "Turn right, move, turn left, move \xD73, turn left, move.",
    "optimalBlockRecipe": "turn right; move forward; turn left; move forward; move forward; move forward; turn left; move forward;",
    "verifiedOptimalProgram": "Maze.turnRight(); Maze.moveForward(); Maze.turnLeft(); Maze.moveForward(); Maze.moveForward(); Maze.moveForward(); Maze.turnLeft(); Maze.moveForward();"
  },
  "grade56-3": {
    "levelId": "grade56-3",
    "category": "grade56",
    "levelNumber": 3,
    "title": "Tight Sector S-Curve",
    "idealUserBlocks": 9,
    "completeHint": "Move, turn left, move \xD72, turn right, move \xD72, turn right, move.",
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
    "title": "Asymmetric 2\xD71 Step Wave",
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
  }
};
function getAdminLevelGuide(category, levelNumber) {
  const id = `${category}-${levelNumber}`;
  const guide = ADMIN_LEVEL_GUIDES[id];
  if (!guide) {
    throw new Error(`Admin guide not found for ${id}`);
  }
  return guide;
}
function getAdminGuidesForCategory(category) {
  return Object.values(ADMIN_LEVEL_GUIDES).filter((g) => g.category === category).sort((a, b) => a.levelNumber - b.levelNumber);
}

// server/auth.ts
import crypto from "node:crypto";
var DEFAULT_TOKEN_TTL_MS = 24 * 60 * 60 * 1e3;
function deriveSigningSecret(adminPin) {
  const extra = process.env.ADMIN_TOKEN_SECRET || "steam-robotics-online-v1";
  return `${extra}:${adminPin}`;
}
function issueStatelessAdminToken(adminPin, ttlMs = DEFAULT_TOKEN_TTL_MS) {
  const expiresAt = Date.now() + ttlMs;
  const nonce = crypto.randomBytes(12).toString("hex");
  const payload = `${expiresAt}.${nonce}`;
  const sig = crypto.createHmac("sha256", deriveSigningSecret(adminPin)).update(payload).digest("hex");
  return `${payload}.${sig}`;
}
function verifyStatelessAdminToken(token, adminPin) {
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [expiresStr, nonce, providedSig] = parts;
  const expiresAt = Number(expiresStr);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now() || !nonce) {
    return false;
  }
  const payload = `${expiresStr}.${nonce}`;
  const expectedSig = crypto.createHmac("sha256", deriveSigningSecret(adminPin)).update(payload).digest("hex");
  const a = Buffer.from(providedSig, "utf-8");
  const b = Buffer.from(expectedSig, "utf-8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// server/roomStore.ts
import crypto2 from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// src/shared/levels/grade12.ts
var GRADE_12_LEVELS = [
  {
    id: "grade12-1",
    category: "grade12",
    levelNumber: 1,
    title: "Wake Up Sparky!",
    concept: "sequencing",
    skin: "spark_rover",
    instructions: 'Help Sparky roll 2 steps down to the Golden Star! Snap 1 more "move forward" block below.',
    playerHintBlocks: ["maze_moveForward"],
    playerHintNudge: "Count each glowing square in front of Sparky and test one move at a time with Step!",
    idealUserBlocks: 2,
    startDirection: 2,
    // SOUTH
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 2, 0, 0, 0, 0],
      [0, 0, 0, 1, 0, 0, 0, 0],
      [0, 0, 0, 3, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: ["maze_moveForward", "maze_turnLeft", "maze_turnRight"],
    requiredBlocks: [{ type: "maze_moveForward", label: "move forward" }],
    startBlocksXml: `<block type="maze_moveForward" />`,
    stepModeEnabled: true,
    stepSpeed: 5
  },
  {
    id: "grade12-2",
    category: "grade12",
    levelNumber: 2,
    title: "Three Steps Across",
    concept: "sequencing",
    skin: "spark_rover",
    instructions: 'Count the glowing tiles! Sparky needs 3 "move forward" blocks to reach the Golden Star.',
    playerHintBlocks: ["maze_moveForward"],
    playerHintNudge: "Count each glowing square in front of Sparky and test one move at a time with Step!",
    idealUserBlocks: 3,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 2, 1, 1, 3, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: ["maze_moveForward", "maze_turnLeft", "maze_turnRight"],
    requiredBlocks: [{ type: "maze_moveForward", label: "move forward" }],
    startBlocksXml: `<block type="maze_moveForward" />`,
    stepModeEnabled: true,
    stepSpeed: 5
  },
  {
    id: "grade12-3",
    category: "grade12",
    levelNumber: 3,
    title: "First Right Turn",
    concept: "sequencing",
    skin: "spark_rover",
    instructions: "The path bends down! Drive Sparky 2 tiles forward, turn RIGHT, then drive 1 tile to the star.",
    playerHintBlocks: ["maze_turnRight", "maze_moveForward"],
    playerHintNudge: "Count each glowing square in front of Sparky and test one move at a time with Step!",
    idealUserBlocks: 4,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 2, 1, 1, 0, 0, 0],
      [0, 0, 0, 0, 3, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: ["maze_moveForward", "maze_turnLeft", "maze_turnRight"],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnRight", label: "turn right" }
    ],
    startBlocksXml: `<block type="maze_moveForward" />`,
    stepModeEnabled: true,
    stepSpeed: 5
  },
  {
    id: "grade12-4",
    category: "grade12",
    levelNumber: 4,
    title: "First Left Turn",
    concept: "sequencing",
    skin: "spark_rover",
    instructions: "Now the star is UP the corner! Drive 2 tiles, turn LEFT, then drive 2 tiles up.",
    playerHintBlocks: ["maze_turnLeft", "maze_moveForward"],
    playerHintNudge: "Count each glowing square in front of Sparky and test one move at a time with Step!",
    idealUserBlocks: 5,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 3, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 2, 1, 1, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: ["maze_moveForward", "maze_turnLeft", "maze_turnRight"],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnLeft", label: "turn left" }
    ],
    stepModeEnabled: true,
    stepSpeed: 5
  },
  {
    id: "grade12-5",
    category: "grade12",
    levelNumber: 5,
    title: "Watch Out for the Zapper!",
    concept: "sequencing",
    skin: "spark_rover",
    instructions: "Stay away from the red Zapper Cone! Roll 2 tiles right, turn right, then roll 2 tiles down.",
    playerHintBlocks: ["maze_turnRight", "maze_moveForward"],
    playerHintNudge: "Count each glowing square in front of Sparky and test one move at a time with Step!",
    idealUserBlocks: 5,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 2, 1, 1, 4, 0, 0],
      [0, 0, 4, 0, 1, 0, 0, 0],
      [0, 0, 0, 0, 3, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: ["maze_moveForward", "maze_turnLeft", "maze_turnRight"],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnRight", label: "turn right" }
    ],
    stepModeEnabled: true,
    stepSpeed: 5
  },
  {
    id: "grade12-6",
    category: "grade12",
    levelNumber: 6,
    title: "Step-Up Zig-Zag",
    concept: "sequencing",
    skin: "spark_rover",
    instructions: "Use BOTH a left turn and a right turn to hop around the Zapper Cone!",
    playerHintBlocks: ["maze_turnRight", "maze_turnLeft"],
    playerHintNudge: "Count each glowing square in front of Sparky and test one move at a time with Step!",
    idealUserBlocks: 5,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 4, 1, 3, 0, 0, 0],
      [0, 0, 2, 1, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: ["maze_moveForward", "maze_turnLeft", "maze_turnRight"],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnLeft", label: "turn left" },
      { type: "maze_turnRight", label: "turn right" }
    ],
    stepModeEnabled: true,
    stepSpeed: 5
  },
  {
    id: "grade12-7",
    category: "grade12",
    levelNumber: 7,
    title: "Over the Bridge",
    concept: "sequencing",
    skin: "spark_rover",
    instructions: "Sparky is facing UP! Drive over the glowing bridge to reach the Golden Star on the other side.",
    playerHintBlocks: ["maze_turnRight", "maze_moveForward"],
    playerHintNudge: "Count each glowing square in front of Sparky and test one move at a time with Step!",
    idealUserBlocks: 7,
    startDirection: 0,
    // NORTH
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 1, 1, 1, 0, 0, 0],
      [0, 0, 1, 4, 3, 0, 0, 0],
      [0, 0, 2, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: ["maze_moveForward", "maze_turnLeft", "maze_turnRight"],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnRight", label: "turn right" }
    ],
    stepModeEnabled: true,
    stepSpeed: 5
  },
  {
    id: "grade12-8",
    category: "grade12",
    levelNumber: 8,
    title: "Under the Zapper",
    concept: "sequencing",
    skin: "spark_rover",
    instructions: "Uh oh! A Zapper Cone is right in front of Sparky. Turn RIGHT first and go underneath it!",
    playerHintBlocks: ["maze_turnRight", "maze_turnLeft"],
    playerHintNudge: "Count each glowing square in front of Sparky and test one move at a time with Step!",
    idealUserBlocks: 8,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 2, 4, 0, 3, 0, 0],
      [0, 0, 1, 1, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: ["maze_moveForward", "maze_turnLeft", "maze_turnRight"],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnLeft", label: "turn left" },
      { type: "maze_turnRight", label: "turn right" }
    ],
    stepModeEnabled: true,
    stepSpeed: 5
  },
  // ACT 2: COUNTED LOOPS (L9–L14)
  {
    id: "grade12-9",
    category: "grade12",
    levelNumber: 9,
    title: "Magic Repeat Block!",
    concept: "counted_loops",
    skin: "spark_rover",
    instructions: 'Meet the pink Repeat block! Put just ONE "move forward" inside the locked "repeat 4 times" block.',
    playerHintBlocks: ["controls_repeat", "maze_moveForward"],
    playerHintNudge: "Look for actions that happen over and over \u2014 tuck them inside a Repeat block!",
    idealUserBlocks: 2,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 2, 1, 1, 1, 3, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "controls_repeat"
    ],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "controls_repeat", label: "repeat N times" }
    ],
    startBlocksXml: `<block type="controls_repeat" editable="false" deletable="false"><field name="TIMES">4</field></block>`,
    hasLockedBlocks: true,
    stepModeEnabled: true,
    stepSpeed: 5
  },
  {
    id: "grade12-10",
    category: "grade12",
    levelNumber: 10,
    title: "Five-Tile Dash",
    concept: "counted_loops",
    skin: "spark_rover",
    instructions: "Now try it on your own! Zoom 5 tiles straight across using ONLY 2 blocks.",
    playerHintBlocks: ["controls_repeat", "maze_moveForward"],
    playerHintNudge: "Look for actions that happen over and over \u2014 tuck them inside a Repeat block!",
    idealUserBlocks: 2,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 2, 1, 1, 1, 1, 3, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "controls_repeat"
    ],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "controls_repeat", label: "repeat N times" }
    ],
    stepModeEnabled: true,
    stepSpeed: 5
  },
  {
    id: "grade12-11",
    category: "grade12",
    levelNumber: 11,
    title: "Turn Right, Then Zoom!",
    concept: "counted_loops",
    skin: "spark_rover",
    instructions: "Sparky is facing right, but the star is DOWN! Turn right first, then repeat moving forward 4 times.",
    playerHintBlocks: ["controls_repeat", "maze_turnRight"],
    playerHintNudge: "Look for actions that happen over and over \u2014 tuck them inside a Repeat block!",
    idealUserBlocks: 3,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 2, 0, 0, 0, 0],
      [0, 0, 0, 1, 0, 0, 0, 0],
      [0, 0, 0, 1, 0, 0, 0, 0],
      [0, 0, 0, 1, 0, 0, 0, 0],
      [0, 0, 0, 3, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "controls_repeat"
    ],
    requiredBlocks: [
      { type: "maze_turnRight", label: "turn right" },
      { type: "maze_moveForward", label: "move forward" },
      { type: "controls_repeat", label: "repeat N times" }
    ],
    stepModeEnabled: true,
    stepSpeed: 5
  },
  {
    id: "grade12-12",
    category: "grade12",
    levelNumber: 12,
    title: "Turn Left, Then Zoom!",
    concept: "counted_loops",
    skin: "spark_rover",
    instructions: "Now the star is UP! Turn left first, then use a repeat loop to zip 5 tiles up.",
    playerHintBlocks: ["controls_repeat", "maze_turnLeft"],
    playerHintNudge: "Look for actions that happen over and over \u2014 tuck them inside a Repeat block!",
    idealUserBlocks: 3,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 3, 0, 0, 0, 0],
      [0, 0, 0, 1, 0, 0, 0, 0],
      [0, 0, 0, 1, 0, 0, 0, 0],
      [0, 0, 0, 1, 0, 0, 0, 0],
      [0, 0, 0, 1, 0, 0, 0, 0],
      [0, 0, 0, 2, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "controls_repeat"
    ],
    requiredBlocks: [
      { type: "maze_turnLeft", label: "turn left" },
      { type: "maze_moveForward", label: "move forward" },
      { type: "controls_repeat", label: "repeat N times" }
    ],
    stepModeEnabled: true,
    stepSpeed: 5
  },
  {
    id: "grade12-13",
    category: "grade12",
    levelNumber: 13,
    title: "Two-Loop Corner",
    concept: "counted_loops",
    skin: "spark_rover",
    instructions: "Use TWO repeat loops with a left turn in the middle to reach the star in 5 blocks!",
    playerHintBlocks: ["controls_repeat", "maze_turnLeft"],
    playerHintNudge: "Look for actions that happen over and over \u2014 tuck them inside a Repeat block!",
    idealUserBlocks: 5,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 3, 0, 0],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 0, 2, 1, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "controls_repeat"
    ],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnLeft", label: "turn left" },
      { type: "controls_repeat", label: "repeat N times" }
    ],
    stepModeEnabled: true,
    stepSpeed: 4
  },
  {
    id: "grade12-14",
    category: "grade12",
    levelNumber: 14,
    title: "U-Turn Loop Pattern",
    concept: "counted_loops",
    skin: "spark_rover",
    instructions: 'Each side of this U-path is 2 tiles long! Put 2 moves and 1 right turn inside the locked "repeat 3 times" block.',
    playerHintBlocks: ["controls_repeat", "maze_turnRight"],
    playerHintNudge: "Look for actions that happen over and over \u2014 tuck them inside a Repeat block!",
    idealUserBlocks: 4,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 2, 1, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 3, 1, 1, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "controls_repeat"
    ],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnRight", label: "turn right" },
      { type: "controls_repeat", label: "repeat N times" }
    ],
    startBlocksXml: `<block type="controls_repeat" editable="false" deletable="false"><field name="TIMES">3</field></block>`,
    hasLockedBlocks: true,
    stepModeEnabled: true,
    stepSpeed: 4
  },
  // ACT 3: REPEAT UNTIL GOAL (L15–L18)
  {
    id: "grade12-15",
    category: "grade12",
    levelNumber: 15,
    title: "Auto-Stop Loop!",
    concept: "until_loops",
    skin: "spark_rover",
    instructions: 'The new "repeat until goal" block automatically stops when Sparky touches the Golden Star! Snap "move forward" inside it.',
    playerHintBlocks: ["maze_forever", "maze_moveForward"],
    playerHintNudge: "Use the Repeat Until Goal block so Sparky stops automatically on the star!",
    idealUserBlocks: 2,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 2, 1, 1, 1, 1, 3, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever"
    ],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_forever", label: "repeat until goal" }
    ],
    startBlocksXml: `<block type="maze_forever" editable="false" deletable="false"></block>`,
    hasLockedBlocks: true,
    stepModeEnabled: true,
    stepSpeed: 4
  },
  {
    id: "grade12-16",
    category: "grade12",
    levelNumber: 16,
    title: "Turn and Auto-Cruise",
    concept: "until_loops",
    skin: "spark_rover",
    instructions: 'Turn Sparky to face the long hallway, then use "repeat until goal" to cruise straight to the star!',
    playerHintBlocks: ["maze_forever", "maze_turnRight"],
    playerHintNudge: "Use the Repeat Until Goal block so Sparky stops automatically on the star!",
    idealUserBlocks: 3,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 2, 0, 0, 0, 0],
      [0, 0, 0, 1, 0, 0, 0, 0],
      [0, 0, 0, 1, 0, 0, 0, 0],
      [0, 0, 0, 1, 0, 0, 0, 0],
      [0, 0, 0, 1, 0, 0, 0, 0],
      [0, 0, 0, 3, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever"
    ],
    requiredBlocks: [
      { type: "maze_turnRight", label: "turn right" },
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_forever", label: "repeat until goal" }
    ],
    stepModeEnabled: true,
    stepSpeed: 4
  },
  {
    id: "grade12-17",
    category: "grade12",
    levelNumber: 17,
    title: "Left-Turn U-Loop",
    concept: "until_loops",
    skin: "spark_rover",
    instructions: 'Use "repeat until goal" to drive Sparky around this left-turning U-path in 4 blocks!',
    playerHintBlocks: ["maze_forever", "maze_turnLeft"],
    playerHintNudge: "Use the Repeat Until Goal block so Sparky stops automatically on the star!",
    idealUserBlocks: 4,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 3, 1, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 2, 1, 1, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever"
    ],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnLeft", label: "turn left" },
      { type: "maze_forever", label: "repeat until goal" }
    ],
    stepModeEnabled: true,
    stepSpeed: 4
  },
  {
    id: "grade12-18",
    category: "grade12",
    levelNumber: 18,
    title: "Mini Robot Stairs",
    concept: "until_loops",
    skin: "spark_rover",
    instructions: 'Climb the mini robot stairs! Find the 4-block step pattern and put it inside "repeat until goal".',
    playerHintBlocks: ["maze_forever", "maze_turnRight"],
    playerHintNudge: "Use the Repeat Until Goal block so Sparky stops automatically on the star!",
    idealUserBlocks: 5,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 3, 0, 0],
      [0, 0, 0, 0, 1, 1, 0, 0],
      [0, 0, 0, 1, 1, 0, 0, 0],
      [0, 0, 2, 1, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever"
    ],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnLeft", label: "turn left" },
      { type: "maze_turnRight", label: "turn right" },
      { type: "maze_forever", label: "repeat until goal" }
    ],
    stepModeEnabled: true,
    stepSpeed: 3
  },
  // ACT 4: INTRODUCTORY GUIDED SENSORS (L19–L20)
  {
    id: "grade12-19",
    category: "grade12",
    levelNumber: 19,
    title: "Sparky Smart Left Sensor!",
    concept: "conditionals_if",
    skin: "spark_rover",
    instructions: 'Sparky got a Smart Sensor upgrade! Snap ONE "turn left" block inside the locked "if path to the left" sensor.',
    playerHintBlocks: ["maze_turnLeft"],
    playerHintNudge: "Let Sparky sense open paths automatically using the green If Path block!",
    idealUserBlocks: 4,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 3, 0, 0],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 0, 0, 2, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 4, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever",
      "maze_if_left"
    ],
    requiredBlocks: [{ type: "maze_turnLeft", label: "turn left" }],
    startBlocksXml: `<block type="maze_forever" editable="false" deletable="false"><statement name="DO"><block type="maze_moveForward" editable="false" deletable="false"><next><block type="maze_if" editable="false" deletable="false"><field name="DIR">isPathLeft</field></block></next></block></statement></block>`,
    hasLockedBlocks: true,
    stepModeEnabled: true,
    stepSpeed: 3
  },
  {
    id: "grade12-20",
    category: "grade12",
    levelNumber: 20,
    title: "Grand Spark Bot Champion!",
    concept: "conditionals_if",
    skin: "spark_rover",
    instructions: 'Final Junior Robotics Challenge! Put the right turn block inside Sparky\u2019s "if path to the right" sensor to claim the Grand Trophy Star!',
    playerHintBlocks: ["maze_turnRight"],
    playerHintNudge: "Let Sparky sense open paths automatically using the green If Path block!",
    idealUserBlocks: 4,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 2, 1, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 0, 3, 1, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever",
      "maze_if_right"
    ],
    requiredBlocks: [{ type: "maze_turnRight", label: "turn right" }],
    startBlocksXml: `<block type="maze_forever" editable="false" deletable="false"><statement name="DO"><block type="maze_moveForward" editable="false" deletable="false"><next><block type="maze_if" editable="false" deletable="false"><field name="DIR">isPathRight</field></block></next></block></statement></block>`,
    hasLockedBlocks: true,
    stepModeEnabled: true,
    stepSpeed: 3
  }
];

// src/shared/levels/grade34.ts
var GRADE_34_LEVELS = [
  // HOC 1 -> blockly:Maze:2_2 (ideal=3 incl when_run -> 2 user blocks)
  {
    id: "grade34-1",
    category: "grade34",
    levelNumber: 1,
    sourceRef: "blockly:Maze:2_2",
    title: "First Drive Command",
    concept: "sequencing",
    skin: "volt_rover",
    instructions: 'Power up Volt Rover! Stack 2 "move forward" blocks together and press "Run" to reach the Energy Core.',
    playerHintBlocks: ["maze_moveForward"],
    playerHintNudge: "Trace the circuit path from the robot headlight and check which turns keep you clear of hazards.",
    idealUserBlocks: 2,
    startDirection: 2,
    // SOUTH
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 2, 0, 0, 0, 0],
      [0, 0, 0, 1, 0, 0, 0, 0],
      [0, 0, 0, 3, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: ["maze_moveForward", "maze_turnLeft", "maze_turnRight"],
    requiredBlocks: [{ type: "maze_moveForward", label: "move forward" }],
    startBlocksXml: `<block type="maze_moveForward" />`,
    stepModeEnabled: false,
    stepSpeed: 5
  },
  // HOC 2 -> blockly:Maze:2_1 (ideal=4 -> 3 user blocks)
  {
    id: "grade34-2",
    category: "grade34",
    levelNumber: 2,
    sourceRef: "blockly:Maze:2_1",
    title: "Straight Circuit Track",
    concept: "sequencing",
    skin: "volt_rover",
    instructions: "The Energy Core is 3 tiles straight ahead. Program Volt Rover to roll straight across the circuit track!",
    playerHintBlocks: ["maze_moveForward"],
    playerHintNudge: "Trace the circuit path from the robot headlight and check which turns keep you clear of hazards.",
    idealUserBlocks: 3,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 2, 1, 1, 3, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: ["maze_moveForward", "maze_turnLeft", "maze_turnRight"],
    requiredBlocks: [{ type: "maze_moveForward", label: "move forward" }],
    startBlocksXml: `<block type="maze_moveForward" />`,
    stepModeEnabled: false,
    stepSpeed: 5
  },
  // HOC 3 -> blockly:Maze:2_2_5 (ideal=5 -> 4 user blocks)
  {
    id: "grade34-3",
    category: "grade34",
    levelNumber: 3,
    sourceRef: "blockly:Maze:2_2_5",
    title: "Right Turn Servo",
    concept: "sequencing",
    skin: "volt_rover",
    instructions: "Trace the circuit path and steer Volt Rover to the Energy Core. Watch out for the High-Voltage Coils!",
    playerHintBlocks: ["maze_turnRight", "maze_moveForward"],
    playerHintNudge: "Trace the circuit path from the robot headlight and check which turns keep you clear of hazards.",
    idealUserBlocks: 4,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 4, 0, 0, 0],
      [0, 0, 2, 1, 1, 0, 0, 0],
      [0, 0, 4, 0, 3, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: ["maze_moveForward", "maze_turnLeft", "maze_turnRight"],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnRight", label: "turn right" }
    ],
    startBlocksXml: `<block type="maze_moveForward" />`,
    stepModeEnabled: false,
    stepSpeed: 5
  },
  // HOC 4 -> blockly:Maze:2_3 (ideal=6 -> 5 user blocks)
  {
    id: "grade34-4",
    category: "grade34",
    levelNumber: 4,
    sourceRef: "blockly:Maze:2_3",
    title: "Zig-Zag Calibration",
    concept: "sequencing",
    skin: "volt_rover",
    instructions: "Guide Volt Rover around the High-Voltage Coil using both left and right servo turns!",
    playerHintBlocks: ["maze_turnRight", "maze_turnLeft"],
    playerHintNudge: "Trace the circuit path from the robot headlight and check which turns keep you clear of hazards.",
    idealUserBlocks: 5,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 4, 1, 3, 0, 0, 0],
      [0, 0, 2, 1, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: ["maze_moveForward", "maze_turnLeft", "maze_turnRight"],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnLeft", label: "turn left" },
      { type: "maze_turnRight", label: "turn right" }
    ],
    startBlocksXml: `<block type="maze_moveForward" />`,
    stepModeEnabled: false,
    stepSpeed: 5
  },
  // HOC 5 -> blockly:Maze:2_4 (ideal=9 -> 8 user blocks)
  {
    id: "grade34-5",
    category: "grade34",
    levelNumber: 5,
    sourceRef: "blockly:Maze:2_4",
    title: "Hazard Bypass Detour",
    concept: "sequencing",
    skin: "volt_rover",
    instructions: "A High-Voltage Coil blocks the front path! Turn first and drive underneath to dock with the Energy Core.",
    playerHintBlocks: ["maze_turnRight", "maze_turnLeft"],
    playerHintNudge: "Trace the circuit path from the robot headlight and check which turns keep you clear of hazards.",
    idealUserBlocks: 8,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 2, 4, 0, 3, 0, 0],
      [0, 0, 1, 1, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: ["maze_moveForward", "maze_turnLeft", "maze_turnRight"],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnLeft", label: "turn left" },
      { type: "maze_turnRight", label: "turn right" }
    ],
    stepModeEnabled: false,
    stepSpeed: 5
  },
  // HOC 6 -> blockly:Maze:2_5 (ideal=3 -> 2 user blocks)
  {
    id: "grade34-6",
    category: "grade34",
    levelNumber: 6,
    sourceRef: "blockly:Maze:2_5",
    title: "Turbo Repeat Loop",
    concept: "counted_loops",
    skin: "volt_rover",
    instructions: 'There is a way to reach the Energy Core using only 2 blocks! Use the new "repeat 5 times" loop block.',
    playerHintBlocks: ["controls_repeat", "maze_moveForward"],
    playerHintNudge: "Find the shortest repeating action pattern and wrap it inside a Repeat loop.",
    idealUserBlocks: 2,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 2, 1, 1, 1, 1, 3, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "controls_repeat"
    ],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "controls_repeat", label: "repeat N times" }
    ],
    stepModeEnabled: false,
    stepSpeed: 5
  },
  // HOC 7 -> blockly:Maze:2_6 (ideal=4 -> 3 user blocks)
  {
    id: "grade34-7",
    category: "grade34",
    levelNumber: 7,
    sourceRef: "blockly:Maze:2_6",
    title: "Align and Loop",
    concept: "counted_loops",
    skin: "volt_rover",
    instructions: "Try to reach the Energy Core using only 3 blocks! Remember to face the right direction before looping.",
    playerHintBlocks: ["controls_repeat", "maze_turnRight"],
    playerHintNudge: "Find the shortest repeating action pattern and wrap it inside a Repeat loop.",
    idealUserBlocks: 3,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 2, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 0, 0, 3, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "controls_repeat"
    ],
    requiredBlocks: [
      { type: "maze_turnRight", label: "turn right" },
      { type: "maze_moveForward", label: "move forward" },
      { type: "controls_repeat", label: "repeat N times" }
    ],
    stepModeEnabled: false,
    stepSpeed: 5
  },
  // HOC 8 -> blockly:Maze:2_7 (ideal=6 -> 5 user blocks)
  {
    id: "grade34-8",
    category: "grade34",
    levelNumber: 8,
    sourceRef: "blockly:Maze:2_7",
    title: "Double Loop Corridor",
    concept: "counted_loops",
    skin: "volt_rover",
    instructions: 'Reach the Energy Core using the fewest number of blocks (5). Try using two "repeat" blocks with a turn in between!',
    playerHintBlocks: ["controls_repeat", "maze_turnLeft"],
    playerHintNudge: "Find the shortest repeating action pattern and wrap it inside a Repeat loop.",
    idealUserBlocks: 5,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 3, 0],
      [0, 0, 0, 0, 0, 0, 1, 0],
      [0, 0, 0, 0, 0, 0, 1, 0],
      [0, 0, 0, 0, 0, 0, 1, 0],
      [0, 0, 0, 0, 0, 0, 1, 0],
      [0, 0, 2, 1, 1, 1, 1, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "controls_repeat"
    ],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "controls_repeat", label: "repeat N times" },
      { type: "maze_turnLeft", label: "turn left" }
    ],
    stepModeEnabled: false,
    stepSpeed: 5
  },
  // HOC 9 -> blockly:Maze:2_8 (ideal=5 -> 4 user blocks, locked repeat(3) starter)
  {
    id: "grade34-9",
    category: "grade34",
    levelNumber: 9,
    sourceRef: "blockly:Maze:2_8",
    title: "Locked Loop Pattern",
    concept: "counted_loops",
    skin: "volt_rover",
    instructions: 'Locked grey blocks cannot be deleted! Solve this U-track using the locked "repeat 3 times" block. Think about a repeating pattern of 2 moves and 1 turn.',
    playerHintBlocks: ["controls_repeat", "maze_turnRight"],
    playerHintNudge: "Find the shortest repeating action pattern and wrap it inside a Repeat loop.",
    idealUserBlocks: 4,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 2, 1, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 3, 1, 1, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "controls_repeat"
    ],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "controls_repeat", label: "repeat N times" },
      { type: "maze_turnRight", label: "turn right" }
    ],
    startBlocksXml: `<block type="controls_repeat" editable="false" deletable="false"><field name="TIMES">3</field></block>`,
    hasLockedBlocks: true,
    stepModeEnabled: false,
    stepSpeed: 5
  },
  // HOC 10 -> blockly:Maze:2_9 (ideal=3 -> 2 user blocks, identical map to HOC 6!)
  {
    id: "grade34-10",
    category: "grade34",
    levelNumber: 10,
    sourceRef: "blockly:Maze:2_9",
    title: "Repeat Until Energy Core",
    concept: "until_loops",
    skin: "volt_rover",
    instructions: 'Meet the new "repeat until goal" block! It keeps repeating automatically until Volt Rover reaches the Energy Core.',
    playerHintBlocks: ["maze_forever", "maze_moveForward"],
    playerHintNudge: "Find one repeating cycle that moves closer to the Energy Core until arrival.",
    idealUserBlocks: 2,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 2, 1, 1, 1, 1, 3, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever"
    ],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_forever", label: "repeat until goal" }
    ],
    stepModeEnabled: false,
    stepSpeed: 5
  },
  // HOC 11 -> blockly:Maze:2_10 (ideal=5 -> 4 user blocks)
  {
    id: "grade34-11",
    category: "grade34",
    levelNumber: 11,
    sourceRef: "blockly:Maze:2_10",
    title: "Mirror Loop Mastery",
    concept: "until_loops",
    skin: "volt_rover",
    instructions: "One more Gear Workshop mission! Can you navigate this mirrored U-circuit in just 4 blocks?",
    playerHintBlocks: ["maze_forever", "maze_turnLeft"],
    playerHintNudge: "Find one repeating cycle that moves closer to the Energy Core until arrival.",
    idealUserBlocks: 4,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 3, 1, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 2, 1, 1, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever"
    ],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnLeft", label: "turn left" },
      { type: "maze_forever", label: "repeat until goal" }
    ],
    stepModeEnabled: false,
    stepSpeed: 5
  },
  // HOC 12 -> blockly:Maze:2_11 (ideal=6 -> 5 user blocks, pvz -> circuit_bot)
  {
    id: "grade34-12",
    category: "grade34",
    levelNumber: 12,
    sourceRef: "blockly:Maze:2_11",
    title: "Staircase Step-Cycle",
    concept: "until_loops",
    skin: "circuit_bot",
    instructions: "Welcome to the Sensor Factory! Climb the entire diagonal circuit staircase to the Power Node using only 5 blocks.",
    playerHintBlocks: ["maze_forever", "maze_turnRight"],
    playerHintNudge: "Find one repeating cycle that moves closer to the Energy Core until arrival.",
    idealUserBlocks: 5,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 1],
      [0, 0, 0, 0, 0, 0, 3, 1],
      [0, 0, 0, 0, 0, 1, 1, 0],
      [0, 0, 0, 0, 1, 1, 0, 0],
      [0, 0, 0, 1, 1, 0, 0, 0],
      [0, 0, 1, 1, 0, 0, 0, 0],
      [0, 1, 1, 0, 0, 0, 0, 0],
      [2, 1, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever"
    ],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_forever", label: "repeat until goal" },
      { type: "maze_turnLeft", label: "turn left" },
      { type: "maze_turnRight", label: "turn right" }
    ],
    stepModeEnabled: false,
    stepSpeed: 3
  },
  // HOC 13 -> blockly:Maze:2_12 (ideal=6 -> 5 user blocks, hazard directly ahead!)
  {
    id: "grade34-13",
    category: "grade34",
    levelNumber: 13,
    sourceRef: "blockly:Maze:2_12",
    title: "Laser-Guarded Descent",
    concept: "until_loops",
    skin: "circuit_bot",
    instructions: "Similar staircase, tricky twist: a Laser Turret sits right in front of Circuit Bot! Solve it in only 5 blocks.",
    playerHintBlocks: ["maze_forever", "maze_turnRight"],
    playerHintNudge: "Find one repeating cycle that moves closer to the Energy Core until arrival.",
    idealUserBlocks: 5,
    startDirection: 1,
    // EAST
    map: [
      [1, 0, 0, 0, 0, 0, 0, 0],
      [1, 2, 4, 0, 0, 0, 0, 0],
      [0, 1, 1, 0, 0, 0, 0, 0],
      [0, 0, 1, 1, 0, 0, 0, 0],
      [0, 0, 0, 1, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 1, 3, 0],
      [0, 0, 0, 0, 0, 0, 1, 1]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever"
    ],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_forever", label: "repeat until goal" },
      { type: "maze_turnLeft", label: "turn left" },
      { type: "maze_turnRight", label: "turn right" }
    ],
    stepModeEnabled: false,
    stepSpeed: 3
  },
  // HOC 14 -> blockly:Maze:2_13 (ideal=5 -> 4 user blocks, locked skeleton!)
  {
    id: "grade34-14",
    category: "grade34",
    levelNumber: 14,
    sourceRef: "blockly:Maze:2_13",
    title: "Meet the Path Sensor (If)",
    concept: "conditionals_if",
    skin: "circuit_bot",
    instructions: 'Use the new "if path to the left" sensor block so Circuit Bot decides when to turn! Hint: you only need 1 block here\u2014study how the loop and sensor work together.',
    playerHintBlocks: ["maze_turnLeft"],
    playerHintNudge: "Combine a goal loop with a side sensor check \u2014 watch the dropdown direction carefully.",
    idealUserBlocks: 4,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 3, 0, 0],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 0, 0, 2, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 4, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever",
      "maze_if_left"
    ],
    requiredBlocks: [{ type: "maze_turnLeft", label: "turn left" }],
    startBlocksXml: `<block type="maze_forever" editable="false" deletable="false"><statement name="DO"><block type="maze_moveForward" editable="false" deletable="false"><next><block type="maze_if" editable="false" deletable="false"><field name="DIR">isPathLeft</field></block></next></block></statement></block>`,
    hasLockedBlocks: true,
    stepModeEnabled: false,
    stepSpeed: 5
  },
  // HOC 15 -> blockly:Maze:2_14 (ideal=5 -> 4 user blocks, decoy branches!)
  {
    id: "grade34-15",
    category: "grade34",
    levelNumber: 15,
    sourceRef: "blockly:Maze:2_14",
    title: "Right-Sensor Navigation",
    concept: "conditionals_if",
    skin: "circuit_bot",
    instructions: 'Now build it yourself! Combine "repeat until goal" with an "if path to the right" sensor to ignore the left-side laser decoys.',
    playerHintBlocks: ["maze_if_right", "maze_forever"],
    playerHintNudge: "Combine a goal loop with a side sensor check \u2014 watch the dropdown direction carefully.",
    idealUserBlocks: 4,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 4, 0, 0, 0, 0],
      [0, 0, 0, 1, 0, 1, 0, 0],
      [0, 0, 2, 1, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 0, 0, 0, 0, 1, 1, 4],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 3, 1, 1, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever",
      "maze_if_right"
    ],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnRight", label: "turn right" },
      { type: "maze_if_right", label: "if path to the right" },
      { type: "maze_forever", label: "repeat until goal" }
    ],
    stepModeEnabled: false,
    stepSpeed: 2
  },
  // HOC 16 -> custom scrat 16.level (ideal=5 -> 4 user blocks, step_mode=1)
  {
    id: "grade34-16",
    category: "grade34",
    levelNumber: 16,
    sourceRef: "custom/maze/scrat 16.level",
    title: "Cryo Vault Spiral Left",
    concept: "conditionals_if",
    skin: "cryo_bot",
    instructions: 'Enter the Cryo-Circuit Vault! Use an "if" sensor block inside a loop to spiral inward to the Quantum Chip in just 4 blocks. Step debugger is now unlocked!',
    playerHintBlocks: ["maze_if_left", "maze_forever"],
    playerHintNudge: "Combine a goal loop with a side sensor check \u2014 watch the dropdown direction carefully.",
    idealUserBlocks: 4,
    startDirection: 3,
    // WEST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 1, 1, 1, 1, 1, 2, 0],
      [0, 1, 0, 0, 0, 0, 0, 0],
      [0, 1, 0, 0, 0, 0, 0, 0],
      [0, 1, 0, 0, 3, 1, 1, 0],
      [0, 1, 0, 0, 0, 0, 1, 0],
      [0, 1, 1, 1, 1, 1, 1, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever",
      "maze_if_left"
    ],
    requiredBlocks: [
      { type: "maze_forever", label: "repeat until goal" },
      { type: "maze_if_left", label: "if path to the left" },
      { type: "maze_turnLeft", label: "turn left" },
      { type: "maze_moveForward", label: "move forward" }
    ],
    stepModeEnabled: true,
    stepSpeed: 2
  },
  // HOC 17 -> custom scrat 17.level (ideal=5 -> 4 user blocks, dropdown edit test!)
  {
    id: "grade34-17",
    category: "grade34",
    levelNumber: 17,
    sourceRef: "custom/maze/scrat 17.level",
    title: "Sensor Dropdown Calibration",
    concept: "conditionals_if",
    skin: "cryo_bot",
    instructions: 'Practice again\u2014this vault spirals the opposite way! Change the "if" block dropdown to check the RIGHT sensor.',
    playerHintBlocks: ["maze_if_right", "maze_forever"],
    playerHintNudge: "Combine a goal loop with a side sensor check \u2014 watch the dropdown direction carefully.",
    idealUserBlocks: 4,
    startDirection: 2,
    // SOUTH
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 2, 0, 0],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 1, 1, 3, 0, 1, 0, 0],
      [0, 1, 0, 0, 0, 1, 0, 0],
      [0, 1, 1, 1, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever",
      "maze_if_left"
      // Authentic HOC 17 quirk: toolbox starts on isPathLeft, student switches dropdown to isPathRight!
    ],
    requiredBlocks: [
      { type: "maze_forever", label: "repeat until goal" },
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_if_right", label: "if path to the right" },
      { type: "maze_turnRight", label: "turn right" }
    ],
    stepModeEnabled: true,
    stepSpeed: 2
  },
  // HOC 18 -> custom scrat 18.level (ideal=5 -> 4 user blocks, introduces if-else)
  {
    id: "grade34-18",
    category: "grade34",
    levelNumber: 18,
    sourceRef: "custom/maze/scrat 18.level",
    title: "If-Else Decision Engine",
    concept: "conditionals_ifelse",
    skin: "cryo_bot",
    instructions: 'The "if-else" block checks a condition and does one action OR another. Use "if path ahead" to ignore the dead-end side branches!',
    playerHintBlocks: ["maze_ifElse", "maze_forever"],
    playerHintNudge: "Use If-Else to keep moving forward whenever clear, and turn only when blocked.",
    idealUserBlocks: 4,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 1, 0, 0, 0, 0, 0],
      [3, 1, 1, 1, 1, 1, 1, 0],
      [0, 0, 0, 1, 0, 0, 1, 0],
      [0, 0, 0, 1, 0, 0, 1, 0],
      [0, 0, 0, 0, 0, 2, 1, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever",
      "maze_ifElse"
    ],
    requiredBlocks: [
      { type: "maze_forever", label: "repeat until goal" },
      { type: "maze_ifElse", label: "if-else path" },
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnLeft", label: "turn left" }
    ],
    stepModeEnabled: true,
    stepSpeed: 2
  },
  // HOC 19 -> custom scrat 19.level (ideal=5 -> 4 user blocks, 5 decoys)
  {
    id: "grade34-19",
    category: "grade34",
    levelNumber: 19,
    sourceRef: "custom/maze/scrat 19.level",
    title: "Decoy Corridor Challenge",
    concept: "conditionals_ifelse",
    skin: "cryo_bot",
    instructions: 'One more practice with "if-else"! There are 5 decoy side branches\u2014can you pass on your first try?',
    playerHintBlocks: ["maze_ifElse", "maze_forever"],
    playerHintNudge: "Use If-Else to keep moving forward whenever clear, and turn only when blocked.",
    idealUserBlocks: 4,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0],
      [0, 2, 1, 1, 1, 1, 1, 0],
      [0, 0, 1, 0, 0, 0, 1, 0],
      [0, 0, 0, 0, 0, 0, 1, 0],
      [0, 0, 1, 0, 0, 1, 1, 0],
      [0, 1, 3, 1, 1, 1, 1, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever",
      "maze_ifElse"
    ],
    requiredBlocks: [
      { type: "maze_forever", label: "repeat until goal" },
      { type: "maze_ifElse", label: "if-else path" },
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnRight", label: "turn right" }
    ],
    stepModeEnabled: true,
    stepSpeed: 2
  },
  // HOC 20 -> custom scrat 20.level (ideal=7 -> 6 user blocks, locked nested if-else skeleton!)
  {
    id: "grade34-20",
    category: "grade34",
    levelNumber: 20,
    sourceRef: "custom/maze/scrat 20.level",
    title: "Autonomous Maze Solver",
    concept: "conditionals_ifelse",
    skin: "cryo_bot",
    instructions: "Final Mission! Add just 3 action blocks into the locked AI logic tree so Cryo Bot can solve ANY winding corridor with both left and right turns!",
    playerHintBlocks: ["maze_turnRight", "maze_turnLeft"],
    playerHintNudge: "Use If-Else to keep moving forward whenever clear, and turn only when blocked.",
    idealUserBlocks: 6,
    startDirection: 0,
    // NORTH
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 3, 0, 0, 0, 0, 0],
      [0, 0, 1, 1, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 1, 1, 1, 0, 1, 0, 0],
      [0, 1, 0, 1, 1, 1, 0, 0],
      [0, 2, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever",
      "maze_ifElse"
    ],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnRight", label: "turn right" },
      { type: "maze_turnLeft", label: "turn left" }
    ],
    startBlocksXml: `<block type="maze_forever" editable="false" deletable="false"><statement name="DO"><block type="maze_ifElse" editable="false" deletable="false"><field name="DIR">isPathForward</field><statement name="ELSE"><block type="maze_ifElse" editable="false" deletable="false"><field name="DIR">isPathRight</field></block></statement></block></statement></block>`,
    hasLockedBlocks: true,
    stepModeEnabled: true,
    stepSpeed: 2
  }
];

// src/shared/levels/grade56.ts
var GRADE_56_LEVELS = [
  // ACT 1: KINEMATICS WARM-UP (L1–L3)
  {
    id: "grade56-1",
    category: "grade56",
    levelNumber: 1,
    title: "Plasma Chicane Sprint",
    concept: "sequencing",
    skin: "mecha_drone",
    instructions: "Calibrate Mecha Drone thrusters! Thread the plasma chicane to dock with the Quantum Processor in 7 blocks.",
    playerHintBlocks: ["maze_turnRight", "maze_turnLeft"],
    playerHintNudge: "Map out the exact kinematics path around the plasma barriers before hitting Run.",
    idealUserBlocks: 7,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 4, 4, 4, 4, 0, 0, 0],
      [0, 2, 1, 1, 4, 0, 0, 0],
      [0, 4, 4, 1, 1, 3, 0, 0],
      [0, 0, 0, 4, 4, 4, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: ["maze_moveForward", "maze_turnLeft", "maze_turnRight"],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnLeft", label: "turn left" },
      { type: "maze_turnRight", label: "turn right" }
    ],
    stepModeEnabled: true,
    stepSpeed: 3
  },
  {
    id: "grade56-2",
    category: "grade56",
    levelNumber: 2,
    title: "Firewall Bypass Maneuver",
    concept: "sequencing",
    skin: "mecha_drone",
    instructions: "Double Plasma Barriers block direct access. Reroute Mecha Drone underneath in exactly 8 blocks.",
    playerHintBlocks: ["maze_turnRight", "maze_turnLeft"],
    playerHintNudge: "Map out the exact kinematics path around the plasma barriers before hitting Run.",
    idealUserBlocks: 8,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 4, 4, 4, 4, 0, 0],
      [0, 0, 2, 4, 4, 3, 0, 0],
      [0, 0, 1, 1, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: ["maze_moveForward", "maze_turnLeft", "maze_turnRight"],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnLeft", label: "turn left" },
      { type: "maze_turnRight", label: "turn right" }
    ],
    stepModeEnabled: true,
    stepSpeed: 3
  },
  {
    id: "grade56-3",
    category: "grade56",
    levelNumber: 3,
    title: "Tight Sector S-Curve",
    concept: "sequencing",
    skin: "mecha_drone",
    instructions: "Navigate the S-curve laser sector cleanly with 9 exact kinematic commands.",
    playerHintBlocks: ["maze_turnRight", "maze_turnLeft"],
    playerHintNudge: "Map out the exact kinematics path around the plasma barriers before hitting Run.",
    idealUserBlocks: 9,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 1, 1, 1, 0, 0, 0],
      [0, 0, 1, 4, 3, 0, 0, 0],
      [0, 2, 1, 4, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: ["maze_moveForward", "maze_turnLeft", "maze_turnRight"],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnLeft", label: "turn left" },
      { type: "maze_turnRight", label: "turn right" }
    ],
    stepModeEnabled: true,
    stepSpeed: 3
  },
  // ACT 2: DUAL & NESTED COUNTED LOOPS (L4–L7)
  {
    id: "grade56-4",
    category: "grade56",
    levelNumber: 4,
    title: "Dual Vector Loops",
    concept: "counted_loops",
    skin: "mecha_drone",
    instructions: "Compress a 10-step L-corridor into just 5 blocks using two counted repeat loops.",
    playerHintBlocks: ["controls_repeat", "maze_turnRight"],
    playerHintNudge: "Identify repeated leg lengths or nested symmetry to minimize your block count.",
    idealUserBlocks: 5,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 2, 1, 1, 1, 1, 1, 0],
      [0, 0, 0, 0, 0, 4, 1, 0],
      [0, 0, 0, 0, 0, 4, 1, 0],
      [0, 0, 0, 0, 0, 4, 1, 0],
      [0, 0, 0, 0, 0, 0, 3, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "controls_repeat"
    ],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnRight", label: "turn right" },
      { type: "controls_repeat", label: "repeat N times" }
    ],
    stepModeEnabled: true,
    stepSpeed: 3
  },
  {
    id: "grade56-5",
    category: "grade56",
    levelNumber: 5,
    title: "Nested Loop Perimeter",
    concept: "counted_loops",
    skin: "mecha_drone",
    instructions: "Engineering Challenge: Three equal 4-tile perimeter sides! Use a NESTED repeat loop (a loop inside a loop) to solve in only 4 blocks.",
    playerHintBlocks: ["controls_repeat", "maze_turnRight"],
    playerHintNudge: "Identify repeated leg lengths or nested symmetry to minimize your block count.",
    idealUserBlocks: 4,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 2, 1, 1, 1, 1, 0, 0],
      [0, 0, 4, 4, 4, 1, 0, 0],
      [0, 0, 4, 0, 4, 1, 0, 0],
      [0, 0, 4, 4, 4, 1, 0, 0],
      [0, 3, 1, 1, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "controls_repeat"
    ],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnRight", label: "turn right" },
      { type: "controls_repeat", label: "repeat N times" }
    ],
    stepModeEnabled: true,
    stepSpeed: 2
  },
  {
    id: "grade56-6",
    category: "grade56",
    levelNumber: 6,
    title: "Nested Square Telemetry",
    concept: "counted_loops",
    skin: "mecha_drone",
    instructions: "Traverse a 3-leg counter-clockwise perimeter of 5-tile corridors in ONLY 4 blocks using nested loops.",
    playerHintBlocks: ["controls_repeat", "maze_turnLeft"],
    playerHintNudge: "Identify repeated leg lengths or nested symmetry to minimize your block count.",
    idealUserBlocks: 4,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 3, 1, 1, 1, 1, 1, 0],
      [0, 0, 4, 0, 0, 0, 1, 0],
      [0, 0, 0, 4, 0, 0, 1, 0],
      [0, 0, 0, 0, 4, 0, 1, 0],
      [0, 0, 0, 0, 0, 4, 1, 0],
      [0, 2, 1, 1, 1, 1, 1, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "controls_repeat"
    ],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnLeft", label: "turn left" },
      { type: "controls_repeat", label: "repeat N times" }
    ],
    stepModeEnabled: true,
    stepSpeed: 2
  },
  {
    id: "grade56-7",
    category: "grade56",
    levelNumber: 7,
    title: "Counted Zig-Zag Calibration",
    concept: "counted_loops",
    skin: "mecha_drone",
    instructions: "Execute 3 identical step cycles plus a final approach to reach the dock in 6 blocks.",
    playerHintBlocks: ["controls_repeat", "maze_turnRight"],
    playerHintNudge: "Identify repeated leg lengths or nested symmetry to minimize your block count.",
    idealUserBlocks: 6,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 1, 3, 0, 0],
      [0, 0, 0, 1, 1, 4, 0, 0],
      [0, 0, 1, 1, 4, 0, 0, 0],
      [0, 2, 1, 4, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "controls_repeat"
    ],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnLeft", label: "turn left" },
      { type: "maze_turnRight", label: "turn right" },
      { type: "controls_repeat", label: "repeat N times" }
    ],
    stepModeEnabled: true,
    stepSpeed: 2
  },
  // ACT 3: SENTINEL REPEAT-UNTIL ALGORITHMS (L8–L11)
  {
    id: "grade56-8",
    category: "grade56",
    levelNumber: 8,
    title: "Full-Grid Diagonal Ascent",
    concept: "until_loops",
    skin: "mecha_drone",
    instructions: "Switch to sentinel looping! Ascend the entire 8\xD78 diagonal circuit in 5 blocks.",
    playerHintBlocks: ["maze_forever", "maze_turnRight"],
    playerHintNudge: "Isolate the minimal invariant step-cycle and check whether you must turn before moving.",
    idealUserBlocks: 5,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 1],
      [0, 0, 0, 0, 0, 0, 3, 1],
      [0, 0, 0, 0, 0, 1, 1, 0],
      [0, 0, 0, 0, 1, 1, 0, 0],
      [0, 0, 0, 1, 1, 0, 0, 0],
      [0, 0, 1, 1, 0, 0, 0, 0],
      [0, 1, 1, 0, 0, 0, 0, 0],
      [2, 1, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever"
    ],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnLeft", label: "turn left" },
      { type: "maze_turnRight", label: "turn right" },
      { type: "maze_forever", label: "repeat until goal" }
    ],
    stepModeEnabled: true,
    stepSpeed: 2
  },
  {
    id: "grade56-9",
    category: "grade56",
    levelNumber: 9,
    title: "Hazard-Blocked Descent",
    concept: "until_loops",
    skin: "mecha_drone",
    instructions: "A plasma barrier blocks the first tile ahead. Design a 5-block turn-first sentinel cycle to descend safely.",
    playerHintBlocks: ["maze_forever", "maze_turnRight"],
    playerHintNudge: "Isolate the minimal invariant step-cycle and check whether you must turn before moving.",
    idealUserBlocks: 5,
    startDirection: 1,
    // EAST
    map: [
      [1, 0, 0, 0, 0, 0, 0, 0],
      [1, 2, 4, 0, 0, 0, 0, 0],
      [0, 1, 1, 4, 0, 0, 0, 0],
      [0, 0, 1, 1, 4, 0, 0, 0],
      [0, 0, 0, 1, 1, 4, 0, 0],
      [0, 0, 0, 0, 1, 1, 4, 0],
      [0, 0, 0, 0, 0, 1, 3, 0],
      [0, 0, 0, 0, 0, 0, 1, 1]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever"
    ],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnLeft", label: "turn left" },
      { type: "maze_turnRight", label: "turn right" },
      { type: "maze_forever", label: "repeat until goal" }
    ],
    stepModeEnabled: true,
    stepSpeed: 2
  },
  {
    id: "grade56-10",
    category: "grade56",
    levelNumber: 10,
    title: "Asymmetric 2\xD71 Step Wave",
    concept: "until_loops",
    skin: "mecha_drone",
    instructions: "This stepped bus advances 2 tiles east then 1 tile south on every cycle. Solve it in 6 blocks!",
    playerHintBlocks: ["maze_forever", "maze_turnRight"],
    playerHintNudge: "Isolate the minimal invariant step-cycle and check whether you must turn before moving.",
    idealUserBlocks: 6,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 2, 1, 1, 4, 0, 0, 0],
      [0, 0, 0, 1, 1, 1, 4, 0],
      [0, 0, 0, 0, 0, 1, 1, 1],
      [0, 0, 0, 0, 0, 0, 0, 3],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever"
    ],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnLeft", label: "turn left" },
      { type: "maze_turnRight", label: "turn right" },
      { type: "maze_forever", label: "repeat until goal" }
    ],
    stepModeEnabled: true,
    stepSpeed: 2
  },
  {
    id: "grade56-11",
    category: "grade56",
    levelNumber: 11,
    title: "Three-Tile Orbit Loop",
    concept: "until_loops",
    skin: "mecha_drone",
    instructions: "Every leg of this square containment ring is 3 tiles long. Orbit to the Quantum Core in 5 blocks.",
    playerHintBlocks: ["maze_forever", "maze_turnLeft"],
    playerHintNudge: "Isolate the minimal invariant step-cycle and check whether you must turn before moving.",
    idealUserBlocks: 5,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 3, 1, 1, 1, 0, 0],
      [0, 0, 0, 4, 4, 1, 0, 0],
      [0, 0, 0, 4, 4, 1, 0, 0],
      [0, 0, 2, 1, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever"
    ],
    requiredBlocks: [
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnLeft", label: "turn left" },
      { type: "maze_forever", label: "repeat until goal" }
    ],
    stepModeEnabled: true,
    stepSpeed: 2
  },
  // ACT 4: SINGLE & DUAL SENSOR CONDITIONALS (L12–L15)
  {
    id: "grade56-12",
    category: "grade56",
    levelNumber: 12,
    title: "Left-Sensor Decoy Filter",
    concept: "conditionals_if",
    skin: "mecha_drone",
    instructions: "Activate side LiDAR sensors! Spiral counter-clockwise while filtering out right-side plasma decoys in 4 blocks.",
    playerHintBlocks: ["maze_if_left", "maze_forever"],
    playerHintNudge: "Use LiDAR path sensors inside your loop to turn only on valid branches and ignore decoys.",
    idealUserBlocks: 4,
    startDirection: 3,
    // WEST
    map: [
      [0, 0, 0, 4, 0, 0, 0, 0],
      [0, 1, 1, 1, 1, 1, 2, 0],
      [4, 1, 0, 0, 0, 0, 0, 0],
      [0, 1, 0, 0, 0, 0, 0, 0],
      [0, 1, 0, 0, 3, 1, 1, 0],
      [0, 1, 0, 0, 0, 0, 1, 4],
      [0, 1, 1, 1, 1, 1, 1, 0],
      [0, 0, 0, 4, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever",
      "maze_if_left"
    ],
    requiredBlocks: [
      { type: "maze_forever", label: "repeat until goal" },
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_if_left", label: "if path to the left" },
      { type: "maze_turnLeft", label: "turn left" }
    ],
    stepModeEnabled: true,
    stepSpeed: 2
  },
  {
    id: "grade56-13",
    category: "grade56",
    levelNumber: 13,
    title: "Clockwise Plasma Spiral",
    concept: "conditionals_if",
    skin: "mecha_drone",
    instructions: "Ignore the left-side decoy stubs and spiral clockwise to the core using only 4 blocks.",
    playerHintBlocks: ["maze_if_right", "maze_forever"],
    playerHintNudge: "Use LiDAR path sensors inside your loop to turn only on valid branches and ignore decoys.",
    idealUserBlocks: 4,
    startDirection: 2,
    // SOUTH
    map: [
      [0, 0, 0, 4, 0, 0, 0, 0],
      [0, 0, 0, 1, 0, 0, 0, 0],
      [0, 0, 1, 1, 1, 2, 0, 0],
      [0, 0, 0, 0, 0, 1, 1, 4],
      [0, 1, 1, 3, 0, 1, 0, 4],
      [0, 1, 0, 0, 0, 1, 0, 1],
      [0, 1, 1, 1, 1, 1, 1, 1],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever",
      "maze_if_right"
    ],
    requiredBlocks: [
      { type: "maze_forever", label: "repeat until goal" },
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_if_right", label: "if path to the right" },
      { type: "maze_turnRight", label: "turn right" }
    ],
    stepModeEnabled: true,
    stepSpeed: 2
  },
  {
    id: "grade56-14",
    category: "grade56",
    levelNumber: 14,
    title: "Deep Reactor Vortex",
    concept: "conditionals_if",
    skin: "mecha_drone",
    instructions: "A 5-turn full-grid reactor spiral! Write a minimal 4-block sensor loop to reach the center core.",
    playerHintBlocks: ["maze_if_left", "maze_forever"],
    playerHintNudge: "Use LiDAR path sensors inside your loop to turn only on valid branches and ignore decoys.",
    idealUserBlocks: 4,
    startDirection: 0,
    // NORTH
    map: [
      [1, 1, 1, 1, 1, 1, 1, 0],
      [1, 0, 0, 0, 0, 0, 1, 0],
      [1, 0, 1, 1, 1, 0, 1, 0],
      [1, 0, 1, 3, 1, 0, 1, 0],
      [1, 0, 0, 0, 1, 0, 1, 0],
      [1, 0, 0, 0, 1, 0, 1, 0],
      [1, 1, 1, 1, 1, 0, 2, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever",
      "maze_if_left"
    ],
    requiredBlocks: [
      { type: "maze_forever", label: "repeat until goal" },
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_if_left", label: "if path to the left" },
      { type: "maze_turnLeft", label: "turn left" }
    ],
    stepModeEnabled: true,
    stepSpeed: 2
  },
  {
    id: "grade56-15",
    category: "grade56",
    levelNumber: 15,
    title: "Dual-Sensor S-Corridor",
    concept: "conditionals_if",
    skin: "mecha_drone",
    instructions: 'This corridor bends BOTH left and right with zero decoy branches! Use TWO "if" sensor blocks (left AND right) inside one loop (6 blocks).',
    playerHintBlocks: ["maze_if_left", "maze_if_right"],
    playerHintNudge: "Use LiDAR path sensors inside your loop to turn only on valid branches and ignore decoys.",
    idealUserBlocks: 6,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 2, 1, 1, 0, 1, 3, 0],
      [0, 0, 0, 1, 0, 1, 0, 0],
      [0, 0, 0, 1, 0, 1, 0, 0],
      [0, 0, 0, 1, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever",
      "maze_if_left",
      "maze_if_right"
    ],
    requiredBlocks: [
      { type: "maze_forever", label: "repeat until goal" },
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_if_left", label: "if path to the left" },
      { type: "maze_if_right", label: "if path to the right" },
      { type: "maze_turnLeft", label: "turn left" },
      { type: "maze_turnRight", label: "turn right" }
    ],
    stepModeEnabled: true,
    stepSpeed: 2
  },
  // ACT 5: IF-ELSE & AUTONOMOUS NESTED SOLVERS (L16–L20)
  {
    id: "grade56-16",
    category: "grade56",
    levelNumber: 16,
    title: "If-Else Decoy Matrix (Left)",
    concept: "conditionals_ifelse",
    skin: "mecha_drone",
    instructions: 'Decoy side paths appear on your turning side! Use "if path ahead ... else ..." to keep moving straight until blocked (4 blocks).',
    playerHintBlocks: ["maze_ifElse", "maze_forever"],
    playerHintNudge: "Build a priority decision tree: move ahead if open, otherwise branch cleanly on turns.",
    idealUserBlocks: 4,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 1, 4, 1, 1, 1, 0, 0],
      [0, 0, 1, 0, 0, 0, 0, 0],
      [3, 1, 1, 1, 1, 1, 1, 0],
      [0, 1, 0, 1, 0, 0, 1, 0],
      [1, 1, 1, 4, 1, 0, 1, 0],
      [0, 1, 0, 1, 0, 2, 1, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever",
      "maze_ifElse"
    ],
    requiredBlocks: [
      { type: "maze_forever", label: "repeat until goal" },
      { type: "maze_ifElse", label: "if-else path" },
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnLeft", label: "turn left" }
    ],
    stepModeEnabled: true,
    stepSpeed: 2
  },
  {
    id: "grade56-17",
    category: "grade56",
    levelNumber: 17,
    title: "If-Else Decoy Matrix (Right)",
    concept: "conditionals_ifelse",
    skin: "mecha_drone",
    instructions: 'High-density plasma decoy grid! Use "if path ahead" to ignore all 7 traps and turn right only at walls (4 blocks).',
    playerHintBlocks: ["maze_ifElse", "maze_forever"],
    playerHintNudge: "Build a priority decision tree: move ahead if open, otherwise branch cleanly on turns.",
    idealUserBlocks: 4,
    startDirection: 1,
    // EAST
    map: [
      [0, 0, 4, 0, 4, 0, 4, 0],
      [0, 0, 1, 0, 1, 0, 1, 0],
      [0, 2, 1, 1, 1, 1, 1, 0],
      [0, 0, 1, 1, 0, 1, 1, 0],
      [0, 0, 0, 0, 0, 0, 1, 0],
      [0, 0, 1, 1, 0, 1, 1, 0],
      [0, 1, 3, 1, 1, 1, 1, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever",
      "maze_ifElse"
    ],
    requiredBlocks: [
      { type: "maze_forever", label: "repeat until goal" },
      { type: "maze_ifElse", label: "if-else path" },
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnRight", label: "turn right" }
    ],
    stepModeEnabled: true,
    stepSpeed: 2
  },
  {
    id: "grade56-18",
    category: "grade56",
    levelNumber: 18,
    title: "Build Nested AI From Scratch",
    concept: "conditionals_ifelse",
    skin: "mecha_drone",
    instructions: 'No starter skeleton! Build a 6-block nested "if-else" autonomous solver from scratch to handle both left and right turns.',
    playerHintBlocks: ["maze_ifElse", "maze_forever"],
    playerHintNudge: "Build a priority decision tree: move ahead if open, otherwise branch cleanly on turns.",
    idealUserBlocks: 6,
    startDirection: 0,
    // NORTH
    map: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 3, 0, 0, 0, 0, 0],
      [0, 0, 1, 1, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 1, 1, 1, 0, 1, 0, 0],
      [0, 1, 0, 1, 1, 1, 0, 0],
      [0, 2, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever",
      "maze_ifElse"
    ],
    requiredBlocks: [
      { type: "maze_forever", label: "repeat until goal" },
      { type: "maze_ifElse", label: "if-else path" },
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnRight", label: "turn right" },
      { type: "maze_turnLeft", label: "turn left" }
    ],
    stepModeEnabled: true,
    stepSpeed: 2
  },
  {
    id: "grade56-19",
    category: "grade56",
    levelNumber: 19,
    title: "Full-Edge Serpent Corridor",
    concept: "conditionals_ifelse",
    skin: "mecha_drone",
    instructions: "Prove your autonomous nested if-else algorithm generalizes! Navigate this full 8\xD78 edge-hugging labyrinth (originally Classic Maze 2_19) in 6 blocks.",
    playerHintBlocks: ["maze_ifElse", "maze_forever"],
    playerHintNudge: "Build a priority decision tree: move ahead if open, otherwise branch cleanly on turns.",
    idealUserBlocks: 6,
    startDirection: 0,
    // NORTH
    map: [
      [1, 1, 1, 1, 1, 1, 1, 1],
      [1, 0, 0, 0, 0, 0, 0, 1],
      [1, 0, 1, 1, 1, 1, 1, 1],
      [1, 0, 1, 0, 0, 0, 0, 0],
      [1, 0, 1, 0, 1, 1, 1, 1],
      [1, 0, 1, 0, 3, 0, 0, 1],
      [1, 0, 1, 0, 0, 0, 0, 1],
      [2, 0, 1, 1, 1, 1, 1, 1]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever",
      "maze_ifElse"
    ],
    requiredBlocks: [
      { type: "maze_forever", label: "repeat until goal" },
      { type: "maze_ifElse", label: "if-else path" },
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnRight", label: "turn right" },
      { type: "maze_turnLeft", label: "turn left" }
    ],
    stepModeEnabled: true,
    stepSpeed: 2
  },
  {
    id: "grade56-20",
    category: "grade56",
    levelNumber: 20,
    title: "Grand Autonomous Championship",
    concept: "conditionals_ifelse",
    skin: "mecha_drone",
    instructions: "Championship Finale! Deploy your 6-block autonomous nested if-else solver across a 32-step multi-turn Plasma Labyrinth to win the Cyber Engineer Championship!",
    playerHintBlocks: ["maze_ifElse", "maze_forever"],
    playerHintNudge: "Build a priority decision tree: move ahead if open, otherwise branch cleanly on turns.",
    idealUserBlocks: 6,
    startDirection: 1,
    // EAST
    map: [
      [2, 1, 1, 4, 1, 1, 1, 3],
      [4, 0, 1, 4, 1, 0, 4, 0],
      [1, 1, 1, 4, 1, 1, 1, 4],
      [1, 0, 4, 0, 0, 4, 1, 0],
      [1, 1, 1, 1, 4, 0, 1, 0],
      [0, 4, 0, 1, 4, 0, 1, 0],
      [0, 0, 0, 1, 1, 1, 1, 0],
      [0, 0, 0, 0, 4, 0, 0, 0]
    ],
    toolbox: [
      "maze_moveForward",
      "maze_turnLeft",
      "maze_turnRight",
      "maze_forever",
      "maze_ifElse"
    ],
    requiredBlocks: [
      { type: "maze_forever", label: "repeat until goal" },
      { type: "maze_ifElse", label: "if-else path" },
      { type: "maze_moveForward", label: "move forward" },
      { type: "maze_turnRight", label: "turn right" },
      { type: "maze_turnLeft", label: "turn left" }
    ],
    stepModeEnabled: true,
    stepSpeed: 2
  }
];

// src/shared/levels/index.ts
var CATEGORY_LIST = [
  {
    id: "grade12",
    name: "Spark Bots",
    gradeLabel: "Grade 1\u20132",
    subtitle: "Junior Robotics Explorers",
    ageRange: "Ages 6\u20138",
    accentColor: "#F7B928",
    badgeColor: "#5BB875",
    robotName: "Sparky Rover",
    blockScale: 1.12,
    showCodeByDefault: false,
    showCompass: true,
    description: "Large icon-friendly coding blocks, compass guides, step-by-step playback from Level 1, and scaffolded robotics puzzles building from sequencing into smart sensors.",
    highlights: [
      "20 Junior-tuned puzzles (Sequencing \u2192 Loops \u2192 Guided Sensors)",
      "Big tactile blocks + visual compass & Step debugger",
      "Locked helper frames on milestone levels"
    ]
  },
  {
    id: "grade34",
    name: "Robo Builders",
    gradeLabel: "Grade 3\u20134",
    subtitle: "Classic 20-Level Blockly Maze",
    ageRange: "Ages 8\u201310",
    accentColor: "#29B5E8",
    badgeColor: "#29B5E8",
    robotName: "Volt / Circuit / Cryo Bot",
    blockScale: 1,
    showCodeByDefault: false,
    showCompass: false,
    description: "The complete reverse-engineered 20-level Blockly Maze progression remixed for STEAM Robotics\u2014mastering sequencing, counted loops, sentinel loops, if, and nested if-else logic.",
    highlights: [
      "Exact 20-level Classic Maze geometry & par scoring",
      "3 Robotics Arenas: Gear Workshop \u2192 Sensor Factory \u2192 Cryo Vault",
      "On-demand JavaScript Show Code & Step debugger"
    ]
  },
  {
    id: "grade56",
    name: "Cyber Engineers",
    gradeLabel: "Grade 5\u20136",
    subtitle: "Autonomous Robotics Challenge",
    ageRange: "Ages 10\u201312",
    accentColor: "#E9356D",
    badgeColor: "#E9356D",
    robotName: "Mecha Drone",
    blockScale: 0.94,
    showCodeByDefault: true,
    showCompass: false,
    description: "Competitive robotics track featuring nested counted loops, dual left/right sensors, plasma decoy grids, live JavaScript preview, and unassisted autonomous maze solvers.",
    highlights: [
      "20 Advanced missions with zero hand-holding skeletons",
      "Nested loops, dual sensors & 32-step championship labyrinth",
      "Live JavaScript preview & strict optimal efficiency par"
    ]
  }
];
var CATEGORY_MAP = {
  grade12: CATEGORY_LIST[0],
  grade34: CATEGORY_LIST[1],
  grade56: CATEGORY_LIST[2]
};
var LEVELS_BY_CATEGORY = {
  grade12: GRADE_12_LEVELS,
  grade34: GRADE_34_LEVELS,
  grade56: GRADE_56_LEVELS
};
var CONCEPT_LABELS = {
  sequencing: "Sequencing & Turns",
  counted_loops: "Counted Loops (Repeat N)",
  until_loops: "Goal Loops (Repeat Until)",
  conditionals_if: "Path Sensors (If)",
  conditionals_ifelse: "Autonomous Logic (If-Else)"
};
function getLevelsForCategory(category) {
  return LEVELS_BY_CATEGORY[category];
}
function getLevel(category, levelNumber) {
  const levels = LEVELS_BY_CATEGORY[category];
  const found = levels.find((l) => l.levelNumber === levelNumber);
  if (!found) {
    throw new Error(`Level ${levelNumber} not found in category ${category}`);
  }
  return found;
}

// src/shared/playerMerge.ts
var STATUS_RANK = {
  not_started: 0,
  attempted: 1,
  passed: 2,
  optimal: 3
};
function isValidStatus(val) {
  return val === "not_started" || val === "attempted" || val === "passed" || val === "optimal";
}
function mergeLevelProgressMonotonic(base, incoming) {
  if (!incoming || typeof incoming !== "object") {
    return { merged: base, changed: false };
  }
  const lvlNum = base.levelNumber;
  const incStatus = isValidStatus(incoming.status) ? incoming.status : "not_started";
  const baseRank = STATUS_RANK[base.status];
  const incRank = STATUS_RANK[incStatus];
  const mergedStatus = incRank > baseRank ? incStatus : base.status;
  const minPointsForSolved = 100 + lvlNum * 5;
  const maxLegalPointsForLevel = 200 + lvlNum * 5;
  const rawIncPoints = typeof incoming.pointsEarned === "number" && Number.isFinite(incoming.pointsEarned) ? Math.max(0, Math.min(maxLegalPointsForLevel, Math.floor(incoming.pointsEarned))) : 0;
  let mergedPoints = Math.max(base.pointsEarned, rawIncPoints);
  if ((mergedStatus === "passed" || mergedStatus === "optimal") && mergedPoints < minPointsForSolved) {
    mergedPoints = mergedStatus === "optimal" ? minPointsForSolved + 50 : minPointsForSolved;
  }
  if (mergedStatus === "not_started" || mergedStatus === "attempted") {
    mergedPoints = 0;
  }
  const rawIncAttempts = typeof incoming.attempts === "number" && Number.isFinite(incoming.attempts) ? Math.max(0, Math.min(999, Math.floor(incoming.attempts))) : 0;
  let mergedAttempts = Math.max(base.attempts, rawIncAttempts);
  if ((mergedStatus === "passed" || mergedStatus === "optimal" || mergedStatus === "attempted") && mergedAttempts < 1) {
    mergedAttempts = 1;
  }
  const rawIncHints = typeof incoming.hintsUsed === "number" && Number.isFinite(incoming.hintsUsed) ? Math.max(0, Math.min(99, Math.floor(incoming.hintsUsed))) : 0;
  const mergedHints = Math.max(base.hintsUsed, rawIncHints);
  const incBlocks = typeof incoming.bestBlocks === "number" && Number.isFinite(incoming.bestBlocks) && incoming.bestBlocks > 0 ? Math.floor(incoming.bestBlocks) : null;
  const mergedBestBlocks = base.bestBlocks !== null && incBlocks !== null ? Math.min(base.bestBlocks, incBlocks) : base.bestBlocks ?? incBlocks;
  const incTime = typeof incoming.bestTimeMs === "number" && Number.isFinite(incoming.bestTimeMs) && incoming.bestTimeMs > 0 ? Math.floor(incoming.bestTimeMs) : null;
  const mergedBestTimeMs = base.bestTimeMs !== null && incTime !== null ? Math.min(base.bestTimeMs, incTime) : base.bestTimeMs ?? incTime;
  const incCode = typeof incoming.lastCode === "string" ? incoming.lastCode.slice(0, 4e3) : "";
  const mergedCode = incRank > baseRank && incCode ? incCode : base.lastCode || incCode;
  const incCompletedAt = typeof incoming.completedAt === "string" && incoming.completedAt ? incoming.completedAt : null;
  const mergedCompletedAt = base.completedAt || incCompletedAt;
  const changed = mergedStatus !== base.status || mergedPoints !== base.pointsEarned || mergedAttempts !== base.attempts || mergedHints !== base.hintsUsed || mergedBestBlocks !== base.bestBlocks || mergedBestTimeMs !== base.bestTimeMs || mergedCode !== base.lastCode || mergedCompletedAt !== base.completedAt;
  if (!changed) {
    return { merged: base, changed: false };
  }
  return {
    changed: true,
    merged: {
      ...base,
      status: mergedStatus,
      pointsEarned: mergedPoints,
      attempts: mergedAttempts,
      hintsUsed: mergedHints,
      bestBlocks: mergedBestBlocks,
      bestTimeMs: mergedBestTimeMs,
      lastCode: mergedCode,
      completedAt: mergedCompletedAt
    }
  };
}
function mergePlayerRecordsMonotonic(base, incoming, preferIncomingCurrentLevel = false) {
  if (!incoming || typeof incoming !== "object") {
    return { player: base, levelsChanged: false };
  }
  const catDefs = getLevelsForCategory(base.category);
  const nextLevels = { ...base.levels };
  let levelsChanged = false;
  for (const def of catDefs) {
    const lvl = def.levelNumber;
    const baseRec = nextLevels[lvl] ?? {
      levelNumber: lvl,
      status: "not_started",
      bestBlocks: null,
      idealBlocks: def.idealUserBlocks,
      attempts: 0,
      hintsUsed: 0,
      bestTimeMs: null,
      pointsEarned: 0,
      lastCode: "",
      completedAt: null,
      concept: def.concept
    };
    const incRec = incoming.levels?.[lvl];
    const { merged, changed } = mergeLevelProgressMonotonic(baseRec, incRec);
    nextLevels[lvl] = merged;
    if (changed) levelsChanged = true;
  }
  let highestSolved = 0;
  for (let i = 1; i <= 20; i++) {
    const st = nextLevels[i]?.status;
    if (st === "passed" || st === "optimal") {
      highestSolved = i;
    }
  }
  const frontierLevel = highestSolved >= 20 ? 20 : highestSolved > 0 ? highestSolved + 1 : 1;
  const incCurrentLvl = typeof incoming.currentLevel === "number" && Number.isFinite(incoming.currentLevel) ? Math.max(1, Math.min(20, Math.floor(incoming.currentLevel))) : base.currentLevel;
  const nextCurrentLevel = preferIncomingCurrentLevel ? incCurrentLvl : Math.min(20, Math.max(base.currentLevel, incCurrentLvl, frontierLevel));
  const baseTel = base.telemetry;
  const incTel = incoming.telemetry;
  let nextTelemetry = baseTel;
  let telemetryChanged = false;
  const lvl20Rec = nextLevels[20];
  const isLvl20Solved = lvl20Rec?.status === "optimal" || lvl20Rec?.status === "passed";
  if (isLvl20Solved && (baseTel.currentLevel < 20 || baseTel.liveStatus !== "optimal" && baseTel.liveStatus !== "passed")) {
    nextTelemetry = {
      ...baseTel,
      currentLevel: 20,
      liveStatus: lvl20Rec.status === "optimal" ? "optimal" : "passed",
      liveBlockCount: lvl20Rec.bestBlocks ?? baseTel.liveBlockCount,
      liveCode: lvl20Rec.lastCode || baseTel.liveCode,
      currentLevelAttempts: lvl20Rec.attempts,
      currentLevelHints: lvl20Rec.hintsUsed,
      lastErrorMessage: null,
      updatedAt: incTel?.updatedAt && incTel.updatedAt > baseTel.updatedAt ? incTel.updatedAt : baseTel.updatedAt
    };
    telemetryChanged = true;
  } else if (levelsChanged && baseTel.currentLevel < frontierLevel) {
    const focusRec = nextLevels[frontierLevel];
    const focusStatus = focusRec?.status === "optimal" ? "optimal" : focusRec?.status === "passed" ? "passed" : "idle";
    nextTelemetry = {
      ...baseTel,
      currentLevel: frontierLevel,
      liveStatus: focusStatus,
      liveBlockCount: focusRec?.bestBlocks ?? 0,
      liveCode: focusRec?.lastCode || "",
      currentLevelAttempts: focusRec?.attempts ?? 0,
      currentLevelHints: focusRec?.hintsUsed ?? 0,
      lastErrorMessage: null
    };
    telemetryChanged = true;
  } else if (incTel && typeof incTel === "object" && incTel.updatedAt && (!baseTel.updatedAt || incTel.updatedAt > baseTel.updatedAt) && typeof incTel.currentLevel === "number" && incTel.currentLevel >= baseTel.currentLevel) {
    nextTelemetry = {
      ...baseTel,
      ...incTel,
      currentLevel: Math.max(1, Math.min(20, Math.floor(incTel.currentLevel)))
    };
    telemetryChanged = true;
  }
  const nextTimerStartedAt = preferIncomingCurrentLevel ? incoming.timerStartedAt !== void 0 ? incoming.timerStartedAt : base.timerStartedAt : base.timerStartedAt;
  const nextTimerBonusSeconds = preferIncomingCurrentLevel ? incoming.timerBonusSeconds !== void 0 ? incoming.timerBonusSeconds : base.timerBonusSeconds : base.timerBonusSeconds;
  const nextTimerCompletedAt = preferIncomingCurrentLevel ? incoming.timerCompletedAt !== void 0 ? incoming.timerCompletedAt : base.timerCompletedAt : isLvl20Solved && highestSolved >= 20 ? base.timerCompletedAt ?? incoming.timerCompletedAt ?? null : base.timerCompletedAt;
  const timerFieldsChanged = nextTimerStartedAt !== base.timerStartedAt || nextTimerBonusSeconds !== base.timerBonusSeconds || nextTimerCompletedAt !== base.timerCompletedAt;
  if (!levelsChanged && !telemetryChanged && !timerFieldsChanged && nextCurrentLevel === base.currentLevel) {
    return { player: base, levelsChanged: false };
  }
  return {
    levelsChanged: levelsChanged || telemetryChanged,
    player: {
      ...base,
      currentLevel: nextCurrentLevel,
      timerStartedAt: nextTimerStartedAt,
      timerBonusSeconds: nextTimerBonusSeconds,
      timerCompletedAt: nextTimerCompletedAt,
      levels: nextLevels,
      telemetry: nextTelemetry
    }
  };
}
function buildCompactPlayerBackup(player) {
  const activeLevels = {};
  for (const [k, rec] of Object.entries(player.levels)) {
    if (rec && (rec.status !== "not_started" || rec.attempts > 0)) {
      activeLevels[Number(k)] = rec;
    }
  }
  return {
    id: player.id,
    name: player.name,
    avatar: player.avatar,
    category: player.category,
    roomCode: player.roomCode,
    releasedByTeacher: Boolean(player.releasedByTeacher),
    currentLevel: player.currentLevel,
    joinedAt: player.joinedAt,
    timerStartedAt: player.timerStartedAt ?? null,
    timerCompletedAt: player.timerCompletedAt ?? null,
    levels: activeLevels,
    telemetry: player.telemetry
  };
}

// src/shared/types.ts
var ALL_ROOMS_CODE = "ALL-ROOMS";

// server/cloudKv.ts
import Redis from "ioredis";
function getRestCredentials() {
  const directUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
  const directToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
  if (directUrl.trim() && directToken.trim()) {
    return {
      url: directUrl.trim().replace(/\/$/, ""),
      token: directToken.trim()
    };
  }
  for (const [key, val] of Object.entries(process.env)) {
    if (!val?.trim()) continue;
    if (key.endsWith("_REST_API_URL")) {
      const prefix = key.slice(0, -"_REST_API_URL".length);
      const matchingToken = process.env[`${prefix}_REST_API_TOKEN`];
      if (matchingToken?.trim()) {
        return {
          url: val.trim().replace(/\/$/, ""),
          token: matchingToken.trim()
        };
      }
    }
    if (key.endsWith("_REDIS_REST_URL")) {
      const prefix = key.slice(0, -"_REDIS_REST_URL".length);
      const matchingToken = process.env[`${prefix}_REDIS_REST_TOKEN`];
      if (matchingToken?.trim()) {
        return {
          url: val.trim().replace(/\/$/, ""),
          token: matchingToken.trim()
        };
      }
    }
  }
  return null;
}
function getRedisTcpUrl() {
  const direct = process.env.REDIS_URL || process.env.KV_URL || "";
  if (direct.trim()) return direct.trim();
  for (const [key, val] of Object.entries(process.env)) {
    if (val?.trim() && (key.endsWith("_REDIS_URL") || key.endsWith("_KV_URL")) && (val.startsWith("redis://") || val.startsWith("rediss://"))) {
      return val.trim();
    }
  }
  return null;
}
var globalRedisRef = globalThis;
function getIoRedisClient() {
  const tcpUrl = getRedisTcpUrl();
  if (!tcpUrl) return null;
  if (!globalRedisRef.__STEAM_ARENA_IOREDIS__) {
    globalRedisRef.__STEAM_ARENA_IOREDIS__ = new Redis(tcpUrl, {
      maxRetriesPerRequest: 2,
      enableReadyCheck: false,
      lazyConnect: false
    });
    globalRedisRef.__STEAM_ARENA_IOREDIS__.on("error", () => {
    });
  }
  return globalRedisRef.__STEAM_ARENA_IOREDIS__;
}
function isCloudKvConfigured() {
  return getRestCredentials() !== null || getRedisTcpUrl() !== null;
}
async function runUpstashCommand(args) {
  const creds = getRestCredentials();
  if (!creds) return null;
  const res = await fetch(creds.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${creds.token}`,
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    },
    body: JSON.stringify(args)
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data.result ?? null;
}
async function kvHGetAll(hashKey) {
  try {
    if (getRestCredentials()) {
      const raw = await runUpstashCommand(["HGETALL", hashKey]);
      if (!Array.isArray(raw) || raw.length === 0) return {};
      const out = {};
      for (let i = 0; i < raw.length; i += 2) {
        const k = String(raw[i] ?? "");
        const v = String(raw[i + 1] ?? "");
        if (k) out[k] = v;
      }
      return out;
    }
    const client = getIoRedisClient();
    if (client) {
      return await client.hgetall(hashKey);
    }
  } catch {
  }
  return null;
}
async function kvHSet(hashKey, field, value) {
  try {
    if (getRestCredentials()) {
      await runUpstashCommand(["HSET", hashKey, field, value]);
      return;
    }
    const client = getIoRedisClient();
    if (client) {
      await client.hset(hashKey, field, value);
    }
  } catch {
  }
}
async function kvHDel(hashKey, field) {
  try {
    if (getRestCredentials()) {
      await runUpstashCommand(["HDEL", hashKey, field]);
      return;
    }
    const client = getIoRedisClient();
    if (client) {
      await client.hdel(hashKey, field);
    }
  } catch {
  }
}

// server/scoring.ts
function calculateLevelPoints(input) {
  if (!input.passed) return 0;
  const basePoints = 100 + input.levelNumber * 5;
  const optimalBonus = input.optimal ? 50 : 0;
  const firstTryBonus = input.attemptsOnLevel === 1 && input.hintsUsed === 0 ? 25 : 0;
  const seconds = Math.max(1, input.durationMs / 1e3);
  const speedBonus = seconds <= 20 ? 25 : seconds >= 180 ? 0 : Math.round((180 - seconds) / 160 * 25);
  const hintPenalty = Math.min(30, Math.max(0, input.hintsUsed) * 10);
  return Math.max(
    basePoints,
    basePoints + optimalBonus + firstTryBonus + speedBonus - hintPenalty
  );
}
function createInitialLevelsMap(category) {
  const levels = getLevelsForCategory(category);
  const record = {};
  for (const lvl of levels) {
    record[lvl.levelNumber] = {
      levelNumber: lvl.levelNumber,
      status: "not_started",
      bestBlocks: null,
      idealBlocks: lvl.idealUserBlocks,
      attempts: 0,
      hintsUsed: 0,
      bestTimeMs: null,
      pointsEarned: 0,
      lastCode: "",
      completedAt: null,
      concept: lvl.concept
    };
  }
  return record;
}
function buildLeaderboardEntries(players) {
  const raw = players.map((player) => {
    const levelList = Object.values(player.levels);
    const completed = levelList.filter(
      (l) => l.status === "passed" || l.status === "optimal"
    );
    const optimal = levelList.filter((l) => l.status === "optimal");
    const totalPoints = levelList.reduce((acc, l) => acc + l.pointsEarned, 0);
    const totalAttempts = levelList.reduce((acc, l) => acc + l.attempts, 0);
    const firstTrySolves = completed.filter((l) => l.attempts === 1).length;
    const totalTimeMs = completed.reduce(
      (acc, l) => acc + (l.bestTimeMs ?? 0),
      0
    );
    const accuracyPercent = totalAttempts > 0 ? Math.min(100, Math.round(completed.length / totalAttempts * 100)) : 0;
    const efficiencyPercent = completed.length > 0 ? Math.round(
      completed.reduce((acc, l) => {
        if (!l.bestBlocks || l.bestBlocks <= 0) return acc + 1;
        return acc + Math.min(1, l.idealBlocks / l.bestBlocks);
      }, 0) / completed.length * 100
    ) : 0;
    return {
      rank: 0,
      categoryRank: 0,
      playerId: player.id,
      roomCode: player.roomCode,
      name: player.name,
      avatar: player.avatar,
      category: player.category,
      isBot: Boolean(player.isBot),
      releasedByTeacher: Boolean(player.releasedByTeacher),
      connected: player.connected,
      currentLevel: player.currentLevel,
      levelsCompleted: completed.length,
      optimalCount: optimal.length,
      totalPoints,
      totalAttempts,
      firstTrySolves,
      accuracyPercent,
      efficiencyPercent,
      totalTimeMs,
      lastActiveAt: player.lastActiveAt,
      timerStartedAt: player.timerStartedAt ?? null,
      timerBonusSeconds: player.timerBonusSeconds ?? 0,
      timerCompletedAt: player.timerCompletedAt ?? null
    };
  });
  const comparator = (a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.levelsCompleted !== a.levelsCompleted)
      return b.levelsCompleted - a.levelsCompleted;
    if (b.optimalCount !== a.optimalCount)
      return b.optimalCount - a.optimalCount;
    if (a.levelsCompleted > 0 && b.levelsCompleted > 0) {
      if (a.totalTimeMs !== b.totalTimeMs) return a.totalTimeMs - b.totalTimeMs;
    }
    return a.name.localeCompare(b.name);
  };
  const sortedOverall = [...raw].sort(comparator);
  const categoryCounters = {
    grade12: 0,
    grade34: 0,
    grade56: 0
  };
  return sortedOverall.map((entry, index) => {
    categoryCounters[entry.category] += 1;
    return {
      ...entry,
      rank: index + 1,
      categoryRank: categoryCounters[entry.category]
    };
  });
}
function getRankTitle(levelsCompleted, optimalCount, category) {
  const trackLabel = CATEGORY_MAP[category].name;
  if (levelsCompleted === 20 && optimalCount >= 18) {
    return `Grand ${trackLabel} Champion`;
  }
  if (levelsCompleted === 20) {
    return `${trackLabel} Finisher`;
  }
  if (levelsCompleted >= 15) {
    return "Autonomous Logic Architect";
  }
  if (levelsCompleted >= 10) {
    return "Robotics Loop Specialist";
  }
  if (levelsCompleted >= 5) {
    return "Circuit Navigator";
  }
  if (levelsCompleted >= 1) {
    return "Junior Bot Coder";
  }
  return "STEAM Robotics Cadet";
}
function buildConceptMastery(player) {
  const levels = Object.values(player.levels);
  const conceptsInOrder = [
    "sequencing",
    "counted_loops",
    "until_loops",
    "conditionals_if",
    "conditionals_ifelse"
  ];
  return conceptsInOrder.map((concept) => {
    const matching = levels.filter((l) => l.concept === concept);
    if (matching.length === 0) return null;
    const passed = matching.filter(
      (l) => l.status === "passed" || l.status === "optimal"
    ).length;
    const optimal = matching.filter((l) => l.status === "optimal").length;
    const masteryPercent = Math.round(
      (passed * 0.7 + optimal * 0.3) / matching.length * 100
    );
    return {
      concept,
      label: CONCEPT_LABELS[concept],
      totalLevels: matching.length,
      passedLevels: passed,
      optimalLevels: optimal,
      masteryPercent
    };
  }).filter((item) => item !== null);
}
function buildPlayerStandingReport(params) {
  const { roomCode, roomName, player, allPlayers } = params;
  const leaderboard = buildLeaderboardEntries(allPlayers);
  const entry = leaderboard.find((e) => e.playerId === player.id);
  if (!entry) {
    throw new Error(`Player ${player.id} not found in leaderboard`);
  }
  const categoryEntries = leaderboard.filter(
    (e) => e.category === player.category
  );
  const totalInCategory = categoryEntries.length;
  const percentileInCategory = totalInCategory <= 1 ? 100 : Math.max(
    1,
    Math.round(
      (totalInCategory - entry.categoryRank + 1) / totalInCategory * 100
    )
  );
  const conceptMastery = buildConceptMastery(player);
  const levelMatrix = Object.values(player.levels).sort(
    (a, b) => a.levelNumber - b.levelNumber
  );
  const strengths = [];
  const recommendations = [];
  if (entry.optimalCount >= 5 && entry.efficiencyPercent >= 90) {
    strengths.push(
      `High code efficiency (${entry.efficiencyPercent}%) \u2014 consistently writes concise solutions at or near ideal block par.`
    );
  }
  if (entry.firstTrySolves >= 3) {
    strengths.push(
      `Strong planning accuracy with ${entry.firstTrySolves} first-try level completions.`
    );
  }
  const topConcepts = conceptMastery.filter((c) => c.masteryPercent >= 80);
  if (topConcepts.length > 0) {
    strengths.push(
      `Mastered ${topConcepts.map((c) => c.label).join(", ")}.`
    );
  }
  if (strengths.length === 0) {
    strengths.push(
      `Active participant in the ${CATEGORY_MAP[player.category].gradeLabel} (${CATEGORY_MAP[player.category].name}) division.`
    );
  }
  const suboptimalLevels = levelMatrix.filter((l) => l.status === "passed");
  if (suboptimalLevels.length > 0) {
    const nums = suboptimalLevels.slice(0, 4).map((l) => `L${l.levelNumber}`).join(", ");
    recommendations.push(
      `Revisit ${nums} to trim extra blocks down to par for +50 Optimal Star bonus points each.`
    );
  }
  const weakConcepts = conceptMastery.filter(
    (c) => c.passedLevels < c.totalLevels
  );
  if (weakConcepts.length > 0) {
    recommendations.push(
      `Focus next on ${weakConcepts[0].label} (${weakConcepts[0].passedLevels}/${weakConcepts[0].totalLevels} completed). Use Step mode to trace each block.`
    );
  }
  if (entry.levelsCompleted === 20 && suboptimalLevels.length === 0) {
    recommendations.push(
      player.category !== "grade56" ? `Ready to level up! Try competing in the next grade category for tougher autonomous robotics challenges.` : `Perfect 20/20 Optimal Championship run! Try improving speed runs or mentoring classmates.`
    );
  }
  return {
    generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    roomCode,
    roomName,
    entry,
    totalInCategory,
    percentileInCategory,
    rankTitle: getRankTitle(
      entry.levelsCompleted,
      entry.optimalCount,
      player.category
    ),
    conceptMastery,
    levelMatrix,
    strengths,
    recommendations
  };
}
function escapeCsvCell(value) {
  const str = value === null || value === void 0 ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}
function buildStandingsCsv(roomCode, players) {
  const entries = buildLeaderboardEntries(players);
  const playerMap = new Map(players.map((p) => [p.id, p]));
  const headers = [
    "Room Code",
    "Overall Rank",
    "Category Rank",
    "Category",
    "Player Name",
    "Status",
    "Levels Completed (/20)",
    "Optimal Stars",
    "Total Score",
    "Efficiency %",
    "Accuracy %",
    "First-Try Solves",
    "Total Attempts",
    "Total Solve Time (s)",
    "Rank Title",
    "Sequencing %",
    "Counted Loops %",
    "Until Loops %",
    "Conditionals If %",
    "Conditionals If-Else %"
  ];
  const rows = entries.map((e) => {
    const player = playerMap.get(e.playerId);
    const mastery = buildConceptMastery(player);
    const masteryByTag = new Map(mastery.map((m) => [m.concept, m.masteryPercent]));
    return [
      roomCode,
      e.rank,
      e.categoryRank,
      CATEGORY_MAP[e.category].gradeLabel,
      e.name,
      e.connected ? "Online" : "Offline",
      e.levelsCompleted,
      e.optimalCount,
      e.totalPoints,
      e.efficiencyPercent,
      e.accuracyPercent,
      e.firstTrySolves,
      e.totalAttempts,
      (e.totalTimeMs / 1e3).toFixed(1),
      getRankTitle(e.levelsCompleted, e.optimalCount, e.category),
      masteryByTag.get("sequencing") ?? "",
      masteryByTag.get("counted_loops") ?? "",
      masteryByTag.get("until_loops") ?? "",
      masteryByTag.get("conditionals_if") ?? "",
      masteryByTag.get("conditionals_ifelse") ?? ""
    ].map(escapeCsvCell);
  });
  return [headers.map(escapeCsvCell).join(","), ...rows.map((r) => r.join(","))].join(
    "\r\n"
  );
}

// server/roomStore.ts
var DEFAULT_ROOM_CODE = "STEAM-101";
var REHEARSAL_ROOM_CODE = "TEST-RUN";
var MAX_ACTIVITY_ITEMS = 120;
function normalizeRoomCode(raw) {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 16);
  return cleaned || DEFAULT_ROOM_CODE;
}
function sanitizePlayerName(raw) {
  return raw.trim().replace(/\s+/g, " ").slice(0, 28);
}
function isValidCategory(value) {
  return value === "grade12" || value === "grade34" || value === "grade56";
}
function createInitialTelemetry(levelNumber = 1) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  return {
    currentLevel: levelNumber,
    levelStartedAt: now,
    liveBlockCount: 0,
    liveCode: "",
    liveStatus: "idle",
    lastErrorMessage: null,
    currentLevelAttempts: 0,
    currentLevelHints: 0,
    updatedAt: now
  };
}
function evaluatePlayerHelp(player) {
  const activeLvlNum = player.telemetry?.currentLevel || player.currentLevel;
  const lvlRec = player.levels[activeLvlNum];
  const telemetry = player.telemetry ?? createInitialTelemetry(activeLvlNum);
  const isAlreadyPassed = lvlRec?.status === "passed" || lvlRec?.status === "optimal";
  const failedAttempts = isAlreadyPassed ? 0 : lvlRec?.attempts ?? 0;
  if (failedAttempts >= 3) {
    return {
      needsHelp: true,
      helpReason: `${failedAttempts} failed runs on L${activeLvlNum}`
    };
  }
  if (!isAlreadyPassed && telemetry.liveStatus === "timeout") {
    return {
      needsHelp: true,
      helpReason: `Infinite loop on L${activeLvlNum}`
    };
  }
  if (!isAlreadyPassed && failedAttempts >= 2 && (telemetry.liveStatus === "crashed_obstacle" || telemetry.liveStatus === "crashed_wall")) {
    return {
      needsHelp: true,
      helpReason: `Repeated collisions on L${activeLvlNum}`
    };
  }
  return { needsHelp: false, helpReason: null };
}
var CLOUD_KV_ROOMS_HASH = "steam_robotics_rooms_hash_v2";
var CLOUD_KV_HEARTBEATS_HASH = "steam_robotics_heartbeats_hash_v2";
var CLOUD_KV_BACKUPS_HASH = "steam_robotics_backups_hash_v2";
var ONLINE_HEARTBEAT_TTL_MS = 3e4;
function isLivePlayerOnline(player, heartbeatMs) {
  if (player.isBot) return true;
  if (player.releasedByTeacher) return false;
  const parsedLast = Date.parse(player.lastActiveAt);
  const effectiveMs = Math.max(
    Number.isFinite(parsedLast) ? parsedLast : 0,
    heartbeatMs ?? 0
  );
  if (effectiveMs <= 0) return player.connected;
  if (!player.connected && (!heartbeatMs || heartbeatMs <= parsedLast)) {
    return false;
  }
  return Date.now() - effectiveMs < ONLINE_HEARTBEAT_TTL_MS;
}
function finalizeReleasedPlayerState(player, nowIso) {
  let highestSolved = 0;
  for (let i = 1; i <= 20; i++) {
    const st = player.levels[i]?.status;
    if (st === "optimal" || st === "passed") {
      highestSolved = i;
    }
  }
  const lvl20 = player.levels[20];
  const isLvl20Solved = lvl20?.status === "optimal" || lvl20?.status === "passed";
  if (isLvl20Solved) {
    return {
      ...player,
      releasedByTeacher: true,
      connected: false,
      currentLevel: 20,
      lastActiveAt: nowIso,
      telemetry: {
        ...player.telemetry,
        currentLevel: 20,
        liveStatus: lvl20.status === "optimal" ? "optimal" : "passed",
        liveBlockCount: lvl20.bestBlocks ?? player.telemetry.liveBlockCount,
        liveCode: lvl20.lastCode || player.telemetry.liveCode,
        currentLevelAttempts: lvl20.attempts,
        currentLevelHints: lvl20.hintsUsed,
        lastErrorMessage: null
      }
    };
  }
  const focusLvl = Math.min(
    20,
    Math.max(
      player.currentLevel,
      player.telemetry?.currentLevel || 1,
      highestSolved > 0 ? highestSolved + 1 : 1
    )
  );
  const focusRec = player.levels[focusLvl];
  const settledStatus = focusRec?.status === "optimal" ? "optimal" : focusRec?.status === "passed" ? "passed" : player.telemetry.liveStatus === "building" || player.telemetry.liveStatus === "running" ? "idle" : player.telemetry.liveStatus;
  return {
    ...player,
    releasedByTeacher: true,
    connected: false,
    currentLevel: focusLvl,
    lastActiveAt: nowIso,
    telemetry: {
      ...player.telemetry,
      currentLevel: focusLvl,
      liveStatus: settledStatus
    }
  };
}
var RoomStore = class {
  rooms = /* @__PURE__ */ new Map();
  persistPath;
  backupsDir;
  memoryBackups = /* @__PURE__ */ new Map();
  heartbeats = /* @__PURE__ */ new Map();
  dirtyRooms = /* @__PURE__ */ new Set();
  deletedRooms = /* @__PURE__ */ new Set();
  dirtyHeartbeats = /* @__PURE__ */ new Map();
  dirtyBackups = /* @__PURE__ */ new Set();
  constructor(persistPath = null, backupsDir) {
    this.persistPath = persistPath;
    this.backupsDir = backupsDir !== void 0 ? backupsDir : persistPath ? path.join(path.dirname(persistPath), "backups") : null;
    this.loadFromDisk();
    if (!this.rooms.has(DEFAULT_ROOM_CODE)) {
      this.createRoom(DEFAULT_ROOM_CODE, "STEAM Robotics Main Arena", {
        setActiveDefault: true
      });
    }
    this.ensureSingleActiveDefault();
    this.dirtyRooms.clear();
  }
  withFreshOnline(player) {
    const hb = this.heartbeats.get(`${player.roomCode}:${player.id}`);
    const online = isLivePlayerOnline(player, hb);
    return player.connected === online ? player : { ...player, connected: online };
  }
  getStorageMode() {
    if (isCloudKvConfigured()) return "cloud-kv";
    if (process.env.VERCEL) return "serverless-tmp";
    return "local-disk";
  }
  async hydrateFromCloudKv() {
    if (!isCloudKvConfigured()) return;
    const [roomsHash, hbHash, backupsHash] = await Promise.all([
      kvHGetAll(CLOUD_KV_ROOMS_HASH),
      kvHGetAll(CLOUD_KV_HEARTBEATS_HASH),
      kvHGetAll(CLOUD_KV_BACKUPS_HASH)
    ]);
    if (hbHash) {
      this.heartbeats.clear();
      for (const [k, v] of Object.entries(hbHash)) {
        const ms = Number(v);
        if (Number.isFinite(ms) && ms > 0) {
          this.heartbeats.set(k, ms);
        }
      }
    }
    if (roomsHash && Object.keys(roomsHash).length > 0) {
      this.rooms.clear();
      for (const [code, rawJson] of Object.entries(roomsHash)) {
        try {
          const data = JSON.parse(rawJson);
          const waitForHostStart = Boolean(data.waitForHostStart);
          const rawLocked = String(data.lockedCategory || "");
          this.rooms.set(code, {
            ...data,
            lockedCategory: isValidCategory(rawLocked) ? rawLocked : null,
            isActiveDefault: Boolean(data.isActiveDefault),
            isRehearsal: Boolean(data.isRehearsal) || code === REHEARSAL_ROOM_CODE,
            waitForHostStart,
            hostMatchStarted: waitForHostStart ? Boolean(data.hostMatchStarted) : true,
            stationLockEnabled: data.stationLockEnabled === void 0 ? true : Boolean(data.stationLockEnabled),
            heatNumber: Math.max(1, Number(data.heatNumber || 1)),
            timerDurationMinutes: sanitizeTimerDurationMinutes(
              data.timerDurationMinutes
            ),
            timerMode: isValidTimerMode(data.timerMode) ? data.timerMode : "per_player",
            timerPaused: Boolean(data.timerPaused),
            timerPausedAt: data.timerPausedAt || null,
            roomTimerStartedAt: data.roomTimerStartedAt || data.competitionStartedAt || null,
            roomBonusSeconds: Math.max(0, Number(data.roomBonusSeconds || 0)),
            players: data.players ?? {},
            recentActivity: data.recentActivity ?? []
          });
        } catch {
        }
      }
      if (!this.rooms.has(DEFAULT_ROOM_CODE)) {
        this.createRoom(DEFAULT_ROOM_CODE, "STEAM Robotics Main Arena", {
          setActiveDefault: false
        });
      }
      this.ensureSingleActiveDefault();
      this.dirtyRooms.clear();
    } else if (roomsHash && Object.keys(roomsHash).length === 0) {
      const def = this.rooms.get(DEFAULT_ROOM_CODE);
      if (def) {
        await kvHSet(
          CLOUD_KV_ROOMS_HASH,
          DEFAULT_ROOM_CODE,
          JSON.stringify(def)
        );
      }
    }
    if (backupsHash) {
      this.memoryBackups.clear();
      for (const [bid, rawJson] of Object.entries(backupsHash)) {
        try {
          const item = JSON.parse(rawJson);
          this.memoryBackups.set(bid, item);
        } catch {
        }
      }
      this.dirtyBackups.clear();
    }
  }
  async flushToCloudKv() {
    if (!isCloudKvConfigured()) return;
    const ops = [];
    for (const delCode of this.deletedRooms) {
      ops.push(kvHDel(CLOUD_KV_ROOMS_HASH, delCode));
    }
    this.deletedRooms.clear();
    for (const roomCode of this.dirtyRooms) {
      const room = this.rooms.get(roomCode);
      if (room) {
        ops.push(
          kvHSet(CLOUD_KV_ROOMS_HASH, roomCode, JSON.stringify(room))
        );
      }
    }
    this.dirtyRooms.clear();
    for (const [hbKey, hbMs] of this.dirtyHeartbeats.entries()) {
      ops.push(kvHSet(CLOUD_KV_HEARTBEATS_HASH, hbKey, String(hbMs)));
    }
    this.dirtyHeartbeats.clear();
    for (const bid of this.dirtyBackups) {
      const item = this.memoryBackups.get(bid);
      if (item) {
        ops.push(kvHSet(CLOUD_KV_BACKUPS_HASH, bid, JSON.stringify(item)));
      }
    }
    this.dirtyBackups.clear();
    if (ops.length > 0) {
      await Promise.all(ops);
    }
  }
  ensureSingleActiveDefault() {
    const activeRooms = Array.from(this.rooms.values()).filter(
      (r) => r.isActiveDefault && !r.isRehearsal
    );
    if (activeRooms.length === 1) return;
    const chosen = activeRooms[0]?.roomCode || (this.rooms.has(DEFAULT_ROOM_CODE) ? DEFAULT_ROOM_CODE : Array.from(this.rooms.values()).find((r) => !r.isRehearsal)?.roomCode || DEFAULT_ROOM_CODE);
    let changed = false;
    for (const [code, room] of this.rooms.entries()) {
      const shouldBeActive = code === chosen && !room.isRehearsal;
      if (room.isActiveDefault !== shouldBeActive) {
        this.rooms.set(code, { ...room, isActiveDefault: shouldBeActive });
        changed = true;
      }
    }
    if (changed) {
      this.saveToDisk();
    }
  }
  loadFromDisk() {
    if (!this.persistPath) return;
    try {
      if (fs.existsSync(this.persistPath)) {
        const raw = fs.readFileSync(this.persistPath, "utf-8");
        const parsed = JSON.parse(raw);
        for (const [code, data] of Object.entries(parsed)) {
          const players = {};
          for (const [pid, player] of Object.entries(data.players ?? {})) {
            players[pid] = {
              ...player,
              connected: Boolean(player.isBot),
              telemetry: player.telemetry ?? createInitialTelemetry(player.currentLevel || 1)
            };
          }
          const waitForHostStart = Boolean(data.waitForHostStart);
          const hostMatchStarted = waitForHostStart ? Boolean(data.hostMatchStarted) : true;
          const rawLockedCat = String(data.lockedCategory || "");
          const lockedCategory = isValidCategory(
            rawLockedCat
          ) ? rawLockedCat : null;
          this.rooms.set(code, {
            ...data,
            lockedCategory,
            isActiveDefault: Boolean(data.isActiveDefault),
            isRehearsal: Boolean(data.isRehearsal) || code === REHEARSAL_ROOM_CODE,
            waitForHostStart,
            hostMatchStarted,
            stationLockEnabled: data.stationLockEnabled === void 0 ? true : Boolean(data.stationLockEnabled),
            heatNumber: Math.max(1, Number(data.heatNumber || 1)),
            timerDurationMinutes: sanitizeTimerDurationMinutes(
              data.timerDurationMinutes
            ),
            timerMode: isValidTimerMode(data.timerMode) ? data.timerMode : "per_player",
            timerPaused: Boolean(data.timerPaused),
            timerPausedAt: data.timerPausedAt || null,
            roomTimerStartedAt: data.roomTimerStartedAt || data.competitionStartedAt || null,
            roomBonusSeconds: Math.max(0, Number(data.roomBonusSeconds || 0)),
            players
          });
        }
      }
    } catch {
    }
  }
  saveToDisk(changedRoomCode) {
    if (changedRoomCode) {
      this.dirtyRooms.add(normalizeRoomCode(changedRoomCode));
    } else {
      for (const code of this.rooms.keys()) {
        this.dirtyRooms.add(code);
      }
    }
    if (!this.persistPath) return;
    try {
      const dir = path.dirname(this.persistPath);
      fs.mkdirSync(dir, { recursive: true });
      const obj = {};
      for (const [code, room] of this.rooms.entries()) {
        obj[code] = room;
      }
      const tempPath = `${this.persistPath}.tmp`;
      fs.writeFileSync(tempPath, JSON.stringify(obj, null, 2), "utf-8");
      fs.renameSync(tempPath, this.persistPath);
    } catch {
    }
  }
  hasRoom(roomCodeInput) {
    const norm = normalizeRoomCode(roomCodeInput);
    if (norm === ALL_ROOMS_CODE) return true;
    return this.rooms.has(norm);
  }
  getActiveDefaultRoom() {
    for (const room of this.rooms.values()) {
      if (room.isActiveDefault && !room.isRehearsal) return room;
    }
    return this.rooms.get(DEFAULT_ROOM_CODE) ?? this.createRoom(DEFAULT_ROOM_CODE, "STEAM Robotics Main Arena", {
      setActiveDefault: true
    });
  }
  setActiveDefaultRoom(roomCodeInput) {
    const targetCode = normalizeRoomCode(roomCodeInput);
    const target = this.rooms.get(targetCode);
    if (!target) throw new Error("Room not found");
    if (target.isRehearsal) {
      throw new Error("Rehearsal room cannot be set as the student default room");
    }
    for (const [code, room] of this.rooms.entries()) {
      this.rooms.set(code, {
        ...room,
        isActiveDefault: code === targetCode
      });
    }
    this.saveToDisk();
    return this.rooms.get(targetCode);
  }
  ensureRehearsalRoom() {
    const existing = this.rooms.get(REHEARSAL_ROOM_CODE);
    if (existing) return existing;
    return this.createRoom(
      REHEARSAL_ROOM_CODE,
      "System Check & Rehearsal Lab",
      { isRehearsal: true, setActiveDefault: false }
    );
  }
  createRoom(roomCodeInput, roomNameInput, options) {
    const roomCode = normalizeRoomCode(roomCodeInput);
    const existing = this.rooms.get(roomCode);
    if (existing) {
      if (options?.setActiveDefault && !existing.isRehearsal) {
        return this.setActiveDefaultRoom(roomCode);
      }
      return existing;
    }
    const isRehearsal = Boolean(options?.isRehearsal) || roomCode === REHEARSAL_ROOM_CODE;
    const waitForHostStart = Boolean(options?.waitForHostStart);
    const lockedCategory = options?.lockedCategory && isValidCategory(options.lockedCategory) ? options.lockedCategory : null;
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const room = {
      roomCode,
      roomName: (roomNameInput?.trim() || `STEAM Arena ${roomCode}`).slice(0, 60),
      createdAt: nowIso,
      competitionStatus: "active",
      competitionStartedAt: nowIso,
      lockedCategory,
      isActiveDefault: false,
      isRehearsal,
      waitForHostStart,
      hostMatchStarted: !waitForHostStart,
      stationLockEnabled: true,
      heatNumber: 1,
      timerDurationMinutes: sanitizeTimerDurationMinutes(
        options?.timerDurationMinutes
      ),
      timerMode: isValidTimerMode(options?.timerMode) ? options.timerMode : "per_player",
      timerPaused: false,
      timerPausedAt: null,
      roomTimerStartedAt: !waitForHostStart ? nowIso : null,
      roomBonusSeconds: 0,
      players: {},
      recentActivity: []
    };
    this.rooms.set(roomCode, room);
    if (options?.setActiveDefault && !isRehearsal) {
      return this.setActiveDefaultRoom(roomCode);
    }
    this.ensureSingleActiveDefault();
    this.saveToDisk(roomCode);
    return this.rooms.get(roomCode);
  }
  /**
   * 1-Click helper to spin up 3 simultaneous division-dedicated links/rooms:
   * Grade 1-2, Grade 3-4, and Grade 5-6 — each with its own leaderboard & safe reset.
   */
  createDivisionRoomsPack(params) {
    const cleanTitle = params?.eventPrefix?.trim().slice(0, 32) || "STEAM Tournament";
    const rawPrefix = params?.codePrefix?.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8) || "CUP";
    const specs = [
      { suffix: "G12", cat: "grade12", label: "Grade 1\u20132 Spark Bots" },
      { suffix: "G34", cat: "grade34", label: "Grade 3\u20134 Robo Builders" },
      { suffix: "G56", cat: "grade56", label: "Grade 5\u20136 Cyber Engineers" }
    ];
    return specs.map((spec) => {
      let candidate = `${rawPrefix}-${spec.suffix}`;
      if (this.rooms.has(candidate)) {
        candidate = `${rawPrefix}${crypto2.randomInt(10, 99)}-${spec.suffix}`;
      }
      return this.createRoom(candidate, `${cleanTitle} (${spec.label})`, {
        setActiveDefault: false,
        waitForHostStart: Boolean(params?.waitForHostStart),
        lockedCategory: spec.cat,
        timerDurationMinutes: params?.timerDurationMinutes,
        timerMode: params?.timerMode
      });
    });
  }
  listRooms() {
    return Array.from(this.rooms.values()).map((r) => {
      const players = Object.values(r.players).map(
        (p) => this.withFreshOnline(p)
      );
      const onlineCount = players.filter((p) => p.connected).length;
      const needingHelpCount = players.filter(
        (p) => evaluatePlayerHelp(p).needsHelp
      ).length;
      return {
        roomCode: r.roomCode,
        roomName: r.roomName,
        playerCount: players.length,
        onlineCount,
        needingHelpCount,
        heatNumber: r.heatNumber,
        lockedCategory: r.lockedCategory,
        createdAt: r.createdAt,
        isActiveDefault: r.isActiveDefault,
        isRehearsal: r.isRehearsal,
        waitForHostStart: r.waitForHostStart,
        hostMatchStarted: r.hostMatchStarted,
        timerDurationMinutes: r.timerDurationMinutes,
        timerMode: r.timerMode,
        timerPaused: r.timerPaused,
        timerPausedAt: r.timerPausedAt,
        roomTimerStartedAt: r.roomTimerStartedAt,
        roomBonusSeconds: r.roomBonusSeconds
      };
    });
  }
  touchPlayerHeartbeat(roomCodeInput, playerId) {
    const code = normalizeRoomCode(roomCodeInput);
    const room = this.rooms.get(code);
    if (!room) {
      if (this.getStorageMode() === "serverless-tmp") {
        return { stationReleased: false, coldNodeMiss: true };
      }
      return { stationReleased: true };
    }
    const existing = room.players[playerId];
    if (!existing) {
      if (this.getStorageMode() === "serverless-tmp" && !room.lastResetAt && Object.keys(room.players).length === 0) {
        return { stationReleased: false, coldNodeMiss: true };
      }
      return { stationReleased: true };
    }
    if (existing.releasedByTeacher) {
      return { stationReleased: true };
    }
    const nowMs = Date.now();
    const hbKey = `${code}:${playerId}`;
    const prevHb = this.heartbeats.get(hbKey) ?? Date.parse(existing.lastActiveAt);
    this.heartbeats.set(hbKey, nowMs);
    if (!Number.isFinite(prevHb) || nowMs - prevHb > 6e3 || !existing.connected) {
      this.dirtyHeartbeats.set(hbKey, nowMs);
      if (!isCloudKvConfigured()) {
        const updated = {
          ...existing,
          connected: true,
          lastActiveAt: new Date(nowMs).toISOString()
        };
        this.rooms.set(code, {
          ...room,
          players: { ...room.players, [playerId]: updated }
        });
        this.saveToDisk(code);
      }
    }
    return { stationReleased: false };
  }
  getOrCreateRoom(roomCodeInput, hintOpts) {
    const code = normalizeRoomCode(roomCodeInput);
    const existing = this.rooms.get(code);
    if (existing) return existing;
    return this.createRoom(code, hintOpts?.roomName, {
      setActiveDefault: false,
      waitForHostStart: Boolean(hintOpts?.waitForHostStart),
      lockedCategory: hintOpts?.lockedCategory ?? null
    });
  }
  /**
   * Monotonically merges a student's solved levels & points onto this serverless node
   * (or rehydrates a missing player on a cold `serverless-tmp` container) so completed
   * levels and points NEVER regress even across multiple containers!
   */
  rehydratePlayerOnColdNode(roomCodeInput, backup, roomHints) {
    if (!backup || typeof backup.id !== "string" || !backup.id.trim()) {
      return false;
    }
    const code = normalizeRoomCode(roomCodeInput);
    const roomExisted = this.rooms.has(code);
    if (!roomExisted && this.getStorageMode() !== "serverless-tmp") {
      return false;
    }
    const room = this.getOrCreateRoom(code, roomHints);
    if (room.lastResetAt && (!backup.joinedAt || backup.joinedAt < room.lastResetAt)) {
      return false;
    }
    const existing = room.players[backup.id];
    if (existing) {
      const { player: mergedPlayer, levelsChanged } = mergePlayerRecordsMonotonic(existing, backup, false);
      if (existing.releasedByTeacher) {
        if (levelsChanged) {
          const settled = finalizeReleasedPlayerState(
            mergedPlayer,
            existing.lastActiveAt
          );
          this.rooms.set(room.roomCode, {
            ...room,
            players: { ...room.players, [settled.id]: settled }
          });
          this.saveToDisk(room.roomCode);
        }
        return false;
      }
      const incomingReleased = Boolean(backup.releasedByTeacher);
      if (levelsChanged || incomingReleased) {
        const nextPlayer = incomingReleased ? finalizeReleasedPlayerState(mergedPlayer, (/* @__PURE__ */ new Date()).toISOString()) : mergedPlayer;
        this.rooms.set(room.roomCode, {
          ...room,
          players: { ...room.players, [nextPlayer.id]: nextPlayer }
        });
        this.saveToDisk(room.roomCode);
      }
      return !incomingReleased;
    }
    if (this.getStorageMode() !== "serverless-tmp" || room.lastResetAt) {
      return false;
    }
    if (!backup.name || !backup.category || !isValidCategory(backup.category)) {
      return false;
    }
    const cleanName = sanitizePlayerName(backup.name);
    if (!cleanName) return false;
    const enforcedCategory = room.lockedCategory ?? backup.category;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const clampedLvl = typeof backup.currentLevel === "number" ? Math.max(1, Math.min(20, Math.floor(backup.currentLevel))) : 1;
    const seedPlayer = {
      id: backup.id,
      name: cleanName,
      avatar: (backup.avatar || "\u{1F916}").slice(0, 8),
      category: enforcedCategory,
      roomCode: room.roomCode,
      isBot: false,
      releasedByTeacher: Boolean(backup.releasedByTeacher),
      connected: !backup.releasedByTeacher,
      currentLevel: clampedLvl,
      joinedAt: typeof backup.joinedAt === "string" ? backup.joinedAt : now,
      lastActiveAt: now,
      timerStartedAt: typeof backup.timerStartedAt === "string" ? backup.timerStartedAt : !room.waitForHostStart || room.hostMatchStarted ? typeof backup.joinedAt === "string" ? backup.joinedAt : now : null,
      timerBonusSeconds: 0,
      timerCompletedAt: typeof backup.timerCompletedAt === "string" ? backup.timerCompletedAt : null,
      levels: createInitialLevelsMap(enforcedCategory),
      telemetry: createInitialTelemetry(clampedLvl)
    };
    const { player: mergedSeed } = mergePlayerRecordsMonotonic(
      seedPlayer,
      backup,
      false
    );
    const restored = backup.releasedByTeacher ? finalizeReleasedPlayerState(mergedSeed, now) : mergedSeed;
    this.rooms.set(room.roomCode, {
      ...room,
      players: { ...room.players, [restored.id]: restored }
    });
    if (!restored.releasedByTeacher) {
      this.heartbeats.set(`${room.roomCode}:${restored.id}`, Date.now());
    }
    this.saveToDisk(room.roomCode);
    return !restored.releasedByTeacher;
  }
  /**
   * Merges an array of best-known player backups relayed by the authenticated
   * Admin / Host browser across all rooms & all 3 grade divisions (`grade12`, `grade34`, `grade56`).
   */
  mergeAdminKnownPlayers(backupsInput, fallbackRoomCode) {
    if (!Array.isArray(backupsInput)) return;
    for (const raw of backupsInput) {
      if (!raw || typeof raw !== "object") continue;
      const item = raw;
      const targetCode = typeof item.roomCode === "string" && item.roomCode.trim() ? item.roomCode : fallbackRoomCode;
      if (targetCode && targetCode !== ALL_ROOMS_CODE) {
        this.rehydratePlayerOnColdNode(targetCode, item);
      }
    }
  }
  joinPlayer(params, nowMsOverride) {
    const normalizedCode = normalizeRoomCode(params.roomCode);
    if (params.requireExistingRoom && !this.rooms.has(normalizedCode)) {
      throw new Error(
        `Room "${normalizedCode}" does not exist. Please open the Host's official invite link.`
      );
    }
    const roomExistedBefore = this.rooms.has(normalizedCode);
    const room = this.getOrCreateRoom(normalizedCode, {
      roomName: params.roomName,
      lockedCategory: params.lockedCategory ?? null,
      waitForHostStart: params.waitForHostStart
    });
    if (params.isSessionResume && params.playerId) {
      const existing = room.players[params.playerId];
      if (existing?.releasedByTeacher) {
        throw new Error("Station session was released by Host");
      }
      if (!existing) {
        const isColdTmpNode = this.getStorageMode() === "serverless-tmp" && !room.lastResetAt && (!roomExistedBefore || Object.keys(room.players).length === 0);
        if (!isColdTmpNode) {
          throw new Error("Station session was released by Host");
        }
      }
    }
    const enforcedCategory = room.lockedCategory ?? params.category;
    const cleanName = sanitizePlayerName(params.name);
    if (!cleanName) {
      throw new Error("Player name is required");
    }
    const avatar = (params.avatar || "\u{1F916}").slice(0, 8);
    const nowMs = nowMsOverride ?? Date.now();
    const now = new Date(nowMs).toISOString();
    const isMatchLive = !room.waitForHostStart || room.hostMatchStarted;
    const effectiveStartAnchor = room.timerPaused && room.timerPausedAt ? room.timerPausedAt : now;
    if (params.playerId && room.players[params.playerId]) {
      const existing = room.players[params.playerId];
      const effectiveCategory = room.lockedCategory ? room.lockedCategory : room.stationLockEnabled && !params.allowCategorySwitch ? existing.category : enforcedCategory;
      const categoryChanged = existing.category !== effectiveCategory;
      const nextLevel = categoryChanged ? 1 : existing.currentLevel;
      const preservedTimerStartedAt = categoryChanged ? isMatchLive ? effectiveStartAnchor : null : existing.timerStartedAt ?? (isMatchLive ? effectiveStartAnchor : null);
      const updated = {
        ...existing,
        name: room.stationLockEnabled && !params.allowCategorySwitch ? existing.name : cleanName,
        avatar,
        category: effectiveCategory,
        releasedByTeacher: false,
        connected: true,
        lastActiveAt: now,
        timerStartedAt: preservedTimerStartedAt,
        timerBonusSeconds: categoryChanged ? 0 : existing.timerBonusSeconds ?? 0,
        timerCompletedAt: categoryChanged ? null : existing.timerCompletedAt ?? null,
        levels: categoryChanged ? createInitialLevelsMap(effectiveCategory) : existing.levels,
        currentLevel: nextLevel,
        telemetry: categoryChanged ? createInitialTelemetry(1) : { ...existing.telemetry, updatedAt: now }
      };
      const nextRoom2 = {
        ...room,
        roomTimerStartedAt: isMatchLive && !room.roomTimerStartedAt ? effectiveStartAnchor : room.roomTimerStartedAt,
        players: { ...room.players, [updated.id]: updated }
      };
      this.rooms.set(room.roomCode, nextRoom2);
      this.saveToDisk(room.roomCode);
      return { room: nextRoom2, player: updated };
    }
    const id = params.playerId || `p_${crypto2.randomBytes(6).toString("hex")}`;
    const player = {
      id,
      name: cleanName,
      avatar,
      category: enforcedCategory,
      roomCode: room.roomCode,
      isBot: Boolean(params.isBot),
      releasedByTeacher: false,
      connected: true,
      currentLevel: 1,
      joinedAt: now,
      lastActiveAt: now,
      timerStartedAt: isMatchLive ? effectiveStartAnchor : null,
      timerBonusSeconds: 0,
      timerCompletedAt: null,
      levels: createInitialLevelsMap(enforcedCategory),
      telemetry: createInitialTelemetry(1)
    };
    const event = {
      id: `ev_${crypto2.randomBytes(5).toString("hex")}`,
      timestamp: now,
      playerId: player.id,
      playerName: player.name,
      avatar: player.avatar,
      category: player.category,
      type: "joined",
      message: `${player.name} joined the arena!`
    };
    const nextRoom = {
      ...room,
      roomTimerStartedAt: isMatchLive && !room.roomTimerStartedAt ? effectiveStartAnchor : room.roomTimerStartedAt,
      players: { ...room.players, [player.id]: player },
      recentActivity: [event, ...room.recentActivity].slice(
        0,
        MAX_ACTIVITY_ITEMS
      )
    };
    this.rooms.set(room.roomCode, nextRoom);
    this.saveToDisk(room.roomCode);
    return { room: nextRoom, player };
  }
  setCurrentLevel(roomCodeInput, playerId, levelNumber) {
    const room = this.rooms.get(normalizeRoomCode(roomCodeInput));
    if (!room || !room.players[playerId]) return;
    const clamped = Math.max(1, Math.min(20, Math.floor(levelNumber)));
    const player = room.players[playerId];
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const levelChanged = player.telemetry.currentLevel !== clamped;
    const lvlRec = player.levels[clamped];
    const updated = {
      ...player,
      currentLevel: clamped,
      lastActiveAt: now,
      telemetry: {
        ...player.telemetry,
        currentLevel: clamped,
        levelStartedAt: levelChanged ? now : player.telemetry.levelStartedAt,
        liveStatus: "building",
        lastErrorMessage: levelChanged ? null : player.telemetry.lastErrorMessage,
        currentLevelAttempts: lvlRec?.attempts ?? 0,
        currentLevelHints: lvlRec?.hintsUsed ?? 0,
        updatedAt: now
      }
    };
    this.rooms.set(room.roomCode, {
      ...room,
      players: { ...room.players, [playerId]: updated }
    });
    this.saveToDisk(room.roomCode);
  }
  updateLiveTelemetry(params) {
    const room = this.rooms.get(normalizeRoomCode(params.roomCode));
    if (!room || !room.players[params.playerId]) return;
    const player = room.players[params.playerId];
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const nextLevel = typeof params.currentLevel === "number" ? Math.max(1, Math.min(20, Math.floor(params.currentLevel))) : player.telemetry.currentLevel;
    const levelChanged = nextLevel !== player.telemetry.currentLevel;
    const lvlRec = player.levels[nextLevel];
    const updatedTelemetry = {
      ...player.telemetry,
      currentLevel: nextLevel,
      levelStartedAt: levelChanged ? now : player.telemetry.levelStartedAt,
      liveBlockCount: typeof params.liveBlockCount === "number" ? Math.max(0, Math.floor(params.liveBlockCount)) : player.telemetry.liveBlockCount,
      liveCode: typeof params.liveCode === "string" ? params.liveCode.slice(0, 4e3) : player.telemetry.liveCode,
      liveStatus: params.liveStatus ?? player.telemetry.liveStatus,
      lastErrorMessage: params.lastErrorMessage !== void 0 ? params.lastErrorMessage : player.telemetry.lastErrorMessage,
      currentLevelAttempts: lvlRec?.attempts ?? player.telemetry.currentLevelAttempts,
      currentLevelHints: typeof params.currentLevelHints === "number" ? Math.max(0, Math.floor(params.currentLevelHints)) : player.telemetry.currentLevelHints,
      updatedAt: now
    };
    const extraEvents = [];
    if (params.hintTriggered) {
      extraEvents.push({
        id: `ev_${crypto2.randomBytes(5).toString("hex")}`,
        timestamp: now,
        playerId: player.id,
        playerName: player.name,
        avatar: player.avatar,
        category: player.category,
        type: "hint_used",
        levelNumber: nextLevel,
        message: `${player.name} viewed Key Blocks Hint on L${nextLevel}`,
        adminOnly: true
      });
    }
    const updatedPlayer = {
      ...player,
      currentLevel: nextLevel,
      connected: true,
      lastActiveAt: now,
      telemetry: updatedTelemetry
    };
    this.rooms.set(room.roomCode, {
      ...room,
      players: { ...room.players, [player.id]: updatedPlayer },
      recentActivity: [...extraEvents, ...room.recentActivity].slice(
        0,
        MAX_ACTIVITY_ITEMS
      )
    });
    this.dirtyRooms.add(room.roomCode);
  }
  setConnectionState(roomCodeInput, playerId, connected) {
    const room = this.rooms.get(normalizeRoomCode(roomCodeInput));
    if (!room || !room.players[playerId]) return;
    const player = room.players[playerId];
    const updated = {
      ...player,
      connected,
      lastActiveAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.rooms.set(room.roomCode, {
      ...room,
      players: { ...room.players, [playerId]: updated }
    });
  }
  recordLevelAttempt(params, nowMsOverride) {
    const room = this.rooms.get(normalizeRoomCode(params.roomCode));
    if (!room) throw new Error("Room not found");
    const player = room.players[params.playerId];
    if (!player) throw new Error("Player not found in room");
    const nowMs = nowMsOverride ?? Date.now();
    if (!player.isBot) {
      const timerState = computePlayerTimerState(room, player, nowMs);
      if (timerState.enabled && timerState.isExpired && timerState.overtimeMs > BUZZER_BEATER_GRACE_MS) {
        throw new Error("Your match time is finished!");
      }
    }
    const levelNum = Math.max(1, Math.min(20, Math.floor(params.levelNumber)));
    const levelDef = getLevel(player.category, levelNum);
    const prev = player.levels[levelNum] ?? {
      levelNumber: levelNum,
      status: "not_started",
      bestBlocks: null,
      idealBlocks: levelDef.idealUserBlocks,
      attempts: 0,
      hintsUsed: 0,
      bestTimeMs: null,
      pointsEarned: 0,
      lastCode: "",
      completedAt: null,
      concept: levelDef.concept
    };
    const now = new Date(nowMs).toISOString();
    const nextAttempts = prev.attempts + 1;
    const totalHints = Math.max(prev.hintsUsed, Math.max(0, params.hintsUsed));
    const safeDuration = Math.max(500, Math.min(36e5, params.durationMs));
    const safeBlocks = Math.max(0, Math.floor(params.blocksUsed));
    const earnedPoints = calculateLevelPoints({
      levelNumber: levelNum,
      passed: params.passed,
      optimal: params.optimal,
      attemptsOnLevel: nextAttempts,
      hintsUsed: totalHints,
      durationMs: safeDuration
    });
    const bestPoints = Math.max(prev.pointsEarned, earnedPoints);
    const pointsDelta = Math.max(0, bestPoints - prev.pointsEarned);
    const nextStatus = params.optimal ? "optimal" : params.passed ? prev.status === "optimal" ? "optimal" : "passed" : prev.status === "not_started" ? "attempted" : prev.status;
    const nextBestBlocks = params.passed ? prev.bestBlocks === null ? safeBlocks : Math.min(prev.bestBlocks, safeBlocks) : prev.bestBlocks;
    const nextBestTime = params.passed ? prev.bestTimeMs === null ? safeDuration : Math.min(prev.bestTimeMs, safeDuration) : prev.bestTimeMs;
    const updatedLevel = {
      ...prev,
      status: nextStatus,
      bestBlocks: nextBestBlocks,
      attempts: nextAttempts,
      hintsUsed: totalHints,
      bestTimeMs: nextBestTime,
      pointsEarned: bestPoints,
      lastCode: params.code.slice(0, 4e3),
      completedAt: params.passed ? prev.completedAt ?? now : prev.completedAt
    };
    const nextLevels = { ...player.levels, [levelNum]: updatedLevel };
    const completedTotal = Object.values(nextLevels).filter(
      (l) => l.status === "passed" || l.status === "optimal"
    ).length;
    const liveStatus = params.optimal ? "optimal" : params.passed ? "passed" : params.failureStatus ?? "incomplete";
    const updatedPlayer = {
      ...player,
      currentLevel: params.passed && levelNum < 20 ? Math.max(player.currentLevel, levelNum + 1) : player.currentLevel,
      lastActiveAt: now,
      timerCompletedAt: completedTotal === 20 ? player.timerCompletedAt ?? now : player.timerCompletedAt ?? null,
      levels: nextLevels,
      telemetry: {
        ...player.telemetry,
        currentLevel: levelNum,
        liveBlockCount: safeBlocks,
        liveCode: params.code.slice(0, 4e3),
        liveStatus,
        lastErrorMessage: params.passed ? null : params.errorMessage ?? "Did not reach Energy Core",
        currentLevelAttempts: nextAttempts,
        currentLevelHints: totalHints,
        updatedAt: now
      }
    };
    const newEvents = [];
    if (params.passed) {
      newEvents.push({
        id: `ev_${crypto2.randomBytes(5).toString("hex")}`,
        timestamp: now,
        playerId: player.id,
        playerName: player.name,
        avatar: player.avatar,
        category: player.category,
        type: params.optimal ? "optimal" : "passed",
        levelNumber: levelNum,
        pointsDelta,
        message: params.optimal ? `${player.name} solved L${levelNum} Optimally! (+${pointsDelta} pts)` : `${player.name} cleared L${levelNum} (+${pointsDelta} pts)`
      });
      if (completedTotal === 20 && prev.completedAt === null) {
        newEvents.push({
          id: `ev_${crypto2.randomBytes(5).toString("hex")}`,
          timestamp: now,
          playerId: player.id,
          playerName: player.name,
          avatar: player.avatar,
          category: player.category,
          type: "completed_all",
          levelNumber: 20,
          message: `\u{1F3C6} ${player.name} completed ALL 20 levels!`
        });
      }
    } else {
      newEvents.push({
        id: `ev_${crypto2.randomBytes(5).toString("hex")}`,
        timestamp: now,
        playerId: player.id,
        playerName: player.name,
        avatar: player.avatar,
        category: player.category,
        type: "attempt_failed",
        levelNumber: levelNum,
        message: `${player.name} run #${nextAttempts} on L${levelNum}: ${params.errorMessage || liveStatus}`,
        adminOnly: true
      });
    }
    const nextRoom = {
      ...room,
      players: { ...room.players, [player.id]: updatedPlayer },
      recentActivity: [...newEvents, ...room.recentActivity].slice(
        0,
        MAX_ACTIVITY_ITEMS
      )
    };
    this.rooms.set(room.roomCode, nextRoom);
    this.saveToDisk(room.roomCode);
    return {
      player: updatedPlayer,
      pointsDelta,
      levelPoints: bestPoints
    };
  }
  getMultiRoomSnapshot(lanUrls) {
    const publicRooms = Array.from(this.rooms.values()).filter(
      (r) => !r.isRehearsal
    );
    const allPlayers = [];
    const combinedActivity = [];
    for (const r of publicRooms) {
      for (const p of Object.values(r.players)) {
        allPlayers.push(this.withFreshOnline(p));
      }
      for (const ev of r.recentActivity) {
        if (!ev.adminOnly) {
          combinedActivity.push({ ...ev, roomCode: r.roomCode });
        }
      }
    }
    combinedActivity.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    const leaderboard = buildLeaderboardEntries(allPlayers);
    return {
      roomCode: ALL_ROOMS_CODE,
      roomName: `All Active Tournament Sessions (${publicRooms.length} Rooms)`,
      createdAt: (/* @__PURE__ */ new Date()).toISOString(),
      competitionStatus: "active",
      competitionStartedAt: null,
      isMultiRoomAggregate: true,
      lockedCategory: null,
      isActiveDefault: false,
      isRehearsal: false,
      waitForHostStart: false,
      hostMatchStarted: true,
      stationLockEnabled: true,
      heatNumber: 1,
      timerDurationMinutes: null,
      timerMode: "per_player",
      timerPaused: false,
      timerPausedAt: null,
      roomTimerStartedAt: null,
      roomBonusSeconds: 0,
      serverNowMs: Date.now(),
      leaderboard,
      categoryStandings: {
        grade12: leaderboard.filter((e) => e.category === "grade12"),
        grade34: leaderboard.filter((e) => e.category === "grade34"),
        grade56: leaderboard.filter((e) => e.category === "grade56")
      },
      recentActivity: combinedActivity.slice(0, 40),
      lanUrls,
      playerCount: allPlayers.length
    };
  }
  getRoomSnapshot(roomCodeInput, lanUrls) {
    const norm = normalizeRoomCode(roomCodeInput);
    if (norm === ALL_ROOMS_CODE) {
      return this.getMultiRoomSnapshot(lanUrls);
    }
    const room = this.getOrCreateRoom(norm);
    const players = Object.values(room.players).map(
      (p) => this.withFreshOnline(p)
    );
    const leaderboard = buildLeaderboardEntries(players);
    return {
      roomCode: room.roomCode,
      roomName: room.roomName,
      createdAt: room.createdAt,
      competitionStatus: room.competitionStatus,
      competitionStartedAt: room.competitionStartedAt,
      lockedCategory: room.lockedCategory,
      isActiveDefault: room.isActiveDefault,
      isRehearsal: room.isRehearsal,
      waitForHostStart: room.waitForHostStart,
      hostMatchStarted: room.hostMatchStarted,
      stationLockEnabled: room.stationLockEnabled,
      heatNumber: room.heatNumber,
      lastResetAt: room.lastResetAt ?? null,
      timerDurationMinutes: room.timerDurationMinutes,
      timerMode: room.timerMode,
      timerPaused: room.timerPaused,
      timerPausedAt: room.timerPausedAt,
      roomTimerStartedAt: room.roomTimerStartedAt,
      roomBonusSeconds: room.roomBonusSeconds,
      serverNowMs: Date.now(),
      leaderboard,
      categoryStandings: {
        grade12: leaderboard.filter((e) => e.category === "grade12"),
        grade34: leaderboard.filter((e) => e.category === "grade34"),
        grade56: leaderboard.filter((e) => e.category === "grade56")
      },
      // Public snapshot hides admin-only error/hint diagnostics
      recentActivity: room.recentActivity.filter((ev) => !ev.adminOnly).map((ev) => ({ ...ev, roomCode: room.roomCode })).slice(0, 40),
      lanUrls,
      playerCount: players.length
    };
  }
  buildMonitorDataFromPlayers(params) {
    const freshPlayers = params.playerList.map(
      (p) => this.withFreshOnline(p)
    );
    const leaderboard = buildLeaderboardEntries(freshPlayers);
    const playerByKey = new Map(
      freshPlayers.map((p) => [`${p.roomCode}:${p.id}`, p])
    );
    const monitorPlayers = leaderboard.map((entry) => {
      const player = playerByKey.get(`${entry.roomCode}:${entry.playerId}`);
      const lvl20Status = player.levels[20]?.status;
      const isLvl20Done = lvl20Status === "optimal" || lvl20Status === "passed";
      const activeLvlNum = isLvl20Done ? 20 : player.telemetry?.currentLevel || player.currentLevel;
      const lvlDef = getLevel(player.category, activeLvlNum);
      const baseTel = player.telemetry ?? createInitialTelemetry(activeLvlNum);
      const telemetry = isLvl20Done ? {
        ...baseTel,
        currentLevel: 20,
        liveStatus: lvl20Status === "optimal" ? "optimal" : "passed",
        liveBlockCount: player.levels[20].bestBlocks ?? baseTel.liveBlockCount,
        liveCode: player.levels[20].lastCode || baseTel.liveCode,
        currentLevelAttempts: player.levels[20].attempts,
        currentLevelHints: player.levels[20].hintsUsed,
        lastErrorMessage: null
      } : baseTel;
      const { needsHelp, helpReason } = evaluatePlayerHelp(player);
      const levelStatuses = [];
      for (let i = 1; i <= 20; i++) {
        levelStatuses.push(player.levels[i]?.status ?? "not_started");
      }
      return {
        entry,
        telemetry,
        currentLevelTitle: lvlDef.title,
        currentLevelIdealBlocks: lvlDef.idealUserBlocks,
        currentLevelConcept: lvlDef.concept,
        needsHelp,
        helpReason,
        levelStatuses,
        currentLevelGuide: getAdminLevelGuide(player.category, activeLvlNum),
        compactBackup: player.isBot ? void 0 : buildCompactPlayerBackup(player)
      };
    });
    const totalPlayers = monitorPlayers.length;
    const onlinePlayers = monitorPlayers.filter((p) => p.entry.connected).length;
    const needingHelpCount = monitorPlayers.filter((p) => p.needsHelp).length;
    const totalRunsSubmitted = monitorPlayers.reduce(
      (acc, p) => acc + p.entry.totalAttempts,
      0
    );
    const avgCompletionPercent = totalPlayers > 0 ? Math.round(
      monitorPlayers.reduce(
        (acc, p) => acc + p.entry.levelsCompleted / 20,
        0
      ) / totalPlayers * 100
    ) : 0;
    const calcCat = (cat) => {
      const subset = monitorPlayers.filter((p) => p.entry.category === cat);
      return {
        total: subset.length,
        online: subset.filter((p) => p.entry.connected).length,
        avgCompleted: subset.length > 0 ? Math.round(
          subset.reduce((a, p) => a + p.entry.levelsCompleted, 0) / subset.length * 10
        ) / 10 : 0
      };
    };
    return {
      generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      roomCode: params.roomCode,
      roomName: params.roomName,
      storageMode: this.getStorageMode(),
      isMultiRoomAggregate: params.isMultiRoomAggregate,
      lockedCategory: params.lockedCategory,
      isActiveDefault: params.isActiveDefault,
      isRehearsal: params.isRehearsal,
      waitForHostStart: params.waitForHostStart,
      hostMatchStarted: params.hostMatchStarted,
      stationLockEnabled: params.stationLockEnabled,
      heatNumber: params.heatNumber,
      lastResetAt: params.lastResetAt ?? null,
      timerDurationMinutes: params.timerDurationMinutes ?? null,
      timerMode: params.timerMode ?? "per_player",
      timerPaused: Boolean(params.timerPaused),
      timerPausedAt: params.timerPausedAt ?? null,
      roomTimerStartedAt: params.roomTimerStartedAt ?? null,
      roomBonusSeconds: params.roomBonusSeconds ?? 0,
      serverNowMs: Date.now(),
      lanUrls: params.lanUrls,
      summary: {
        totalPlayers,
        onlinePlayers,
        needingHelpCount,
        totalRunsSubmitted,
        avgCompletionPercent,
        byCategory: {
          grade12: calcCat("grade12"),
          grade34: calcCat("grade34"),
          grade56: calcCat("grade56")
        }
      },
      players: monitorPlayers,
      liveEvents: params.liveEvents.slice(0, 60)
    };
  }
  getMultiRoomAdminMonitorSnapshot(lanUrls) {
    const activeRooms = Array.from(this.rooms.values()).filter(
      (r) => !r.isRehearsal
    );
    const playerList = [];
    const liveEvents = [];
    for (const r of activeRooms) {
      for (const p of Object.values(r.players)) {
        playerList.push(p);
      }
      for (const ev of r.recentActivity) {
        liveEvents.push({ ...ev, roomCode: r.roomCode });
      }
    }
    liveEvents.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    return this.buildMonitorDataFromPlayers({
      roomCode: ALL_ROOMS_CODE,
      roomName: `All Active Tournament Rooms (${activeRooms.length} Simultaneous Links)`,
      isMultiRoomAggregate: true,
      lockedCategory: null,
      isActiveDefault: false,
      isRehearsal: false,
      waitForHostStart: false,
      hostMatchStarted: true,
      stationLockEnabled: true,
      heatNumber: 1,
      playerList,
      liveEvents,
      lanUrls
    });
  }
  getAdminMonitorSnapshot(roomCodeInput, lanUrls) {
    const norm = normalizeRoomCode(roomCodeInput);
    if (norm === ALL_ROOMS_CODE) {
      return this.getMultiRoomAdminMonitorSnapshot(lanUrls);
    }
    const room = this.getOrCreateRoom(norm);
    return this.buildMonitorDataFromPlayers({
      roomCode: room.roomCode,
      roomName: room.roomName,
      lockedCategory: room.lockedCategory,
      isActiveDefault: room.isActiveDefault,
      isRehearsal: room.isRehearsal,
      waitForHostStart: room.waitForHostStart,
      hostMatchStarted: room.hostMatchStarted,
      stationLockEnabled: room.stationLockEnabled,
      heatNumber: room.heatNumber,
      lastResetAt: room.lastResetAt ?? null,
      timerDurationMinutes: room.timerDurationMinutes,
      timerMode: room.timerMode,
      timerPaused: room.timerPaused,
      timerPausedAt: room.timerPausedAt,
      roomTimerStartedAt: room.roomTimerStartedAt,
      roomBonusSeconds: room.roomBonusSeconds,
      playerList: Object.values(room.players),
      liveEvents: room.recentActivity.map((ev) => ({
        ...ev,
        roomCode: room.roomCode
      })),
      lanUrls
    });
  }
  getPlayerReport(roomCodeInput, playerId, options) {
    const room = this.rooms.get(normalizeRoomCode(roomCodeInput));
    if (!room) throw new Error("Room not found");
    const player = room.players[playerId];
    if (!player) throw new Error("Player not found");
    const report = buildPlayerStandingReport({
      roomCode: room.roomCode,
      roomName: room.roomName,
      player,
      allPlayers: Object.values(room.players)
    });
    if (!options?.includeCode) {
      return {
        ...report,
        levelMatrix: report.levelMatrix.map((row) => ({
          ...row,
          lastCode: ""
        }))
      };
    }
    return report;
  }
  exportRoomCsv(roomCodeInput) {
    const room = this.getOrCreateRoom(roomCodeInput);
    return buildStandingsCsv(room.roomCode, Object.values(room.players));
  }
  setStationLock(roomCodeInput, enabled) {
    const room = this.getOrCreateRoom(roomCodeInput);
    const nextRoom = {
      ...room,
      stationLockEnabled: enabled
    };
    this.rooms.set(room.roomCode, nextRoom);
    this.saveToDisk(room.roomCode);
    return nextRoom;
  }
  setWaitHostStartConfig(roomCodeInput, params, nowMsOverride) {
    const room = this.getOrCreateRoom(roomCodeInput);
    const nextWait = params.waitForHostStart !== void 0 ? Boolean(params.waitForHostStart) : room.waitForHostStart;
    let nextStarted = room.hostMatchStarted;
    if (!nextWait) {
      nextStarted = true;
    } else if (params.hostMatchStarted !== void 0) {
      nextStarted = Boolean(params.hostMatchStarted);
    } else if (!room.waitForHostStart && nextWait) {
      nextStarted = false;
    }
    const nowMs = nowMsOverride ?? Date.now();
    const now = new Date(nowMs).toISOString();
    const events = [...room.recentActivity];
    const nextPlayers = { ...room.players };
    if (!room.hostMatchStarted && nextStarted) {
      for (const [pid, p] of Object.entries(nextPlayers)) {
        if (!p.releasedByTeacher && !p.timerStartedAt) {
          nextPlayers[pid] = {
            ...p,
            timerStartedAt: now,
            timerBonusSeconds: p.timerBonusSeconds ?? 0
          };
        }
      }
      events.unshift({
        id: `ev_${crypto2.randomBytes(5).toString("hex")}`,
        timestamp: now,
        playerId: "admin",
        playerName: "Tournament Host",
        avatar: "\u{1F6A6}",
        category: "grade34",
        type: "joined",
        message: room.timerDurationMinutes ? `Host started the match (${room.timerDurationMinutes}m timer live) \u2014 All stations GO!` : "Host started the match \u2014 All stations GO!"
      });
    } else if (room.hostMatchStarted && !nextStarted) {
      for (const [pid, p] of Object.entries(nextPlayers)) {
        const solvedAny = Object.values(p.levels).some(
          (l) => l.status === "passed" || l.status === "optimal"
        );
        if (!p.releasedByTeacher && !solvedAny) {
          nextPlayers[pid] = { ...p, timerStartedAt: null };
        }
      }
    }
    const nextRoom = {
      ...room,
      waitForHostStart: nextWait,
      hostMatchStarted: nextStarted,
      competitionStartedAt: !room.hostMatchStarted && nextStarted ? now : room.competitionStartedAt,
      roomTimerStartedAt: !room.hostMatchStarted && nextStarted ? now : !nextStarted ? null : room.roomTimerStartedAt || now,
      timerPaused: !nextStarted ? false : room.timerPaused,
      timerPausedAt: !nextStarted ? null : room.timerPausedAt,
      players: nextPlayers,
      recentActivity: events.slice(0, MAX_ACTIVITY_ITEMS)
    };
    this.rooms.set(room.roomCode, nextRoom);
    this.saveToDisk(room.roomCode);
    return nextRoom;
  }
  configureRoomTimer(roomCodeInput, params, nowMsOverride) {
    const room = this.getOrCreateRoom(roomCodeInput);
    const nowMs = nowMsOverride ?? Date.now();
    const now = new Date(nowMs).toISOString();
    const nextDuration = params.timerDurationMinutes !== void 0 ? sanitizeTimerDurationMinutes(params.timerDurationMinutes) : room.timerDurationMinutes;
    const nextMode = isValidTimerMode(params.timerMode) ? params.timerMode : room.timerMode || "per_player";
    let nextWait = room.waitForHostStart;
    let nextStarted = room.hostMatchStarted;
    let nextRoomTimerStartedAt = room.roomTimerStartedAt;
    let nextPaused = room.timerPaused;
    let nextPausedAt = room.timerPausedAt;
    let nextRoomBonus = room.roomBonusSeconds;
    if (params.holdBeforeStart) {
      nextWait = true;
      nextStarted = false;
      nextRoomTimerStartedAt = null;
      nextPaused = false;
      nextPausedAt = null;
      nextRoomBonus = 0;
    } else if (params.startMatchNow) {
      nextStarted = true;
      nextPaused = false;
      nextPausedAt = null;
      nextRoomBonus = 0;
      nextRoomTimerStartedAt = now;
    } else if (nextStarted && nextDuration && !nextRoomTimerStartedAt) {
      nextRoomTimerStartedAt = now;
    }
    if (!nextDuration) {
      nextPaused = false;
      nextPausedAt = null;
      nextRoomBonus = 0;
    }
    const nextPlayers = { ...room.players };
    if (nextDuration && nextStarted) {
      const anchor = nextPaused && nextPausedAt ? nextPausedAt : now;
      for (const [pid, p] of Object.entries(nextPlayers)) {
        if (!p.releasedByTeacher && !p.timerStartedAt) {
          nextPlayers[pid] = {
            ...p,
            timerStartedAt: anchor,
            timerBonusSeconds: p.timerBonusSeconds ?? 0
          };
        }
      }
    } else if (params.holdBeforeStart) {
      for (const [pid, p] of Object.entries(nextPlayers)) {
        const solvedAny = Object.values(p.levels).some(
          (l) => l.status === "passed" || l.status === "optimal"
        );
        if (!p.releasedByTeacher && !solvedAny) {
          nextPlayers[pid] = { ...p, timerStartedAt: null };
        }
      }
    }
    const events = [...room.recentActivity];
    if (params.startMatchNow && !room.hostMatchStarted) {
      events.unshift({
        id: `ev_${crypto2.randomBytes(5).toString("hex")}`,
        timestamp: now,
        playerId: "admin",
        playerName: "Tournament Host",
        avatar: "\u23F1\uFE0F",
        category: "grade34",
        type: "joined",
        message: nextDuration ? `Host started ${nextDuration}-min timed match (${nextMode === "per_player" ? "Per-Player Start" : "Shared Cutoff"})!` : "Host started the match \u2014 Open for joining!"
      });
    } else if (nextDuration !== room.timerDurationMinutes) {
      events.unshift({
        id: `ev_${crypto2.randomBytes(5).toString("hex")}`,
        timestamp: now,
        playerId: "admin",
        playerName: "Tournament Host",
        avatar: "\u23F1\uFE0F",
        category: "grade34",
        type: "joined",
        message: nextDuration ? `Host set match timer to ${nextDuration} min (${nextMode === "per_player" ? "Per-Player Start" : "Shared Cutoff"})` : "Host switched match timer to Unlimited (No Timer)",
        adminOnly: true
      });
    }
    const nextRoom = {
      ...room,
      waitForHostStart: nextWait,
      hostMatchStarted: nextStarted,
      competitionStartedAt: params.startMatchNow && !room.hostMatchStarted ? now : room.competitionStartedAt,
      timerDurationMinutes: nextDuration,
      timerMode: nextMode,
      timerPaused: nextPaused,
      timerPausedAt: nextPausedAt,
      roomTimerStartedAt: nextRoomTimerStartedAt,
      roomBonusSeconds: nextRoomBonus,
      players: nextPlayers,
      recentActivity: events.slice(0, MAX_ACTIVITY_ITEMS)
    };
    this.rooms.set(room.roomCode, nextRoom);
    this.saveToDisk(room.roomCode);
    return nextRoom;
  }
  setRoomTimerPaused(roomCodeInput, paused, nowMsOverride) {
    const room = this.getOrCreateRoom(roomCodeInput);
    if (!room.timerDurationMinutes) return room;
    const nowMs = nowMsOverride ?? Date.now();
    const nowIso = new Date(nowMs).toISOString();
    if (paused && !room.timerPaused) {
      const nextRoom = {
        ...room,
        timerPaused: true,
        timerPausedAt: nowIso
      };
      this.rooms.set(room.roomCode, nextRoom);
      this.saveToDisk(room.roomCode);
      return nextRoom;
    }
    if (!paused && room.timerPaused) {
      const pausedAtMs = room.timerPausedAt ? Date.parse(room.timerPausedAt) : nowMs;
      const deltaMs = Math.max(
        0,
        nowMs - (Number.isFinite(pausedAtMs) ? pausedAtMs : nowMs)
      );
      const shiftIso = (iso) => {
        if (!iso) return null;
        const parsed = Date.parse(iso);
        if (!Number.isFinite(parsed)) return iso;
        return new Date(parsed + deltaMs).toISOString();
      };
      const nextPlayers = {};
      for (const [pid, p] of Object.entries(room.players)) {
        if (p.releasedByTeacher || p.timerCompletedAt || !p.timerStartedAt) {
          nextPlayers[pid] = p;
        } else {
          nextPlayers[pid] = {
            ...p,
            timerStartedAt: shiftIso(p.timerStartedAt)
          };
        }
      }
      const nextRoom = {
        ...room,
        timerPaused: false,
        timerPausedAt: null,
        roomTimerStartedAt: shiftIso(room.roomTimerStartedAt),
        players: nextPlayers
      };
      this.rooms.set(room.roomCode, nextRoom);
      this.saveToDisk(room.roomCode);
      return nextRoom;
    }
    return room;
  }
  addBonusTime(roomCodeInput, params, nowMsOverride) {
    const room = this.getOrCreateRoom(roomCodeInput);
    if (!room.timerDurationMinutes) return room;
    const addSec = Math.max(-3600, Math.min(7200, Math.round(params.addSeconds)));
    if (addSec === 0) return room;
    const nowMs = nowMsOverride ?? Date.now();
    if (params.playerId) {
      const target = room.players[params.playerId];
      if (!target) return room;
      const st = computePlayerTimerState(room, target, nowMs);
      let nextPlayerBonus = target.timerBonusSeconds ?? 0;
      if (addSec > 0 && st.enabled && st.isExpired) {
        const neededMs = st.overtimeMs + addSec * 1e3;
        nextPlayerBonus += Math.ceil(neededMs / 1e3);
      } else {
        nextPlayerBonus = Math.max(0, nextPlayerBonus + addSec);
      }
      const nextRoom2 = {
        ...room,
        players: {
          ...room.players,
          [target.id]: {
            ...target,
            timerBonusSeconds: nextPlayerBonus
          }
        }
      };
      this.rooms.set(room.roomCode, nextRoom2);
      this.saveToDisk(room.roomCode);
      return nextRoom2;
    }
    const nextRoomBonus = Math.max(0, (room.roomBonusSeconds || 0) + addSec);
    const tempRoom = { ...room, roomBonusSeconds: nextRoomBonus };
    const nextPlayers = {};
    for (const [pid, p] of Object.entries(room.players)) {
      if (p.releasedByTeacher || p.isBot || addSec <= 0) {
        nextPlayers[pid] = p;
        continue;
      }
      const stAfterRoomBonus = computePlayerTimerState(tempRoom, p, nowMs);
      if (stAfterRoomBonus.enabled && (stAfterRoomBonus.remainingMs ?? 0) < addSec * 1e3 && computePlayerTimerState(room, p, nowMs).isExpired) {
        const deficitMs = addSec * 1e3 - (stAfterRoomBonus.remainingMs ?? 0) + stAfterRoomBonus.overtimeMs;
        nextPlayers[pid] = {
          ...p,
          timerBonusSeconds: (p.timerBonusSeconds ?? 0) + Math.ceil(deficitMs / 1e3)
        };
      } else {
        nextPlayers[pid] = p;
      }
    }
    const nextRoom = {
      ...tempRoom,
      players: nextPlayers
    };
    this.rooms.set(room.roomCode, nextRoom);
    this.saveToDisk(room.roomCode);
    return nextRoom;
  }
  /**
   * Releases all connected student tablets/laptops for the Next Heat / Next Class
   * WITHOUT deleting previous players' scores or standing reports.
   */
  advanceHeat(roomCodeInput) {
    const room = this.getOrCreateRoom(roomCodeInput);
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const nextHeat = (room.heatNumber || 1) + 1;
    const updatedPlayers = {};
    for (const [pid, player] of Object.entries(room.players)) {
      updatedPlayers[pid] = player.isBot ? { ...player, connected: true } : finalizeReleasedPlayerState(player, now);
    }
    const event = {
      id: `ev_${crypto2.randomBytes(5).toString("hex")}`,
      timestamp: now,
      playerId: "admin",
      playerName: "Teacher Host",
      avatar: "\u{1F6E1}\uFE0F",
      category: "grade34",
      type: "joined",
      message: `Released all stations for Heat #${nextHeat} (previous scores preserved)`,
      adminOnly: true
    };
    const nextRoom = {
      ...room,
      heatNumber: nextHeat,
      stationLockEnabled: true,
      // If Wait-for-Host-Start is ON, re-arm the waiting lounge for the next heat!
      hostMatchStarted: !room.waitForHostStart,
      timerPaused: false,
      timerPausedAt: null,
      roomTimerStartedAt: !room.waitForHostStart ? now : null,
      roomBonusSeconds: 0,
      players: updatedPlayers,
      recentActivity: [event, ...room.recentActivity].slice(
        0,
        MAX_ACTIVITY_ITEMS
      )
    };
    this.rooms.set(room.roomCode, nextRoom);
    this.saveToDisk(room.roomCode);
    return nextRoom;
  }
  /**
   * Releases or removes a single student record (e.g., wrong division mistake).
   */
  releaseSinglePlayer(roomCodeInput, playerId, removeRecord = false) {
    const room = this.getOrCreateRoom(roomCodeInput);
    if (!room.players[playerId]) return room;
    const nextPlayers = { ...room.players };
    if (removeRecord) {
      delete nextPlayers[playerId];
    } else {
      nextPlayers[playerId] = finalizeReleasedPlayerState(
        nextPlayers[playerId],
        (/* @__PURE__ */ new Date()).toISOString()
      );
    }
    const nextRoom = {
      ...room,
      players: nextPlayers
    };
    this.rooms.set(room.roomCode, nextRoom);
    this.saveToDisk(room.roomCode);
    return nextRoom;
  }
  /**
   * Creates an automatic Dual Backup (.json full restore + .csv spreadsheet)
   * before resetting or deleting any room leaderboard.
   */
  createRoomBackup(roomCodeInput, reason = "manual") {
    const code = normalizeRoomCode(roomCodeInput);
    const room = this.getOrCreateRoom(code);
    const now = /* @__PURE__ */ new Date();
    const stamp = now.toISOString().replace(/[:.]/g, "-").replace("T", "_").slice(0, 19);
    const shortId = crypto2.randomBytes(3).toString("hex");
    const backupId = `${code}_${stamp}_${shortId}`;
    const fileNameJson = `${backupId}.json`;
    const fileNameCsv = `${backupId}.csv`;
    const csv = buildStandingsCsv(room.roomCode, Object.values(room.players));
    const meta = {
      backupId,
      roomCode: room.roomCode,
      roomName: room.roomName,
      reason,
      createdAt: now.toISOString(),
      playerCount: Object.keys(room.players).length,
      heatNumber: room.heatNumber,
      fileNameJson,
      fileNameCsv
    };
    const clonedRoom = JSON.parse(JSON.stringify(room));
    this.memoryBackups.set(backupId, { meta, roomData: clonedRoom, csv });
    this.dirtyBackups.add(backupId);
    if (this.backupsDir) {
      fs.mkdirSync(this.backupsDir, { recursive: true });
      fs.writeFileSync(
        path.join(this.backupsDir, fileNameJson),
        JSON.stringify({ meta, roomData: clonedRoom }, null, 2),
        "utf-8"
      );
      fs.writeFileSync(path.join(this.backupsDir, fileNameCsv), csv, "utf-8");
    }
    return meta;
  }
  listBackups(roomCodeFilter) {
    const normalizedFilter = roomCodeFilter ? normalizeRoomCode(roomCodeFilter) : null;
    const byId = /* @__PURE__ */ new Map();
    for (const item of this.memoryBackups.values()) {
      byId.set(item.meta.backupId, item.meta);
    }
    if (this.backupsDir && fs.existsSync(this.backupsDir)) {
      const files = fs.readdirSync(this.backupsDir).filter((f) => f.endsWith(".json"));
      for (const file of files) {
        try {
          const raw = fs.readFileSync(path.join(this.backupsDir, file), "utf-8");
          const parsed = JSON.parse(raw);
          if (parsed.meta) {
            byId.set(parsed.meta.backupId, parsed.meta);
          }
        } catch {
        }
      }
    }
    return Array.from(byId.values()).filter((m) => !normalizedFilter || m.roomCode === normalizedFilter).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  getBackupCsv(backupId) {
    const cleanId = backupId.replace(/[^A-Za-z0-9_-]/g, "");
    if (this.backupsDir) {
      const csvPath = path.join(this.backupsDir, `${cleanId}.csv`);
      if (fs.existsSync(csvPath)) {
        return {
          fileName: `${cleanId}.csv`,
          csv: fs.readFileSync(csvPath, "utf-8")
        };
      }
      const jsonPath = path.join(this.backupsDir, `${cleanId}.json`);
      if (fs.existsSync(jsonPath)) {
        const parsed = JSON.parse(fs.readFileSync(jsonPath, "utf-8"));
        return {
          fileName: `${cleanId}.csv`,
          csv: buildStandingsCsv(
            parsed.roomData.roomCode,
            Object.values(parsed.roomData.players ?? {})
          )
        };
      }
      throw new Error("Backup not found");
    }
    const mem = this.memoryBackups.get(cleanId);
    if (!mem) throw new Error("Backup not found");
    return { fileName: mem.meta.fileNameCsv, csv: mem.csv };
  }
  restoreRoomBackup(backupId) {
    const cleanId = backupId.replace(/[^A-Za-z0-9_-]/g, "");
    let restoredRoom = null;
    if (this.backupsDir) {
      const jsonPath = path.join(this.backupsDir, `${cleanId}.json`);
      if (!fs.existsSync(jsonPath)) {
        throw new Error("Backup archive not found");
      }
      const parsed = JSON.parse(fs.readFileSync(jsonPath, "utf-8"));
      restoredRoom = parsed.roomData;
    } else {
      const mem = this.memoryBackups.get(cleanId);
      if (!mem) throw new Error("Backup archive not found");
      restoredRoom = JSON.parse(JSON.stringify(mem.roomData));
    }
    const code = normalizeRoomCode(restoredRoom.roomCode);
    const current = this.rooms.get(code);
    if (current && Object.keys(current.players).length > 0) {
      this.createRoomBackup(code, "pre-restore");
    }
    const sanitizedPlayers = {};
    for (const [pid, p] of Object.entries(restoredRoom.players ?? {})) {
      sanitizedPlayers[pid] = {
        ...p,
        connected: Boolean(p.isBot)
      };
    }
    const rawLocked = String(restoredRoom.lockedCategory || "");
    const nextRoom = {
      ...restoredRoom,
      roomCode: code,
      lockedCategory: isValidCategory(rawLocked) ? rawLocked : null,
      isActiveDefault: current?.isActiveDefault ?? Boolean(restoredRoom.isActiveDefault),
      isRehearsal: Boolean(restoredRoom.isRehearsal) || code === REHEARSAL_ROOM_CODE,
      waitForHostStart: Boolean(restoredRoom.waitForHostStart),
      hostMatchStarted: restoredRoom.waitForHostStart ? Boolean(restoredRoom.hostMatchStarted) : true,
      stationLockEnabled: restoredRoom.stationLockEnabled === void 0 ? true : Boolean(restoredRoom.stationLockEnabled),
      heatNumber: Math.max(1, Number(restoredRoom.heatNumber || 1)),
      timerDurationMinutes: sanitizeTimerDurationMinutes(
        restoredRoom.timerDurationMinutes
      ),
      timerMode: isValidTimerMode(restoredRoom.timerMode) ? restoredRoom.timerMode : "per_player",
      timerPaused: Boolean(restoredRoom.timerPaused),
      timerPausedAt: restoredRoom.timerPausedAt || null,
      roomTimerStartedAt: restoredRoom.roomTimerStartedAt || restoredRoom.competitionStartedAt || null,
      roomBonusSeconds: Math.max(0, Number(restoredRoom.roomBonusSeconds || 0)),
      players: sanitizedPlayers
    };
    this.rooms.set(code, nextRoom);
    this.ensureSingleActiveDefault();
    this.saveToDisk();
    return this.rooms.get(code);
  }
  archiveAndResetRoom(roomCodeInput, options) {
    const code = normalizeRoomCode(roomCodeInput);
    const parsedOpts = typeof options === "string" ? { newRoomName: options, categoryOnly: null } : options ?? {};
    const backup = this.createRoomBackup(code, "pre-reset");
    if (parsedOpts.categoryOnly && isValidCategory(parsedOpts.categoryOnly)) {
      const current = this.getOrCreateRoom(code);
      const nextPlayers = {};
      const releasedPlayerIds = [];
      for (const [pid, p] of Object.entries(current.players)) {
        if (p.category === parsedOpts.categoryOnly) {
          releasedPlayerIds.push(pid);
        } else {
          nextPlayers[pid] = p;
        }
      }
      const nextRoom = {
        ...current,
        roomName: (parsedOpts.newRoomName?.trim() || current.roomName).slice(
          0,
          60
        ),
        players: nextPlayers,
        recentActivity: current.recentActivity.filter(
          (ev) => ev.category !== parsedOpts.categoryOnly
        )
      };
      this.rooms.set(code, nextRoom);
      this.saveToDisk();
      return { room: nextRoom, backup, releasedPlayerIds };
    }
    const room = this.resetRoom(code, parsedOpts.newRoomName);
    return { room, backup, releasedPlayerIds: null };
  }
  resetRoom(roomCodeInput, newRoomName) {
    const code = normalizeRoomCode(roomCodeInput);
    const existing = this.rooms.get(code);
    const waitForHostStart = Boolean(existing?.waitForHostStart);
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const room = {
      roomCode: code,
      roomName: (newRoomName?.trim() || existing?.roomName || `STEAM Arena ${code}`).slice(0, 60),
      createdAt: now,
      competitionStatus: "active",
      competitionStartedAt: now,
      lockedCategory: existing?.lockedCategory ?? null,
      isActiveDefault: Boolean(existing?.isActiveDefault),
      isRehearsal: Boolean(existing?.isRehearsal) || code === REHEARSAL_ROOM_CODE,
      waitForHostStart,
      hostMatchStarted: !waitForHostStart,
      stationLockEnabled: true,
      heatNumber: 1,
      lastResetAt: now,
      timerDurationMinutes: existing?.timerDurationMinutes ?? null,
      timerMode: existing?.timerMode ?? "per_player",
      timerPaused: false,
      timerPausedAt: null,
      roomTimerStartedAt: !waitForHostStart ? now : null,
      roomBonusSeconds: 0,
      players: {},
      recentActivity: []
    };
    this.rooms.set(code, room);
    this.ensureSingleActiveDefault();
    this.saveToDisk(code);
    return this.rooms.get(code);
  }
  deleteRoom(roomCodeInput) {
    const code = normalizeRoomCode(roomCodeInput);
    if (code === DEFAULT_ROOM_CODE) {
      throw new Error("Main default room STEAM-101 cannot be deleted (use Safe Reset instead)");
    }
    const existing = this.rooms.get(code);
    if (!existing) {
      throw new Error("Room not found");
    }
    const backup = this.createRoomBackup(code, "pre-delete");
    this.rooms.delete(code);
    this.dirtyRooms.delete(code);
    this.deletedRooms.add(code);
    this.ensureSingleActiveDefault();
    this.saveToDisk();
    return {
      backup,
      activeDefaultRoomCode: this.getActiveDefaultRoom().roomCode
    };
  }
  seedDemoCompetitors(roomCodeInput) {
    const code = normalizeRoomCode(roomCodeInput);
    const demos = [
      {
        id: "bot_g12_1",
        name: "Mia Spark",
        avatar: "\u{1F98A}",
        category: "grade12",
        solvedUpTo: 14,
        optimalRate: 0.85
      },
      {
        id: "bot_g12_2",
        name: "Leo Gears",
        avatar: "\u{1F981}",
        category: "grade12",
        solvedUpTo: 10,
        optimalRate: 0.7,
        strugglingNext: true
      },
      {
        id: "bot_g34_1",
        name: "Aiden Volt",
        avatar: "\u{1F916}",
        category: "grade34",
        solvedUpTo: 17,
        optimalRate: 0.9
      },
      {
        id: "bot_g34_2",
        name: "Sofia Circuit",
        avatar: "\u{1F680}",
        category: "grade34",
        solvedUpTo: 13,
        optimalRate: 0.75,
        strugglingNext: true
      },
      {
        id: "bot_g56_1",
        name: "Lucas Quantum",
        avatar: "\u26A1",
        category: "grade56",
        solvedUpTo: 19,
        optimalRate: 0.95
      },
      {
        id: "bot_g56_2",
        name: "Chloe Cyber",
        avatar: "\u{1F6F8}",
        category: "grade56",
        solvedUpTo: 15,
        optimalRate: 0.8
      }
    ];
    for (const bot of demos) {
      const { player } = this.joinPlayer({
        roomCode: code,
        name: bot.name,
        avatar: bot.avatar,
        category: bot.category,
        playerId: bot.id,
        isBot: true
      });
      for (let lvl = 1; lvl <= bot.solvedUpTo; lvl++) {
        const def = getLevel(bot.category, lvl);
        const guide = getAdminLevelGuide(bot.category, lvl);
        const optimal = lvl * 7 % 10 / 10 < bot.optimalRate;
        const blocksUsed = optimal ? def.idealUserBlocks : def.idealUserBlocks + 2;
        this.recordLevelAttempt({
          roomCode: code,
          playerId: player.id,
          levelNumber: lvl,
          passed: true,
          optimal,
          blocksUsed,
          durationMs: 14e3 + lvl * 2800,
          hintsUsed: optimal ? 0 : 1,
          code: guide.verifiedOptimalProgram
        });
      }
      if (bot.strugglingNext && bot.solvedUpTo < 20) {
        const nextLvl = bot.solvedUpTo + 1;
        this.setCurrentLevel(code, player.id, nextLvl);
        for (let a = 0; a < 3; a++) {
          this.recordLevelAttempt({
            roomCode: code,
            playerId: player.id,
            levelNumber: nextLvl,
            passed: false,
            optimal: false,
            blocksUsed: 3,
            durationMs: 18e3,
            hintsUsed: 1,
            code: "moveForward();\nmoveForward();\nturnRight();",
            failureStatus: a === 2 ? "crashed_obstacle" : "crashed_wall",
            errorMessage: a === 2 ? "Hit High-Voltage Hazard" : "Bumped circuit wall"
          });
        }
      }
    }
    return this.getOrCreateRoom(code);
  }
};

// server/app.ts
var DEFAULT_ADMIN_PIN = process.env.ADMIN_PIN || "2026";
function getLanUrls(port) {
  const urls = [`http://localhost:${port}`];
  const interfaces = os.networkInterfaces();
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === "IPv4" && !info.internal) {
        urls.push(`http://${info.address}:${port}`);
      }
    }
  }
  return urls;
}
function resolveShareUrls(req, port) {
  const urls = [];
  const pushUnique = (rawUrl) => {
    const clean = rawUrl.trim().replace(/\/$/, "");
    if (clean && !urls.includes(clean)) {
      urls.push(clean);
    }
  };
  if (process.env.PUBLIC_APP_URL?.trim()) {
    const raw = process.env.PUBLIC_APP_URL.trim();
    pushUnique(
      raw.startsWith("http://") || raw.startsWith("https://") ? raw : `https://${raw}`
    );
  }
  const forwardedHost = req?.headers["x-forwarded-host"];
  const rawHost = (Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost) || req?.headers.host || "";
  const host = rawHost.split(",")[0].trim();
  if (host && !host.startsWith("localhost") && !host.startsWith("127.0.0.1") && !host.toLowerCase().endsWith(".vercel.app")) {
    const forwardedProto = req?.headers["x-forwarded-proto"];
    const proto = ((Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto) || (process.env.VERCEL ? "https" : "http")).split(",")[0].trim();
    pushUnique(`${proto}://${host}`);
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()) {
    const prodHost = process.env.VERCEL_PROJECT_PRODUCTION_URL.trim().replace(/^https?:\/\//i, "").replace(/\/$/, "");
    pushUnique(`https://${prodHost}`);
  }
  if (host) {
    const forwardedProto = req?.headers["x-forwarded-proto"];
    const proto = ((Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto) || (process.env.VERCEL || !host.startsWith("localhost") ? "https" : "http")).split(",")[0].trim();
    if (host.toLowerCase().endsWith(".vercel.app")) {
      pushUnique(stripVercelProtectedSuffix(`${proto}://${host}`));
    } else if (!isVercelProtectedPreviewHost(host)) {
      pushUnique(`${proto}://${host}`);
    }
  }
  if (process.env.VERCEL_URL?.trim()) {
    const deployHost = process.env.VERCEL_URL.trim().replace(/^https?:\/\//i, "").replace(/\/$/, "");
    pushUnique(stripVercelProtectedSuffix(`https://${deployHost}`));
  }
  if (!process.env.VERCEL) {
    for (const lan of getLanUrls(port)) {
      pushUnique(lan);
    }
  }
  return urls.length > 0 ? urls : [`http://localhost:${port}`];
}
function timingSafePinMatch(provided, expected) {
  const a = Buffer.from(provided, "utf-8");
  const b = Buffer.from(expected, "utf-8");
  if (a.length !== b.length) return false;
  return crypto3.timingSafeEqual(a, b);
}
function createArenaApp(options) {
  const port = options?.port ?? Number(process.env.PORT || 3e3);
  const adminPin = options?.adminPin ?? DEFAULT_ADMIN_PIN;
  const hooks = options?.hooks ?? {};
  const store = new RoomStore(
    options?.persistPath === void 0 ? null : options.persistPath
  );
  const app = express();
  app.use(express.json({ limit: "128kb" }));
  app.use("/api", async (_req, res, next) => {
    res.setHeader(
      "Cache-Control",
      "no-store, no-cache, must-revalidate, proxy-revalidate"
    );
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    try {
      await store.hydrateFromCloudKv();
    } catch {
    }
    const origJson = res.json.bind(res);
    res.json = ((body) => {
      void store.flushToCloudKv().finally(() => {
        origJson(body);
      });
      return res;
    });
    next();
  });
  const extractBearerToken = (req) => {
    const auth = req.headers.authorization;
    if (auth && auth.startsWith("Bearer ")) {
      return auth.slice(7).trim();
    }
    if (typeof req.query?.token === "string" && req.query.token.trim()) {
      return req.query.token.trim();
    }
    return null;
  };
  const isAdminAuthenticated = (req) => {
    const token = extractBearerToken(req);
    return Boolean(token && verifyStatelessAdminToken(token, adminPin));
  };
  const requireAdmin = (req, res, next) => {
    if (!isAdminAuthenticated(req)) {
      res.status(401).json({ error: "Teacher / Admin authentication required" });
      return;
    }
    next();
  };
  const handleLiveSync = (req, res) => {
    const urls = resolveShareUrls(req, port);
    const isAdmin = isAdminAuthenticated(req);
    const explicitRawRoom = (typeof req.body?.room === "string" && req.body.room.trim() ? req.body.room : null) || (typeof req.query.room === "string" && req.query.room.trim() ? req.query.room : null);
    const rawRoom = explicitRawRoom || store.getActiveDefaultRoom().roomCode;
    const requestedCode = normalizeRoomCode(rawRoom);
    if (explicitRawRoom && requestedCode !== ALL_ROOMS_CODE && req.body?.playerBackup && typeof req.body.playerBackup === "object") {
      const hints = req.body?.roomHints && typeof req.body.roomHints === "object" ? req.body.roomHints : void 0;
      store.rehydratePlayerOnColdNode(requestedCode, req.body.playerBackup, {
        roomName: typeof hints?.roomName === "string" ? hints.roomName : void 0,
        lockedCategory: typeof hints?.lockedCategory === "string" && isValidCategory(hints.lockedCategory) ? hints.lockedCategory : null,
        waitForHostStart: Boolean(hints?.waitForHostStart)
      });
    }
    if (isAdmin && Array.isArray(req.body?.knownPlayersBackup)) {
      store.mergeAdminKnownPlayers(
        req.body.knownPlayersBackup,
        requestedCode !== ALL_ROOMS_CODE ? requestedCode : void 0
      );
    }
    if (explicitRawRoom && requestedCode !== ALL_ROOMS_CODE && !store.hasRoom(requestedCode)) {
      res.json({
        ok: true,
        storageMode: store.getStorageMode(),
        transientNodeMiss: true
      });
      return;
    }
    const roomCode = store.hasRoom(requestedCode) ? requestedCode : store.getActiveDefaultRoom().roomCode;
    const playerId = (typeof req.body?.playerId === "string" ? req.body.playerId : null) || (typeof req.query.playerId === "string" ? req.query.playerId : null) || void 0;
    let stationReleased = false;
    if (playerId && roomCode !== ALL_ROOMS_CODE) {
      const hb = store.touchPlayerHeartbeat(roomCode, playerId);
      if (hb.coldNodeMiss) {
        res.json({
          ok: true,
          storageMode: store.getStorageMode(),
          transientNodeMiss: true
        });
        return;
      }
      stationReleased = hb.stationReleased;
      if (!stationReleased) {
        if (typeof req.body?.levelNumber === "number") {
          store.setCurrentLevel(roomCode, playerId, req.body.levelNumber);
          hooks.onBroadcastRoom?.(roomCode);
        }
        if (req.body?.telemetry && typeof req.body.telemetry === "object") {
          const t = req.body.telemetry;
          store.updateLiveTelemetry({
            roomCode,
            playerId,
            currentLevel: typeof t.currentLevel === "number" ? t.currentLevel : void 0,
            liveBlockCount: typeof t.liveBlockCount === "number" ? t.liveBlockCount : void 0,
            liveCode: typeof t.liveCode === "string" ? t.liveCode : void 0,
            liveStatus: typeof t.liveStatus === "string" ? t.liveStatus : void 0,
            lastErrorMessage: typeof t.lastErrorMessage === "string" || t.lastErrorMessage === null ? t.lastErrorMessage : void 0,
            currentLevelHints: typeof t.currentLevelHints === "number" ? t.currentLevelHints : void 0,
            hintTriggered: Boolean(t.hintTriggered)
          });
          hooks.onBroadcastRoom?.(roomCode, true);
        }
      }
    }
    const allRooms = store.listRooms();
    res.json({
      ok: true,
      storageMode: store.getStorageMode(),
      stationReleased,
      rooms: isAdmin ? allRooms : allRooms.filter((r) => !r.isRehearsal),
      snapshot: store.getRoomSnapshot(roomCode, urls),
      monitor: isAdmin ? store.getAdminMonitorSnapshot(roomCode, urls) : null
    });
  };
  app.get("/api/sync", handleLiveSync);
  app.post("/api/sync", handleLiveSync);
  app.get("/api/health", (req, res) => {
    res.json({
      ok: true,
      mode: process.env.VERCEL ? "vercel-cloud" : "online-hybrid",
      storageMode: store.getStorageMode(),
      lanUrls: resolveShareUrls(req, port),
      defaultRoom: DEFAULT_ROOM_CODE
    });
  });
  app.get("/api/rooms", (req, res) => {
    const isAdmin = isAdminAuthenticated(req);
    const allRooms = store.listRooms();
    const activeDefault = store.getActiveDefaultRoom();
    res.json({
      rooms: isAdmin ? allRooms : allRooms.filter((r) => !r.isRehearsal),
      activeDefaultRoom: {
        roomCode: activeDefault.roomCode,
        roomName: activeDefault.roomName,
        waitForHostStart: activeDefault.waitForHostStart,
        hostMatchStarted: activeDefault.hostMatchStarted
      },
      lanUrls: resolveShareUrls(req, port)
    });
  });
  app.post("/api/rooms", requireAdmin, (req, res) => {
    const urls = resolveShareUrls(req, port);
    const {
      roomCode,
      roomName,
      setActiveDefault,
      waitForHostStart,
      lockedCategory,
      timerDurationMinutes,
      timerMode
    } = req.body ?? {};
    const generatedCode = typeof roomCode === "string" && roomCode.trim() ? roomCode.trim() : `MEET-${crypto3.randomInt(100, 999)}`;
    const validLock = typeof lockedCategory === "string" && isValidCategory(lockedCategory) ? lockedCategory : null;
    const room = store.createRoom(generatedCode, roomName, {
      setActiveDefault: setActiveDefault === void 0 ? true : Boolean(setActiveDefault),
      waitForHostStart: Boolean(waitForHostStart),
      lockedCategory: validLock,
      timerDurationMinutes: sanitizeTimerDurationMinutes(timerDurationMinutes),
      timerMode: isValidTimerMode(timerMode) ? timerMode : "per_player"
    });
    hooks.onBroadcastRoomSummaries?.();
    res.status(201).json({
      roomCode: room.roomCode,
      roomName: room.roomName,
      rooms: store.listRooms(),
      snapshot: store.getRoomSnapshot(room.roomCode, urls),
      monitor: store.getAdminMonitorSnapshot(room.roomCode, urls)
    });
  });
  app.post("/api/admin/rooms-pack", requireAdmin, (req, res) => {
    const urls = resolveShareUrls(req, port);
    const {
      eventPrefix,
      codePrefix,
      waitForHostStart,
      timerDurationMinutes,
      timerMode
    } = req.body ?? {};
    const created = store.createDivisionRoomsPack({
      eventPrefix: typeof eventPrefix === "string" ? eventPrefix : void 0,
      codePrefix: typeof codePrefix === "string" ? codePrefix : void 0,
      waitForHostStart: Boolean(waitForHostStart),
      timerDurationMinutes: sanitizeTimerDurationMinutes(timerDurationMinutes),
      timerMode: isValidTimerMode(timerMode) ? timerMode : "per_player"
    });
    hooks.onBroadcastRoomSummaries?.();
    const firstCode = created[0].roomCode;
    res.status(201).json({
      ok: true,
      createdCodes: created.map((r) => r.roomCode),
      roomCode: firstCode,
      rooms: store.listRooms(),
      snapshot: store.getRoomSnapshot(firstCode, urls),
      monitor: store.getAdminMonitorSnapshot(firstCode, urls)
    });
  });
  app.get("/api/rooms/:code/snapshot", (req, res) => {
    const code = normalizeRoomCode(req.params.code);
    if (code !== ALL_ROOMS_CODE && !store.hasRoom(code)) {
      const rawTitle = typeof req.query.title === "string" ? req.query.title.trim() : void 0;
      const rawDiv = typeof req.query.div === "string" ? req.query.div.trim() : "";
      const rawGate = req.query.gate === "1" || req.query.gate === "true";
      store.getOrCreateRoom(code, {
        roomName: rawTitle || void 0,
        lockedCategory: isValidCategory(rawDiv) ? rawDiv : null,
        waitForHostStart: rawGate
      });
    }
    const snapshot = store.getRoomSnapshot(code, resolveShareUrls(req, port));
    res.json(snapshot);
  });
  app.post("/api/rooms/:code/join", (req, res) => {
    try {
      const urls = resolveShareUrls(req, port);
      const {
        name,
        avatar,
        category,
        playerId,
        isSessionResume,
        roomName,
        lockedCategory,
        waitForHostStart,
        playerBackup
      } = req.body ?? {};
      if (typeof name !== "string" || !name.trim()) {
        res.status(400).json({ error: "Player name is required" });
        return;
      }
      if (typeof category !== "string" || !isValidCategory(category)) {
        res.status(400).json({ error: "Category must be grade12, grade34, or grade56" });
        return;
      }
      const validLockedCategory = typeof lockedCategory === "string" && isValidCategory(lockedCategory) ? lockedCategory : null;
      let { room, player } = store.joinPlayer({
        roomCode: req.params.code,
        name,
        avatar: typeof avatar === "string" ? avatar : "\u{1F916}",
        category,
        playerId: typeof playerId === "string" ? playerId : void 0,
        // Never fail invite-link joins with "Room does not exist" across serverless containers!
        requireExistingRoom: false,
        isSessionResume: Boolean(isSessionResume),
        roomName: typeof roomName === "string" ? roomName : void 0,
        lockedCategory: validLockedCategory,
        waitForHostStart: typeof waitForHostStart === "boolean" ? waitForHostStart : void 0
      });
      if (playerBackup && typeof playerBackup === "object") {
        store.rehydratePlayerOnColdNode(room.roomCode, {
          ...playerBackup,
          id: player.id
        });
        const refreshedRoom = store.getOrCreateRoom(room.roomCode);
        if (refreshedRoom.players[player.id]) {
          player = refreshedRoom.players[player.id];
          room = refreshedRoom;
        }
      }
      hooks.onBroadcastRoom?.(room.roomCode);
      res.json({
        player,
        snapshot: store.getRoomSnapshot(room.roomCode, urls)
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Join failed" });
    }
  });
  app.post("/api/rooms/:code/attempt", (req, res) => {
    try {
      const urls = resolveShareUrls(req, port);
      const normalized = normalizeRoomCode(req.params.code);
      if (req.body?.playerBackup && typeof req.body.playerBackup === "object") {
        store.rehydratePlayerOnColdNode(normalized, req.body.playerBackup);
      }
      if (!store.hasRoom(normalized)) {
        res.status(404).json({ error: "Competition room not found" });
        return;
      }
      const targetRoom = store.getOrCreateRoom(normalized);
      if (targetRoom.waitForHostStart && !targetRoom.hostMatchStarted) {
        res.status(403).json({
          error: "Match has not started yet \u2014 waiting for Host start signal!"
        });
        return;
      }
      const {
        playerId,
        levelNumber,
        passed,
        optimal,
        blocksUsed,
        durationMs,
        hintsUsed,
        code,
        failureStatus,
        errorMessage
      } = req.body ?? {};
      if (typeof playerId !== "string" || !playerId) {
        res.status(400).json({ error: "playerId is required" });
        return;
      }
      if (typeof levelNumber !== "number") {
        res.status(400).json({ error: "levelNumber is required" });
        return;
      }
      const result = store.recordLevelAttempt({
        roomCode: normalized,
        playerId,
        levelNumber,
        passed: Boolean(passed),
        optimal: Boolean(optimal),
        blocksUsed: Number(blocksUsed || 0),
        durationMs: Number(durationMs || 5e3),
        hintsUsed: Number(hintsUsed || 0),
        code: typeof code === "string" ? code : "",
        failureStatus: typeof failureStatus === "string" ? failureStatus : void 0,
        errorMessage: typeof errorMessage === "string" ? errorMessage : void 0
      });
      hooks.onBroadcastRoom?.(normalized);
      res.json({
        ...result,
        snapshot: store.getRoomSnapshot(normalized, urls)
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Attempt failed";
      const status = /time is finished/i.test(msg) ? 403 : 400;
      res.status(status).json({ error: msg });
    }
  });
  const handlePlayerReport = (req, res) => {
    try {
      const isAdmin = isAdminAuthenticated(req);
      const code = normalizeRoomCode(String(req.params.code));
      if (isAdmin && Array.isArray(req.body?.knownPlayersBackup)) {
        store.mergeAdminKnownPlayers(req.body.knownPlayersBackup, code);
      } else if (req.body?.playerBackup && typeof req.body.playerBackup === "object") {
        store.rehydratePlayerOnColdNode(code, req.body.playerBackup);
      }
      const report = store.getPlayerReport(
        code,
        String(req.params.playerId),
        { includeCode: isAdmin }
      );
      res.json(report);
    } catch (err) {
      res.status(404).json({
        error: err instanceof Error ? err.message : "Report not found"
      });
    }
  };
  app.get("/api/rooms/:code/players/:playerId/report", handlePlayerReport);
  app.post("/api/rooms/:code/players/:playerId/report", handlePlayerReport);
  app.get("/api/rooms/:code/export.csv", requireAdmin, (req, res) => {
    const code = normalizeRoomCode(String(req.params.code));
    const csv = store.exportRoomCsv(code);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="steam-robotics-${code}-standings.csv"`
    );
    res.send(csv);
  });
  app.post("/api/rooms/:code/demo-bots", requireAdmin, (req, res) => {
    const room = store.seedDemoCompetitors(String(req.params.code));
    hooks.onBroadcastRoom?.(room.roomCode);
    res.json({
      snapshot: store.getRoomSnapshot(
        room.roomCode,
        resolveShareUrls(req, port)
      )
    });
  });
  app.post("/api/rooms/:code/reset", requireAdmin, (req, res) => {
    const { room, backup } = store.archiveAndResetRoom(String(req.params.code));
    hooks.onBroadcastStationRelease?.(room.roomCode);
    hooks.onBroadcastRoom?.(room.roomCode);
    res.json({
      backup,
      snapshot: store.getRoomSnapshot(
        room.roomCode,
        resolveShareUrls(req, port)
      )
    });
  });
  app.post("/api/rooms/:code/station-unlock", (req, res) => {
    const { pin, playerId, removeRecord } = req.body ?? {};
    if (typeof pin !== "string" || !timingSafePinMatch(pin.trim(), adminPin)) {
      res.status(401).json({ error: "Invalid Teacher / Admin PIN" });
      return;
    }
    const code = normalizeRoomCode(req.params.code);
    if (typeof playerId === "string" && playerId) {
      store.releaseSinglePlayer(code, playerId, Boolean(removeRecord));
      hooks.onBroadcastStationRelease?.(code, { targetPlayerId: playerId });
    }
    hooks.onBroadcastRoom?.(code);
    res.json({
      ok: true,
      snapshot: store.getRoomSnapshot(code, resolveShareUrls(req, port))
    });
  });
  app.post("/api/admin/login", (req, res) => {
    const { pin } = req.body ?? {};
    if (typeof pin !== "string" || !timingSafePinMatch(pin.trim(), adminPin)) {
      res.status(401).json({ error: "Invalid Teacher / Admin PIN" });
      return;
    }
    const token = issueStatelessAdminToken(adminPin);
    res.json({ ok: true, token });
  });
  app.get("/api/admin/verify", requireAdmin, (_req, res) => {
    res.json({ ok: true, storageMode: store.getStorageMode() });
  });
  app.get("/api/admin/rooms/:code/monitor", requireAdmin, (req, res) => {
    const monitor = store.getAdminMonitorSnapshot(
      String(req.params.code),
      resolveShareUrls(req, port)
    );
    res.json(monitor);
  });
  app.post("/api/admin/rooms/:code/station-lock", requireAdmin, (req, res) => {
    const urls = resolveShareUrls(req, port);
    const code = normalizeRoomCode(String(req.params.code));
    const enabled = Boolean(req.body?.enabled);
    store.setStationLock(code, enabled);
    hooks.onBroadcastRoom?.(code);
    res.json({
      ok: true,
      monitor: store.getAdminMonitorSnapshot(code, urls),
      snapshot: store.getRoomSnapshot(code, urls)
    });
  });
  app.post(
    "/api/admin/rooms/:code/release-all-stations",
    requireAdmin,
    (req, res) => {
      const urls = resolveShareUrls(req, port);
      const confirmation = String(req.body?.confirmation || "").trim().toLowerCase();
      if (confirmation !== "confirm") {
        res.status(400).json({
          error: 'Please type "confirm" to release all stations for the next heat.'
        });
        return;
      }
      const code = normalizeRoomCode(String(req.params.code));
      if (Array.isArray(req.body?.knownPlayersBackup)) {
        store.mergeAdminKnownPlayers(req.body.knownPlayersBackup, code);
      }
      const room = store.advanceHeat(code);
      hooks.onBroadcastStationRelease?.(code, { heatNumber: room.heatNumber });
      hooks.onBroadcastRoom?.(code);
      res.json({
        ok: true,
        heatNumber: room.heatNumber,
        monitor: store.getAdminMonitorSnapshot(code, urls),
        snapshot: store.getRoomSnapshot(code, urls)
      });
    }
  );
  app.post(
    "/api/admin/rooms/:code/players/:playerId/release",
    requireAdmin,
    (req, res) => {
      const urls = resolveShareUrls(req, port);
      const code = normalizeRoomCode(String(req.params.code));
      const playerId = String(req.params.playerId);
      const removeRecord = Boolean(req.body?.removeRecord);
      if (!removeRecord && Array.isArray(req.body?.knownPlayersBackup)) {
        store.mergeAdminKnownPlayers(req.body.knownPlayersBackup, code);
      }
      store.releaseSinglePlayer(code, playerId, removeRecord);
      hooks.onBroadcastStationRelease?.(code, { targetPlayerId: playerId });
      hooks.onBroadcastRoom?.(code);
      res.json({
        ok: true,
        monitor: store.getAdminMonitorSnapshot(code, urls),
        snapshot: store.getRoomSnapshot(code, urls)
      });
    }
  );
  app.post("/api/admin/rooms/:code/set-default", requireAdmin, (req, res) => {
    try {
      const urls = resolveShareUrls(req, port);
      const code = normalizeRoomCode(String(req.params.code));
      store.setActiveDefaultRoom(code);
      hooks.onBroadcastRoom?.(code);
      res.json({
        ok: true,
        rooms: store.listRooms(),
        monitor: store.getAdminMonitorSnapshot(code, urls),
        snapshot: store.getRoomSnapshot(code, urls)
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Unable to set default room"
      });
    }
  });
  app.post(
    "/api/admin/rooms/:code/host-start-gate",
    requireAdmin,
    (req, res) => {
      const urls = resolveShareUrls(req, port);
      const code = normalizeRoomCode(String(req.params.code));
      const { waitForHostStart, hostMatchStarted } = req.body ?? {};
      store.setWaitHostStartConfig(code, {
        waitForHostStart: waitForHostStart === void 0 ? void 0 : Boolean(waitForHostStart),
        hostMatchStarted: hostMatchStarted === void 0 ? void 0 : Boolean(hostMatchStarted)
      });
      hooks.onBroadcastRoom?.(code);
      res.json({
        ok: true,
        rooms: store.listRooms(),
        monitor: store.getAdminMonitorSnapshot(code, urls),
        snapshot: store.getRoomSnapshot(code, urls)
      });
    }
  );
  app.post("/api/admin/rooms/:code/timer", requireAdmin, (req, res) => {
    const urls = resolveShareUrls(req, port);
    const code = normalizeRoomCode(String(req.params.code));
    const {
      timerDurationMinutes,
      timerMode,
      startMatchNow,
      holdBeforeStart,
      knownPlayersBackup
    } = req.body ?? {};
    if (Array.isArray(knownPlayersBackup)) {
      store.mergeAdminKnownPlayers(knownPlayersBackup, code);
    }
    store.configureRoomTimer(code, {
      timerDurationMinutes: timerDurationMinutes === void 0 ? void 0 : sanitizeTimerDurationMinutes(timerDurationMinutes),
      timerMode: isValidTimerMode(timerMode) ? timerMode : void 0,
      startMatchNow: startMatchNow === void 0 ? void 0 : Boolean(startMatchNow),
      holdBeforeStart: holdBeforeStart === void 0 ? void 0 : Boolean(holdBeforeStart)
    });
    hooks.onBroadcastRoom?.(code);
    res.json({
      ok: true,
      rooms: store.listRooms(),
      monitor: store.getAdminMonitorSnapshot(code, urls),
      snapshot: store.getRoomSnapshot(code, urls)
    });
  });
  app.post("/api/admin/rooms/:code/timer-pause", requireAdmin, (req, res) => {
    const urls = resolveShareUrls(req, port);
    const code = normalizeRoomCode(String(req.params.code));
    if (Array.isArray(req.body?.knownPlayersBackup)) {
      store.mergeAdminKnownPlayers(req.body.knownPlayersBackup, code);
    }
    const paused = Boolean(req.body?.paused);
    store.setRoomTimerPaused(code, paused);
    hooks.onBroadcastRoom?.(code);
    res.json({
      ok: true,
      rooms: store.listRooms(),
      monitor: store.getAdminMonitorSnapshot(code, urls),
      snapshot: store.getRoomSnapshot(code, urls)
    });
  });
  app.post("/api/admin/rooms/:code/timer-bonus", requireAdmin, (req, res) => {
    const urls = resolveShareUrls(req, port);
    const code = normalizeRoomCode(String(req.params.code));
    if (Array.isArray(req.body?.knownPlayersBackup)) {
      store.mergeAdminKnownPlayers(req.body.knownPlayersBackup, code);
    }
    const addSeconds = Number(req.body?.addSeconds || 0);
    const playerId = typeof req.body?.playerId === "string" && req.body.playerId.trim() ? req.body.playerId.trim() : void 0;
    store.addBonusTime(code, { addSeconds, playerId });
    hooks.onBroadcastRoom?.(code);
    res.json({
      ok: true,
      rooms: store.listRooms(),
      monitor: store.getAdminMonitorSnapshot(code, urls),
      snapshot: store.getRoomSnapshot(code, urls)
    });
  });
  app.post("/api/admin/rehearsal-room", requireAdmin, (req, res) => {
    const urls = resolveShareUrls(req, port);
    const room = store.ensureRehearsalRoom();
    hooks.onBroadcastRoomSummaries?.();
    res.json({
      ok: true,
      roomCode: room.roomCode,
      rooms: store.listRooms(),
      monitor: store.getAdminMonitorSnapshot(room.roomCode, urls),
      snapshot: store.getRoomSnapshot(room.roomCode, urls)
    });
  });
  app.post("/api/admin/rooms/:code/safe-reset", requireAdmin, (req, res) => {
    const urls = resolveShareUrls(req, port);
    const code = normalizeRoomCode(String(req.params.code));
    if (code === ALL_ROOMS_CODE) {
      res.status(400).json({
        error: "Select a specific room pill to reset its leaderboard safely."
      });
      return;
    }
    const { pin, confirmation, newRoomName, categoryOnly } = req.body ?? {};
    if (typeof pin !== "string" || !timingSafePinMatch(pin.trim(), adminPin)) {
      res.status(401).json({ error: "Invalid Teacher / Admin PIN" });
      return;
    }
    const expectedPhrase = `RESET ${code}`;
    if (typeof confirmation !== "string" || confirmation.trim().toUpperCase() !== expectedPhrase) {
      res.status(400).json({
        error: `Please type "${expectedPhrase}" exactly to confirm resetting the leaderboard.`
      });
      return;
    }
    const validCategoryOnly = typeof categoryOnly === "string" && isValidCategory(categoryOnly) ? categoryOnly : null;
    const { room, backup, releasedPlayerIds } = store.archiveAndResetRoom(code, {
      newRoomName: typeof newRoomName === "string" ? newRoomName : void 0,
      categoryOnly: validCategoryOnly
    });
    if (releasedPlayerIds === null) {
      hooks.onBroadcastStationRelease?.(room.roomCode);
    } else {
      for (const pid of releasedPlayerIds) {
        hooks.onBroadcastStationRelease?.(room.roomCode, {
          targetPlayerId: pid
        });
      }
    }
    hooks.onBroadcastRoom?.(room.roomCode);
    res.json({
      ok: true,
      backup,
      rooms: store.listRooms(),
      backups: store.listBackups(),
      monitor: store.getAdminMonitorSnapshot(room.roomCode, urls),
      snapshot: store.getRoomSnapshot(room.roomCode, urls)
    });
  });
  app.post("/api/admin/rooms/:code/backup", requireAdmin, (req, res) => {
    const code = normalizeRoomCode(String(req.params.code));
    const backup = store.createRoomBackup(code, "manual");
    res.json({
      ok: true,
      backup,
      backups: store.listBackups()
    });
  });
  app.get("/api/admin/backups", requireAdmin, (req, res) => {
    const filter = typeof req.query.room === "string" && req.query.room.trim() ? req.query.room : void 0;
    res.json({
      backups: store.listBackups(filter)
    });
  });
  app.get("/api/admin/backups/:backupId/export.csv", requireAdmin, (req, res) => {
    try {
      const { fileName, csv } = store.getBackupCsv(String(req.params.backupId));
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${fileName}"`
      );
      res.send(csv);
    } catch (err) {
      res.status(404).json({
        error: err instanceof Error ? err.message : "Backup not found"
      });
    }
  });
  app.post("/api/admin/backups/:backupId/restore", requireAdmin, (req, res) => {
    try {
      const urls = resolveShareUrls(req, port);
      const restored = store.restoreRoomBackup(String(req.params.backupId));
      hooks.onBroadcastRoom?.(restored.roomCode);
      res.json({
        ok: true,
        roomCode: restored.roomCode,
        rooms: store.listRooms(),
        backups: store.listBackups(),
        monitor: store.getAdminMonitorSnapshot(restored.roomCode, urls),
        snapshot: store.getRoomSnapshot(restored.roomCode, urls)
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Unable to restore backup"
      });
    }
  });
  app.delete("/api/admin/rooms/:code", requireAdmin, (req, res) => {
    try {
      const code = normalizeRoomCode(String(req.params.code));
      hooks.onBroadcastStationRelease?.(code);
      const { backup, activeDefaultRoomCode } = store.deleteRoom(code);
      hooks.onBroadcastRoomSummaries?.();
      res.json({
        ok: true,
        backup,
        activeDefaultRoomCode,
        rooms: store.listRooms(),
        backups: store.listBackups()
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Unable to delete room"
      });
    }
  });
  app.get("/api/admin/guides/:category", requireAdmin, (req, res) => {
    const category = String(req.params.category);
    if (!isValidCategory(category)) {
      res.status(400).json({ error: "Invalid grade category" });
      return;
    }
    res.json({ guides: getAdminGuidesForCategory(category) });
  });
  app.get("/api/admin/guides/:category/:level", requireAdmin, (req, res) => {
    const category = String(req.params.category);
    const level = String(req.params.level);
    if (!isValidCategory(category)) {
      res.status(400).json({ error: "Invalid grade category" });
      return;
    }
    const lvlNum = Number(level);
    if (!Number.isInteger(lvlNum) || lvlNum < 1 || lvlNum > 20) {
      res.status(400).json({ error: "Level must be between 1 and 20" });
      return;
    }
    res.json(getAdminLevelGuide(category, lvlNum));
  });
  return { app, store, port, adminPin };
}

// server/vercelEntry.ts
var globalRef = globalThis;
if (!globalRef.__STEAM_ARENA_VERCEL_APP__) {
  const tmpPersistPath = path2.join(
    os2.tmpdir(),
    "steam-robotics-online-data",
    "rooms.json"
  );
  globalRef.__STEAM_ARENA_VERCEL_APP__ = createArenaApp({
    persistPath: tmpPersistPath
  });
}
var vercelEntry_default = globalRef.__STEAM_ARENA_VERCEL_APP__.app;
export {
  vercelEntry_default as default
};
