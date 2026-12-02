import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { AdminMonitorView, AdminSubTab } from './components/AdminMonitorView';
import { AppTab, BrandHeader } from './components/BrandHeader';
import {
  BrandLogoMotion,
  LogoMotionEvent,
} from './components/BrandLogoMotion';
import { HostPanelModal } from './components/HostPanelModal';
import { LeaderboardView } from './components/LeaderboardView';
import { LobbyScreen } from './components/LobbyScreen';
import { MazeWorkspace } from './components/MazeWorkspace';
import { StandingReportView } from './components/StandingReportView';
import { StationUnlockModal } from './components/StationUnlockModal';
import { WaitingLoungeView } from './components/WaitingLoungeView';
import {
  ArenaSocketClient,
  fetchRooms,
  fetchRoomSnapshot,
  joinRoom,
  releaseSinglePlayerStation,
  seedDemoBots,
  submitLevelAttempt,
  TelemetryPayload,
  unlockStationWithPin,
  verifyAdminToken,
} from './network/multiplayerClient';
import { CATEGORY_MAP, CONCEPT_LABELS, getLevel } from './shared/levels';
import {
  isVercelProtectedPreviewHost,
  stripVercelProtectedSuffix,
} from './shared/publicUrl';
import {
  AdminMonitorSnapshot,
  ALL_ROOMS_CODE,
  GradeCategory,
  LivePlayerStatus,
  PlayerRecord,
  RoomSnapshot,
  RoomSummaryItem,
} from './shared/types';

const STORAGE_KEY = 'steam_robotics_arena_session_v1';
const ADMIN_TOKEN_KEY = 'steam_robotics_admin_token_v1';
const INTRO_SEEN_KEY = 'steam_robotics_intro_seen_v1';
const DEFAULT_ROOM = 'STEAM-101';

function createInitialIntroMotion(): LogoMotionEvent | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const forceIntro = params.get('intro') === '1';
    const alreadySeen = sessionStorage.getItem(INTRO_SEEN_KEY) === '1';
    if (!alreadySeen || forceIntro) {
      sessionStorage.setItem(INTRO_SEEN_KEY, '1');
      return {
        id: 1,
        variant: 'intro',
        eyebrow: 'LIVE CLOUD ROBOTICS & CODING ARENA',
        title: 'STEAM Robotics & Coding Education',
        subtitle: '20-Level Blockly Maze Championship · Online Multiplayer',
      };
    }
  } catch {
    // Ignore sessionStorage restrictions
  }
  return null;
}

interface SavedSession {
  playerId: string;
  name: string;
  avatar: string;
  category: GradeCategory;
  roomCode: string;
}

function parseUrlEntryParams(): {
  joinRoomCode: string | null;
  lockedDiv: GradeCategory | null;
  invitedRoomTitle: string | null;
  invitedWaitGate: boolean;
  spectateRoomCode: string | null;
} {
  if (typeof window === 'undefined') {
    return {
      joinRoomCode: null,
      lockedDiv: null,
      invitedRoomTitle: null,
      invitedWaitGate: false,
      spectateRoomCode: null,
    };
  }
  const params = new URLSearchParams(window.location.search);
  const pathMatch = window.location.pathname.match(/^\/join\/([A-Za-z0-9-]+)/);
  const rawJoin = params.get('join') || (pathMatch ? pathMatch[1] : null);
  const rawDiv = params.get('div');
  const lockedDiv: GradeCategory | null =
    rawDiv === 'grade12' || rawDiv === 'grade34' || rawDiv === 'grade56'
      ? rawDiv
      : null;
  const rawTitle = params.get('title');
  const invitedRoomTitle = rawTitle ? rawTitle.trim().slice(0, 60) || null : null;
  const invitedWaitGate = params.get('gate') === '1';
  const rawSpectate = params.get('spectate');

  const clean = (val: string | null): string | null => {
    if (!val) return null;
    const norm = val
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 16);
    return norm || null;
  };

  return {
    joinRoomCode: clean(rawJoin),
    lockedDiv,
    invitedRoomTitle,
    invitedWaitGate,
    spectateRoomCode: clean(rawSpectate),
  };
}

export const App: React.FC = () => {
  const [urlEntry] = useState(() => parseUrlEntryParams());
  const [roomCode, setRoomCode] = useState<string>(
    () => urlEntry.spectateRoomCode || urlEntry.joinRoomCode || DEFAULT_ROOM
  );
  const [player, setPlayer] = useState<PlayerRecord | null>(null);
  const [currentLevelNumber, setCurrentLevelNumber] = useState<number>(1);
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [requestedAdminSubTab, setRequestedAdminSubTab] =
    useState<AdminSubTab | null>(null);
  const [liveMonitor, setLiveMonitor] = useState<AdminMonitorSnapshot | null>(
    null
  );
  const [lanUrls, setLanUrls] = useState<string[]>(['http://localhost:3000']);
  const [existingRooms, setExistingRooms] = useState<RoomSummaryItem[]>([]);

  const [activeTab, setActiveTab] = useState<AppTab>(() =>
    urlEntry.spectateRoomCode ? 'leaderboard' : 'play'
  );
  const [tvMode, setTvMode] = useState<boolean>(false);
  const [reportPlayerId, setReportPlayerId] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [muted, setMuted] = useState(false);
  const [hostModalOpen, setHostModalOpen] = useState(false);
  const [stationUnlockOpen, setStationUnlockOpen] = useState(false);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [logoMotion, setLogoMotion] = useState<LogoMotionEvent | null>(() =>
    createInitialIntroMotion()
  );

  const playerRef = useRef<PlayerRecord | null>(null);
  playerRef.current = player;
  const snapshotRef = useRef<RoomSnapshot | null>(null);
  snapshotRef.current = snapshot;
  const socketRef = useRef<ArenaSocketClient | null>(null);
  const lastKnownHeatRef = useRef<{
    roomCode: string;
    heatNumber: number;
  } | null>(null);
  const wasHeldInLoungeRef = useRef<boolean>(false);

  const triggerLessonLogoPop = useCallback(
    (cat: GradeCategory, levelNum: number, customEyebrow?: string) => {
      const catMeta = CATEGORY_MAP[cat];
      const lvlDef = getLevel(cat, levelNum);
      soundEngine.playLessonStamp();
      setLogoMotion({
        id: Date.now(),
        variant: 'lesson',
        eyebrow:
          customEyebrow || `${catMeta.gradeLabel} · LESSON ${levelNum} OF 20`,
        title: `Mission ${levelNum}: ${lvlDef.title}`,
        subtitle: CONCEPT_LABELS[lvlDef.concept],
        accentColor: catMeta.accentColor,
      });
    },
    []
  );

  const dismissLogoMotion = useCallback((id: number) => {
    setLogoMotion((curr) => (curr && curr.id === id ? null : curr));
  }, []);

  useEffect(() => {
    if (logoMotion?.variant === 'intro') {
      soundEngine.playIntroStinger();
    }
    void fetchRooms()
      .then((res) => {
        // If Host accidentally opened a Vercel protected deployment-hash preview URL
        // (e.g. `*-aftwkb7n0.vercel.app`), automatically bounce to the public production domain!
        if (
          typeof window !== 'undefined' &&
          isVercelProtectedPreviewHost(window.location.hostname)
        ) {
          const publicOrigin =
            res.lanUrls.find((u) => u.startsWith('https://')) ||
            stripVercelProtectedSuffix(window.location.origin);
          if (publicOrigin && publicOrigin !== window.location.origin) {
            window.location.replace(
              `${publicOrigin}${window.location.pathname}${window.location.search}`
            );
            return;
          }
        }

        setExistingRooms(res.rooms);
        setLanUrls(res.lanUrls);
        // If visitor opened bare IP with no ?join= or ?spectate= and no saved session, route to Host's Active Default Room!
        if (
          !urlEntry.joinRoomCode &&
          !urlEntry.spectateRoomCode &&
          !localStorage.getItem(STORAGE_KEY)
        ) {
          setRoomCode(res.activeDefaultRoom.roomCode);
        }
      })
      .catch(() => {});

    // Verify any existing admin session token
    try {
      const savedAdminToken = sessionStorage.getItem(ADMIN_TOKEN_KEY);
      if (savedAdminToken) {
        void verifyAdminToken(savedAdminToken).then((valid) => {
          if (valid) {
            setAdminToken(savedAdminToken);
          } else {
            sessionStorage.removeItem(ADMIN_TOKEN_KEY);
          }
        });
      }
    } catch {
      // Ignore storage errors
    }

    // Spectator QR links always open cleanly in view-only Leaderboard mode
    if (urlEntry.spectateRoomCode) {
      return;
    }

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as SavedSession;
        if (saved.name && saved.category && saved.roomCode) {
          void joinRoom({
            roomCode: saved.roomCode,
            name: saved.name,
            avatar: saved.avatar || '🤖',
            category: saved.category,
            playerId: saved.playerId,
            isSessionResume: true,
          })
            .then((res) => {
              setPlayer(res.player);
              setRoomCode(res.player.roomCode);
              setCurrentLevelNumber(res.player.currentLevel);
              setSnapshot(res.snapshot);
              setReportPlayerId(res.player.id);
            })
            .catch(() => {
              localStorage.removeItem(STORAGE_KEY);
            });
        }
      }
    } catch {
      // Ignore invalid local storage
    }
  }, []);

  // Refresh full rooms list (including TEST-RUN rehearsal room) when Admin unlocks
  useEffect(() => {
    void fetchRooms(adminToken)
      .then((res) => {
        setExistingRooms(res.rooms);
        setLanUrls(res.lanUrls);
      })
      .catch(() => {});
  }, [adminToken]);

  const clearLocalPlayerSession = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setPlayer(null);
    setStationUnlockOpen(false);
    setActiveTab((prev) => (prev === 'admin' ? 'admin' : 'play'));
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    void fetchRooms()
      .then((res) => setExistingRooms(res.rooms))
      .catch(() => {});
  }, []);

  // Maintain live WebSocket connection for public snapshot + admin monitor stream + remote station release
  useEffect(() => {
    socketRef.current?.disconnect();

    const client = new ArenaSocketClient(
      roomCode,
      player?.id,
      adminToken,
      (nextSnap) => {
        setSnapshot(nextSnap);
        setLanUrls(nextSnap.lanUrls);
      },
      (monitorSnap) => {
        setLiveMonitor(monitorSnap);
      },
      (connected) => setWsConnected(connected),
      () => {
        // Teacher remotely released this tablet/laptop (Next Heat or Individual Release)!
        clearLocalPlayerSession();
      },
      (nextRooms) => {
        setExistingRooms(nextRooms);
      },
      () => playerRef.current,
      () => ({
        roomName:
          snapshotRef.current?.roomName ||
          urlEntry.invitedRoomTitle ||
          undefined,
        lockedCategory:
          snapshotRef.current?.lockedCategory ?? urlEntry.lockedDiv ?? null,
        waitForHostStart:
          snapshotRef.current?.waitForHostStart ?? urlEntry.invitedWaitGate,
      })
    );
    client.connect();
    socketRef.current = client;

    void fetchRoomSnapshot(roomCode, {
      roomName:
        roomCode === urlEntry.joinRoomCode ||
        roomCode === urlEntry.spectateRoomCode
          ? urlEntry.invitedRoomTitle
          : null,
      lockedCategory:
        roomCode === urlEntry.joinRoomCode ? urlEntry.lockedDiv : null,
      waitForHostStart:
        roomCode === urlEntry.joinRoomCode ? urlEntry.invitedWaitGate : false,
    })
      .then((snap) => {
        setSnapshot(snap);
        setLanUrls(snap.lanUrls);
      })
      .catch(() => {});

    return () => {
      client.disconnect();
      socketRef.current = null;
    };
  }, [roomCode, player?.id, adminToken, clearLocalPlayerSession]);

  // Synchronized room-wide logo broadcast stinger whenever a New Heat is released!
  useEffect(() => {
    const reportedHeat =
      snapshot && snapshot.roomCode === roomCode
        ? Math.max(
            snapshot.heatNumber || 1,
            liveMonitor?.roomCode === roomCode
              ? liveMonitor.heatNumber || 1
              : 1
          )
        : null;
    if (reportedHeat === null) return;

    const prev = lastKnownHeatRef.current;
    lastKnownHeatRef.current = { roomCode, heatNumber: reportedHeat };

    if (prev && prev.roomCode === roomCode && reportedHeat > prev.heatNumber) {
      soundEngine.playHeatReleaseStinger();
      setLogoMotion({
        id: Date.now(),
        variant: 'heat',
        eyebrow: `OFFICIAL ARENA BROADCAST · ROOM ${roomCode}`,
        title: `HEAT #${reportedHeat} NOW OPEN!`,
        subtitle: 'All Stations Released — Next Coders Take Your Stations!',
        accentColor: '#E63E8A',
      });
    }
  }, [roomCode, snapshot, liveMonitor]);

  const handleSelectTab = useCallback(
    (tab: AppTab) => {
      if (tab !== 'leaderboard') {
        setTvMode(false);
      }
      if (tab === 'report' && player && !reportPlayerId) {
        setReportPlayerId(player.id);
      }
      setActiveTab(tab);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [player, reportPlayerId]
  );

  const handleJoin = async (params: {
    name: string;
    avatar: string;
    category: GradeCategory;
    roomCode: string;
  }) => {
    setJoining(true);
    setJoinError(null);
    try {
      const isInviteRoom = params.roomCode === urlEntry.joinRoomCode;
      const res = await joinRoom({
        ...params,
        roomName: isInviteRoom
          ? urlEntry.invitedRoomTitle ?? undefined
          : undefined,
        lockedCategory: isInviteRoom ? urlEntry.lockedDiv : undefined,
        waitForHostStart: isInviteRoom ? urlEntry.invitedWaitGate : undefined,
      });
      setPlayer(res.player);
      setRoomCode(res.player.roomCode);
      setCurrentLevelNumber(res.player.currentLevel);
      setSnapshot(res.snapshot);
      setReportPlayerId(res.player.id);
      setActiveTab('play');
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });

      const toSave: SavedSession = {
        playerId: res.player.id,
        name: res.player.name,
        avatar: res.player.avatar,
        category: res.player.category,
        roomCode: res.player.roomCode,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
      soundEngine.playWin(false);
      triggerLessonLogoPop(
        res.player.category,
        res.player.currentLevel,
        `${CATEGORY_MAP[res.player.category].gradeLabel} · MATCH LOCKED`
      );
    } catch (err) {
      setJoinError(
        err instanceof Error
          ? err.message
          : 'Could not connect to offline LAN server.'
      );
    } finally {
      setJoining(false);
    }
  };

  const handleSelectLevel = useCallback(
    (levelNum: number) => {
      setCurrentLevelNumber(levelNum);
      socketRef.current?.sendCurrentLevel(levelNum);
      if (player) {
        triggerLessonLogoPop(player.category, levelNum);
      }
    },
    [player, triggerLessonLogoPop]
  );

  const handleTelemetryUpdate = useCallback((payload: TelemetryPayload) => {
    socketRef.current?.sendTelemetry(payload);
  }, []);

  const handleSubmitAttempt = useCallback(
    async (params: {
      levelNumber: number;
      passed: boolean;
      optimal: boolean;
      blocksUsed: number;
      durationMs: number;
      hintsUsed: number;
      code: string;
      failureStatus?: LivePlayerStatus;
      errorMessage?: string | null;
    }) => {
      if (!player) return { pointsDelta: 0, levelPoints: 0 };
      const res = await submitLevelAttempt({
        roomCode,
        playerId: player.id,
        ...params,
        playerBackup: player,
      });
      setPlayer(res.player);
      setSnapshot(res.snapshot);

      // Celebrate 20/20 Division Completion with the Golden Finale Logo Crest!
      if (params.passed && params.levelNumber === 20) {
        const catMeta = CATEGORY_MAP[player.category];
        setLogoMotion({
          id: Date.now(),
          variant: 'finale',
          eyebrow: `${catMeta.gradeLabel} · ALL 20 MISSIONS COMPLETED`,
          title: `Championship Mastered, ${player.name}!`,
          subtitle: `${catMeta.name} Division Cleared!`,
          accentColor: '#F7B928',
        });
      }

      return {
        pointsDelta: res.pointsDelta,
        levelPoints: res.levelPoints,
      };
    },
    [player, roomCode]
  );

  const stationLockEnabled = snapshot?.stationLockEnabled ?? true;
  const heatNumber = snapshot?.heatNumber ?? 1;
  const isHeldInWaitingLounge = Boolean(
    player &&
      snapshot &&
      snapshot.roomCode === player.roomCode &&
      snapshot.waitForHostStart &&
      !snapshot.hostMatchStarted
  );

  // Flash Lesson #1 GO! stamp on every waiting tablet the instant Host clicks Start Match!
  useEffect(() => {
    if (isHeldInWaitingLounge) {
      wasHeldInLoungeRef.current = true;
    } else if (wasHeldInLoungeRef.current && player) {
      wasHeldInLoungeRef.current = false;
      triggerLessonLogoPop(
        player.category,
        currentLevelNumber,
        '🚦 HOST STARTED MATCH · GO!'
      );
    }
  }, [isHeldInWaitingLounge, player, currentLevelNumber, triggerLessonLogoPop]);

  const handleRequestStationSwitch = () => {
    if (!player) return;
    if (!stationLockEnabled) {
      // Teacher explicitly unlocked switching for the whole room
      clearLocalPlayerSession();
      return;
    }
    setStationUnlockOpen(true);
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  const handleSeedBots = async () => {
    if (!adminToken) return;
    const snap = await seedDemoBots(roomCode, adminToken);
    setSnapshot(snap);
    const roomsRes = await fetchRooms(adminToken);
    setExistingRooms(roomsRes.rooms);
  };

  const handleAdminLoginSuccess = useCallback((token: string) => {
    setAdminToken(token);
    try {
      sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
    } catch {
      // Ignore storage error
    }
  }, []);

  const handleAdminLogout = useCallback(() => {
    setAdminToken(null);
    setLiveMonitor(null);
    try {
      sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    } catch {
      // Ignore storage error
    }
  }, []);

  const hideHeaderForTv = tvMode && activeTab === 'leaderboard';
  const publicRooms = existingRooms.filter((r) => !r.isRehearsal);
  const defaultRoomSummary =
    existingRooms.find((r) => r.isActiveDefault) || publicRooms[0];
  const joinableRoomCode =
    roomCode === ALL_ROOMS_CODE
      ? defaultRoomSummary?.roomCode || DEFAULT_ROOM
      : roomCode;
  const targetRoomSummary = existingRooms.find(
    (r) => r.roomCode === joinableRoomCode
  );
  const totalHelpAcrossRooms = publicRooms.reduce(
    (acc, r) => acc + (r.needingHelpCount || 0),
    0
  );

  return (
    <div className="app-root">
      {!hideHeaderForTv && (
        <BrandHeader
          player={player}
          roomCode={roomCode}
          heatNumber={heatNumber}
          stationLockEnabled={stationLockEnabled}
          playerCount={snapshot?.playerCount ?? 0}
          connected={wsConnected}
          activeTab={activeTab}
          isAdmin={Boolean(adminToken)}
          needingHelpCount={
            Math.max(
              totalHelpAcrossRooms,
              liveMonitor?.summary.needingHelpCount ?? 0
            )
          }
          muted={muted}
          onSelectTab={handleSelectTab}
          onOpenHostModal={() => setHostModalOpen(true)}
          onToggleMute={handleToggleMute}
          onRequestStationSwitch={handleRequestStationSwitch}
        />
      )}

      {activeTab === 'admin' ? (
        <AdminMonitorView
          roomCode={roomCode}
          adminToken={adminToken}
          liveMonitor={liveMonitor}
          rooms={existingRooms}
          lanUrls={lanUrls}
          requestedSubTab={requestedAdminSubTab}
          onClearRequestedSubTab={() => setRequestedAdminSubTab(null)}
          onSwitchRoom={(code) => setRoomCode(code)}
          onSyncState={(payload) => {
            if (payload.roomCode) setRoomCode(payload.roomCode);
            if (payload.rooms) setExistingRooms(payload.rooms);
            if (payload.monitor) setLiveMonitor(payload.monitor);
            if (payload.snapshot) setSnapshot(payload.snapshot);
          }}
          onAdminLoginSuccess={handleAdminLoginSuccess}
          onAdminLogout={handleAdminLogout}
          onInspectReport={(pid, targetRoom) => {
            if (targetRoom && !player) setRoomCode(targetRoom);
            setReportPlayerId(pid);
            handleSelectTab('report');
          }}
          onSeedDemoBots={handleSeedBots}
          onMonitorUpdated={(mon) => setLiveMonitor(mon)}
        />
      ) : activeTab === 'leaderboard' ? (
        <LeaderboardView
          snapshot={snapshot}
          publicRooms={publicRooms}
          selectedRoomCode={roomCode}
          hasLockedPlayer={Boolean(player)}
          currentPlayerId={player?.id ?? null}
          currentCategory={player?.category ?? null}
          adminToken={adminToken}
          tvMode={tvMode}
          onToggleTvMode={setTvMode}
          onSelectRoomCode={(code) => setRoomCode(code)}
          onInspectPlayer={(pid, targetRoom) => {
            if (targetRoom && !player) setRoomCode(targetRoom);
            setReportPlayerId(pid);
            handleSelectTab('report');
          }}
          onSeedDemoBots={() => void handleSeedBots()}
        />
      ) : activeTab === 'report' ? (
        <StandingReportView
          roomCode={joinableRoomCode}
          snapshot={snapshot}
          selectedPlayerId={reportPlayerId || player?.id || null}
          adminToken={adminToken}
          onSelectPlayerId={setReportPlayerId}
          onBackToLeaderboard={() => handleSelectTab('leaderboard')}
          currentPlayerId={player?.id ?? null}
          onJumpToLevel={
            player && !isHeldInWaitingLounge
              ? (lvl) => {
                  handleSelectLevel(lvl);
                  handleSelectTab('play');
                }
              : undefined
          }
        />
      ) : !player ? (
        <LobbyScreen
          targetRoomCode={joinableRoomCode}
          targetRoomName={
            (snapshot && !snapshot.isMultiRoomAggregate
              ? snapshot.roomName
              : null) ||
            targetRoomSummary?.roomName ||
            (joinableRoomCode === urlEntry.joinRoomCode
              ? urlEntry.invitedRoomTitle
              : null) ||
            `STEAM Arena ${joinableRoomCode}`
          }
          joinedViaInviteLink={Boolean(urlEntry.joinRoomCode)}
          lockedCategory={
            urlEntry.lockedDiv ??
            (snapshot && !snapshot.isMultiRoomAggregate
              ? snapshot.lockedCategory
              : null) ??
            targetRoomSummary?.lockedCategory ??
            null
          }
          waitForHostStart={
            (snapshot && !snapshot.isMultiRoomAggregate
              ? snapshot.waitForHostStart
              : undefined) ??
            targetRoomSummary?.waitForHostStart ??
            (joinableRoomCode === urlEntry.joinRoomCode
              ? urlEntry.invitedWaitGate
              : false)
          }
          hostMatchStarted={
            (snapshot && !snapshot.isMultiRoomAggregate
              ? snapshot.hostMatchStarted
              : undefined) ??
            targetRoomSummary?.hostMatchStarted ??
            true
          }
          lanUrls={lanUrls}
          joining={joining}
          error={joinError}
          onJoin={handleJoin}
          onWatchLeaderboard={(targetRoom) => {
            if (targetRoom) setRoomCode(targetRoom);
            handleSelectTab('leaderboard');
          }}
          onOpenHostModal={() => setHostModalOpen(true)}
          onOpenAdminMonitor={() => handleSelectTab('admin')}
        />
      ) : isHeldInWaitingLounge ? (
        <WaitingLoungeView
          player={player}
          snapshot={snapshot}
          onForceSyncNow={() => socketRef.current?.forceSyncNow()}
        />
      ) : (
        <MazeWorkspace
          player={player}
          currentLevelNumber={currentLevelNumber}
          snapshot={snapshot}
          adminToken={adminToken}
          onSelectLevel={handleSelectLevel}
          onTelemetryUpdate={handleTelemetryUpdate}
          onSubmitAttempt={handleSubmitAttempt}
          onOpenLeaderboard={() => handleSelectTab('leaderboard')}
          onOpenReport={() => {
            setReportPlayerId(player.id);
            handleSelectTab('report');
          }}
        />
      )}

      {hostModalOpen && (
        <HostPanelModal
          roomCode={roomCode}
          snapshot={snapshot}
          lanUrls={lanUrls}
          adminToken={adminToken}
          hasLockedPlayer={Boolean(player)}
          existingRooms={existingRooms}
          onSelectRoomCode={(code) => setRoomCode(code)}
          onOpenAdminTournamentSetup={() => {
            setRequestedAdminSubTab('tournament');
            handleSelectTab('admin');
          }}
          onClose={() => setHostModalOpen(false)}
          onSeedDemoBots={handleSeedBots}
        />
      )}

      {stationUnlockOpen && player && (
        <StationUnlockModal
          player={player}
          isAdminAlreadyUnlocked={Boolean(adminToken)}
          onClose={() => setStationUnlockOpen(false)}
          onUnlockWithPin={async (pin, removeRecord) => {
            const snap = await unlockStationWithPin({
              roomCode,
              pin,
              playerId: player.id,
              removeRecord,
            });
            setSnapshot(snap);
            clearLocalPlayerSession();
          }}
          onDirectAdminRelease={async (removeRecord) => {
            if (!adminToken) return;
            const res = await releaseSinglePlayerStation({
              roomCode,
              playerId: player.id,
              removeRecord,
              adminToken,
            });
            setSnapshot(res.snapshot);
            setLiveMonitor(res.monitor);
            clearLocalPlayerSession();
          }}
        />
      )}

      <BrandLogoMotion event={logoMotion} onComplete={dismissLogoMotion} />
    </div>
  );
};

export default App;
