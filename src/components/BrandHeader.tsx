import React from 'react';
import {
  Eye,
  FileBarChart2,
  Gamepad2,
  Lock,
  LogOut,
  MonitorCheck,
  Radio,
  ShieldCheck,
  Trophy,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { CATEGORY_MAP } from '../shared/levels';
import { PlayerRecord } from '../shared/types';

export type AppTab = 'play' | 'leaderboard' | 'report' | 'admin';

interface BrandHeaderProps {
  player: PlayerRecord | null;
  roomCode: string;
  heatNumber: number;
  stationLockEnabled: boolean;
  playerCount: number;
  connected: boolean;
  activeTab: AppTab;
  isAdmin: boolean;
  needingHelpCount: number;
  muted: boolean;
  onSelectTab: (tab: AppTab) => void;
  onOpenHostModal: () => void;
  onToggleMute: () => void;
  onRequestStationSwitch: () => void;
}

export const BrandHeader: React.FC<BrandHeaderProps> = ({
  player,
  roomCode,
  heatNumber,
  stationLockEnabled,
  playerCount,
  connected,
  activeTab,
  isAdmin,
  needingHelpCount,
  muted,
  onSelectTab,
  onOpenHostModal,
  onToggleMute,
  onRequestStationSwitch,
}) => {
  const catMeta = player ? CATEGORY_MAP[player.category] : null;
  const inSpectatorView =
    !player &&
    !isAdmin &&
    (activeTab === 'leaderboard' || activeTab === 'report');

  return (
    <header className="brand-header no-print">
      <div className="brand-left">
        <img
          src="/steam-robotics-logo.jpg"
          alt="STEAM Robotics & Coding Education Logo"
          className="brand-logo-seal"
        />
        <div className="brand-titles">
          <div className="brand-main-title">
            STEAM ROBOTICS{' '}
            <span className="brand-accent-text">&amp; CODING ARENA</span>
          </div>
          <div className="brand-sub-title">
            Online Cloud 20-Level Blockly Maze · STEAM Competition
          </div>
        </div>
      </div>

      <nav className="header-nav" aria-label="Primary navigation">
        <button
          type="button"
          className={`nav-pill ${activeTab === 'play' ? 'active' : ''}`}
          onClick={() => onSelectTab('play')}
        >
          <Gamepad2 size={16} />
          <span>{player ? 'Play Maze' : 'Coder Join'}</span>
        </button>

        {/* Live Leaderboard & Standing Reports are open to ALL Spectators, Parents, Students & Admins */}
        <button
          type="button"
          className={`nav-pill ${activeTab === 'leaderboard' ? 'active' : ''}`}
          onClick={() => onSelectTab('leaderboard')}
        >
          <Trophy size={16} />
          <span>Live Leaderboard</span>
          <span className="nav-count-badge">{playerCount}</span>
        </button>

        <button
          type="button"
          className={`nav-pill ${activeTab === 'report' ? 'active' : ''}`}
          onClick={() => onSelectTab('report')}
        >
          <FileBarChart2 size={16} />
          <span>Standing Report</span>
        </button>

        <button
          type="button"
          className={`nav-pill nav-admin ${activeTab === 'admin' ? 'active' : ''} ${
            isAdmin ? 'unlocked' : ''
          }`}
          onClick={() => onSelectTab('admin')}
          title="Teacher / Admin Live Gameplay Monitor & Complete Solutions"
        >
          {isAdmin ? <ShieldCheck size={16} /> : <MonitorCheck size={16} />}
          <span>Admin Monitor</span>
          {isAdmin && needingHelpCount > 0 && (
            <span className="nav-alert-badge">{needingHelpCount}</span>
          )}
        </button>
      </nav>

      <div className="header-right">
        {inSpectatorView && (
          <span className="spectator-header-pill">
            <Eye size={13} /> Spectator (View-Only)
          </span>
        )}

        <button
          type="button"
          className="room-status-btn"
          onClick={onOpenHostModal}
          title="LAN Links, Spectator QR Code & Room Info"
        >
          {connected ? (
            <Wifi size={15} className="status-online" />
          ) : (
            <WifiOff size={15} className="status-offline" />
          )}
          <span className="room-code-chip">
            {roomCode} · Heat #{heatNumber}
          </span>
          <Radio size={14} />
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={onToggleMute}
          title={
            muted
              ? 'Unmute robotics sound effects'
              : 'Mute robotics sound effects'
          }
          aria-label="Toggle sound"
        >
          {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
        </button>

        {player && catMeta && (
          <div className="player-chip">
            <span className="player-avatar">{player.avatar}</span>
            <div className="player-chip-info">
              <span className="player-chip-name">{player.name}</span>
              <span
                className="player-chip-cat"
                style={{ color: catMeta.accentColor }}
              >
                {catMeta.gradeLabel} · {catMeta.name}
              </span>
            </div>

            {stationLockEnabled ? (
              <button
                type="button"
                className="match-locked-badge"
                onClick={onRequestStationSwitch}
                title="Match Locked — Teacher PIN required to switch player or grade category"
              >
                <Lock size={12} />
                <span>Match Locked</span>
              </button>
            ) : (
              <button
                type="button"
                className="leave-btn"
                onClick={onRequestStationSwitch}
                title="Stations Unlocked by Teacher — Click to Switch Player"
                aria-label="Switch Player"
              >
                <LogOut size={15} />
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
