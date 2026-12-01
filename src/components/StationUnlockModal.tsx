import React, { useState } from 'react';
import { KeyRound, Lock, ShieldCheck, Trash2, Users, X } from 'lucide-react';
import { CATEGORY_MAP } from '../shared/levels';
import { PlayerRecord } from '../shared/types';

interface StationUnlockModalProps {
  player: PlayerRecord;
  isAdminAlreadyUnlocked: boolean;
  onClose: () => void;
  onUnlockWithPin: (pin: string, removeRecord: boolean) => Promise<void>;
  onDirectAdminRelease: (removeRecord: boolean) => Promise<void>;
}

export const StationUnlockModal: React.FC<StationUnlockModalProps> = ({
  player,
  isAdminAlreadyUnlocked,
  onClose,
  onUnlockWithPin,
  onDirectAdminRelease,
}) => {
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const catMeta = CATEGORY_MAP[player.category];

  const handleAction = async (removeRecord: boolean) => {
    setBusy(true);
    setError(null);
    try {
      if (isAdminAlreadyUnlocked) {
        await onDirectAdminRelease(removeRecord);
      } else {
        if (!pin.trim()) {
          setError('Please enter the Teacher / Admin PIN.');
          setBusy(false);
          return;
        }
        await onUnlockWithPin(pin.trim(), removeRecord);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Invalid Teacher / Admin PIN'
      );
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card station-unlock-modal">
        <div className="modal-header-row">
          <div className="host-modal-title">
            <Lock size={20} />
            <h2>Match Locked — Teacher Override Required</h2>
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

        <div className="station-locked-banner">
          <span className="station-locked-avatar">{player.avatar}</span>
          <div>
            <div className="station-locked-name">{player.name}</div>
            <div className="station-locked-div">
              Locked in <strong>{catMeta.gradeLabel} ({catMeta.name})</strong> ·
              Room <strong>{player.roomCode}</strong>
            </div>
          </div>
        </div>

        <p className="host-intro">
          To prevent accidental exits during a match, students cannot switch
          players or change grade divisions on their own.{' '}
          <strong>
            Ask your Teacher to enter the Host PIN to release this tablet/laptop
            for the next player.
          </strong>
        </p>

        {!isAdminAlreadyUnlocked ? (
          <div className="admin-pin-form station-pin-box">
            <label htmlFor="station-pin-input">
              <KeyRound size={14} /> Teacher / Host PIN
            </label>
            <input
              id="station-pin-input"
              type="password"
              placeholder="Enter Teacher PIN"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              autoFocus
            />
          </div>
        ) : (
          <div className="admin-already-unlocked-note">
            <ShieldCheck size={16} /> Teacher Mode is active on this browser — no
            PIN re-entry needed.
          </div>
        )}

        {error && <div className="error-banner">{error}</div>}

        <div className="station-unlock-actions">
          <button
            type="button"
            className="btn-primary"
            disabled={busy || (!isAdminAlreadyUnlocked && !pin.trim())}
            onClick={() => void handleAction(false)}
          >
            <Users size={16} />
            <span>
              {busy
                ? 'Releasing...'
                : 'Switch to Next Player (Keep Score on Leaderboard)'}
            </span>
          </button>

          <button
            type="button"
            className="btn-danger"
            disabled={busy || (!isAdminAlreadyUnlocked && !pin.trim())}
            onClick={() => void handleAction(true)}
            title="Use if the student accidentally picked the wrong grade or typed the wrong name"
          >
            <Trash2 size={15} />
            <span>Wrong Grade / Mistake — Remove Entry &amp; Switch</span>
          </button>
        </div>
      </div>
    </div>
  );
};
