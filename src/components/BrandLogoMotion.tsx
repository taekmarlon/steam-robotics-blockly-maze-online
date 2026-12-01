import React, { useEffect } from 'react';
import { Sparkles, Trophy, Zap } from 'lucide-react';

export type LogoMotionVariant = 'intro' | 'lesson' | 'finale' | 'heat';

export interface LogoMotionEvent {
  id: number;
  variant: LogoMotionVariant;
  eyebrow: string;
  title: string;
  subtitle?: string;
  accentColor?: string;
}

interface BrandLogoMotionProps {
  event: LogoMotionEvent | null;
  onComplete: (id: number) => void;
}

const VARIANT_DURATION_MS: Record<LogoMotionVariant, number> = {
  intro: 2050,
  lesson: 780,
  finale: 1850,
  heat: 2250,
};

/**
 * 100% Offline, 60fps GPU-Accelerated STEAM Robotics Brand Stinger & HUD Stamp.
 * - 'intro': Full-screen arena reveal on initial link visit (tap anywhere to skip).
 * - 'lesson': Ultra-fast 0.78s non-blocking HUD stamp on every lesson progression.
 * - 'finale': 1.85s Golden Championship Crest on clearing all 20/20 missions.
 * - 'heat': Synchronized room-wide broadcast stinger when a New Heat is released.
 */
export const BrandLogoMotion: React.FC<BrandLogoMotionProps> = ({
  event,
  onComplete,
}) => {
  useEffect(() => {
    if (!event) return;
    const duration = VARIANT_DURATION_MS[event.variant];
    const timer = window.setTimeout(() => {
      onComplete(event.id);
    }, duration);
    return () => window.clearTimeout(timer);
  }, [event, onComplete]);

  if (!event) return null;

  const isNonBlocking =
    event.variant === 'lesson' || event.variant === 'finale';

  return (
    <div
      key={event.id}
      className={`logo-motion-root variant-${event.variant} ${
        isNonBlocking ? 'non-blocking' : 'interactive-backdrop'
      } no-print`}
      role="status"
      aria-live="polite"
      onClick={
        !isNonBlocking ? () => onComplete(event.id) : undefined
      }
    >
      <div className="logo-motion-stage">
        {/* Orbital SVG Circuit Rings (GPU transform-only rotation) */}
        <div className="logo-orbital-wrap">
          <svg
            className="orbital-svg ring-outer"
            viewBox="0 0 220 220"
            aria-hidden="true"
          >
            <circle
              cx="110"
              cy="110"
              r="100"
              fill="none"
              stroke="url(#steamGradOuter)"
              strokeWidth="3.5"
              strokeDasharray="46 18 14 18"
              strokeLinecap="round"
            />
            <circle cx="110" cy="10" r="5.5" fill="#F7B928" />
            <circle cx="210" cy="110" r="4.5" fill="#29B5E8" />
            <circle cx="110" cy="210" r="5.5" fill="#E63E8A" />
            <defs>
              <linearGradient
                id="steamGradOuter"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#29B5E8" />
                <stop offset="50%" stopColor="#E63E8A" />
                <stop offset="100%" stopColor="#F7B928" />
              </linearGradient>
            </defs>
          </svg>

          <svg
            className="orbital-svg ring-inner"
            viewBox="0 0 220 220"
            aria-hidden="true"
          >
            <circle
              cx="110"
              cy="110"
              r="84"
              fill="none"
              stroke="#29B5E8"
              strokeOpacity="0.65"
              strokeWidth="2.5"
              strokeDasharray="24 14"
              strokeLinecap="round"
            />
          </svg>

          <div
            className="logo-seal-core"
            style={
              event.accentColor
                ? {
                    boxShadow: `0 0 0 3px ${event.accentColor}, 0 14px 36px rgba(13, 10, 41, 0.55)`,
                  }
                : undefined
            }
          >
            <img
              src="/steam-robotics-logo.jpg"
              alt="STEAM Robotics & Coding Education"
              className="logo-motion-img"
            />
          </div>
        </div>

        {/* Copy & Telemetry Badge */}
        <div className="logo-motion-copy">
          <div className="logo-motion-eyebrow">
            {event.variant === 'finale' ? (
              <Trophy size={14} />
            ) : event.variant === 'heat' ? (
              <Zap size={14} />
            ) : (
              <Sparkles size={14} />
            )}
            <span>{event.eyebrow}</span>
          </div>

          <h2 className="logo-motion-title">{event.title}</h2>

          {event.subtitle && (
            <p className="logo-motion-subtitle">{event.subtitle}</p>
          )}

          {(event.variant === 'intro' || event.variant === 'heat') && (
            <div className="logo-sweep-track">
              <div className="logo-sweep-bar" />
            </div>
          )}

          {event.variant === 'intro' && (
            <span className="logo-skip-hint">Tap anywhere to skip</span>
          )}
        </div>
      </div>
    </div>
  );
};
