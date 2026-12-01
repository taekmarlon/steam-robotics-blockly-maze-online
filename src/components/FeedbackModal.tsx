import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  FileBarChart2,
  RotateCcw,
  Star,
  XCircle,
} from 'lucide-react';
import { LevelDef, SimulationOutcome } from '../shared/types';

interface FeedbackModalProps {
  level: LevelDef;
  outcome: SimulationOutcome;
  pointsDelta: number;
  levelPoints: number;
  readableCode: string;
  onRetry: () => void;
  onNextLevel: () => void;
  onViewReport: () => void;
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({
  level,
  outcome,
  pointsDelta,
  levelPoints,
  readableCode,
  onRetry,
  onNextLevel,
  onViewReport,
}) => {
  const isFinalLevel = level.levelNumber === 20;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div
        className={`modal-card feedback-modal ${
          outcome.isOptimal
            ? 'tone-optimal'
            : outcome.isPass
              ? 'tone-pass'
              : 'tone-fail'
        }`}
      >
        <div className="feedback-icon-row">
          {outcome.isPass && (
            <div className="feedback-logo-crest">
              <img
                src="/steam-robotics-logo.jpg"
                alt="STEAM Robotics Seal"
                className="feedback-crest-img"
              />
            </div>
          )}
          {outcome.isOptimal ? (
            <div className="feedback-badge optimal">
              <Star size={34} fill="currentColor" />
            </div>
          ) : outcome.isPass ? (
            <div className="feedback-badge pass">
              <CheckCircle2 size={34} />
            </div>
          ) : (
            <div className="feedback-badge fail">
              <XCircle size={34} />
            </div>
          )}
        </div>

        <h2>{outcome.feedbackTitle}</h2>
        <p className="feedback-desc">{outcome.feedbackMessage}</p>

        {/* Stats Row */}
        <div className="feedback-stats">
          <div className="stat-box">
            <span>Blocks Used</span>
            <strong>
              {outcome.userBlockCount} / {outcome.idealUserBlocks}
            </strong>
          </div>
          <div className="stat-box">
            <span>Robot Steps</span>
            <strong>{outcome.stepsExecuted}</strong>
          </div>
          {outcome.isPass && (
            <div className="stat-box highlight">
              <span>Score Earned</span>
              <strong>
                {pointsDelta > 0 ? `+${pointsDelta} pts` : `${levelPoints} pts`}
              </strong>
            </div>
          )}
        </div>

        {/* Generated JS Code Preview */}
        {readableCode && (
          <div className="feedback-code-box">
            <div className="feedback-code-label">
              <Code2 size={14} /> Your Robot&apos;s JavaScript Code
            </div>
            <pre>
              <code>{readableCode}</code>
            </pre>
          </div>
        )}

        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onRetry}>
            <RotateCcw size={16} />
            <span>
              {outcome.isPass && !outcome.isOptimal
                ? 'Optimize for ★ Star'
                : 'Try Again'}
            </span>
          </button>

          {outcome.isPass && !isFinalLevel && (
            <button type="button" className="btn-primary" onClick={onNextLevel}>
              <span>Next Mission (Level {level.levelNumber + 1})</span>
              <ArrowRight size={16} />
            </button>
          )}

          {outcome.isPass && isFinalLevel && (
            <button type="button" className="btn-primary" onClick={onViewReport}>
              <FileBarChart2 size={16} />
              <span>View Championship Standing Report</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
