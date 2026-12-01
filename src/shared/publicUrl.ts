/**
 * Detects Vercel deployment-specific / branch preview hostnames such as:
 *   - steam-robotics-blockly-maze-online-aftwkb7n0.vercel.app
 *   - steam-robotics-blockly-maze-online-aftwkb7n0-team-slug.vercel.app
 *   - steam-robotics-blockly-maze-online-git-main-team-slug.vercel.app
 *
 * Vercel enables "Deployment Protection (You Need Access)" by default on these
 * unique preview URLs, while the canonical production domain
 * (`<project>.vercel.app` / `VERCEL_PROJECT_PRODUCTION_URL`) is 100% public!
 */
export function isVercelProtectedPreviewHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  if (!host.endsWith('.vercel.app')) return false;
  if (/^[a-z0-9-]+?-git-[a-z0-9-]+\.vercel\.app$/i.test(host)) {
    return true;
  }
  if (
    /^[a-z0-9-]+?-(?=[a-z0-9]*\d)[a-z0-9]{8,10}(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(
      host
    )
  ) {
    return true;
  }
  return false;
}

/**
 * Rewrites any protected Vercel deployment-hash or git-branch `.vercel.app` URL
 * to its public production `<project>.vercel.app` origin and strips trailing `/`.
 */
export function stripVercelProtectedSuffix(originOrUrl: string): string {
  const trimmed = originOrUrl.trim().replace(/\/$/, '');
  if (!trimmed) return trimmed;

  try {
    const parsed = new URL(
      trimmed.startsWith('http://') || trimmed.startsWith('https://')
        ? trimmed
        : `https://${trimmed}`
    );
    const host = parsed.hostname.toLowerCase();

    const gitMatch = host.match(/^([a-z0-9-]+?)-git-[a-z0-9-]+\.vercel\.app$/i);
    if (gitMatch?.[1]) {
      parsed.hostname = `${gitMatch[1]}.vercel.app`;
      return parsed.origin.replace(/\/$/, '');
    }

    const hashMatch = host.match(
      /^([a-z0-9-]+?)-(?=[a-z0-9]*\d)[a-z0-9]{8,10}(?:-[a-z0-9-]+)?\.vercel\.app$/i
    );
    if (hashMatch?.[1]) {
      parsed.hostname = `${hashMatch[1]}.vercel.app`;
      return parsed.origin.replace(/\/$/, '');
    }

    return parsed.origin.replace(/\/$/, '');
  } catch {
    return trimmed;
  }
}

/**
 * Picks the canonical public production origin (online) or classroom Wi-Fi LAN IP (offline)
 * so students & parents NEVER hit Vercel's "You Need Access" preview wall or localhost!
 */
export function pickPreferredPublicOrigin(lanUrls: string[]): string {
  // 1. Prefer server-verified HTTPS public production domain verbatim
  //    (server puts PUBLIC_APP_URL / VERCEL_PROJECT_PRODUCTION_URL first!)
  const serverHttps = lanUrls.find((u) => u.startsWith('https://'));
  if (serverHttps) {
    return serverHttps.trim().replace(/\/$/, '');
  }

  // 2. Fallback before /api/rooms loads: sanitize browser HTTPS origin
  if (
    typeof window !== 'undefined' &&
    window.location.protocol === 'https:' &&
    window.location.origin
  ) {
    return stripVercelProtectedSuffix(window.location.origin);
  }

  // 3. Offline classroom LAN HTTP priority
  const nonLocal = lanUrls.filter((u) => !u.includes('localhost'));
  const preferred =
    nonLocal.find((u) => u.includes('://192.168.')) ||
    nonLocal.find((u) => u.includes('://10.')) ||
    nonLocal[0] ||
    (typeof window !== 'undefined'
      ? window.location.origin
      : 'http://localhost:3000');

  return preferred.replace(/\/$/, '');
}
