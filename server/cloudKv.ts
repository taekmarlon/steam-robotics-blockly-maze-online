import Redis from 'ioredis';

/**
 * Universal Vercel Cloud Redis / KV Adapter.
 * Supports BOTH:
 * 1) Upstash REST API (KV_REST_API_URL + KV_REST_API_TOKEN or UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN)
 * 2) Standard Redis TCP/TLS URL (REDIS_URL or KV_URL) via ioredis
 * Uses atomic Redis Hash commands (HSET, HDEL, HGETALL) so student heartbeats
 * NEVER overwrite Host Start-Match or Release-Heat room updates!
 */

function getRestCredentials(): { url: string; token: string } | null {
  const directUrl =
    process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
  const directToken =
    process.env.KV_REST_API_TOKEN ||
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    '';
  if (directUrl.trim() && directToken.trim()) {
    return {
      url: directUrl.trim().replace(/\/$/, ''),
      token: directToken.trim(),
    };
  }

  // Auto-discover custom-prefixed Vercel Marketplace Upstash / KV env vars (e.g. STORAGE_REST_API_URL)
  for (const [key, val] of Object.entries(process.env)) {
    if (!val?.trim()) continue;
    if (key.endsWith('_REST_API_URL')) {
      const prefix = key.slice(0, -'_REST_API_URL'.length);
      const matchingToken = process.env[`${prefix}_REST_API_TOKEN`];
      if (matchingToken?.trim()) {
        return {
          url: val.trim().replace(/\/$/, ''),
          token: matchingToken.trim(),
        };
      }
    }
    if (key.endsWith('_REDIS_REST_URL')) {
      const prefix = key.slice(0, -'_REDIS_REST_URL'.length);
      const matchingToken = process.env[`${prefix}_REDIS_REST_TOKEN`];
      if (matchingToken?.trim()) {
        return {
          url: val.trim().replace(/\/$/, ''),
          token: matchingToken.trim(),
        };
      }
    }
  }
  return null;
}

function getRedisTcpUrl(): string | null {
  const direct = process.env.REDIS_URL || process.env.KV_URL || '';
  if (direct.trim()) return direct.trim();

  for (const [key, val] of Object.entries(process.env)) {
    if (
      val?.trim() &&
      (key.endsWith('_REDIS_URL') || key.endsWith('_KV_URL')) &&
      (val.startsWith('redis://') || val.startsWith('rediss://'))
    ) {
      return val.trim();
    }
  }
  return null;
}

const globalRedisRef = globalThis as unknown as {
  __STEAM_ARENA_IOREDIS__?: Redis;
};

function getIoRedisClient(): Redis | null {
  const tcpUrl = getRedisTcpUrl();
  if (!tcpUrl) return null;
  if (!globalRedisRef.__STEAM_ARENA_IOREDIS__) {
    globalRedisRef.__STEAM_ARENA_IOREDIS__ = new Redis(tcpUrl, {
      maxRetriesPerRequest: 2,
      enableReadyCheck: false,
      lazyConnect: false,
    });
    globalRedisRef.__STEAM_ARENA_IOREDIS__.on('error', () => {
      // Prevent unhandled error event crashes on transient network blips
    });
  }
  return globalRedisRef.__STEAM_ARENA_IOREDIS__;
}

export function isCloudKvConfigured(): boolean {
  return getRestCredentials() !== null || getRedisTcpUrl() !== null;
}

async function runUpstashCommand(args: string[]): Promise<unknown> {
  const creds = getRestCredentials();
  if (!creds) return null;
  const res = await fetch(creds.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${creds.token}`,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
    body: JSON.stringify(args),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { result?: unknown };
  return data.result ?? null;
}

export async function kvHGetAll(
  hashKey: string
): Promise<Record<string, string> | null> {
  try {
    if (getRestCredentials()) {
      const raw = await runUpstashCommand(['HGETALL', hashKey]);
      if (!Array.isArray(raw) || raw.length === 0) return {};
      const out: Record<string, string> = {};
      for (let i = 0; i < raw.length; i += 2) {
        const k = String(raw[i] ?? '');
        const v = String(raw[i + 1] ?? '');
        if (k) out[k] = v;
      }
      return out;
    }

    const client = getIoRedisClient();
    if (client) {
      return await client.hgetall(hashKey);
    }
  } catch {
    // Fall back gracefully
  }
  return null;
}

export async function kvHSet(
  hashKey: string,
  field: string,
  value: string
): Promise<void> {
  try {
    if (getRestCredentials()) {
      await runUpstashCommand(['HSET', hashKey, field, value]);
      return;
    }
    const client = getIoRedisClient();
    if (client) {
      await client.hset(hashKey, field, value);
    }
  } catch {
    // Best-effort cloud write
  }
}

export async function kvHDel(hashKey: string, field: string): Promise<void> {
  try {
    if (getRestCredentials()) {
      await runUpstashCommand(['HDEL', hashKey, field]);
      return;
    }
    const client = getIoRedisClient();
    if (client) {
      await client.hdel(hashKey, field);
    }
  } catch {
    // Best-effort cloud delete
  }
}
