import React from 'react';
import { Direction, RobotSkin, TileType } from '../shared/types';

export interface LookPulse {
  direction: Direction;
  foundPath: boolean;
  key: number;
}

interface RobotArenaSVGProps {
  map: number[][];
  skin: RobotSkin;
  robotRow: number;
  robotCol: number;
  robotDir: Direction;
  showCompass: boolean;
  crashed?: boolean;
  won?: boolean;
  lookPulse?: LookPulse | null;
  transitionMs: number;
}

const TILE_SIZE = 54;
const BOARD_SIZE = TILE_SIZE * 8; // 432x432

interface SkinPalette {
  bgOuter: string;
  wallFill: string;
  wallStroke: string;
  pathFill: string;
  pathStroke: string;
  traceColor: string;
  goalColor: string;
  goalGlow: string;
  hazardColor: string;
  robotBody: string;
  robotAccent: string;
  robotEye: string;
  zoneLabel: string;
}

const SKIN_PALETTES: Record<RobotSkin, SkinPalette> = {
  spark_rover: {
    bgOuter: '#DFF3FD',
    wallFill: '#B6E0F7',
    wallStroke: '#8CC9EC',
    pathFill: '#FFF9E6',
    pathStroke: '#F7B928',
    traceColor: '#F59E0B',
    goalColor: '#F7B928',
    goalGlow: '#FDE68A',
    hazardColor: '#E9356D',
    robotBody: '#29B5E8',
    robotAccent: '#F7B928',
    robotEye: '#1C1557',
    zoneLabel: 'SPARK BOT LAB (GRADE 1–2)',
  },
  volt_rover: {
    bgOuter: '#1E2558',
    wallFill: '#2A3370',
    wallStroke: '#3A4692',
    pathFill: '#EBF8FF',
    pathStroke: '#29B5E8',
    traceColor: '#38BDF8',
    goalColor: '#F7B928',
    goalGlow: '#FEF08A',
    hazardColor: '#E9356D',
    robotBody: '#29B5E8',
    robotAccent: '#E9356D',
    robotEye: '#FFFFFF',
    zoneLabel: 'GEAR WORKSHOP (GRADE 3–4)',
  },
  circuit_bot: {
    bgOuter: '#103538',
    wallFill: '#17484C',
    wallStroke: '#24666B',
    pathFill: '#ECFDF5',
    pathStroke: '#5BB875',
    traceColor: '#10B981',
    goalColor: '#F7B928',
    goalGlow: '#BBF7D0',
    hazardColor: '#E9356D',
    robotBody: '#5BB875',
    robotAccent: '#F7B928',
    robotEye: '#1C1557',
    zoneLabel: 'SENSOR FACTORY (GRADE 3–4)',
  },
  cryo_bot: {
    bgOuter: '#132B4F',
    wallFill: '#1B3B6B',
    wallStroke: '#2E5B9A',
    pathFill: '#E0F7FF',
    pathStroke: '#29B5E8',
    traceColor: '#0EA5E9',
    goalColor: '#E9356D',
    goalGlow: '#FBCFE8',
    hazardColor: '#F97316',
    robotBody: '#38BDF8',
    robotAccent: '#1C1557',
    robotEye: '#F7B928',
    zoneLabel: 'CRYO-CIRCUIT VAULT (GRADE 3–4)',
  },
  mecha_drone: {
    bgOuter: '#120E36',
    wallFill: '#1C1557',
    wallStroke: '#2F257F',
    pathFill: '#192A56',
    pathStroke: '#29B5E8',
    traceColor: '#29B5E8',
    goalColor: '#F7B928',
    goalGlow: '#FDE047',
    hazardColor: '#E9356D',
    robotBody: '#E9356D',
    robotAccent: '#29B5E8',
    robotEye: '#F7B928',
    zoneLabel: 'CYBER AUTONOMOUS ARENA (GRADE 5–6)',
  },
};

const DIR_TO_DEG: Record<Direction, number> = {
  0: 0,   // NORTH
  1: 90,  // EAST
  2: 180, // SOUTH
  3: 270, // WEST
};

export const RobotArenaSVG: React.FC<RobotArenaSVGProps> = ({
  map,
  skin,
  robotRow,
  robotCol,
  robotDir,
  showCompass,
  crashed = false,
  won = false,
  lookPulse = null,
  transitionMs,
}) => {
  const palette = SKIN_PALETTES[skin];
  const robotCx = robotCol * TILE_SIZE + TILE_SIZE / 2;
  const robotCy = robotRow * TILE_SIZE + TILE_SIZE / 2;
  const angle = DIR_TO_DEG[robotDir];

  return (
    <div className="arena-svg-wrapper">
      <div className="arena-zone-strip">
        <span className="arena-zone-dot" style={{ background: palette.goalColor }} />
        <span>{palette.zoneLabel}</span>
      </div>

      <svg
        viewBox={`0 0 ${BOARD_SIZE} ${BOARD_SIZE}`}
        className="arena-svg"
        role="img"
        aria-label={`Robotics Maze Grid. Robot at row ${robotRow + 1}, column ${robotCol + 1}`}
      >
        <defs>
          <filter id="glowSoft" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <radialGradient id="goalGrad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={palette.goalGlow} />
            <stop offset="100%" stopColor={palette.goalColor} />
          </radialGradient>
        </defs>

        {/* Outer board background */}
        <rect
          x={0}
          y={0}
          width={BOARD_SIZE}
          height={BOARD_SIZE}
          rx={14}
          fill={palette.bgOuter}
        />

        {/* Render 8x8 Grid Tiles */}
        {map.map((rowArr, r) =>
          rowArr.map((tile, c) => {
            const x = c * TILE_SIZE;
            const y = r * TILE_SIZE;
            const isWalkable =
              tile === TileType.OPEN ||
              tile === TileType.START ||
              tile === TileType.GOAL;

            return (
              <g key={`${r}-${c}`}>
                {/* Base Cell */}
                <rect
                  x={x + 2}
                  y={y + 2}
                  width={TILE_SIZE - 4}
                  height={TILE_SIZE - 4}
                  rx={8}
                  fill={isWalkable ? palette.pathFill : palette.wallFill}
                  stroke={isWalkable ? palette.pathStroke : palette.wallStroke}
                  strokeWidth={isWalkable ? 2 : 1}
                />

                {/* Circuit board subtle dot/trace on walkable tiles */}
                {isWalkable && (
                  <>
                    <circle
                      cx={x + TILE_SIZE / 2}
                      cy={y + TILE_SIZE / 2}
                      r={3.5}
                      fill={palette.traceColor}
                      opacity={0.35}
                    />
                    <circle
                      cx={x + 10}
                      cy={y + 10}
                      r={1.6}
                      fill={palette.traceColor}
                      opacity={0.25}
                    />
                    <circle
                      cx={x + TILE_SIZE - 10}
                      cy={y + TILE_SIZE - 10}
                      r={1.6}
                      fill={palette.traceColor}
                      opacity={0.25}
                    />
                  </>
                )}

                {/* Decorative gear motif on wall cells */}
                {tile === TileType.WALL && (r + c) % 3 === 0 && (
                  <circle
                    cx={x + TILE_SIZE / 2}
                    cy={y + TILE_SIZE / 2}
                    r={6}
                    fill="none"
                    stroke={palette.wallStroke}
                    strokeWidth={1.5}
                    strokeDasharray="3 3"
                    opacity={0.55}
                  />
                )}

                {/* Start Pad Marker */}
                {tile === TileType.START && (
                  <rect
                    x={x + 9}
                    y={y + 9}
                    width={TILE_SIZE - 18}
                    height={TILE_SIZE - 18}
                    rx={6}
                    fill="none"
                    stroke={palette.traceColor}
                    strokeWidth={2}
                    strokeDasharray="4 3"
                    opacity={0.7}
                  />
                )}

                {/* Hazard / High-Voltage Obstacle (tile === 4) */}
                {tile === TileType.OBSTACLE && (
                  <g transform={`translate(${x + TILE_SIZE / 2}, ${y + TILE_SIZE / 2})`}>
                    <polygon
                      points="0,-17 16,13 -16,13"
                      fill={palette.hazardColor}
                      stroke="#FFFFFF"
                      strokeWidth={2}
                      filter="url(#glowSoft)"
                    />
                    <path
                      d="M 1,-9 L -5,1 L 0,1 L -2,9 L 6,-2 L 1,-2 Z"
                      fill="#FFFBEB"
                    />
                  </g>
                )}

                {/* Energy Core / Goal (tile === 3) */}
                {tile === TileType.GOAL && (
                  <g
                    transform={`translate(${x + TILE_SIZE / 2}, ${y + TILE_SIZE / 2})`}
                    className="arena-goal-pulse"
                  >
                    <circle
                      r={18}
                      fill="url(#goalGrad)"
                      opacity={0.35}
                      filter="url(#glowSoft)"
                    />
                    {skin === 'spark_rover' ? (
                      /* Golden Star for Grade 1-2 */
                      <polygon
                        points="0,-16 4.5,-5 16,-5 7,2.5 10.5,14 0,7 -10.5,14 -7,2.5 -16,-5 -4.5,-5"
                        fill={palette.goalColor}
                        stroke="#1C1557"
                        strokeWidth={2}
                      />
                    ) : (
                      /* Hexagon Energy Core / Quantum Chip for Grade 3-6 */
                      <>
                        <polygon
                          points="0,-16 14,-8 14,8 0,16 -14,8 -14,-8"
                          fill={palette.goalColor}
                          stroke="#FFFFFF"
                          strokeWidth={2}
                        />
                        <circle r={6} fill="#1C1557" />
                        <circle r={3} fill="#FFFFFF" />
                      </>
                    )}
                  </g>
                )}
              </g>
            );
          })
        )}

        {/* Grade 1-2 Compass Helper Labels */}
        {showCompass && (
          <g className="arena-compass" fontSize="11" fontWeight="800">
            <rect x={BOARD_SIZE / 2 - 12} y={4} width={24} height={16} rx={5} fill="#1C1557" opacity={0.85} />
            <text x={BOARD_SIZE / 2} y={16} textAnchor="middle" fill="#F7B928">N</text>
            <rect x={BOARD_SIZE / 2 - 12} y={BOARD_SIZE - 20} width={24} height={16} rx={5} fill="#1C1557" opacity={0.85} />
            <text x={BOARD_SIZE / 2} y={BOARD_SIZE - 8} textAnchor="middle" fill="#FFFFFF">S</text>
            <rect x={BOARD_SIZE - 22} y={BOARD_SIZE / 2 - 8} width={18} height={16} rx={5} fill="#1C1557" opacity={0.85} />
            <text x={BOARD_SIZE - 13} y={BOARD_SIZE / 2 + 4} textAnchor="middle" fill="#29B5E8">E</text>
            <rect x={4} y={BOARD_SIZE / 2 - 8} width={18} height={16} rx={5} fill="#1C1557" opacity={0.85} />
            <text x={13} y={BOARD_SIZE / 2 + 4} textAnchor="middle" fill="#FFFFFF">W</text>
          </g>
        )}

        {/* Robot Sprite (smoothly animated translate + rotate) */}
        <g
          style={{
            transform: `translate(${robotCx}px, ${robotCy}px)`,
            transition: `transform ${Math.max(40, transitionMs)}ms cubic-bezier(0.22, 1, 0.36, 1)`,
          }}
        >
          {/* Sonar Look Wave when sensing */}
          {lookPulse && (
            <g
              key={lookPulse.key}
              transform={`rotate(${DIR_TO_DEG[lookPulse.direction]})`}
            >
              <path
                d="M -14,-18 Q 0,-32 14,-18"
                fill="none"
                stroke={lookPulse.foundPath ? '#5BB875' : '#E9356D'}
                strokeWidth={4}
                strokeLinecap="round"
                filter="url(#glowSoft)"
              />
            </g>
          )}

          {/* Victory Aura */}
          {won && (
            <circle
              r={25}
              fill="none"
              stroke="#F7B928"
              strokeWidth={4}
              strokeDasharray="6 4"
              filter="url(#glowSoft)"
            />
          )}

          {/* Robot Rotatable Body (facing UP at 0 deg) */}
          <g
            style={{
              transform: `rotate(${angle}deg)`,
              transition: `transform ${Math.max(40, Math.round(transitionMs * 0.85))}ms ease-out`,
            }}
          >
            {/* Front Directional Headlight Cone (helps kids immediately see facing!) */}
            <polygon
              points="0,-24 -10,-15 10,-15"
              fill="#F7B928"
              opacity={0.92}
            />

            {/* Side wheels / thrusters */}
            <rect x={-19} y={-10} width={5} height={20} rx={2.5} fill="#1C1557" />
            <rect x={14} y={-10} width={5} height={20} rx={2.5} fill="#1C1557" />

            {/* Robot Chassis */}
            <rect
              x={-15}
              y={-15}
              width={30}
              height={30}
              rx={skin === 'mecha_drone' ? 5 : 9}
              fill={palette.robotBody}
              stroke="#FFFFFF"
              strokeWidth={2.5}
              filter="url(#glowSoft)"
            />

            {/* Visor / Eyes */}
            <rect
              x={-10}
              y={-11}
              width={20}
              height={9}
              rx={4}
              fill="#1C1557"
            />
            <circle cx={-4.5} cy={-6.5} r={2.4} fill={crashed ? '#E9356D' : '#F7B928'} />
            <circle cx={4.5} cy={-6.5} r={2.4} fill={crashed ? '#E9356D' : '#F7B928'} />

            {/* Chest Gear Core */}
            <circle cx={0} cy={6} r={5} fill={palette.robotAccent} />
            <circle cx={0} cy={6} r={2} fill="#FFFFFF" />
          </g>

          {/* Crash Spark Burst */}
          {crashed && (
            <g>
              <circle r={20} fill="#E9356D" opacity={0.35} />
              <path
                d="M -14,-14 L 14,14 M 14,-14 L -14,14"
                stroke="#F7B928"
                strokeWidth={4}
                strokeLinecap="round"
              />
            </g>
          )}
        </g>
      </svg>
    </div>
  );
};
