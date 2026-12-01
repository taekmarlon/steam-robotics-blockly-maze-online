import os from 'node:os';
import path from 'node:path';
import { createArenaApp } from './app';

const globalRef = globalThis as unknown as {
  __STEAM_ARENA_VERCEL_APP__?: ReturnType<typeof createArenaApp>;
};

if (!globalRef.__STEAM_ARENA_VERCEL_APP__) {
  const tmpPersistPath = path.join(
    os.tmpdir(),
    'steam-robotics-online-data',
    'rooms.json'
  );
  globalRef.__STEAM_ARENA_VERCEL_APP__ = createArenaApp({
    persistPath: tmpPersistPath,
  });
}

export default globalRef.__STEAM_ARENA_VERCEL_APP__.app;
