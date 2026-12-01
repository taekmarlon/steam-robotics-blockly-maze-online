import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, QrCode, Smartphone } from 'lucide-react';

interface SpectatorQrCardProps {
  roomCode: string;
  lanUrls: string[];
  compact?: boolean;
}

/**
 * Picks the best non-localhost classroom Wi-Fi / LAN URL so parents scanning
 * with their phones on the venue Wi-Fi connect immediately.
 */
export function pickBestSpectatorUrl(roomCode: string, lanUrls: string[]): string {
  // On public HTTPS deployments (Vercel / custom domain), prefer the browser's live HTTPS origin!
  if (
    typeof window !== 'undefined' &&
    window.location.protocol === 'https:' &&
    window.location.origin
  ) {
    return `${window.location.origin.replace(/\/$/, '')}/?spectate=${encodeURIComponent(roomCode)}`;
  }

  const httpsUrl = lanUrls.find((u) => u.startsWith('https://'));
  const nonLocal = lanUrls.filter((u) => !u.includes('localhost'));
  const preferred =
    httpsUrl ||
    nonLocal.find((u) => u.includes('://192.168.')) ||
    nonLocal.find((u) => u.includes('://10.')) ||
    nonLocal[0] ||
    (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000');

  return `${preferred.replace(/\/$/, '')}/?spectate=${encodeURIComponent(roomCode)}`;
}

export const SpectatorQrCard: React.FC<SpectatorQrCardProps> = ({
  roomCode,
  lanUrls,
  compact = false,
}) => {
  const targetUrl = useMemo(
    () => pickBestSpectatorUrl(roomCode, lanUrls),
    [roomCode, lanUrls]
  );
  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    QRCode.toString(targetUrl, {
      type: 'svg',
      margin: 1,
      width: compact ? 116 : 168,
      color: {
        dark: '#1C1557',
        light: '#FFFFFF',
      },
    })
      .then((svg) => {
        if (!cancelled) setSvgMarkup(svg);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [targetUrl, compact]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className={`spectator-qr-card ${compact ? 'compact' : ''}`}>
      <div
        className="qr-svg-frame"
        aria-label={`Scan QR code to watch live leaderboard at ${targetUrl}`}
        dangerouslySetInnerHTML={{ __html: svgMarkup }}
      />
      <div className="qr-copy-col">
        <div className="qr-eyebrow">
          <QrCode size={13} /> PARENTS &amp; SPECTATORS (READ-ONLY)
        </div>
        <h4>Scan to Watch Live Standings</h4>
        <p>
          Scan with any phone camera to follow live division scores online!
        </p>
        <div className="qr-url-row">
          <code>{targetUrl}</code>
          {!compact && (
            <button
              type="button"
              className="mini-action-btn"
              onClick={() => void handleCopy()}
            >
              {copied ? (
                <>
                  <Check size={12} /> Copied
                </>
              ) : (
                <>
                  <Copy size={12} /> Copy Link
                </>
              )}
            </button>
          )}
        </div>
        {compact && (
          <div className="qr-wifi-hint">
            <Smartphone size={12} /> View-Only Parent Link
          </div>
        )}
      </div>
    </div>
  );
};
