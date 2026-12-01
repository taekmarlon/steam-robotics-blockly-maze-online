/**
 * Optional Zero-Dependency Upstash Redis / Vercel KV Cloud Adapter.
 * Automatically activates when KV_REST_API_URL + KV_REST_API_TOKEN
 * (or UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN) are set in Vercel.
 * Falls back cleanly to /tmp + warm serverless instance memory when unset.
 */
function getKvCredentials(): { url: string; token: string } | null {
  const url =
    process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
  const token =
    process.env.KV_REST_API_TOKEN ||
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    '';
  if (!url.trim() || !token.trim()) return null;
  return { url: url.trim().replace(/\/$/, ''), token: token.trim() };
}

export function isCloudKvConfigured(): boolean {
  return getKvCredentials() !== null;
}

export async function kvGetJson<T>(key: string): Promise<T | null> {
  const creds = getKvCredentials();
  if (!creds) return null;
  try {
    const res = await fetch(creds.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${creds.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(['GET', key]),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { result?: string | null };
    if (!data.result || typeof data.result !== 'string') return null;
    return JSON.parse(data.result) as T;
  } catch {
    return null;
  }
}

export async function kvSetJson<T>(key: string, value: T): Promise<void> {
  const creds = getKvCredentials();
  if (!creds) return;
  try {
    await fetch(creds.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${creds.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(['SET', key, JSON.stringify(value)]),
    });
  } catch {
    // Best-effort cloud sync
  }
}
