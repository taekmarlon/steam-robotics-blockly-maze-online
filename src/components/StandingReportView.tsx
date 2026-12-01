import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Code2,
  Download,
  Eye,
  FileBarChart2,
  Lock,
  Printer,
  Sparkles,
  Star,
  Target,
} from 'lucide-react';
import {
  fetchPlayerReport,
  getCsvExportUrl,
} from '../network/multiplayerClient';
import { CATEGORY_MAP, CONCEPT_LABELS, getLevel } from '../shared/levels';
import { PlayerStandingReport, RoomSnapshot } from '../shared/types';

interface StandingReportViewProps {
  roomCode: string;
  snapshot: RoomSnapshot | null;
  selectedPlayerId: string | null;
  adminToken: string | null;
  onSelectPlayerId: (playerId: string) => void;
  onBackToLeaderboard: () => void;
  onJumpToLevel?: (levelNumber: number) => void;
  currentPlayerId: string | null;
}

function formatMs(ms: number | null): string {
  if (ms === null || ms <= 0) return '—';
  const s = Math.round(ms / 1000);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m > 0 ? `${m}m ${rem}s` : `${rem}s`;
}

export const StandingReportView: React.FC<StandingReportViewProps> = ({
  roomCode,
  snapshot,
  selectedPlayerId,
  adminToken,
  onSelectPlayerId,
  onBackToLeaderboard,
  onJumpToLevel,
  currentPlayerId,
}) => {
  const [report, setReport] = useState<PlayerStandingReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedLevel, setExpandedLevel] = useState<number | null>(null);

  const isAdmin = Boolean(adminToken);
  const isSpectator = !currentPlayerId && !isAdmin;
  const effectivePlayerId =
    selectedPlayerId || snapshot?.leaderboard[0]?.playerId || null;

  useEffect(() => {
    if (!effectivePlayerId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchPlayerReport(roomCode, effectivePlayerId, adminToken)
      .then((data) => {
        if (!cancelled) {
          setReport(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load report');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [roomCode, effectivePlayerId, adminToken, snapshot?.leaderboard]);

  if (!effectivePlayerId) {
    return (
      <div className="empty-state">
        <FileBarChart2 size={42} />
        <p>No registered coders in Room {roomCode} yet.</p>
        <button
          type="button"
          className="btn-secondary"
          onClick={onBackToLeaderboard}
        >
          <ArrowLeft size={15} /> Back to Live Leaderboard
        </button>
      </div>
    );
  }

  const catMeta = report ? CATEGORY_MAP[report.entry.category] : null;
  const isViewingSelf =
    Boolean(currentPlayerId) && effectivePlayerId === currentPlayerId;

  return (
    <main className="report-page">
      {/* Screen-only toolbar */}
      <div className="report-toolbar no-print">
        <div className="report-switcher">
          <button
            type="button"
            className="btn-secondary"
            onClick={onBackToLeaderboard}
          >
            <ArrowLeft size={15} /> Leaderboard
          </button>

          <label htmlFor="report-player-select">Coder Standing:</label>
          <select
            id="report-player-select"
            value={effectivePlayerId}
            onChange={(e) => {
              setExpandedLevel(null);
              onSelectPlayerId(e.target.value);
            }}
          >
            {(snapshot?.leaderboard ?? []).map((entry) => (
              <option key={entry.playerId} value={entry.playerId}>
                #{entry.rank} {entry.avatar} {entry.name} (
                {CATEGORY_MAP[entry.category].gradeLabel}) — {entry.totalPoints}{' '}
                pts
              </option>
            ))}
          </select>

          {isSpectator && (
            <span className="spectator-readonly-chip">
              <Eye size={13} /> Spectator Read-Only View
            </span>
          )}
        </div>

        <div className="report-toolbar-actions">
          {isAdmin && adminToken && (
            <a
              href={getCsvExportUrl(roomCode, adminToken)}
              className="btn-secondary"
              download
            >
              <Download size={15} />
              <span>Export Room CSV</span>
            </a>
          )}
          <button
            type="button"
            className="btn-primary"
            onClick={() => window.print()}
          >
            <Printer size={15} />
            <span>Print / Save PDF Report</span>
          </button>
        </div>
      </div>

      {loading && !report && (
        <div className="empty-state">Loading detailed standing report...</div>
      )}
      {error && <div className="error-banner">{error}</div>}

      {report && catMeta && (
        <article className="report-sheet">
          {/* Official Branded Letterhead */}
          <header className="report-letterhead">
            <div className="letterhead-brand">
              <img
                src="/steam-robotics-logo.jpg"
                alt="STEAM Robotics Logo"
                className="report-logo"
              />
              <div>
                <div className="letterhead-org">
                  STEAM ROBOTICS &amp; CODING EDUCATION
                </div>
                <h1>Official Coder Standing &amp; Performance Report</h1>
                <div className="letterhead-sub">
                  Room: <strong>{report.roomCode}</strong> ({report.roomName}) ·
                  Generated: {new Date(report.generatedAt).toLocaleString()}
                </div>
              </div>
            </div>

            <div className="report-player-badge">
              <div className="report-avatar">{report.entry.avatar}</div>
              <div>
                <div className="report-player-name">{report.entry.name}</div>
                <span
                  className="cat-pill-small"
                  style={{ background: catMeta.accentColor }}
                >
                  {catMeta.gradeLabel} · {catMeta.name}
                </span>
                <div className="report-rank-title">
                  <Award size={14} /> {report.rankTitle}
                </div>
              </div>
            </div>
          </header>

          {/* Headline KPI Strip */}
          <section className="kpi-grid">
            <div className="kpi-card primary">
              <span className="kpi-label">Division Standing</span>
              <strong className="kpi-value">
                #{report.entry.categoryRank}{' '}
                <small>of {report.totalInCategory}</small>
              </strong>
              <span className="kpi-sub">
                Top {report.percentileInCategory}% in {catMeta.gradeLabel}{' '}
                (Overall #{report.entry.rank})
              </span>
            </div>

            <div className="kpi-card">
              <span className="kpi-label">Total Score</span>
              <strong className="kpi-value">{report.entry.totalPoints}</strong>
              <span className="kpi-sub">Competition Points</span>
            </div>

            <div className="kpi-card">
              <span className="kpi-label">Missions Cleared</span>
              <strong className="kpi-value">
                {report.entry.levelsCompleted} <small>/ 20</small>
              </strong>
              <span className="kpi-sub">
                ★ {report.entry.optimalCount} Optimal Solves
              </span>
            </div>

            <div className="kpi-card">
              <span className="kpi-label">Code Efficiency</span>
              <strong className="kpi-value">
                {report.entry.efficiencyPercent}%
              </strong>
              <span className="kpi-sub">Ideal Par Block Ratio</span>
            </div>

            <div className="kpi-card">
              <span className="kpi-label">First-Try Accuracy</span>
              <strong className="kpi-value">
                {report.entry.accuracyPercent}%
              </strong>
              <span className="kpi-sub">
                {report.entry.firstTrySolves} first-try solves ·{' '}
                {report.entry.totalAttempts} total runs
              </span>
            </div>

            <div className="kpi-card">
              <span className="kpi-label">Total Solve Time</span>
              <strong className="kpi-value">
                {formatMs(report.entry.totalTimeMs)}
              </strong>
              <span className="kpi-sub">Cumulative Mission Duration</span>
            </div>
          </section>

          {/* Concept Mastery + Coaching Insights */}
          <div className="report-two-col">
            <section className="report-box">
              <h2>
                <Target size={18} /> CS Concept Mastery Breakdown
              </h2>
              <div className="concept-bars">
                {report.conceptMastery.map((c) => (
                  <div key={c.concept} className="concept-row">
                    <div className="concept-row-head">
                      <span>{c.label}</span>
                      <strong>
                        {c.masteryPercent}% ({c.passedLevels}/{c.totalLevels}{' '}
                        cleared · ★ {c.optimalLevels})
                      </strong>
                    </div>
                    <div className="concept-track">
                      <div
                        className="concept-fill"
                        style={{
                          width: `${c.masteryPercent}%`,
                          background:
                            c.masteryPercent >= 85
                              ? '#5BB875'
                              : c.masteryPercent >= 50
                                ? '#29B5E8'
                                : '#F7B928',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="report-box">
              <h2>
                <Sparkles size={18} /> Strengths &amp; Progress Highlights
              </h2>
              <div className="coaching-group">
                <h3>Key Strengths</h3>
                <ul className="coaching-list strengths">
                  {report.strengths.map((s, idx) => (
                    <li key={idx}>
                      <CheckCircle2 size={15} /> <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="coaching-group">
                <h3>Next Engineering Goals</h3>
                <ul className="coaching-list recs">
                  {report.recommendations.map((r, idx) => (
                    <li key={idx}>
                      <Star size={15} /> <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          </div>

          {/* Complete 20-Level Matrix */}
          <section className="report-box">
            <div className="card-header-row">
              <h2>Complete 20-Level Mission Breakdown</h2>
              {!isAdmin && (
                <span className="anticheat-note no-print">
                  <Lock size={12} /> Fair-Play Protection: Raw code hidden from
                  spectators (Teacher-only)
                </span>
              )}
            </div>

            <div className="table-scroll">
              <table className="matrix-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Mission Title</th>
                    <th>Concept</th>
                    <th>Status</th>
                    <th>Blocks / Par</th>
                    <th>Runs</th>
                    <th>Hints</th>
                    <th>Best Time</th>
                    <th>Points</th>
                    {(isAdmin || (isViewingSelf && onJumpToLevel)) && (
                      <th className="no-print">Action</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {report.levelMatrix.map((row) => {
                    const def = getLevel(report.entry.category, row.levelNumber);
                    const isExpanded = expandedLevel === row.levelNumber;
                    return (
                      <React.Fragment key={row.levelNumber}>
                        <tr>
                          <td>
                            <strong>L{row.levelNumber}</strong>
                          </td>
                          <td>{def.title}</td>
                          <td>
                            <span className="concept-chip-mini">
                              {CONCEPT_LABELS[row.concept]}
                            </span>
                          </td>
                          <td>
                            <span className={`status-pill st-${row.status}`}>
                              {row.status === 'optimal'
                                ? '★ Optimal'
                                : row.status === 'passed'
                                  ? '✓ Passed'
                                  : row.status === 'attempted'
                                    ? 'In Progress'
                                    : 'Not Started'}
                            </span>
                          </td>
                          <td>
                            {row.bestBlocks !== null
                              ? `${row.bestBlocks} / ${row.idealBlocks}`
                              : `— / ${row.idealBlocks}`}
                          </td>
                          <td>{row.attempts}</td>
                          <td>{row.hintsUsed}</td>
                          <td>{formatMs(row.bestTimeMs)}</td>
                          <td>
                            <strong>{row.pointsEarned}</strong>
                          </td>
                          {(isAdmin || (isViewingSelf && onJumpToLevel)) && (
                            <td className="no-print">
                              <div className="matrix-actions">
                                {isAdmin && row.lastCode && (
                                  <button
                                    type="button"
                                    className="mini-action-btn"
                                    onClick={() =>
                                      setExpandedLevel(
                                        isExpanded ? null : row.levelNumber
                                      )
                                    }
                                  >
                                    <Code2 size={13} />{' '}
                                    {isExpanded ? 'Hide' : 'Code'}
                                  </button>
                                )}
                                {isViewingSelf && onJumpToLevel && (
                                  <button
                                    type="button"
                                    className="mini-action-btn primary"
                                    onClick={() =>
                                      onJumpToLevel(row.levelNumber)
                                    }
                                  >
                                    Play
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                        {isAdmin && isExpanded && row.lastCode && (
                          <tr className="code-expand-row">
                            <td colSpan={10}>
                              <pre className="matrix-code-pre">
                                <code>{row.lastCode}</code>
                              </pre>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </article>
      )}
    </main>
  );
};
