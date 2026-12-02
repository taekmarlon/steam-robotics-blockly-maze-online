import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Link2, QrCode } from 'lucide-react';
import { CATEGORY_LIST, CATEGORY_MAP } from '../shared/levels';
import { pickPreferredPublicOrigin } from '../shared/publicUrl';
import { ALL_ROOMS_CODE, GradeCategory } from '../shared/types';

interface HostJoinLinksCardProps {
  roomCode: string;
  roomName?: string;
  lockedCategory?: GradeCategory | null;
  waitForHostStart?: boolean;
  lanUrls: string[];
}

type LinkVariant =
  | 'universal'
  | GradeCategory
  | 'spectator'
  | 'spectator_all';

export function pickPreferredLanOrigin(lanUrls: string[]): string {
  return pickPreferredPublicOrigin(lanUrls);
}

export function buildStudentJoinUrl(
  roomCode: string,
  lanUrls: string[],
  division?: GradeCategory,
  roomName?: string,
  waitForHostStart?: boolean
): string {
  const origin = pickPreferredLanOrigin(lanUrls);
  const params = new URLSearchParams({ join: roomCode });
  if (division) params.set('div', division);
  if (roomName?.trim()) params.set('title', roomName.trim());
  if (waitForHostStart) params.set('gate', '1');
  return `${origin}/?${params.toString()}`;
}

export const HostJoinLinksCard: React.FC<HostJoinLinksCardProps> = ({
  roomCode,
  roomName,
  lockedCategory = null,
  waitForHostStart = false,
  lanUrls,
}) => {
  const [selectedQrVariant, setSelectedQrVariant] =
    useState<LinkVariant>('universal');
  const [qrSvg, setQrSvg] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const origin = useMemo(() => pickPreferredLanOrigin(lanUrls), [lanUrls]);

  const linkItems = useMemo(() => {
    const cleanTitle = roomName?.trim() || undefined;
    const buildJoin = (div?: GradeCategory) => {
      const p = new URLSearchParams({ join: roomCode });
      if (div) p.set('div', div);
      if (cleanTitle) p.set('title', cleanTitle);
      if (waitForHostStart) p.set('gate', '1');
      return `${origin}/?${p.toString()}`;
    };
    const buildSpectate = (code: string) => {
      const p = new URLSearchParams({ spectate: code });
      if (code !== ALL_ROOMS_CODE && cleanTitle) p.set('title', cleanTitle);
      return `${origin}/?${p.toString()}`;
    };

    if (lockedCategory) {
      const cat = CATEGORY_MAP[lockedCategory];
      return [
        {
          key: 'universal' as LinkVariant,
          label: `${cat.gradeLabel} Dedicated Student Join Link (${cat.name})`,
          badgeColor: cat.accentColor,
          url: buildJoin(lockedCategory),
          hint: `Room is locked to ${cat.gradeLabel} — students only type Name & Start!`,
        },
        {
          key: 'spectator' as LinkVariant,
          label: `${roomCode} Leaderboard Only (Parents & Spectators)`,
          badgeColor: '#29B5E8',
          url: buildSpectate(roomCode),
          hint: `Read-only live standings for ${roomCode} only`,
        },
        {
          key: 'spectator_all' as LinkVariant,
          label: 'All Simultaneous Links Combined Leaderboard (Parents & TV)',
          badgeColor: '#E63E8A',
          url: buildSpectate(ALL_ROOMS_CODE),
          hint: 'Watch ALL active tournament links together on one scoreboard!',
        },
      ];
    }

    const divLinks = CATEGORY_LIST.map((cat) => ({
      key: cat.id as LinkVariant,
      label: `${cat.gradeLabel} Direct Join (${cat.name})`,
      badgeColor: cat.accentColor,
      url: buildJoin(cat.id),
      hint: `Pre-locks ${cat.gradeLabel} — kids only type Name & Start!`,
    }));

    return [
      {
        key: 'universal' as LinkVariant,
        label: 'Universal Student Join Link (Google Meet Style)',
        badgeColor: '#1C1557',
        url: buildJoin(),
        hint: 'Students click link -> pick Grade & Name -> Start!',
      },
      ...divLinks,
      {
        key: 'spectator' as LinkVariant,
        label: `${roomCode} Spectator Leaderboard (View-Only)`,
        badgeColor: '#29B5E8',
        url: buildSpectate(roomCode),
        hint: `Read-only live standings for ${roomCode}`,
      },
      {
        key: 'spectator_all' as LinkVariant,
        label: 'All Simultaneous Links Combined Leaderboard (Parents & TV)',
        badgeColor: '#E63E8A',
        url: buildSpectate(ALL_ROOMS_CODE),
        hint: 'Watch ALL active tournament links together on one scoreboard!',
      },
    ];
  }, [origin, roomCode, roomName, lockedCategory, waitForHostStart]);

  const activeQrItem =
    linkItems.find((i) => i.key === selectedQrVariant) ?? linkItems[0];

  useEffect(() => {
    let cancelled = false;
    QRCode.toString(activeQrItem.url, {
      type: 'svg',
      margin: 1,
      width: 164,
      color: {
        dark: '#1C1557',
        light: '#FFFFFF',
      },
    })
      .then((svg) => {
        if (!cancelled) setQrSvg(svg);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeQrItem.url]);

  const handleCopy = async (key: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore clipboard fallback
    }
  };

  return (
    <div className="host-links-card">
      <div className="host-links-qr-col">
        <div
          className="qr-svg-frame"
          aria-label={`QR code for ${activeQrItem.label}`}
          dangerouslySetInnerHTML={{ __html: qrSvg }}
        />
        <span className="qr-caption-pill">
          <QrCode size={12} /> {activeQrItem.label.split('(')[0].trim()}
        </span>
      </div>

      <div className="host-links-list-col">
        <div className="host-links-head">
          <div className="qr-eyebrow">
            <Link2 size={13} /> GOOGLE MEET–STYLE INVITE LINKS · ROOM {roomCode}
          </div>
          <h4>
            Share Link or Scan QR for{' '}
            <span>{roomName || `Room ${roomCode}`}</span>
          </h4>
          <p>
            Students never type a room code—just open the link on their laptop
            or tablet and start!
          </p>
        </div>

        <div className="invite-link-rows">
          {linkItems.map((item) => {
            const activeQr = item.key === selectedQrVariant;
            return (
              <div
                key={item.key}
                className={`invite-link-row ${activeQr ? 'selected-qr' : ''}`}
              >
                <div className="invite-link-meta">
                  <div className="invite-link-title">
                    <span
                      className="tab-dot"
                      style={{ background: item.badgeColor }}
                    />
                    <strong>{item.label}</strong>
                    <small>{item.hint}</small>
                  </div>
                  <code>{item.url}</code>
                </div>
                <div className="invite-link-btns">
                  <button
                    type="button"
                    className="mini-action-btn"
                    onClick={() => setSelectedQrVariant(item.key)}
                    title="Show QR code for this link"
                  >
                    <QrCode size={12} /> {activeQr ? 'Showing QR' : 'Show QR'}
                  </button>
                  <button
                    type="button"
                    className="mini-action-btn primary"
                    onClick={() => void handleCopy(item.key, item.url)}
                  >
                    {copiedKey === item.key ? (
                      <>
                        <Check size={12} /> Copied!
                      </>
                    ) : (
                      <>
                        <Copy size={12} /> Copy Link
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
