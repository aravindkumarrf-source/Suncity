import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Crown, Gamepad2, Keyboard, Lock, LogOut, Mail, Play } from 'lucide-react';
import {
  approveUpiOrder,
  auth,
  checkEmailDeliveryStatus,
  ensurePlayerProfile,
  fetchDailyFreePlay,
  fetchDailyTakedowns,
  fetchGameLicense,
  fetchLeaderboard,
  fetchMyOrders,
  fetchOwnerOrders,
  fetchOwnerRegisteredPlayers,
  fetchPlayerLetters,
  fetchPlayerSessions,
  type OwnerRegisteredPlayer,
  fetchRecentApprovals,
  fetchStoreUpiConfig,
  isTransientFirestoreOfflineError,
  lockPlayerIdentity,
  markPlayerLetterRead,
  recordGameSession,
  rejectUpiOrder,
  saveDailyFreePlay,
  saveDailyTakedowns,
  saveGarageSelection,
  savePlayerProgress,
  saveStoreUpiConfig,
  sendPurchaseVerifiedEmail,
  signInWithGoogle,
  signOutUser,
  submitUpiPaymentRequest,
} from './firebase';
import { SunlineEngine, type FeedItem } from './game/engine';
import { IdentitySetupModal } from './components/IdentitySetupModal';
import { LegalModal, type LegalPageKey } from './components/LegalModal';
import { LettersModal } from './components/LettersModal';
import {
  DAILY_TAKEDOWN_LIMIT,
  DEFAULT_UPI_CONFIG,
  formatFreePlayClock,
  formatPassRemaining,
  formatUntilFreePlayWindow,
  formatUntilNextIstMidnight,
  formatUntilTomorrow,
  FREE_PLAY_DURATION_SEC,
  GAME_PRICE_INR,
  GAME_TASKS,
  GAME_TRIAL_PRICE_INR,
  getIstDateKey,
  getLocalDateKey,
  isFreePlayWindowOpen,
  PAINT_SWATCHES,
  PLAYER_MAX_HEALTH,
  PLAYER_START_ARMOR,
  SELLER_PAYOUT_EMAIL,
  VEHICLE_SPECS,
  type ControlUsed,
  type GameHudSnapshot,
  type GameLicense,
  type PlayerGender,
  type PlayerLetter,
  type LicenseEdition,
  type PlayerProfile,
  type RecentApproval,
  type RunSessionRecord,
  type SaleOrder,
  type StoreUpiConfig,
  type TaskProgressStats,
  type TimeOfDay,
  type VehicleId,
} from './game/types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GameHud } from './components/GameHud';
import { PurchaseModal } from './components/PurchaseModal';
import { VirtualJoystick } from './components/VirtualJoystick';
import { WebsiteSections } from './components/WebsiteSections';
import { InfoPages, type InfoPageKey } from './components/InfoPages';
import { trackPurchaseSubmitted } from './utils/analytics';

const IMG_HERO = '/src/assets/images/sunline_hero_backdrop_1797870176184.jpg';

const INITIAL_HUD: GameHudSnapshot = {
  phase: 'TITLE',
  playerTag: 'Driver',
  gender: 'male',
  cash: 2500,
  sessionCash: 0,
  score: 0,
  respect: 0,
  health: PLAYER_MAX_HEALTH,
  maxHealth: PLAYER_MAX_HEALTH,
  armor: PLAYER_START_ARMOR,
  nitro: 100,
  speedMph: 0,
  wanted: 0,
  escapeTimer: 0,
  inVehicle: true,
  vehicleName: 'Solstice GT',
  vehicleId: 'coupe',
  vehicleHealth: 100,
  vehicleMaxHealth: 100,
  canEnterVehicle: false,
  nearbyVehicleName: '',
  carryingLoot: false,
  lootValue: 0,
  objectiveLabel: 'Heist: Central Reserve Vault',
  objectiveDistance: 120,
  districtName: 'Oceanfront Strip',
  heistsCompleted: 0,
  onlineCount: 1,
  botCount: 14,
  wsConnected: false,
  activeControl: 'keyboard',
  gamepadConnected: false,
  gamepadName: '',
  comboText: '',
  alertText: '',
  bustedReason: '',
  bustedByPlayer: false,
  timeOfDay: 'golden',
  cameraMode: 'rotate',
  muted: false,
  guardActive: false,
  guardRemainingSec: 0,
  guardCooldownSec: 0,
  policeStop: null,
  taskStats: {
    heists: 0,
    driftPoints: 0,
    escapes: 0,
    takedowns: 0,
    topSpeedMph: 0,
  },
};

interface StoredTaskData {
  claimedIds: string[];
  driftPoints: number;
  takedowns: number;
  topSpeedMph: number;
}

const EMPTY_TASK_DATA: StoredTaskData = {
  claimedIds: [],
  driftPoints: 0,
  takedowns: 0,
  topSpeedMph: 0,
};

function taskStorageKey(uid: string | undefined): string {
  return `sunline_tasks_v1_${uid ?? 'guest'}`;
}

function loadStoredTaskData(uid: string | undefined): StoredTaskData {
  try {
    const raw = window.localStorage.getItem(taskStorageKey(uid));
    if (!raw) return EMPTY_TASK_DATA;
    const parsed = JSON.parse(raw) as Partial<StoredTaskData>;
    return {
      claimedIds: Array.isArray(parsed.claimedIds)
        ? parsed.claimedIds.filter((id): id is string => typeof id === 'string')
        : [],
      driftPoints: typeof parsed.driftPoints === 'number' ? Math.max(0, parsed.driftPoints) : 0,
      takedowns: typeof parsed.takedowns === 'number' ? Math.max(0, parsed.takedowns) : 0,
      topSpeedMph: typeof parsed.topSpeedMph === 'number' ? Math.max(0, parsed.topSpeedMph) : 0,
    };
  } catch {
    return EMPTY_TASK_DATA;
  }
}

function saveStoredTaskData(uid: string | undefined, data: StoredTaskData): void {
  try {
    window.localStorage.setItem(taskStorageKey(uid), JSON.stringify(data));
  } catch {
    // Ignore storage quota/privacy errors
  }
}


function resolveOwnerFounderLicense(
  account: User,
  existing: GameLicense | null
): GameLicense | null {
  if (existing?.edition === 'full') return existing;
  if (account.email === SELLER_PAYOUT_EMAIL && account.emailVerified) {
    return {
      uid: account.uid,
      email: account.email,
      edition: 'full',
      priceInr: 0,
      durationSec: 0,
      currency: 'INR',
      orderCode: 'OWNER-0001',
      status: 'active',
      checkoutMode: 'upi_manual',
      purchasedAtMs: existing?.purchasedAtMs ?? Date.now(),
      expiresAtMs: null,
    };
  }
  return existing;
}

function MainApp() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<SunlineEngine | null>(null);
  const profileRef = useRef<PlayerProfile | null>(null);
  const saveTimeoutRef = useRef<number | null>(null);

  const [isPlayingView, setIsPlayingView] = useState(false);
  const [hud, setHud] = useState<GameHudSnapshot>(INITIAL_HUD);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [showVirtualJoystick, setShowVirtualJoystick] = useState(false);

  // Auth & cloud profile state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [license, setLicense] = useState<GameLicense | null>(null);
  const [licenseLoading, setLicenseLoading] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  // Purchase modal state
  const [purchaseOpen, setPurchaseOpen] = useState(() => {
    const p = window.location.pathname.replace(/\/+$/, '').toLowerCase();
    return p === '/checkout' || p === '/buy';
  });
  const [purchasePlan, setPurchasePlan] = useState<LicenseEdition>('trial');
  const [purchaseBusy, setPurchaseBusy] = useState(false);
  const [purchaseError, setPurchaseError] = useState('');
  const [pendingJoystick, setPendingJoystick] = useState<boolean | undefined>(undefined);
  const [trialRemainingSec, setTrialRemainingSec] = useState<number | null>(null);
  const [legalPage, setLegalPage] = useState<LegalPageKey | null>(() => {
    const p = window.location.pathname.replace(/\/+$/, '').toLowerCase();
    if (p === '/privacy' || p === '/terms' || p === '/refund' || p === '/contact') {
      return p.slice(1) as LegalPageKey;
    }
    return null;
  });
  const [infoPage, setInfoPage] = useState<InfoPageKey | null>(() => {
    const p = window.location.pathname.replace(/\/+$/, '').toLowerCase();
    if (p === '/guide' || p === '/tasks' || p === '/controls') {
      return p.slice(1) as InfoPageKey;
    }
    return null;
  });

  useEffect(() => {
    const onPopState = () => {
      const p = window.location.pathname.replace(/\/+$/, '').toLowerCase();
      if (p === '/privacy' || p === '/terms' || p === '/refund' || p === '/contact') {
        setLegalPage(p.slice(1) as LegalPageKey);
        setInfoPage(null);
        setPurchaseOpen(false);
      } else if (p === '/guide' || p === '/tasks' || p === '/controls') {
        setInfoPage(p.slice(1) as InfoPageKey);
        setLegalPage(null);
        setPurchaseOpen(false);
      } else if (p === '/checkout' || p === '/buy') {
        setLegalPage(null);
        setInfoPage(null);
        setPurchaseOpen(true);
      } else {
        setLegalPage(null);
        setInfoPage(null);
        setPurchaseOpen(false);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleOpenLegal = useCallback((page: LegalPageKey) => {
    setInfoPage(null);
    setLegalPage(page);
    if (window.location.pathname !== `/${page}`) {
      window.history.pushState({ legal: page }, '', `/${page}`);
    }
  }, []);

  const handleCloseLegal = useCallback(() => {
    setLegalPage(null);
    const p = window.location.pathname.replace(/\/+$/, '').toLowerCase();
    if (p === '/privacy' || p === '/terms' || p === '/refund' || p === '/contact') {
      window.history.pushState({}, '', '/');
    }
  }, []);

  const handleOpenInfoPage = useCallback((page: InfoPageKey) => {
    setLegalPage(null);
    setInfoPage(page);
    if (window.location.pathname !== `/${page}`) {
      window.history.pushState({ info: page }, '', `/${page}`);
    }
  }, []);

  const handleCloseInfoPage = useCallback(() => {
    setInfoPage(null);
    const p = window.location.pathname.replace(/\/+$/, '').toLowerCase();
    if (p === '/guide' || p === '/tasks' || p === '/controls') {
      window.history.pushState({}, '', '/');
    }
  }, []);

  // Store owner UPI config & approval ledger state
  const [upiConfig, setUpiConfig] = useState<StoreUpiConfig>(DEFAULT_UPI_CONFIG);
  const [myOrders, setMyOrders] = useState<SaleOrder[]>([]);
  const [ownerOrders, setOwnerOrders] = useState<SaleOrder[]>([]);
  const [recentApprovals, setRecentApprovals] = useState<RecentApproval[]>([]);
  const [letters, setLetters] = useState<PlayerLetter[]>([]);
  const [lettersLoading, setLettersLoading] = useState(false);
  const [lettersOpen, setLettersOpen] = useState(false);
  const [ownerOrdersLoading, setOwnerOrdersLoading] = useState(false);
  const [ownerPlayers, setOwnerPlayers] = useState<OwnerRegisteredPlayer[]>([]);
  const [ownerTotalPlayers, setOwnerTotalPlayers] = useState(0);
  const [ownerPlayersLoading, setOwnerPlayersLoading] = useState(false);
  const [ownerActionBusyId, setOwnerActionBusyId] = useState<string | null>(null);
  const [upiSaveBusy, setUpiSaveBusy] = useState(false);
  const [upiSaveMessage, setUpiSaveMessage] = useState('');
  const [upiSaveError, setUpiSaveError] = useState('');
  const [ownerEmailConfigured, setOwnerEmailConfigured] = useState<boolean | null>(null);

  // Guest fallback local state (never persisted to Firestore unless signed in)
  const [localCash, setLocalCash] = useState(2500);
  const [localVehicle, setLocalVehicle] = useState<VehicleId>('coupe');
  const [localPaint, setLocalPaint] = useState('#C83E2B');
  const [localUnlocked, setLocalUnlocked] = useState<VehicleId[]>(['coupe']);
  const [identityLockBusy, setIdentityLockBusy] = useState(false);
  const [identityLockError, setIdentityLockError] = useState('');

  // Leaderboard & Run history
  const [leaderboard, setLeaderboard] = useState<PlayerProfile[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [sessions, setSessions] = useState<RunSessionRecord[]>([]);

  // City Tasks state (persisted per uid in localStorage)
  const [claimedTaskIds, setClaimedTaskIds] = useState<string[]>([]);
  const [savedExtraStats, setSavedExtraStats] = useState<{
    driftPoints: number;
    takedowns: number;
    topSpeedMph: number;
  }>({ driftPoints: 0, takedowns: 0, topSpeedMph: 0 });
  const extraStatsRef = useRef(savedExtraStats);
  const claimedIdsRef = useRef(claimedTaskIds);

  // Server-backed daily 30-takedown PvP limit & daily 30-minute free play (server-time IST, always available 24/7)
  const [dailyTakedownsUsed, setDailyTakedownsUsed] = useState(0);
  const [dailyResetNotice, setDailyResetNotice] = useState('');
  const [resetInText, setResetInText] = useState(() => formatUntilNextIstMidnight(Date.now()));
  const [freePlayUsedSec, setFreePlayUsedSec] = useState(0);
  const [freePlayLoaded, setFreePlayLoaded] = useState(false);
  const [freePlayWindowOpen, setFreePlayWindowOpen] = useState(() => isFreePlayWindowOpen());
  const [freePlayOpensInText, setFreePlayOpensInText] = useState(() => formatUntilFreePlayWindow());
  const [freePlayNotice, setFreePlayNotice] = useState('');
  const [isFreePlaySession, setIsFreePlaySession] = useState(false);
  const [, setServerClockVersion] = useState(0);
  const serverOffsetMsRef = useRef(0);
  const getServerNowMs = useCallback(() => Date.now() + serverOffsetMsRef.current, []);
  const getServerDateKey = useCallback(() => getIstDateKey(Date.now() + serverOffsetMsRef.current), []);
  const dailyDateRef = useRef(getIstDateKey(Date.now()));
  const freePlayDateRef = useRef(getIstDateKey(Date.now()));
  const userUidRef = useRef<string | undefined>(undefined);
  const dailyTakedownsRef = useRef(0);
  const freePlayUsedRef = useRef(0);
  const lastSyncedFreePlayRef = useRef(0);

  const syncServerClock = useCallback(async (): Promise<string> => {
    try {
      const started = Date.now();
      const res = await fetch('/api/time', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { nowMs?: number; istDateKey?: string };
        if (typeof data.nowMs === 'number' && Number.isFinite(data.nowMs)) {
          const midpoint = (started + Date.now()) / 2;
          serverOffsetMsRef.current = data.nowMs - midpoint;
          setServerClockVersion((v) => v + 1);
          const dateKey =
            typeof data.istDateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.istDateKey)
              ? data.istDateKey
              : getIstDateKey(data.nowMs);
          setResetInText(formatUntilNextIstMidnight(data.nowMs));
          return dateKey;
        }
      }
    } catch {
      // Fall back to estimated offset; Firestore security rules still enforce server request.time
    }
    const estNow = getServerNowMs();
    setResetInText(formatUntilNextIstMidnight(estNow));
    return getIstDateKey(estNow);
  }, [getServerNowMs]);

  const flushFreePlayUsage = useCallback((force = false) => {
    const uid = userUidRef.current;
    if (!uid) return;
    const used = freePlayUsedRef.current;
    if (used <= 0) return;
    if (!force && used - lastSyncedFreePlayRef.current < 15) return;
    lastSyncedFreePlayRef.current = used;
    void saveDailyFreePlay(uid, getServerDateKey(), used).catch(() => {
      // Logged in handleFirestoreError
    });
  }, [getServerDateKey]);

  useEffect(() => {
    userUidRef.current = user?.uid;
    setDailyResetNotice('');
    setFreePlayNotice('');
    setIsFreePlaySession(false);
    dailyDateRef.current = getServerDateKey();
    if (!user?.uid) {
      dailyTakedownsRef.current = 0;
      setDailyTakedownsUsed(0);
      freePlayUsedRef.current = 0;
      lastSyncedFreePlayRef.current = 0;
      setFreePlayUsedSec(0);
      setFreePlayLoaded(false);
    }
  }, [user?.uid, getServerDateKey]);

  useEffect(() => {
    void syncServerClock();
    const resync = window.setInterval(() => {
      void syncServerClock();
    }, 5 * 60 * 1000);
    const timer = window.setInterval(() => {
      const serverNow = getServerNowMs();
      const serverToday = getIstDateKey(serverNow);
      if (serverToday !== dailyDateRef.current) {
        dailyDateRef.current = serverToday;
        dailyTakedownsRef.current = 0;
        setDailyTakedownsUsed(0);
        setDailyResetNotice('');
      }
      if (serverToday !== freePlayDateRef.current) {
        freePlayDateRef.current = serverToday;
        freePlayUsedRef.current = 0;
        lastSyncedFreePlayRef.current = 0;
        setFreePlayUsedSec(0);
        setFreePlayNotice('');
      }
      setResetInText(formatUntilNextIstMidnight(serverNow));
      setFreePlayWindowOpen(isFreePlayWindowOpen());
      setFreePlayOpensInText(formatUntilFreePlayWindow());
    }, 15000);
    void formatUntilTomorrow;
    return () => {
      window.clearInterval(resync);
      window.clearInterval(timer);
    };
  }, [getServerNowMs, syncServerClock]);

  // Flush free play seconds to Firestore if user switches tab or closes the page
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') {
        flushFreePlayUsage(true);
      }
    };
    const onPageHide = () => flushFreePlayUsage(true);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [flushFreePlayUsage]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    extraStatsRef.current = savedExtraStats;
  }, [savedExtraStats]);

  useEffect(() => {
    claimedIdsRef.current = claimedTaskIds;
  }, [claimedTaskIds]);

  // Load saved task progress & claimed IDs whenever signed-in account changes
  useEffect(() => {
    const stored = loadStoredTaskData(user?.uid);
    setClaimedTaskIds(stored.claimedIds);
    const nextExtra = {
      driftPoints: stored.driftPoints,
      takedowns: stored.takedowns,
      topSpeedMph: stored.topSpeedMph,
    };
    setSavedExtraStats(nextExtra);
    extraStatsRef.current = nextExtra;
    claimedIdsRef.current = stored.claimedIds;
    engineRef.current?.seedTaskStats(nextExtra);
  }, [user?.uid]);

  // Persist task progress only when a metric strictly increases
  useEffect(() => {
    const current = extraStatsRef.current;
    const nextDrift = Math.max(current.driftPoints, hud.taskStats.driftPoints);
    const nextTakedowns = Math.max(current.takedowns, hud.taskStats.takedowns);
    const nextSpeed = Math.max(current.topSpeedMph, hud.taskStats.topSpeedMph);
    if (
      nextDrift > current.driftPoints ||
      nextTakedowns > current.takedowns ||
      nextSpeed > current.topSpeedMph
    ) {
      const updated = {
        driftPoints: nextDrift,
        takedowns: nextTakedowns,
        topSpeedMph: nextSpeed,
      };
      extraStatsRef.current = updated;
      setSavedExtraStats(updated);
      saveStoredTaskData(user?.uid, {
        claimedIds: claimedIdsRef.current,
        ...updated,
      });
    }
  }, [hud.taskStats.driftPoints, hud.taskStats.takedowns, hud.taskStats.topSpeedMph, user?.uid]);

  const loadLeaderboard = useCallback(async () => {
    setLeaderboardLoading(true);
    try {
      const rows = await fetchLeaderboard(15);
      setLeaderboard(rows);
    } catch {
      // Errors logged by handleFirestoreError
    } finally {
      setLeaderboardLoading(false);
    }
  }, []);

  const loadSessions = useCallback(async (uid: string) => {
    try {
      const rows = await fetchPlayerSessions(uid);
      setSessions(rows);
    } catch {
      // Errors logged by handleFirestoreError
    }
  }, []);

  const loadOwnerOrders = useCallback(async () => {
    setOwnerOrdersLoading(true);
    try {
      const rows = await fetchOwnerOrders();
      setOwnerOrders(rows);
    } catch {
      // Errors logged by handleFirestoreError
    } finally {
      setOwnerOrdersLoading(false);
    }
  }, []);

  const loadOwnerPlayers = useCallback(async () => {
    setOwnerPlayersLoading(true);
    try {
      const res = await fetchOwnerRegisteredPlayers();
      setOwnerTotalPlayers(res.totalCount);
      setOwnerPlayers(res.players);
    } catch {
      // Errors logged by handleFirestoreError
    } finally {
      setOwnerPlayersLoading(false);
    }
  }, []);

  const refreshOwnerPanel = useCallback(() => {
    void loadOwnerOrders();
    void loadOwnerPlayers();
  }, [loadOwnerOrders, loadOwnerPlayers]);

  const loadMyOrders = useCallback(async (uid: string) => {
    try {
      const rows = await fetchMyOrders(uid);
      setMyOrders(rows);
    } catch {
      // Errors logged by handleFirestoreError
    }
  }, []);

  const loadUpiConfig = useCallback(async () => {
    const cfg = await fetchStoreUpiConfig();
    setUpiConfig(cfg);
  }, []);

  const loadRecentApprovals = useCallback(async () => {
    const rows = await fetchRecentApprovals(5);
    setRecentApprovals(rows);
  }, []);

  const loadLetters = useCallback(async (uid: string) => {
    setLettersLoading(true);
    try {
      const rows = await fetchPlayerLetters(uid);
      setLetters(rows);
    } catch {
      // Logged in handleFirestoreError
    } finally {
      setLettersLoading(false);
    }
  }, []);

  const handleReadLetter = useCallback(
    (letterId: string) => {
      const uid = userUidRef.current;
      if (!uid) return;
      setLetters((prev) =>
        prev.map((l) => (l.id === letterId ? { ...l, isRead: true } : l))
      );
      void markPlayerLetterRead(uid, letterId).catch(() => {});
    },
    []
  );

  // Auth state observer
  useEffect(() => {
    void loadUpiConfig();
    let cancelled = false;
    let offlineRetryTimer: number | null = null;

    const loadSignedInAccount = async (nextUser: User, isRetry = false) => {
      setLicenseLoading(true);
      try {
        const serverToday = await syncServerClock();
        const [p, lic, fp, td] = await Promise.all([
          ensurePlayerProfile(nextUser),
          fetchGameLicense(nextUser.uid),
          fetchDailyFreePlay(nextUser.uid, serverToday),
          fetchDailyTakedowns(nextUser.uid, serverToday),
        ]);
        if (cancelled) return;
        setProfile(p);
        setLicense(resolveOwnerFounderLicense(nextUser, lic));
        freePlayDateRef.current = fp.dateKey;
        freePlayUsedRef.current = fp.usedSec;
        lastSyncedFreePlayRef.current = fp.usedSec;
        setFreePlayUsedSec(fp.usedSec);
        setFreePlayLoaded(true);
        dailyDateRef.current = td.dateKey;
        dailyTakedownsRef.current = td.count;
        setDailyTakedownsUsed(td.count);
        setAuthError('');
        void loadSessions(nextUser.uid);
        void loadLeaderboard();
        void loadMyOrders(nextUser.uid);
        void loadLetters(nextUser.uid);
        if (nextUser.email === SELLER_PAYOUT_EMAIL && nextUser.emailVerified) {
          void loadOwnerOrders();
          void loadOwnerPlayers();
          void checkEmailDeliveryStatus().then((status) => setOwnerEmailConfigured(status));
        } else {
          setOwnerOrders([]);
          setOwnerPlayers([]);
          setOwnerTotalPlayers(0);
          setOwnerEmailConfigured(null);
        }
      } catch (err) {
        if (cancelled) return;
        const offline = isTransientFirestoreOfflineError(err);
        if (offline) {
          setAuthError('Connecting to server — waiting for a stable internet connection...');
          if (!isRetry && navigator.onLine !== false) {
            offlineRetryTimer = window.setTimeout(() => {
              if (!cancelled && auth.currentUser?.uid === nextUser.uid) {
                void loadSignedInAccount(nextUser, true);
              }
            }, 3000);
          }
        } else {
          console.error('Failed to initialize player profile:', err);
          setAuthError('Could not load your saved profile.');
        }
      } finally {
        if (!cancelled) setLicenseLoading(false);
      }
    };

    const handleOnline = () => {
      if (auth.currentUser && !cancelled) {
        void loadSignedInAccount(auth.currentUser, true);
      }
    };
    window.addEventListener('online', handleOnline);

    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (offlineRetryTimer !== null) {
        window.clearTimeout(offlineRetryTimer);
        offlineRetryTimer = null;
      }
      if (nextUser) {
        await loadSignedInAccount(nextUser);
      } else {
        setProfile(null);
        setLicense(null);
        setSessions([]);
        setMyOrders([]);
        setOwnerOrders([]);
        setOwnerPlayers([]);
        setOwnerTotalPlayers(0);
        setOwnerEmailConfigured(null);
        setLetters([]);
        setLettersOpen(false);
      }
    });
    void loadLeaderboard();
    void loadRecentApprovals();
    return () => {
      cancelled = true;
      window.removeEventListener('online', handleOnline);
      if (offlineRetryTimer !== null) {
        window.clearTimeout(offlineRetryTimer);
      }
      unsub();
    };
  }, [loadLeaderboard, loadLetters, loadMyOrders, loadOwnerOrders, loadOwnerPlayers, loadRecentApprovals, loadSessions, loadUpiConfig, syncServerClock]);

  // Live 30-day monthly subscription countdown anchored to server purchasedAt timestamp
  useEffect(() => {
    if (!license || license.edition !== 'trial' || !license.expiresAtMs) {
      setTrialRemainingSec(null);
      return;
    }
    const expiresAt = license.expiresAtMs;
    const tick = () => {
      const rem = Math.max(0, Math.floor((expiresAt - getServerNowMs()) / 1000));
      setTrialRemainingSec(rem);
      if (rem <= 0 && isPlayingView) {
        engineRef.current?.pauseGame();
        setIsPlayingView(false);
        setPurchasePlan('full');
        setPurchaseError('');
        setPurchaseOpen(true);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [license, isPlayingView, getServerNowMs]);

  // Initialize Canvas Game Engine once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new SunlineEngine(canvas, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onFeedEvent: (item) =>
        setFeed((prev) => [...prev.slice(-4), item]),
      onProgressSave: (delta) => {
        const currentProfile = profileRef.current;
        if (currentProfile) {
          const cashChanged = delta.cash !== currentProfile.cash;
          const updated: PlayerProfile = {
            ...currentProfile,
            cash: delta.cash,
            score: delta.score,
            respect: delta.respect,
            heistsCompleted: delta.heistsCompleted,
            escapesCompleted: delta.escapesCompleted,
          };
          setProfile(updated);
          profileRef.current = updated;
          if (saveTimeoutRef.current !== null) {
            window.clearTimeout(saveTimeoutRef.current);
            saveTimeoutRef.current = null;
          }
          // Save money wallet changes straight to the server immediately; debounce non-cash stats
          if (cashChanged) {
            void savePlayerProgress(updated).catch(() => {});
          } else {
            saveTimeoutRef.current = window.setTimeout(() => {
              void savePlayerProgress(updated).catch(() => {});
            }, 1200);
          }
        } else {
          setLocalCash(delta.cash);
        }
      },
      onRunEnded: (summary: {
        cashEarned: number;
        scoreEarned: number;
        heistsDone: number;
        maxWanted: number;
        durationSec: number;
        vehicle: VehicleId;
        controlUsed: ControlUsed;
      }) => {
        const currentProfile = profileRef.current;
        if (currentProfile) {
          void savePlayerProgress(currentProfile)
            .then(() => recordGameSession(currentProfile, summary))
            .then(() => {
              void loadSessions(currentProfile.uid);
              void loadLeaderboard();
            })
            .catch(() => {});
        }
      },
      onPvpTakedown: () => {
        const serverToday = getServerDateKey();
        const rolledOver = serverToday !== dailyDateRef.current;
        const baseCount = rolledOver ? 0 : dailyTakedownsRef.current;
        dailyDateRef.current = serverToday;
        const optimistic = Math.min(DAILY_TAKEDOWN_LIMIT, baseCount + 1);
        dailyTakedownsRef.current = optimistic;
        setDailyTakedownsUsed(optimistic);
        const uid = userUidRef.current;
        if (uid) {
          void saveDailyTakedowns(uid, serverToday, optimistic)
            .then((saved) => {
              const sameDay = saved.dateKey === dailyDateRef.current;
              dailyDateRef.current = saved.dateKey;
              dailyTakedownsRef.current = sameDay
                ? Math.max(dailyTakedownsRef.current, saved.count)
                : saved.count;
              setDailyTakedownsUsed(dailyTakedownsRef.current);
            })
            .catch(() => {
              // Logged by handleFirestoreError; re-sync on next launch
            });
        }
      },
    });

    engineRef.current = engine;
    engine.seedTaskStats(extraStatsRef.current);
    try {
      const savedCam = window.localStorage.getItem('sunline_camera_mode');
      if (savedCam === 'fixed' || savedCam === 'rotate') {
        engine.setCameraMode(savedCam);
      }
    } catch {
      // Ignore storage restrictions
    }
    engine.start();

    // Auto-enable touch joystick on touch-capable small viewports
    if (window.matchMedia('(pointer: coarse)').matches) {
      setShowVirtualJoystick(true);
    }

    return () => {
      if (saveTimeoutRef.current !== null) {
        window.clearTimeout(saveTimeoutRef.current);
      }
      engine.destroy();
      engineRef.current = null;
    };
  }, [loadLeaderboard, loadSessions]);

  // Attach minimap canvas whenever entering play mode
  useEffect(() => {
    engineRef.current?.setMinimapCanvas(isPlayingView ? minimapRef.current : null);
  }, [isPlayingView]);

  // Sync player identity, locked gender & garage selection into running game engine
  useEffect(() => {
    if (!engineRef.current) return;
    if (profile) {
      engineRef.current.setPlayerIdentity({
        name: profile.displayName,
        gender: profile.gender ?? 'male',
        identityLocked: Boolean(profile.identityLocked),
        cash: profile.cash,
        score: profile.score,
        respect: profile.respect,
        heistsCompleted: profile.heistsCompleted,
        escapesCompleted: profile.escapesCompleted,
        selectedVehicle: profile.selectedVehicle,
        selectedPaint: profile.selectedPaint,
        isFounder: license?.edition === 'full',
      });
    } else {
      engineRef.current.setPlayerIdentity({
        name: 'Guest Driver',
        gender: 'male',
        identityLocked: false,
        cash: localCash,
        score: 0,
        respect: 0,
        heistsCompleted: 0,
        escapesCompleted: 0,
        selectedVehicle: localVehicle,
        selectedPaint: localPaint,
        isFounder: false,
      });
    }
  }, [profile, license, localCash, localVehicle, localPaint]);

  const handleSignIn = async () => {
    setAuthBusy(true);
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Google sign-in failed. Please allow popups and try again.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setLicense(null);
    setMyOrders([]);
    setOwnerOrders([]);
    setIsPlayingView(false);
  };

  const handleOpenPurchase = (plan: LicenseEdition = 'trial') => {
    setPurchasePlan(plan);
    setPurchaseError('');
    setPurchaseOpen(true);
    void loadUpiConfig();
    if (user) {
      void loadMyOrders(user.uid);
    }
  };

  const handleSubmitUpiPayment = async (
    edition: LicenseEdition,
    orderCode: string,
    utr: string
  ) => {
    if (!user || !profile) {
      setPurchaseError('Please sign in with your Gmail account first.');
      return;
    }
    setPurchaseBusy(true);
    setPurchaseError('');
    try {
      const order = await submitUpiPaymentRequest(user, edition, profile, orderCode, utr);
      trackPurchaseSubmitted(order.edition, order.orderCode, order.amountInr);
      setMyOrders((prev) => [order, ...prev]);
      if (user.email === SELLER_PAYOUT_EMAIL && user.emailVerified) {
        void loadOwnerOrders();
      }
    } catch (err) {
      setPurchaseError(
        err instanceof Error ? err.message : 'Could not submit payment proof. Please try again.'
      );
    } finally {
      setPurchaseBusy(false);
    }
  };

  const handleRefreshAccessStatus = async () => {
    if (!user) return;
    setLicenseLoading(true);
    try {
      const [lic, orders] = await Promise.all([
        fetchGameLicense(user.uid),
        fetchMyOrders(user.uid),
      ]);
      setLicense(resolveOwnerFounderLicense(user, lic));
      setMyOrders(orders);
      void loadLetters(user.uid);
    } catch {
      // Logged in handleFirestoreError
    } finally {
      setLicenseLoading(false);
    }
  };

  const handleSaveUpiConfig = async (input: {
    upiId: string;
    payeeName: string;
    note: string;
    qrImageDataUrl?: string;
  }) => {
    setUpiSaveBusy(true);
    setUpiSaveError('');
    setUpiSaveMessage('');
    try {
      const saved = await saveStoreUpiConfig(input);
      setUpiConfig(saved);
      setUpiSaveMessage('Payment QR & UPI details saved and live on checkout.');
    } catch (err) {
      setUpiSaveError(err instanceof Error ? err.message : 'Could not save payment details.');
    } finally {
      setUpiSaveBusy(false);
    }
  };

  const handleApproveOrder = async (order: SaleOrder) => {
    setOwnerActionBusyId(order.id);
    setUpiSaveMessage('');
    setUpiSaveError('');
    try {
      await approveUpiOrder(order);
      const emailResult = await sendPurchaseVerifiedEmail(order);
      if (emailResult.sent) {
        setUpiSaveMessage(`Approved ${order.orderCode} & emailed receipt to ${order.buyerEmail}.`);
      } else if (!emailResult.configured) {
        setOwnerEmailConfigured(false);
        setUpiSaveMessage(
          `Approved ${order.orderCode} (in-app letter sent). Add SMTP_USER & SMTP_PASS to also send real emails.`
        );
      } else if (emailResult.alreadySent) {
        setUpiSaveMessage(`Approved ${order.orderCode} (verification email already sent).`);
      } else {
        setUpiSaveError(
          `Approved ${order.orderCode}, but could not send email to ${order.buyerEmail}. Check SMTP settings.`
        );
      }
      await Promise.all([loadOwnerOrders(), loadRecentApprovals()]);
      if (user && order.buyerUid === user.uid) {
        void handleRefreshAccessStatus();
      }
    } catch (err) {
      setUpiSaveError(err instanceof Error ? err.message : 'Failed to approve order.');
    } finally {
      setOwnerActionBusyId(null);
    }
  };

  const handleRejectOrder = async (order: SaleOrder) => {
    setOwnerActionBusyId(order.id);
    try {
      await rejectUpiOrder(order);
      await loadOwnerOrders();
      if (user && order.buyerUid === user.uid) {
        void handleRefreshAccessStatus();
      }
    } catch (err) {
      setUpiSaveError(err instanceof Error ? err.message : 'Failed to reject order.');
    } finally {
      setOwnerActionBusyId(null);
    }
  };

  const hasValidPlayAccess = Boolean(
    user &&
      license &&
      (license.edition === 'full' ||
        (license.expiresAtMs !== null && license.expiresAtMs > getServerNowMs()))
  );

  const freePlayRemainingSec = Math.max(0, FREE_PLAY_DURATION_SEC - freePlayUsedSec);
  const dailyLivesLeft = Math.max(0, DAILY_TAKEDOWN_LIMIT - dailyTakedownsUsed);
  const isDailyLocked = dailyLivesLeft <= 0;

  // Countdown tick while a logged-in non-paid user is actively playing daily free play time (server-time IST, always open 24/7)
  useEffect(() => {
    if (!isFreePlaySession || !isPlayingView || hasValidPlayAccess || hud.phase !== 'PLAYING') {
      return;
    }
    const timer = window.setInterval(() => {
      const serverToday = getServerDateKey();
      if (serverToday !== freePlayDateRef.current) {
        freePlayDateRef.current = serverToday;
        freePlayUsedRef.current = 0;
        lastSyncedFreePlayRef.current = 0;
        setFreePlayUsedSec(0);
      }
      const next = Math.min(FREE_PLAY_DURATION_SEC, freePlayUsedRef.current + 1);
      freePlayUsedRef.current = next;
      setFreePlayUsedSec(next);
      if (next - lastSyncedFreePlayRef.current >= 15) {
        flushFreePlayUsage(false);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isFreePlaySession, isPlayingView, hasValidPlayAccess, hud.phase, flushFreePlayUsage, getServerDateKey]);

  // End active free play session cleanly as soon as today's 30-minute allowance is used up
  useEffect(() => {
    if (
      !isFreePlaySession ||
      !isPlayingView ||
      hasValidPlayAccess ||
      freePlayUsedSec < FREE_PLAY_DURATION_SEC
    ) {
      return;
    }
    flushFreePlayUsage(true);
    setIsFreePlaySession(false);
    setIsPlayingView(false);
    engineRef.current?.pauseGame();
    setFreePlayNotice(
      `Today's 30 minutes of free play are used! Next 30 free minutes unlock at 12:00 AM IST (${resetInText}), or upgrade to play anytime.`
    );
    setPurchasePlan('trial');
    setPurchaseError('');
    setPurchaseOpen(true);
  }, [isFreePlaySession, isPlayingView, hasValidPlayAccess, freePlayUsedSec, flushFreePlayUsage, resetInText]);

  const handleStartFreePlay = async () => {
    if (!user) {
      void handleSignIn();
      return;
    }
    if (hasValidPlayAccess) {
      handleLaunchGame();
      return;
    }
    // Always re-sync authoritative server clock + latest Firestore record before entering
    const serverToday = await syncServerClock();
    const rolledOver = serverToday !== freePlayDateRef.current;
    let latestUsed = rolledOver ? 0 : freePlayUsedRef.current;
    try {
      const latest = await fetchDailyFreePlay(user.uid, serverToday);
      latestUsed = rolledOver || latest.dateKey !== freePlayDateRef.current
        ? latest.usedSec
        : Math.max(latestUsed, latest.usedSec);
      freePlayDateRef.current = latest.dateKey;
      freePlayUsedRef.current = latestUsed;
      lastSyncedFreePlayRef.current = latest.usedSec;
      setFreePlayUsedSec(latestUsed);
      setFreePlayLoaded(true);
    } catch {
      if (!freePlayLoaded) {
        setFreePlayNotice('Could not verify your daily free play status. Please try again in a moment.');
        return;
      }
    }
    if (latestUsed >= FREE_PLAY_DURATION_SEC) {
      setFreePlayNotice(
        `You have used today's 30 free minutes! Next refill is at 12:00 AM IST (${resetInText}), or upgrade for unlimited 24/7 play.`
      );
      document.getElementById('free-play')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    // Also re-sync server-backed daily takedowns (30/day IST) before launching
    let latestTakedowns = serverToday !== dailyDateRef.current ? 0 : dailyTakedownsRef.current;
    try {
      const td = await fetchDailyTakedowns(user.uid, serverToday);
      latestTakedowns =
        serverToday !== dailyDateRef.current || td.dateKey !== dailyDateRef.current
          ? td.count
          : Math.max(latestTakedowns, td.count);
      dailyDateRef.current = td.dateKey;
      dailyTakedownsRef.current = latestTakedowns;
      setDailyTakedownsUsed(latestTakedowns);
    } catch {
      // Keep current in-memory value on transient failure
    }
    if (latestTakedowns >= DAILY_TAKEDOWN_LIMIT) {
      setDailyResetNotice(
        `Daily takedown limit reached (${DAILY_TAKEDOWN_LIMIT}/${DAILY_TAKEDOWN_LIMIT}). Come back tomorrow to play again — unlocks at 12:00 AM IST (${resetInText}).`
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setFreePlayNotice('');
    setDailyResetNotice('');
    setIsFreePlaySession(true);
    setPurchaseOpen(false);
    setIsPlayingView(true);
    window.scrollTo({ top: 0, behavior: 'instant' });
    engineRef.current?.startGame();
  };

  const handleLaunchGame = (enableVirtualJoystick?: boolean) => {
    // Enforce Gmail sign-in + active monthly/full license before full unlimited play
    if (!hasValidPlayAccess) {
      setPendingJoystick(enableVirtualJoystick);
      setPurchasePlan(license?.edition === 'trial' ? 'full' : 'trial');
      setPurchaseError('');
      setPurchaseOpen(true);
      return;
    }
    // Always re-sync authoritative server clock + takedowns before full play launch
    if (user) {
      void syncServerClock().then(async (serverToday) => {
        try {
          const td = await fetchDailyTakedowns(user.uid, serverToday);
          const mergedCount =
            serverToday !== dailyDateRef.current || td.dateKey !== dailyDateRef.current
              ? td.count
              : Math.max(dailyTakedownsRef.current, td.count);
          dailyDateRef.current = td.dateKey;
          dailyTakedownsRef.current = mergedCount;
          setDailyTakedownsUsed(mergedCount);
          if (mergedCount >= DAILY_TAKEDOWN_LIMIT) {
            setIsPlayingView(false);
            engineRef.current?.pauseGame();
            setDailyResetNotice(
              `Daily takedown limit reached (${DAILY_TAKEDOWN_LIMIT}/${DAILY_TAKEDOWN_LIMIT}). Come back tomorrow to play again — unlocks at 12:00 AM IST (${resetInText}).`
            );
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        } catch {
          // Keep current state on transient failure
        }
      });
    }
    if (isDailyLocked) {
      setDailyResetNotice(
        `Daily takedown limit reached (${DAILY_TAKEDOWN_LIMIT}/${DAILY_TAKEDOWN_LIMIT}). Come back tomorrow to play again — unlocks at 12:00 AM IST (${resetInText}).`
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setDailyResetNotice('');
    setFreePlayNotice('');
    setIsFreePlaySession(false);
    const useJoy = enableVirtualJoystick ?? pendingJoystick;
    setPendingJoystick(undefined);
    if (typeof useJoy === 'boolean') {
      setShowVirtualJoystick(useJoy);
    }
    setPurchaseOpen(false);
    setIsPlayingView(true);
    window.scrollTo({ top: 0, behavior: 'instant' });
    engineRef.current?.startGame();
  };

  const handleExitToSite = () => {
    if (isFreePlaySession) {
      flushFreePlayUsage(true);
    }
    engineRef.current?.pauseGame();
    setIsPlayingView(false);
    setIsFreePlaySession(false);
    void loadLeaderboard();
  };

  const handleSelectOrBuyVehicle = async (id: VehicleId) => {
    const spec = VEHICLE_SPECS[id];
    if (profile) {
      const already = profile.unlockedVehicles.includes(id);
      if (!already && profile.cash < spec.price) return;
      const nextCash = already ? profile.cash : profile.cash - spec.price;
      const nextUnlocked = already ? profile.unlockedVehicles : [...profile.unlockedVehicles, id];
      const nextProfile: PlayerProfile = {
        ...profile,
        cash: nextCash,
        selectedVehicle: id,
        unlockedVehicles: nextUnlocked,
      };
      setProfile(nextProfile);
      await saveGarageSelection(profile.uid, id, profile.selectedPaint, nextUnlocked, nextCash).catch(() => {});
    } else {
      const already = localUnlocked.includes(id);
      if (!already && localCash < spec.price) return;
      if (!already) {
        setLocalCash((c) => c - spec.price);
        setLocalUnlocked((prev) => [...prev, id]);
      }
      setLocalVehicle(id);
    }
  };

  const handleSelectPaint = async (hex: string) => {
    const swatch = PAINT_SWATCHES.find((s) => s.hex.toLowerCase() === hex.toLowerCase());
    if (swatch?.founderOnly && license?.edition !== 'full') {
      setPurchasePlan('full');
      setPurchaseError('');
      setPurchaseOpen(true);
      return;
    }
    if (profile) {
      const nextProfile: PlayerProfile = { ...profile, selectedPaint: hex };
      setProfile(nextProfile);
      await saveGarageSelection(
        profile.uid,
        profile.selectedVehicle,
        hex,
        profile.unlockedVehicles,
        profile.cash
      ).catch(() => {});
    } else {
      setLocalPaint(hex);
    }
  };

  const handleCycleTime = (next: TimeOfDay) => {
    engineRef.current?.setTimeOfDay(next);
  };

  const handleToggleCameraMode = () => {
    const next = engineRef.current?.toggleCameraMode();
    if (next) {
      try {
        window.localStorage.setItem('sunline_camera_mode', next);
      } catch {
        // Ignore storage restrictions
      }
    }
  };

  const handleToggleMute = () => {
    engineRef.current?.toggleMute();
  };

  const mergedTaskStats: TaskProgressStats = {
    heists: Math.max(profile?.heistsCompleted ?? 0, hud.taskStats.heists),
    escapes: Math.max(profile?.escapesCompleted ?? 0, hud.taskStats.escapes),
    driftPoints: Math.max(savedExtraStats.driftPoints, hud.taskStats.driftPoints),
    takedowns: Math.max(savedExtraStats.takedowns, hud.taskStats.takedowns),
    topSpeedMph: Math.max(savedExtraStats.topSpeedMph, hud.taskStats.topSpeedMph),
  };

  const handleClaimTask = (taskId: string) => {
    const task = GAME_TASKS.find((t) => t.id === taskId);
    if (!task || claimedIdsRef.current.includes(taskId)) return;
    if (mergedTaskStats[task.metric] < task.target) return;

    const nextClaimed = [...claimedIdsRef.current, taskId];
    claimedIdsRef.current = nextClaimed;
    setClaimedTaskIds(nextClaimed);
    saveStoredTaskData(user?.uid, {
      claimedIds: nextClaimed,
      ...extraStatsRef.current,
    });

    if (engineRef.current) {
      engineRef.current.awardTaskReward({
        title: task.title,
        cash: task.rewardCash,
        score: task.rewardScore,
        respect: task.rewardRespect,
      });
    } else if (profileRef.current) {
      const updated: PlayerProfile = {
        ...profileRef.current,
        cash: profileRef.current.cash + task.rewardCash,
        score: profileRef.current.score + task.rewardScore,
        respect: profileRef.current.respect + task.rewardRespect,
      };
      setProfile(updated);
      profileRef.current = updated;
      void savePlayerProgress(updated).catch(() => {});
    } else {
      setLocalCash((c) => c + task.rewardCash);
    }
  };

  const handleLockIdentity = useCallback(
    async (input: { name: string; gender: PlayerGender }) => {
      if (!profileRef.current) return;
      setIdentityLockBusy(true);
      setIdentityLockError('');
      try {
        const locked = await lockPlayerIdentity(
          profileRef.current,
          input.name,
          input.gender
        );
        setProfile(locked);
        profileRef.current = locked;
      } catch (err) {
        const raw = err instanceof Error ? err.message : 'Could not save your permanent player ID.';
        setIdentityLockError(raw.startsWith('{') ? 'Could not save your permanent player ID. Please verify your email and try again.' : raw);
      } finally {
        setIdentityLockBusy(false);
      }
    },
    []
  );

  const activeVehicle = profile?.selectedVehicle ?? localVehicle;
  const activePaint = profile?.selectedPaint ?? localPaint;
  const activeUnlocked = profile?.unlockedVehicles ?? localUnlocked;
  const activeDriverName = profile?.displayName ?? 'Guest Driver';
  const activePlayerGender: PlayerGender = profile?.gender ?? 'male';
  const isIdentityLocked = Boolean(profile?.identityLocked);

  return (
    <div className="min-h-screen bg-[#0B0F14] text-[#F1F5F9]">
      {/* Live Open-World Game Canvas (stays mounted so WebSocket & city stay warm) */}
      <canvas
        ref={canvasRef}
        className={`fixed inset-0 h-full w-full block ${
          isPlayingView ? 'z-10 opacity-100 pointer-events-auto' : '-z-10 opacity-0 pointer-events-none'
        }`}
      />

      {/* Active Play Mode HUD & Virtual Joystick */}
      {isPlayingView && (
        <>
          <GameHud
            hud={hud}
            minimapRef={minimapRef}
            feed={feed}
            showVirtualJoystick={showVirtualJoystick}
            trialRemainingSec={trialRemainingSec}
            freePlayRemainingSec={isFreePlaySession && !hasValidPlayAccess ? freePlayRemainingSec : null}
            dailyLivesLeft={dailyLivesLeft}
            dailyLimit={DAILY_TAKEDOWN_LIMIT}
            resetInText={resetInText}
            onToggleVirtualJoystick={() => setShowVirtualJoystick((v) => !v)}
            onToggleCameraMode={handleToggleCameraMode}
            onToggleGuardMode={() => engineRef.current?.toggleGuardMode()}
            onToggleMute={handleToggleMute}
            onCycleTime={handleCycleTime}
            onPause={() => engineRef.current?.pauseGame()}
            onResume={() => engineRef.current?.resumeGame()}
            onRespawn={() => {
              if (!isDailyLocked) engineRef.current?.resetRun();
            }}
            onExitToSite={handleExitToSite}
            onPayPoliceFine={() => engineRef.current?.payPoliceFine()}
            onSurrenderPolice={() => engineRef.current?.surrenderToPolice()}
            onRefusePolice={() => engineRef.current?.refusePoliceStop()}
            onCancelRace={() => engineRef.current?.cancelRace()}
            claimedTaskIds={claimedTaskIds}
            onClaimTask={handleClaimTask}
          />
          {showVirtualJoystick && hud.phase === 'PLAYING' && engineRef.current && (
            <VirtualJoystick
              virtualRef={engineRef.current.input.virtual}
              inVehicle={hud.inVehicle}
              canEnterVehicle={hud.canEnterVehicle}
              onEnterExit={() => engineRef.current?.input.triggerVirtualEnter()}
            />
          )}
        </>
      )}

      {/* Website View (Hero + Garage + Controls + Districts + Leaderboard) */}
      {!isPlayingView && (
        <div className="relative z-10">
          {/* 3-Zone Top Bar Contract */}
          <header className="sticky top-0 z-30 bg-[#0B0F14]/88 backdrop-blur-md border-b border-white/8">
            <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
              {/* Zone 1: Single wordmark */}
              <a
                href="#top"
                className="font-display text-2xl font-bold tracking-tight text-[#F1F5F9] whitespace-nowrap shrink-0"
              >
                Sunline City
              </a>

              {/* Zone 2: Clean single-line text nav links */}
              <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#9AA7B8]">
                <a href="#free-play" className="text-[#6EE7B7] hover:text-[#A7F3D0] transition-colors whitespace-nowrap shrink-0">
                  Free Play
                </a>
                {user && (
                  <a href="#buy" className="hover:text-[#F1F5F9] transition-colors whitespace-nowrap shrink-0">
                    Buy Game
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => handleOpenInfoPage('guide')}
                  className="hover:text-[#F1F5F9] transition-colors whitespace-nowrap shrink-0"
                >
                  Guide
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenInfoPage('tasks')}
                  className="hover:text-[#F1F5F9] transition-colors whitespace-nowrap shrink-0"
                >
                  Tasks
                </button>
                <a href="#garage" className="hover:text-[#F1F5F9] transition-colors whitespace-nowrap shrink-0">
                  Garage
                </a>
                <button
                  type="button"
                  onClick={() => handleOpenInfoPage('controls')}
                  className="hover:text-[#F1F5F9] transition-colors whitespace-nowrap shrink-0"
                >
                  Controls
                </button>
                <a href="#leaderboard" className="hover:text-[#F1F5F9] transition-colors whitespace-nowrap shrink-0">
                  Leaderboard
                </a>
              </nav>

              {/* Zone 3: Single primary action */}
              <div className="flex items-center gap-3 shrink-0">
                {user ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setLettersOpen(true);
                        void loadLetters(user.uid);
                      }}
                      className="relative p-2 text-[#CBD5E1] hover:text-white bg-[#18212D] hover:bg-[#243245] border border-white/12 rounded-md transition-colors shrink-0"
                      title="Player Letters"
                      aria-label="Open player letters"
                    >
                      <Mail className="w-4 h-4" />
                      {letters.some((l) => !l.isRead) && (
                        <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#34D399] text-[#052E16] text-[10px] font-extrabold leading-4 text-center tabular-nums">
                          {letters.filter((l) => !l.isRead).length}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="px-4 py-2 text-xs font-semibold text-[#F1F5F9] bg-[#18212D] hover:bg-[#243245] border border-white/12 rounded-md flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                    >
                      <span className="max-w-[120px] truncate">{profile?.displayName || user.email || 'Signed In'}</span>
                      <LogOut className="w-3.5 h-3.5 text-[#9AA7B8]" />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={authBusy || !authReady}
                    onClick={handleSignIn}
                    className="px-4 py-2 text-xs font-semibold text-[#0B0F14] bg-[#F1F5F9] hover:bg-white rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    {authBusy ? 'Signing in...' : 'Sign in with Gmail'}
                  </button>
                )}
              </div>
            </div>
          </header>

          {/* Hero Section */}
          <section id="top" className="relative min-h-[580px] lg:min-h-[680px] flex items-center overflow-hidden bg-[#0B0F14]">
            <img
              src={IMG_HERO}
              alt="Sunline City golden-hour coastal skyline and sports coupe drifting along the oceanfront boulevard"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0B0F14]/95 via-[#0B0F14]/70 to-[#0B0F14]/15" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F14] via-transparent to-[#0B0F14]/35" />

            <div className="relative max-w-6xl mx-auto px-6 py-20 w-full">
              <div className="max-w-2xl space-y-6">
                <div className="inline-flex flex-wrap items-center gap-x-3 gap-y-1.5 border-l-2 border-[#E85D2A] pl-3.5 py-0.5">
                  <span className="font-display text-base sm:text-lg font-extrabold uppercase tracking-[0.14em] text-[#F3DF9A]">
                    Multiplayer Open World Game
                  </span>
                  <span aria-hidden="true" className="text-white/30">·</span>
                  <span className="text-xs sm:text-sm font-semibold text-[#34D399] tabular-nums">
                    {hud.onlineCount} {hud.onlineCount === 1 ? 'player' : 'players'} online
                  </span>
                  <span aria-hidden="true" className="text-white/30 hidden sm:inline">·</span>
                  <span className="text-xs sm:text-sm font-medium text-[#CBD5E1] hidden sm:inline">
                    Live Browser Lobby
                  </span>
                </div>

                <h1
                  className="font-display text-5xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-white leading-[0.98]"
                  style={{ textWrap: 'balance' }}
                >
                  Live <span className="text-[#F3DF9A]">Multiplayer Open World Game</span> in Your Browser
                </h1>

                <div className="max-w-xl rounded-lg bg-[#0B0F14]/78 backdrop-blur-md border border-[#D4AF37]/35 px-4 py-3.5 sm:px-5 sm:py-4 space-y-2.5 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.75)]">
                  <p className="text-sm sm:text-base text-[#F1F5F9] leading-snug">
                    <strong className="text-[#FF8A5B] uppercase tracking-wide text-xs sm:text-sm font-extrabold mr-1.5">Multiplayer:</strong>
                    Play live with <strong className="text-white">real people</strong> in the same city — not just against bots.
                  </p>
                  <p className="text-sm sm:text-base text-[#F1F5F9] leading-snug">
                    <strong className="text-[#F6E2A2] uppercase tracking-wide text-xs sm:text-sm font-extrabold mr-1.5">Open World:</strong>
                    No fixed track — <strong className="text-white">drive anywhere</strong> across 4 districts, steal cars, pull off heists &amp; escape police chases.
                  </p>
                  <p className="text-xs text-[#CBD5E1] pt-1.5 border-t border-white/10">
                    No download needed · Separate Move stick, 360° Aim &amp; Fire stick, keyboard &amp; USB controller.
                  </p>
                </div>

                {/* Eye-Catching Daily 30-Minute Free Play Offer (Always Available 24/7) */}
                {!hasValidPlayAccess && (
                  <a
                    href="#free-play"
                    className="group inline-flex flex-wrap items-center gap-x-3 gap-y-1 max-w-xl rounded-lg border-2 border-[#34D399]/75 bg-gradient-to-r from-[#052E16]/92 via-[#064E3B]/88 to-[#1F2937]/88 px-4 py-3 shadow-[0_14px_34px_-10px_rgba(52,211,153,0.48)] hover:border-[#6EE7B7] transition-all"
                  >
                    <span className="font-mono-num text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#052E16] bg-[#34D399] px-2 py-0.5 rounded">
                      FREE DAILY
                    </span>
                    <span className="text-sm sm:text-base font-extrabold text-white leading-tight">
                      <span className="text-[#6EE7B7]">30 Minutes Free</span> Every Day
                    </span>
                    <span className="text-xs font-medium text-[#D1FAE5]">
                      · Always available 24/7 (no time window)
                    </span>
                  </a>
                )}

                {authError && (
                  <p className="text-xs text-[#FCA5A5] bg-[#7F1D1D]/40 border border-[#EF4444]/40 px-3 py-2 rounded-md">
                    {authError}
                  </p>
                )}

                {dailyResetNotice && (
                  <p className="text-xs text-[#FCA5A5] bg-[#7F1D1D]/45 border border-[#EF4444]/45 px-3.5 py-2.5 rounded-md max-w-xl">
                    {dailyResetNotice}
                  </p>
                )}

                {freePlayNotice && (
                  <p className="text-xs text-[#FECACA] bg-[#7F1D1D]/45 border border-[#EF4444]/45 px-3.5 py-2.5 rounded-md max-w-xl">
                    {freePlayNotice}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  {hasValidPlayAccess ? (
                    isDailyLocked ? (
                      <div className="px-6 py-3 bg-[#121821]/90 border border-[#EF4444]/45 text-[#FCA5A5] text-sm font-semibold rounded-md flex items-center gap-2 whitespace-nowrap">
                        <Lock className="w-4 h-4" />
                        Locked Today (0/{DAILY_TAKEDOWN_LIMIT}) · Back in {resetInText}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleLaunchGame()}
                        className="px-6 py-3 bg-[#E85D2A] hover:bg-[#F26E3C] text-white text-sm font-semibold rounded-md flex items-center gap-2 transition-colors whitespace-nowrap"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        Play Online
                      </button>
                    )
                  ) : !user ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={authBusy || !authReady}
                        onClick={handleSignIn}
                        className="px-6 py-3 bg-[#34D399] hover:bg-[#4ADE80] text-[#052E16] text-sm font-extrabold rounded-md flex items-center gap-2 transition-colors whitespace-nowrap shadow-[0_10px_28px_-6px_rgba(52,211,153,0.45)] disabled:opacity-60"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        {authBusy ? 'Starting...' : 'Play 30 Min Free Now'}
                      </button>
                      <span className="text-xs sm:text-sm text-[#CBD5E1] font-medium">
                        No download · Free every day · Always open 24/7
                      </span>
                    </div>
                  ) : (
                    <>
                      {freePlayRemainingSec > 0 && (
                        <button
                          type="button"
                          onClick={handleStartFreePlay}
                          className="px-5 py-3 bg-[#34D399] hover:bg-[#4ADE80] text-[#052E16] text-sm font-bold rounded-md flex items-center gap-2 transition-colors whitespace-nowrap tabular-nums"
                        >
                          <Play className="w-4 h-4 fill-current" />
                          Play Free ({formatFreePlayClock(freePlayRemainingSec)})
                        </button>
                      )}
                      {license?.edition === 'trial' && trialRemainingSec !== null && trialRemainingSec > 0 ? (
                        <button
                          type="button"
                          disabled={licenseLoading}
                          onClick={() => handleOpenPurchase('full')}
                          className="group relative overflow-hidden px-6 py-3 bg-gradient-to-b from-[#F6E2A2] via-[#D9B146] to-[#A67C1E] text-[#120D02] border border-[#FCEEC1]/80 text-sm font-extrabold tracking-wide rounded-md flex items-center gap-2 transition-all duration-300 hover:brightness-110 hover:-translate-y-0.5 active:translate-y-0 shadow-[inset_0_1px_0_rgba(255,250,224,0.85),inset_0_-1px_0_rgba(102,68,8,0.45),0_10px_28px_-6px_rgba(212,175,55,0.55)] whitespace-nowrap disabled:opacity-70"
                        >
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/45 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-[320%]"
                          />
                          <Crown className="w-4 h-4 relative z-10 stroke-[2.2]" />
                          <span className="relative z-10">Founders Edition</span>
                          <span className="relative z-10 font-mono-num font-bold pl-2 border-l border-[#120D02]/25">
                            ₹{GAME_PRICE_INR}
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={licenseLoading}
                          onClick={() => handleOpenPurchase('trial')}
                          className="px-6 py-3 bg-[#E85D2A] hover:bg-[#F26E3C] text-white text-sm font-semibold rounded-md flex items-center gap-2 transition-colors whitespace-nowrap disabled:opacity-70"
                        >
                          <Lock className="w-4 h-4" />
                          {licenseLoading
                            ? 'Checking license...'
                            : license?.edition === 'trial'
                            ? `Renew Monthly Subscription (₹${GAME_TRIAL_PRICE_INR}/mo)`
                            : `Monthly Subscription (₹${GAME_TRIAL_PRICE_INR}/mo)`}
                        </button>
                      )}
                      {!license && (
                        <button
                          type="button"
                          onClick={() => handleOpenPurchase('full')}
                          className="group relative overflow-hidden px-6 py-3 bg-gradient-to-b from-[#F6E2A2] via-[#D9B146] to-[#A67C1E] text-[#120D02] border border-[#FCEEC1]/80 text-sm font-extrabold tracking-wide rounded-md flex items-center gap-2 transition-all duration-300 hover:brightness-110 hover:-translate-y-0.5 active:translate-y-0 shadow-[inset_0_1px_0_rgba(255,250,224,0.85),inset_0_-1px_0_rgba(102,68,8,0.45),0_10px_28px_-6px_rgba(212,175,55,0.55)] whitespace-nowrap"
                        >
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/45 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-[320%]"
                          />
                          <Crown className="w-4 h-4 relative z-10 stroke-[2.2]" />
                          <span className="relative z-10">Founders Edition</span>
                          <span className="relative z-10 font-mono-num font-bold pl-2 border-l border-[#120D02]/25">
                            ₹{GAME_PRICE_INR}
                          </span>
                        </button>
                      )}
                    </>
                  )}
                </div>

                {/* Quick input indicator strip */}
                <div className="pt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#CBD5E1]/90">
                  <span className="flex items-center gap-1.5">
                    <Keyboard className="w-3.5 h-3.5 text-[#9AA7B8]" />
                    WASD / Arrows + Space Drift
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Gamepad2 className="w-3.5 h-3.5 text-[#9AA7B8]" />
                    {hud.gamepadConnected ? 'Controller detected' : 'Dual-stick touch & USB ready'}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Compact account stats strip below hero */}
          <div className="border-y border-white/8 bg-[#121821]/70">
            <div className="max-w-6xl mx-auto px-6 py-5 grid grid-cols-2 md:grid-cols-5 gap-6">
              <div>
                <div className="text-xs text-[#9AA7B8]">Game License</div>
                <button
                  type="button"
                  onClick={() => {
                    if (!user) {
                      void handleSignIn();
                      return;
                    }
                    handleOpenPurchase(
                      license?.edition === 'trial' && trialRemainingSec !== null && trialRemainingSec > 0
                        ? 'full'
                        : 'trial'
                    );
                  }}
                  className={`text-base font-semibold mt-0.5 text-left hover:underline tabular-nums ${
                    hasValidPlayAccess ? 'text-[#34D399]' : 'text-[#E5A93B]'
                  }`}
                >
                  {!user
                    ? '30 min FREE daily · Always open'
                    : license?.edition === 'full'
                    ? 'Founders Edition Active'
                    : license?.edition === 'trial' && trialRemainingSec !== null && trialRemainingSec > 0
                    ? `Monthly Subscription · ${formatPassRemaining(trialRemainingSec)} left`
                    : license?.edition === 'trial'
                    ? 'Monthly Subscription Expired'
                    : freePlayRemainingSec > 0
                    ? `Daily Free · ${formatFreePlayClock(freePlayRemainingSec)} left`
                    : `₹${GAME_TRIAL_PRICE_INR} / Month · ₹${GAME_PRICE_INR} Lifetime`}
                </button>
              </div>
              <div>
                <div className="text-xs text-[#9AA7B8]">Daily Takedowns</div>
                <div
                  className={`font-mono-num text-base font-semibold mt-0.5 ${
                    isDailyLocked
                      ? 'text-[#FCA5A5]'
                      : dailyLivesLeft === 1
                      ? 'text-[#E5A93B]'
                      : 'text-[#34D399]'
                  }`}
                >
                  {isDailyLocked
                    ? `0/${DAILY_TAKEDOWN_LIMIT} · Back tomorrow`
                    : `${dailyLivesLeft}/${DAILY_TAKEDOWN_LIMIT} lives left`}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#9AA7B8]">Banked Cash</div>
                <div className="font-mono-num text-base font-semibold text-[#34D399] mt-0.5">
                  ${(profile?.cash ?? localCash).toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#9AA7B8]">Leaderboard Score</div>
                <div className="font-mono-num text-base font-semibold text-[#F1F5F9] mt-0.5">
                  {(profile?.score ?? 0).toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#9AA7B8]">Heists Banked</div>
                <div className="font-mono-num text-base font-semibold text-[#E5A93B] mt-0.5">
                  {profile?.heistsCompleted ?? 0}
                </div>
              </div>
            </div>
          </div>

          <WebsiteSections
            profile={profile}
            isSignedIn={Boolean(user)}
            isStoreOwner={Boolean(user && user.email === SELLER_PAYOUT_EMAIL && user.emailVerified)}
            license={license}
            trialRemainingSec={trialRemainingSec}
            freePlayRemainingSec={freePlayRemainingSec}
            freePlayWindowOpen={freePlayWindowOpen}
            freePlayOpensInText={freePlayOpensInText}
            freePlayNotice={freePlayNotice}
            resetInText={resetInText}
            hasPaidPlayAccess={hasValidPlayAccess}
            upiConfig={upiConfig}
            myOrders={myOrders}
            ownerOrders={ownerOrders}
            ownerPlayers={ownerPlayers}
            ownerTotalPlayers={ownerTotalPlayers}
            ownerPlayersLoading={ownerPlayersLoading}
            recentApprovals={recentApprovals}
            ownerOrdersLoading={ownerOrdersLoading}
            ownerActionBusyId={ownerActionBusyId}
            upiSaveBusy={upiSaveBusy}
            upiSaveMessage={upiSaveMessage}
            upiSaveError={upiSaveError}
            ownerEmailConfigured={ownerEmailConfigured}
            localCash={localCash}
            selectedVehicle={activeVehicle}
            selectedPaint={activePaint}
            playerGender={activePlayerGender}
            activeDriverName={activeDriverName}
            isIdentityLocked={isIdentityLocked}
            unlockedVehicles={activeUnlocked}
            leaderboard={leaderboard}
            leaderboardLoading={leaderboardLoading}
            sessions={sessions}
            onlineCount={hud.onlineCount}
            botCount={hud.botCount}
            onRefreshLeaderboard={loadLeaderboard}
            onRefreshOrders={refreshOwnerPanel}
            onRefreshMyStatus={() => void handleRefreshAccessStatus()}
            onSaveUpiConfig={(input) => void handleSaveUpiConfig(input)}
            onApproveOrder={(order) => void handleApproveOrder(order)}
            onRejectOrder={(order) => void handleRejectOrder(order)}
            onSelectOrBuyVehicle={handleSelectOrBuyVehicle}
            onSelectPaint={handleSelectPaint}
            onSignIn={handleSignIn}
            onOpenPurchase={handleOpenPurchase}
            onLaunchGame={handleLaunchGame}
            onStartFreePlay={handleStartFreePlay}
            claimedTaskIds={claimedTaskIds}
            onOpenInfoPage={handleOpenInfoPage}
            onOpenLegal={handleOpenLegal}
          />
        </div>
      )}

      <PurchaseModal
        open={purchaseOpen}
        initialPlan={purchasePlan}
        isSignedIn={Boolean(user)}
        userEmail={user?.email ?? null}
        authBusy={authBusy}
        authError={authError}
        license={license}
        trialRemainingSec={trialRemainingSec}
        upiConfig={upiConfig}
        myOrders={myOrders}
        purchaseBusy={purchaseBusy}
        purchaseError={purchaseError}
        onClose={() => {
          setPurchaseOpen(false);
          const p = window.location.pathname.replace(/\/+$/, '').toLowerCase();
          if (p === '/checkout' || p === '/buy') {
            window.history.pushState({}, '', '/');
          }
        }}
        onSignIn={handleSignIn}
        onSubmitUpiPayment={handleSubmitUpiPayment}
        onRefreshStatus={() => void handleRefreshAccessStatus()}
        onPlayNow={() => handleLaunchGame()}
        onOpenLegal={handleOpenLegal}
      />

      <LegalModal
        page={legalPage}
        onSelectPage={handleOpenLegal}
        onClose={handleCloseLegal}
      />

      <InfoPages
        page={infoPage}
        onSelectPage={handleOpenInfoPage}
        onClose={handleCloseInfoPage}
        taskStats={mergedTaskStats}
        claimedTaskIds={claimedTaskIds}
        onClaimTask={handleClaimTask}
        onLaunchGame={handleLaunchGame}
        getDiagnostics={() =>
          engineRef.current?.getDiagnostics() ?? {
            connected: false,
            name: '',
            axes: [0, 0, 0, 0],
            pressedButtons: [],
          }
        }
        onDeadzoneChange={(dz) => engineRef.current?.input.setDeadzone(dz)}
      />

      <LettersModal
        open={lettersOpen}
        letters={letters}
        loading={lettersLoading}
        onClose={() => setLettersOpen(false)}
        onReadLetter={handleReadLetter}
      />

      {user && profile && !profile.identityLocked && (
        <IdentitySetupModal
          open
          uid={user.uid}
          initialName={profile.displayName || user.displayName || ''}
          busy={identityLockBusy}
          error={identityLockError}
          onConfirm={(input) => void handleLockIdentity(input)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
