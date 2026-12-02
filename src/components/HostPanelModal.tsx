import React from 'react';
import {
  Download,
  Lock,
  Radio,
  Settings2,
  Users,
  X,
} from 'lucide-react';
import { getCsvExportUrl } from '../network/multiplayerClient';
import { RoomSnapshot, RoomSummaryItem } from '../shared/types';
import { HostJoinLinksCard } from './HostJoinLinksCard';
import { SpectatorQrCard } from './SpectatorQrCard';

interface HostPanelModalProps {
  roomCode: string;
  snapshot: RoomSnapshot | null;
  lanUrls: string[];
  adminToken: string | null;
  hasLockedPlayer: boolean;
  existingRooms: RoomSummaryItem[];
  onSelectRoomCode: (roomCode: string) => void;
  onOpenAdminTournamentSetup: () => void;
  onClose: () => void;
  onSeedDemoBots: () => Promise<void>;
}

export const HostPanelModal: React.FC<HostPanelModalProps> = ({
  roomCode,
  snapshot,
  lanUrls,
  adminToken,
  hasLockedPlayer,
  existingRooms,
  onSelectRoomCode,
  onOpenAdminTournamentSetup,
  onClose,
  onSeedDemoBots,
}) => {
  const isAdmin = Boolean(adminToken);
  const publicRooms = existingRooms.filter((r) => !r.isRehearsal);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card host-modal">
        <div className="modal-header-row">
          <div className="host-modal-title">
            <Radio size={20} />
            <h2>
              {isAdmin
                ? 'Host Invite Links, QR Codes & Room Share'
                : 'Spectator QR Share & Session Info'}
            </h2>
          </div>
          <button
            type="button"
            className="icon-close-btn"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Admin sees full Google Meet-style Student Join Links + Spectator QR */}
        {isAdmin ? (
          <HostJoinLinksCard
            roomCode={roomCode}
            roomName={snapshot?.roomName}
            lockedCategory={snapshot?.lockedCategory ?? null}
            waitForHostStart={Boolean(snapshot?.waitForHostStart)}
            lanUrls={snapshot?.lanUrls ?? lanUrls}
          />
        ) : (
          <SpectatorQrCard
            roomCode={roomCode}
            lanUrls={snapshot?.lanUrls ?? lanUrls}
          />
        )}

        {/* Spectator-only room switcher (hidden from locked students!) */}
        {!hasLockedPlayer && (isAdmin ? existingRooms : publicRooms).length > 1 && (
          <div className="host-section" style={{ marginTop: '14px' }}>
            <h3>Switch Watched Competition Room</h3>
            <div className="quick-room-chips">
              {(isAdmin ? existingRooms : publicRooms).map((r) => (
                <button
                  key={r.roomCode}
                  type="button"
                  className={`mini-room-chip ${
                    roomCode === r.roomCode ? 'active' : ''
                  }`}
                  onClick={() => onSelectRoomCode(r.roomCode)}
                >
                  {r.roomName} ({r.roomCode})
                </button>
              ))}
            </div>
          </div>
        )}

        {isAdmin && adminToken ? (
          <div className="host-section" style={{ marginTop: '14px' }}>
            <h3>Quick Host Controls ({roomCode})</h3>
            <div className="host-controls-row">
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  onClose();
                  onOpenAdminTournamentSetup();
                }}
              >
                <Settings2 size={15} /> Create Link / Start &amp; Release Heat /
                Safe Reset
              </button>

              <button
                type="button"
                className="btn-secondary"
                onClick={() => void onSeedDemoBots()}
              >
                <Users size={15} /> Add 6 Demo Competitors
              </button>

              <a
                href={getCsvExportUrl(roomCode, adminToken)}
                className="btn-secondary"
                download
              >
                <Download size={15} /> Download CSV Standings
              </a>
            </div>
          </div>
        ) : (
          <div className="host-section spectator-admin-lock-box">
            <div className="spectator-lock-copy">
              <Lock size={16} />
              <span>
                Creating session links, demo bots, backups, and safe tournament
                resets require Host / Teacher PIN.
              </span>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                onClose();
                onOpenAdminTournamentSetup();
              }}
            >
              Open Host / Teacher Admin
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
