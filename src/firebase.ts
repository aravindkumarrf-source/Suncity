import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type FirestoreSettings,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  DAILY_TAKEDOWN_LIMIT,
  DEFAULT_OWNER_QR_PATH,
  DEFAULT_UPI_CONFIG,
  FREE_PLAY_DURATION_SEC,
  GAME_PRICE_INR,
  GAME_TRIAL_DURATION_SEC,
  GAME_TRIAL_PRICE_INR,
  generateFixedPlayerIdentity,
  getIstDateKey,
  MAX_QR_DATA_URL_LEN,
  OWNER_FIXED_DISPLAY_NAME,
  OWNER_FIXED_GENDER,
  OWNER_FIXED_PLAYER_CODE,
  PLAYER_CODE_PATTERN,
  QR_DATA_URL_RE,
  SELLER_PAYOUT_EMAIL,
  UPI_ID_RE,
  UTR_RE,
  type ControlMode,
  type ControlUsed,
  type GameLicense,
  type LicenseEdition,
  type OrderSettlementStatus,
  type PlayerGender,
  type PlayerLetter,
  type PlayerLetterKind,
  type PlayerProfile,
  type RecentApproval,
  type RunSessionRecord,
  type SaleOrder,
  type StoreUpiConfig,
  type VehicleId,
} from './game/types';

const app = initializeApp(firebaseConfig);
function createFirestoreDb() {
  try {
    // Force XHR HTTP long polling instead of Fetch ReadableStreams so Firestore
    // connects immediately in sandboxed preview iframes, proxies, and mobile networks.
    const settings: FirestoreSettings & { useFetchStreams?: boolean } = {
      experimentalForceLongPolling: true,
      experimentalLongPollingOptions: { timeoutSeconds: 30 },
      useFetchStreams: false,
      ignoreUndefinedProperties: true,
    };
    return initializeFirestore(app, settings, firebaseConfig.firestoreDatabaseId);
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}
export const db = createFirestoreDb();
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup connection check (only called once, with one retry for slow initial handshakes)
async function testConnection() {
  const checkOnce = () => getDocFromServer(doc(db, 'test', 'connection'));
  try {
    await checkOnce();
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('the client is offline')) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      await new Promise((resolve) => setTimeout(resolve, 2500));
      try {
        await checkOnce();
      } catch (retryError) {
        const retryMsg = retryError instanceof Error ? retryError.message : String(retryError);
        if (retryMsg.includes('the client is offline')) {
          console.error('Please check your Firebase configuration.');
        }
      }
    }
  }
}
void testConnection();

export function isTransientFirestoreOfflineError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const msg = error instanceof Error ? error.message : String(error);
  return (
    code === 'unavailable' ||
    msg.includes('the client is offline') ||
    msg.includes('Could not reach Cloud Firestore') ||
    msg.includes('Failed to get document because the client is offline')
  );
}

async function getDocWithRetry(ref: ReturnType<typeof doc>) {
  const delaysMs = [0, 1500, 3000];
  let lastError: unknown;
  for (let i = 0; i < delaysMs.length; i += 1) {
    if (delaysMs[i] > 0) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) break;
      await new Promise((resolve) => setTimeout(resolve, delaysMs[i]));
    }
    try {
      return await getDocFromServer(ref);
    } catch (error) {
      lastError = error;
      if (!isTransientFirestoreOfflineError(error)) {
        throw error;
      }
    }
  }
  try {
    return await getDoc(ref);
  } catch {
    throw lastError;
  }
}

// Blueprint validation constants
const ID_RE = /^[a-zA-Z0-9_\-]+$/;
const DATE_KEY_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const VALID_VEHICLES: Set<VehicleId> = new Set([
  'coupe',
  'muscle',
  'jeep',
  'roadster',
  'pickup',
  'interceptor',
  'truck',
  'supercar',
]);
const VALID_CONTROL_MODES: Set<ControlMode> = new Set(['auto', 'keyboard', 'joystick', 'touch']);

function clampInt(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function sanitizeDisplayName(raw: string | null | undefined, fallback = 'Driver'): string {
  const cleaned = (raw || fallback).trim().slice(0, 40);
  return cleaned.length >= 1 ? cleaned : fallback;
}

function sanitizeVehicle(v: string | undefined): VehicleId {
  return v && VALID_VEHICLES.has(v as VehicleId) ? (v as VehicleId) : 'coupe';
}

function sanitizePaint(c: string | undefined): string {
  return c && HEX_COLOR_RE.test(c) ? c : '#C83E2B';
}

function sanitizeUnlocked(list: unknown): VehicleId[] {
  if (!Array.isArray(list)) return ['coupe'];
  const unique = new Set<VehicleId>();
  for (const item of list) {
    if (typeof item === 'string' && VALID_VEHICLES.has(item as VehicleId)) {
      unique.add(item as VehicleId);
    }
  }
  if (unique.size === 0) unique.add('coupe');
  return Array.from(unique).slice(0, 8);
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function ensurePlayerProfile(user: User): Promise<PlayerProfile> {
  if (!ID_RE.test(user.uid)) {
    throw new Error('Invalid user UID format.');
  }
  const playerPath = `players/${user.uid}`;
  const playerRef = doc(db, 'players', user.uid);
  const privatePath = `players/${user.uid}/private/account`;
  const privateRef = doc(db, 'players', user.uid, 'private', 'account');

  let profile: PlayerProfile;
  try {
    const snap = await getDocWithRetry(playerRef);
    if (snap.exists()) {
      const data = snap.data();
      profile = {
        uid: user.uid,
        displayName: sanitizeDisplayName(typeof data.displayName === 'string' ? data.displayName : user.displayName),
        gender: data.gender === 'female' ? 'female' : data.gender === 'male' ? 'male' : undefined,
        playerCode:
          typeof data.playerCode === 'string' &&
          data.playerCode.length >= 4 &&
          data.playerCode.length <= 16 &&
          PLAYER_CODE_PATTERN.test(data.playerCode)
            ? data.playerCode
            : undefined,
        identityLocked: Boolean(data.identityLocked === true),
        photoURL: typeof data.photoURL === 'string' ? data.photoURL.slice(0, 400) : undefined,
        cash: clampInt(Number(data.cash), 0, 99999999),
        score: clampInt(Number(data.score), 0, 99999999),
        respect: clampInt(Number(data.respect), 0, 9999999),
        heistsCompleted: clampInt(Number(data.heistsCompleted), 0, 100000),
        escapesCompleted: clampInt(Number(data.escapesCompleted), 0, 100000),
        selectedVehicle: sanitizeVehicle(typeof data.selectedVehicle === 'string' ? data.selectedVehicle : 'coupe'),
        selectedPaint: sanitizePaint(typeof data.selectedPaint === 'string' ? data.selectedPaint : '#C83E2B'),
        unlockedVehicles: sanitizeUnlocked(data.unlockedVehicles),
        controlMode:
          typeof data.controlMode === 'string' && VALID_CONTROL_MODES.has(data.controlMode as ControlMode)
            ? (data.controlMode as ControlMode)
            : 'auto',
        isPublicLeaderboard: Boolean(data.isPublicLeaderboard ?? true),
      };
    } else {
      const displayName = sanitizeDisplayName(user.displayName || user.email?.split('@')[0] || 'Driver');
      const basePayload: Record<string, unknown> = {
        uid: user.uid,
        displayName,
        cash: 2500,
        score: 0,
        respect: 0,
        heistsCompleted: 0,
        escapesCompleted: 0,
        selectedVehicle: 'coupe',
        selectedPaint: '#C83E2B',
        unlockedVehicles: ['coupe'],
        controlMode: 'auto',
        isPublicLeaderboard: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (user.photoURL && user.photoURL.length <= 400) {
        basePayload.photoURL = user.photoURL;
      }
      await setDoc(playerRef, basePayload);
      profile = {
        uid: user.uid,
        displayName,
        photoURL: user.photoURL && user.photoURL.length <= 400 ? user.photoURL : undefined,
        cash: 2500,
        score: 0,
        respect: 0,
        heistsCompleted: 0,
        escapesCompleted: 0,
        selectedVehicle: 'coupe',
        selectedPaint: '#C83E2B',
        unlockedVehicles: ['coupe'],
        controlMode: 'auto',
        isPublicLeaderboard: true,
        identityLocked: false,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, playerPath);
  }

  // Apply reserved Founder/Owner fixed ID (AK M 03) automatically for the verified store owner
  if (
    user.email === SELLER_PAYOUT_EMAIL &&
    user.emailVerified &&
    (profile.displayName !== OWNER_FIXED_DISPLAY_NAME ||
      profile.playerCode !== OWNER_FIXED_PLAYER_CODE ||
      profile.gender !== OWNER_FIXED_GENDER ||
      !profile.identityLocked)
  ) {
    try {
      await updateDoc(playerRef, {
        displayName: OWNER_FIXED_DISPLAY_NAME,
        gender: OWNER_FIXED_GENDER,
        playerCode: OWNER_FIXED_PLAYER_CODE,
        identityLocked: true,
        updatedAt: serverTimestamp(),
      });
      profile = {
        ...profile,
        displayName: OWNER_FIXED_DISPLAY_NAME,
        gender: OWNER_FIXED_GENDER,
        playerCode: OWNER_FIXED_PLAYER_CODE,
        identityLocked: true,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, playerPath);
    }
  }

  // Isolate email PII in private subcollection
  if (user.email) {
    try {
      const pSnap = await getDoc(privateRef);
      const email = user.email.trim().slice(0, 200);
      if (!pSnap.exists()) {
        await setDoc(privateRef, {
          uid: user.uid,
          email,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (pSnap.data().email !== email) {
        await updateDoc(privateRef, {
          email,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, privatePath);
    }
  }

  // Deliver the default Welcome Letter automatically on a player's first login (idempotent)
  if (user.emailVerified) {
    try {
      const welcomeRef = doc(db, 'players', user.uid, 'messages', 'welcome');
      const welcomeSnap = await getDoc(welcomeRef);
      if (!welcomeSnap.exists()) {
        await setDoc(welcomeRef, {
          uid: user.uid,
          kind: 'welcome',
          title: 'Welcome to Sunline City!',
          body: [
            `Hi ${profile.displayName},`,
            '',
            'Welcome to Sunline City — our live Multiplayer Open World Game! We are glad to have you on the streets.',
            '',
            'Here is what you can enjoy right away:',
            '• 30 Minutes FREE Every Day — available 24/7 anytime, resets daily at 12:00 AM IST.',
            '• Guard Mode — turn on your 10-minute shield anytime to stay safe from other real players (10-minute cooldown after).',
            '• City Toll Gates — drive through to auto-pay tolls ($150–$250). Make sure you keep enough cash so police do not arrest you!',
            '• Heists, Police Chases & Garage — pull off vault jobs, upgrade your ride, and climb the live leaderboard.',
            '',
            'Need help? Contact us anytime at aravindkumarrf@gmail.com.',
            '',
            'See you in the city!',
            '— Sunline City Team',
          ].join('\n'),
          isRead: false,
          createdAt: serverTimestamp(),
        });
        // Trigger real welcome email delivery (non-blocking; sends only if SMTP is configured)
        void sendWelcomeEmail(user, profile.displayName);
      }
    } catch (error) {
      console.warn('Could not deliver welcome letter:', error);
    }
  }

  return profile;
}

export async function lockPlayerIdentity(
  profile: PlayerProfile,
  rawName: string,
  gender: PlayerGender
): Promise<PlayerProfile> {
  if (!auth.currentUser || auth.currentUser.uid !== profile.uid) {
    throw new Error('Please sign in first.');
  }
  if (!auth.currentUser.emailVerified) {
    throw new Error('A verified Google account is required to lock your player identity.');
  }
  if (profile.identityLocked) {
    return profile;
  }
  const cleanName = rawName.trim().replace(/[^a-zA-Z0-9\s\-]/g, '').replace(/\s+/g, ' ');
  if (cleanName.length < 2) {
    throw new Error('Please enter a name with at least 2 letters.');
  }
  const isVerifiedOwner =
    auth.currentUser.email === SELLER_PAYOUT_EMAIL && auth.currentUser.emailVerified;
  if (!isVerifiedOwner && cleanName.toUpperCase().replace(/[\s\-]+/g, '') === 'AKM03') {
    throw new Error('That player ID is reserved. Please choose another name.');
  }

  const generated = isVerifiedOwner
    ? {
        chosenName: 'AK',
        gender: OWNER_FIXED_GENDER,
        playerCode: OWNER_FIXED_PLAYER_CODE,
        fixedDisplayName: OWNER_FIXED_DISPLAY_NAME,
      }
    : generateFixedPlayerIdentity(cleanName, gender, profile.uid);
  const playerRef = doc(db, 'players', profile.uid);
  const identityRef = doc(db, 'players', profile.uid, 'private', 'identity');
  const path = `players/${profile.uid}/private/identity`;

  try {
    const batch = writeBatch(db);
    batch.set(identityRef, {
      uid: profile.uid,
      chosenName: generated.chosenName,
      gender: generated.gender,
      fixedDisplayName: generated.fixedDisplayName,
      playerCode: generated.playerCode,
      lockedAt: serverTimestamp(),
    });
    batch.update(playerRef, {
      displayName: generated.fixedDisplayName,
      gender: generated.gender,
      playerCode: generated.playerCode,
      identityLocked: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  return {
    ...profile,
    displayName: generated.fixedDisplayName,
    gender: generated.gender,
    playerCode: generated.playerCode,
    identityLocked: true,
  };
}

export async function savePlayerProgress(profile: PlayerProfile): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== profile.uid) return;
  const playerPath = `players/${profile.uid}`;
  try {
    // Locked identity fields (displayName, gender, playerCode, identityLocked) are intentionally omitted
    const updatePayload: Record<string, unknown> = {
      cash: clampInt(profile.cash, 0, 99999999),
      score: clampInt(profile.score, 0, 99999999),
      respect: clampInt(profile.respect, 0, 9999999),
      heistsCompleted: clampInt(profile.heistsCompleted, 0, 100000),
      escapesCompleted: clampInt(profile.escapesCompleted, 0, 100000),
      selectedVehicle: sanitizeVehicle(profile.selectedVehicle),
      selectedPaint: sanitizePaint(profile.selectedPaint),
      unlockedVehicles: sanitizeUnlocked(profile.unlockedVehicles),
      controlMode: VALID_CONTROL_MODES.has(profile.controlMode) ? profile.controlMode : 'auto',
      isPublicLeaderboard: true,
      updatedAt: serverTimestamp(),
    };
    if (profile.photoURL && profile.photoURL.length <= 400) {
      updatePayload.photoURL = profile.photoURL;
    }
    await updateDoc(doc(db, 'players', profile.uid), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, playerPath);
  }
}

export async function saveGarageSelection(
  uid: string,
  selectedVehicle: VehicleId,
  selectedPaint: string,
  unlockedVehicles: VehicleId[],
  cash: number
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const playerPath = `players/${uid}`;
  try {
    await updateDoc(doc(db, 'players', uid), {
      selectedVehicle: sanitizeVehicle(selectedVehicle),
      selectedPaint: sanitizePaint(selectedPaint),
      unlockedVehicles: sanitizeUnlocked(unlockedVehicles),
      cash: clampInt(cash, 0, 99999999),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, playerPath);
  }
}

export async function recordGameSession(
  profile: PlayerProfile,
  data: {
    cashEarned: number;
    scoreEarned: number;
    heistsDone: number;
    maxWanted: number;
    durationSec: number;
    vehicle: VehicleId;
    controlUsed: ControlUsed;
  }
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== profile.uid) return;
  const path = 'sessions';
  try {
    await addDoc(collection(db, path), {
      uid: profile.uid,
      displayName: sanitizeDisplayName(profile.displayName),
      cashEarned: clampInt(data.cashEarned, 0, 5000000),
      scoreEarned: clampInt(data.scoreEarned, 0, 5000000),
      heistsDone: clampInt(data.heistsDone, 0, 1000),
      maxWanted: clampInt(data.maxWanted, 0, 5),
      durationSec: clampInt(data.durationSec, 0, 86400),
      vehicle: sanitizeVehicle(data.vehicle),
      controlUsed: data.controlUsed,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchLeaderboard(maxRows = 15): Promise<PlayerProfile[]> {
  const path = 'players';
  try {
    const q = query(
      collection(db, path),
      where('isPublicLeaderboard', '==', true),
      orderBy('score', 'desc'),
      limit(Math.min(maxRows, 25))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        displayName: sanitizeDisplayName(typeof data.displayName === 'string' ? data.displayName : 'Driver'),
        gender: data.gender === 'female' ? 'female' : data.gender === 'male' ? 'male' : undefined,
        playerCode: typeof data.playerCode === 'string' ? data.playerCode : undefined,
        identityLocked: Boolean(data.identityLocked === true),
        photoURL: typeof data.photoURL === 'string' ? data.photoURL : undefined,
        cash: clampInt(Number(data.cash), 0, 99999999),
        score: clampInt(Number(data.score), 0, 99999999),
        respect: clampInt(Number(data.respect), 0, 9999999),
        heistsCompleted: clampInt(Number(data.heistsCompleted), 0, 100000),
        escapesCompleted: clampInt(Number(data.escapesCompleted), 0, 100000),
        selectedVehicle: sanitizeVehicle(typeof data.selectedVehicle === 'string' ? data.selectedVehicle : 'coupe'),
        selectedPaint: sanitizePaint(typeof data.selectedPaint === 'string' ? data.selectedPaint : '#C83E2B'),
        unlockedVehicles: sanitizeUnlocked(data.unlockedVehicles),
        controlMode: 'auto',
        isPublicLeaderboard: true,
      };
    });
  } catch (error) {
    // Graceful fallback if composite index is still building
    try {
      const fallbackQ = query(
        collection(db, path),
        where('isPublicLeaderboard', '==', true),
        limit(Math.min(maxRows, 25))
      );
      const snap = await getDocs(fallbackQ);
      return snap.docs
        .map((d) => {
          const data = d.data();
          return {
            uid: String(data.uid || d.id),
            displayName: sanitizeDisplayName(typeof data.displayName === 'string' ? data.displayName : 'Driver'),
            gender: (data.gender === 'female' ? 'female' : data.gender === 'male' ? 'male' : undefined) as PlayerGender | undefined,
            playerCode: typeof data.playerCode === 'string' ? data.playerCode : undefined,
            identityLocked: Boolean(data.identityLocked === true),
            photoURL: typeof data.photoURL === 'string' ? data.photoURL : undefined,
            cash: clampInt(Number(data.cash), 0, 99999999),
            score: clampInt(Number(data.score), 0, 99999999),
            respect: clampInt(Number(data.respect), 0, 9999999),
            heistsCompleted: clampInt(Number(data.heistsCompleted), 0, 100000),
            escapesCompleted: clampInt(Number(data.escapesCompleted), 0, 100000),
            selectedVehicle: sanitizeVehicle(typeof data.selectedVehicle === 'string' ? data.selectedVehicle : 'coupe'),
            selectedPaint: sanitizePaint(typeof data.selectedPaint === 'string' ? data.selectedPaint : '#C83E2B'),
            unlockedVehicles: sanitizeUnlocked(data.unlockedVehicles),
            controlMode: 'auto' as ControlMode,
            isPublicLeaderboard: true,
          };
        })
        .sort((a, b) => b.score - a.score);
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, path);
    }
  }
}

export async function fetchPlayerSessions(uid: string): Promise<RunSessionRecord[]> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return [];
  const path = 'sessions';
  try {
    const q = query(collection(db, path), where('uid', '==', uid), limit(12));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const ts = data.createdAt?.toMillis?.() ?? Date.now();
        return {
          id: d.id,
          uid: String(data.uid || uid),
          displayName: sanitizeDisplayName(typeof data.displayName === 'string' ? data.displayName : 'Driver'),
          cashEarned: clampInt(Number(data.cashEarned), 0, 5000000),
          scoreEarned: clampInt(Number(data.scoreEarned), 0, 5000000),
          heistsDone: clampInt(Number(data.heistsDone), 0, 1000),
          maxWanted: clampInt(Number(data.maxWanted), 0, 5),
          durationSec: clampInt(Number(data.durationSec), 0, 86400),
          vehicle: sanitizeVehicle(typeof data.vehicle === 'string' ? data.vehicle : 'coupe'),
          controlUsed: (data.controlUsed === 'joystick' || data.controlUsed === 'touch'
            ? data.controlUsed
            : 'keyboard') as ControlUsed,
          createdAtMs: ts,
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function generateOrderCode(): string {
  const partA = Date.now().toString(36).toUpperCase().slice(-5);
  const bytes = new Uint8Array(3);
  crypto.getRandomValues(bytes);
  const partB = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join('');
  return `SC-${partA}-${partB}`;
}

function normalizeOrderDoc(id: string, data: Record<string, unknown>): SaleOrder {
  const edition: LicenseEdition = data.edition === 'trial' ? 'trial' : 'full';
  const rawStatus = String(data.settlementStatus || 'demo_recorded');
  const settlementStatus: OrderSettlementStatus =
    rawStatus === 'pending_verification' ||
    rawStatus === 'approved' ||
    rawStatus === 'rejected' ||
    rawStatus === 'demo_recorded'
      ? rawStatus
      : 'demo_recorded';
  const paymentMethod: 'upi_manual' | 'demo' =
    data.paymentMethod === 'upi_manual' ? 'upi_manual' : 'demo';
  const createdTs =
    typeof (data.createdAt as { toMillis?: () => number } | undefined)?.toMillis === 'function'
      ? (data.createdAt as { toMillis: () => number }).toMillis()
      : Date.now();
  const updatedTs =
    typeof (data.updatedAt as { toMillis?: () => number } | undefined)?.toMillis === 'function'
      ? (data.updatedAt as { toMillis: () => number }).toMillis()
      : createdTs;

  return {
    id,
    orderCode: String(data.orderCode || ''),
    buyerUid: String(data.buyerUid || ''),
    buyerEmail: String(data.buyerEmail || ''),
    buyerName: sanitizeDisplayName(typeof data.buyerName === 'string' ? data.buyerName : 'Buyer'),
    edition,
    amountInr: edition === 'trial' ? GAME_TRIAL_PRICE_INR : GAME_PRICE_INR,
    currency: 'INR',
    paymentMethod,
    utr: String(data.utr || ''),
    settlementStatus,
    reviewNote: typeof data.reviewNote === 'string' ? data.reviewNote : undefined,
    payoutAccount: String(data.payoutAccount || SELLER_PAYOUT_EMAIL),
    createdAtMs: createdTs,
    updatedAtMs: updatedTs,
  };
}

export async function fetchStoreUpiConfig(): Promise<StoreUpiConfig> {
  try {
    const snap = await getDoc(doc(db, 'storeConfig', 'upi'));
    if (!snap.exists()) return DEFAULT_UPI_CONFIG;
    const data = snap.data();
    const rawUpi = typeof data.upiId === 'string' ? data.upiId.trim() : '';
    const upiId = rawUpi && UPI_ID_RE.test(rawUpi) ? rawUpi : '';
    const rawQr = typeof data.qrImageDataUrl === 'string' ? data.qrImageDataUrl.trim() : '';
    const uploadedQr =
      rawQr && rawQr.length <= MAX_QR_DATA_URL_LEN && QR_DATA_URL_RE.test(rawQr) ? rawQr : undefined;
    const qrImageDataUrl =
      uploadedQr ?? (upiId === DEFAULT_UPI_CONFIG.upiId ? DEFAULT_OWNER_QR_PATH : undefined);
    if (!upiId && !qrImageDataUrl) return DEFAULT_UPI_CONFIG;
    return {
      upiId,
      payeeName:
        typeof data.payeeName === 'string' && data.payeeName.trim()
          ? data.payeeName.trim()
          : DEFAULT_UPI_CONFIG.payeeName,
      note: typeof data.note === 'string' ? data.note.trim() : '',
      qrImageDataUrl,
      updatedAtMs: data.updatedAt?.toMillis?.() ?? Date.now(),
    };
  } catch (error) {
    console.warn('Could not load store UPI config, using built-in QR:', error);
    return DEFAULT_UPI_CONFIG;
  }
}

export async function saveStoreUpiConfig(input: {
  upiId: string;
  payeeName: string;
  note: string;
  qrImageDataUrl?: string;
}): Promise<StoreUpiConfig> {
  if (!auth.currentUser || auth.currentUser.email !== SELLER_PAYOUT_EMAIL || !auth.currentUser.emailVerified) {
    throw new Error('Only the verified store owner can update UPI payment details.');
  }
  const upiId = input.upiId.trim();
  const payeeName = input.payeeName.trim().slice(0, 60);
  const note = input.note.trim().slice(0, 120);
  const rawQr = (input.qrImageDataUrl || '').trim();
  const isDefaultAssetQr = rawQr === DEFAULT_OWNER_QR_PATH;

  if (upiId && !UPI_ID_RE.test(upiId)) {
    throw new Error('Enter a valid UPI ID (for example: yourname@paytm or yourname@okaxis).');
  }
  if (rawQr && !isDefaultAssetQr && (rawQr.length > MAX_QR_DATA_URL_LEN || !QR_DATA_URL_RE.test(rawQr))) {
    throw new Error('Uploaded QR image must be a valid PNG, JPEG, or WebP image under 135 KB.');
  }
  if (!upiId && !rawQr) {
    throw new Error('Upload your payment QR code image or enter your UPI ID.');
  }
  if (payeeName.length < 1) {
    throw new Error('Enter your display/payee name shown in UPI apps.');
  }

  const payload: Record<string, unknown> = {
    upiId,
    payeeName,
    note,
    updatedAt: serverTimestamp(),
  };
  if (rawQr && !isDefaultAssetQr) {
    payload.qrImageDataUrl = rawQr;
  }

  const path = 'storeConfig/upi';
  try {
    await setDoc(doc(db, 'storeConfig', 'upi'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  return {
    upiId,
    payeeName,
    note,
    qrImageDataUrl:
      rawQr || (upiId === DEFAULT_UPI_CONFIG.upiId ? DEFAULT_OWNER_QR_PATH : undefined),
    updatedAtMs: Date.now(),
  };
}

export async function fetchGameLicense(uid: string): Promise<GameLicense | null> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return null;
  if (!ID_RE.test(uid)) return null;
  const licensePath = `players/${uid}/private/license`;
  const licenseRef = doc(db, 'players', uid, 'private', 'license');
  try {
    const snap = await getDocWithRetry(licenseRef);
    if (!snap.exists()) return null;
    const data = snap.data();
    const edition: LicenseEdition = data.edition === 'trial' ? 'trial' : 'full';
    const purchasedAtMs = data.purchasedAt?.toMillis?.() ?? Date.now();
    const durationSec = edition === 'trial' ? GAME_TRIAL_DURATION_SEC : 0;
    return {
      uid: String(data.uid || uid),
      email: String(data.email || auth.currentUser.email || ''),
      edition,
      priceInr: edition === 'trial' ? GAME_TRIAL_PRICE_INR : GAME_PRICE_INR,
      durationSec,
      currency: 'INR',
      orderCode: String(data.orderCode || ''),
      status: 'active',
      checkoutMode: data.checkoutMode === 'upi_manual' ? 'upi_manual' : 'demo',
      purchasedAtMs,
      expiresAtMs: edition === 'trial' ? purchasedAtMs + durationSec * 1000 : null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, licensePath);
  }
}

export async function fetchDailyFreePlay(
  uid: string,
  serverDateKey: string
): Promise<{ dateKey: string; usedSec: number }> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !ID_RE.test(uid)) {
    return { dateKey: serverDateKey, usedSec: 0 };
  }
  const path = `players/${uid}/private/freePlay`;
  const ref = doc(db, 'players', uid, 'private', 'freePlay');
  try {
    const snap = await getDocWithRetry(ref);
    if (!snap.exists()) {
      return { dateKey: serverDateKey, usedSec: 0 };
    }
    const data = snap.data();
    const updatedMs =
      typeof data.updatedAt?.toMillis === 'function' ? data.updatedAt.toMillis() : null;
    // Derive the last played day from the Firebase server timestamp in IST (never trust device clock)
    const storedServerDate =
      updatedMs !== null
        ? getIstDateKey(updatedMs)
        : typeof data.dateKey === 'string' && DATE_KEY_RE.test(data.dateKey)
        ? data.dateKey
        : serverDateKey;
    const storedUsed = clampInt(Number(data.usedSec), 0, FREE_PLAY_DURATION_SEC);
    // Daily 30-minute free play: resets to 0 after 12:00 AM IST on the server clock
    if (storedServerDate < serverDateKey) {
      return { dateKey: serverDateKey, usedSec: 0 };
    }
    return {
      dateKey: storedServerDate,
      usedSec: storedUsed,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveDailyFreePlay(
  uid: string,
  serverDateKey: string,
  usedSec: number
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !ID_RE.test(uid)) return;
  if (!DATE_KEY_RE.test(serverDateKey)) return;
  const safeUsed = clampInt(usedSec, 0, FREE_PLAY_DURATION_SEC);
  const path = `players/${uid}/private/freePlay`;
  const ref = doc(db, 'players', uid, 'private', 'freePlay');
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        dateKey: serverDateKey,
        usedSec: safeUsed,
        updatedAt: serverTimestamp(),
      });
      return;
    }
    const existingData = snap.data();
    const existingUpdatedMs =
      typeof existingData.updatedAt?.toMillis === 'function'
        ? existingData.updatedAt.toMillis()
        : null;
    const existingServerDate =
      existingUpdatedMs !== null
        ? getIstDateKey(existingUpdatedMs)
        : typeof existingData.dateKey === 'string'
        ? existingData.dateKey
        : '';
    const existingUsed = clampInt(Number(existingData.usedSec), 0, FREE_PLAY_DURATION_SEC);
    // Never roll back before the server's last recorded IST day; same day must be monotonic
    if (existingServerDate && serverDateKey < existingServerDate) return;
    if (serverDateKey === existingServerDate && safeUsed <= existingUsed) return;
    await updateDoc(ref, {
      dateKey: serverDateKey,
      usedSec: safeUsed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchDailyTakedowns(
  uid: string,
  serverDateKey: string
): Promise<{ dateKey: string; count: number }> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !ID_RE.test(uid)) {
    return { dateKey: serverDateKey, count: 0 };
  }
  const path = `players/${uid}/private/takedowns`;
  const ref = doc(db, 'players', uid, 'private', 'takedowns');
  try {
    const snap = await getDocWithRetry(ref);
    if (!snap.exists()) {
      return { dateKey: serverDateKey, count: 0 };
    }
    const data = snap.data();
    const updatedMs =
      typeof data.updatedAt?.toMillis === 'function' ? data.updatedAt.toMillis() : null;
    // Derive the last takedown day strictly from the Firebase server timestamp in IST
    const storedServerDate =
      updatedMs !== null
        ? getIstDateKey(updatedMs)
        : typeof data.dateKey === 'string' && DATE_KEY_RE.test(data.dateKey)
        ? data.dateKey
        : serverDateKey;
    const storedCount = clampInt(Number(data.count), 0, DAILY_TAKEDOWN_LIMIT);
    if (storedServerDate < serverDateKey) {
      return { dateKey: serverDateKey, count: 0 };
    }
    return {
      dateKey: storedServerDate,
      count: storedCount,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveDailyTakedowns(
  uid: string,
  serverDateKey: string,
  count: number
): Promise<{ dateKey: string; count: number }> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !ID_RE.test(uid)) {
    return { dateKey: serverDateKey, count: clampInt(count, 0, DAILY_TAKEDOWN_LIMIT) };
  }
  if (!DATE_KEY_RE.test(serverDateKey)) {
    return { dateKey: serverDateKey, count: clampInt(count, 0, DAILY_TAKEDOWN_LIMIT) };
  }
  const safeCount = clampInt(count, 0, DAILY_TAKEDOWN_LIMIT);
  const path = `players/${uid}/private/takedowns`;
  const ref = doc(db, 'players', uid, 'private', 'takedowns');
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        tx.set(ref, {
          uid,
          dateKey: serverDateKey,
          count: safeCount,
          updatedAt: serverTimestamp(),
        });
        return { dateKey: serverDateKey, count: safeCount };
      }
      const existingData = snap.data();
      const existingUpdatedMs =
        typeof existingData.updatedAt?.toMillis === 'function'
          ? existingData.updatedAt.toMillis()
          : null;
      const existingServerDate =
        existingUpdatedMs !== null
          ? getIstDateKey(existingUpdatedMs)
          : typeof existingData.dateKey === 'string' && DATE_KEY_RE.test(existingData.dateKey)
          ? existingData.dateKey
          : '';
      const existingCount = clampInt(Number(existingData.count), 0, DAILY_TAKEDOWN_LIMIT);

      // Server already recorded a newer IST day — keep server state instead of rolling back
      if (existingServerDate && serverDateKey < existingServerDate) {
        return { dateKey: existingServerDate, count: existingCount };
      }
      // Same IST day: always advance monotonically (never drop below existing server count)
      if (serverDateKey === existingServerDate) {
        const nextCount = clampInt(Math.max(existingCount + 1, safeCount), 0, DAILY_TAKEDOWN_LIMIT);
        if (nextCount === existingCount) {
          return { dateKey: existingServerDate, count: existingCount };
        }
        tx.update(ref, {
          dateKey: serverDateKey,
          count: nextCount,
          updatedAt: serverTimestamp(),
        });
        return { dateKey: serverDateKey, count: nextCount };
      }
      // New IST day rollover: start fresh from 1 (or safeCount if >= 1)
      const rolloverCount = clampInt(Math.max(1, safeCount), 0, DAILY_TAKEDOWN_LIMIT);
      tx.update(ref, {
        dateKey: serverDateKey,
        count: rolloverCount,
        updatedAt: serverTimestamp(),
      });
      return { dateKey: serverDateKey, count: rolloverCount };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function submitUpiPaymentRequest(
  user: User,
  edition: LicenseEdition,
  currentProfile: PlayerProfile,
  orderCode: string,
  rawUtr: string
): Promise<SaleOrder> {
  if (!auth.currentUser || auth.currentUser.uid !== user.uid) {
    throw new Error('Please sign in with your Gmail account first.');
  }
  if (!user.email || !user.emailVerified) {
    throw new Error('A verified Gmail / Google account is required to submit payment proof.');
  }
  const cleanCode = orderCode.trim().toUpperCase();
  if (!/^[A-Z0-9\-]{8,32}$/.test(cleanCode)) {
    throw new Error('Invalid order reference code. Please close and reopen checkout.');
  }
  const cleanUtr = rawUtr.trim().toUpperCase().replace(/\s+/g, '');
  if (!UTR_RE.test(cleanUtr)) {
    throw new Error('Enter a valid 8–32 character UPI UTR / transaction reference ID.');
  }

  const amountInr = edition === 'trial' ? GAME_TRIAL_PRICE_INR : GAME_PRICE_INR;
  const orderId = `${user.uid}_${cleanCode}`;
  const path = `orders/${orderId}`;

  try {
    await setDoc(doc(db, 'orders', orderId), {
      orderCode: cleanCode,
      buyerUid: user.uid,
      buyerEmail: user.email,
      buyerName: sanitizeDisplayName(currentProfile.displayName),
      edition,
      amountInr,
      currency: 'INR',
      paymentMethod: 'upi_manual',
      utr: cleanUtr,
      settlementStatus: 'pending_verification',
      payoutAccount: SELLER_PAYOUT_EMAIL,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const nowMs = Date.now();
  return {
    id: orderId,
    orderCode: cleanCode,
    buyerUid: user.uid,
    buyerEmail: user.email,
    buyerName: sanitizeDisplayName(currentProfile.displayName),
    edition,
    amountInr,
    currency: 'INR',
    paymentMethod: 'upi_manual',
    utr: cleanUtr,
    settlementStatus: 'pending_verification',
    payoutAccount: SELLER_PAYOUT_EMAIL,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };
}

export async function fetchMyOrders(uid: string): Promise<SaleOrder[]> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return [];
  const path = 'orders';
  try {
    const q = query(collection(db, path), where('buyerUid', '==', uid), limit(20));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => normalizeOrderDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchOwnerOrders(): Promise<SaleOrder[]> {
  if (!auth.currentUser || auth.currentUser.email !== SELLER_PAYOUT_EMAIL) {
    return [];
  }
  const path = 'orders';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => normalizeOrderDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface OwnerRegisteredPlayer {
  uid: string;
  displayName: string;
  gender?: PlayerGender;
  playerCode?: string;
  identityLocked: boolean;
  cash: number;
  score: number;
  heistsCompleted: number;
  createdAtMs: number;
  updatedAtMs: number;
  isPublicLeaderboard: boolean;
}

export async function fetchOwnerRegisteredPlayers(): Promise<{
  totalCount: number;
  players: OwnerRegisteredPlayer[];
}> {
  if (
    !auth.currentUser ||
    auth.currentUser.email !== SELLER_PAYOUT_EMAIL ||
    !auth.currentUser.emailVerified
  ) {
    return { totalCount: 0, players: [] };
  }
  const path = 'players';
  try {
    const colRef = collection(db, path);
    const [countSnap, listSnap] = await Promise.all([
      getCountFromServer(colRef),
      getDocs(query(colRef, orderBy('createdAt', 'desc'), limit(100))),
    ]);
    const players: OwnerRegisteredPlayer[] = listSnap.docs.map((d) => {
      const data = d.data();
      const createdAtMs =
        typeof data.createdAt?.toMillis === 'function' ? data.createdAt.toMillis() : 0;
      const updatedAtMs =
        typeof data.updatedAt?.toMillis === 'function' ? data.updatedAt.toMillis() : createdAtMs;
      return {
        uid: String(data.uid || d.id),
        displayName: sanitizeDisplayName(
          typeof data.displayName === 'string' ? data.displayName : 'Driver'
        ),
        gender: data.gender === 'female' ? 'female' : data.gender === 'male' ? 'male' : undefined,
        playerCode: typeof data.playerCode === 'string' ? data.playerCode : undefined,
        identityLocked: data.identityLocked === true,
        cash: clampInt(Number(data.cash), 0, 99999999),
        score: clampInt(Number(data.score), 0, 99999999),
        heistsCompleted: clampInt(Number(data.heistsCompleted), 0, 100000),
        createdAtMs,
        updatedAtMs,
        isPublicLeaderboard: data.isPublicLeaderboard !== false,
      };
    });
    return {
      totalCount: Math.max(countSnap.data().count, players.length),
      players,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function approveUpiOrder(order: SaleOrder): Promise<void> {
  if (!auth.currentUser || auth.currentUser.email !== SELLER_PAYOUT_EMAIL || !auth.currentUser.emailVerified) {
    throw new Error('Only the verified store owner can approve payments.');
  }
  if (!ID_RE.test(order.buyerUid) || !ID_RE.test(order.id)) {
    throw new Error('Invalid order identifier.');
  }

  const isTrial = order.edition === 'trial';
  const priceInr = isTrial ? GAME_TRIAL_PRICE_INR : GAME_PRICE_INR;
  const durationSec = isTrial ? GAME_TRIAL_DURATION_SEC : 0;
  const licenseRef = doc(db, 'players', order.buyerUid, 'private', 'license');
  const orderRef = doc(db, 'orders', order.id);

  try {
    const existingSnap = await getDoc(licenseRef);
    const batch = writeBatch(db);

    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      // Never downgrade an existing lifetime full game back to a trial
      const nextEdition: LicenseEdition =
        existingData.edition === 'full' ? 'full' : order.edition;
      batch.update(licenseRef, {
        edition: nextEdition,
        priceInr: nextEdition === 'full' ? GAME_PRICE_INR : GAME_TRIAL_PRICE_INR,
        durationSec: nextEdition === 'full' ? 0 : GAME_TRIAL_DURATION_SEC,
        orderCode: order.orderCode,
        checkoutMode: 'upi_manual',
        purchasedAt: serverTimestamp(),
      });
    } else {
      batch.set(licenseRef, {
        uid: order.buyerUid,
        email: order.buyerEmail,
        edition: order.edition,
        priceInr,
        durationSec,
        currency: 'INR',
        orderCode: order.orderCode,
        status: 'active',
        checkoutMode: 'upi_manual',
        purchasedAt: serverTimestamp(),
      });
    }

    batch.update(orderRef, {
      settlementStatus: 'approved',
      reviewNote: 'Verified in UPI app',
      updatedAt: serverTimestamp(),
    });

    // Public-safe record containing ONLY unique game name, plan tier, and approval timestamp (no PII)
    const recentApprovalRef = doc(db, 'recentApprovals', order.id);
    batch.set(recentApprovalRef, {
      buyerName: sanitizeDisplayName(order.buyerName),
      edition: order.edition,
      approvedAt: serverTimestamp(),
    });

    // Deliver default Purchase Verification Letter directly into the player's private inbox
    const cleanOrderId = order.orderCode.trim().toUpperCase().replace(/[^A-Z0-9\-]/g, '');
    const letterId = `order_${cleanOrderId || order.id}`;
    const letterRef = doc(db, 'players', order.buyerUid, 'messages', letterId);
    const planLabel = isTrial ? 'Monthly Subscription (30 Days)' : 'Founders Edition (Lifetime Pass)';
    const letterLines = [
      `Hi ${sanitizeDisplayName(order.buyerName)},`,
      '',
      'Your UPI payment has been verified and approved by the Sunline City owner!',
      '',
      `Plan: ${planLabel}`,
      `Amount Verified: ₹${priceInr}`,
      `Order Code: ${order.orderCode}`,
      `UTR Reference: ${order.utr}`,
      `Account Status: Active${isTrial ? ' (30 days from today, server time)' : ' (Lifetime Ownership)'}`,
      '',
      isTrial
        ? 'You now have unlimited 24/7 access for the next 30 days. When your month ends, you can renew manually anytime via UPI — zero auto-debit.'
        : 'Welcome to the Founding Owners club! Your same Gmail ID now unlocks Sunline City plus every future Sunline brand browser game we release, along with your Gold Founder Crest, membership card, and exclusive gold/VIP cosmetics.',
      '',
      'Thank you for supporting Sunline City!',
      '— Sunline City Owner (aravindkumarrf@gmail.com)',
    ];
    batch.set(letterRef, {
      uid: order.buyerUid,
      kind: 'purchase_verified',
      title: isTrial
        ? 'Payment Verified — Monthly Pass Active!'
        : 'Payment Verified — Founders Edition Unlocked!',
      body: letterLines.join('\n').slice(0, 2000),
      orderCode: order.orderCode,
      edition: order.edition,
      amountInr: priceInr,
      utr: order.utr,
      isRead: false,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${order.id}`);
  }
}

export async function fetchPlayerLetters(uid: string): Promise<PlayerLetter[]> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !ID_RE.test(uid)) return [];
  const path = `players/${uid}/messages`;
  try {
    const q = query(collection(db, 'players', uid, 'messages'), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const kind: PlayerLetterKind =
          data.kind === 'purchase_verified' ? 'purchase_verified' : 'welcome';
        const edition: LicenseEdition | undefined =
          data.edition === 'full' ? 'full' : data.edition === 'trial' ? 'trial' : undefined;
        return {
          id: d.id,
          uid: String(data.uid || uid),
          kind,
          title: typeof data.title === 'string' ? data.title : 'Message from Sunline City',
          body: typeof data.body === 'string' ? data.body : '',
          orderCode: typeof data.orderCode === 'string' ? data.orderCode : undefined,
          edition,
          amountInr: typeof data.amountInr === 'number' ? data.amountInr : undefined,
          utr: typeof data.utr === 'string' ? data.utr : undefined,
          isRead: Boolean(data.isRead === true),
          createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function markPlayerLetterRead(uid: string, messageId: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !ID_RE.test(uid) || !ID_RE.test(messageId)) {
    return;
  }
  const path = `players/${uid}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'players', uid, 'messages', messageId), {
      isRead: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchRecentApprovals(maxRows = 5): Promise<RecentApproval[]> {
  const path = 'recentApprovals';
  const safeLimit = Math.max(1, Math.min(maxRows, 10));
  try {
    const q = query(
      collection(db, path),
      orderBy('approvedAt', 'desc'),
      limit(safeLimit)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        buyerName: sanitizeDisplayName(typeof data.buyerName === 'string' ? data.buyerName : 'Player'),
        edition: data.edition === 'full' ? 'full' : 'trial',
        approvedAtMs: data.approvedAt?.toMillis?.() ?? Date.now(),
      };
    });
  } catch (error) {
    // Graceful fallback while index initializes or before first approval is written
    try {
      const fallbackQ = query(collection(db, path), limit(safeLimit));
      const snap = await getDocs(fallbackQ);
      return snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            buyerName: sanitizeDisplayName(typeof data.buyerName === 'string' ? data.buyerName : 'Player'),
            edition: (data.edition === 'full' ? 'full' : 'trial') as LicenseEdition,
            approvedAtMs: data.approvedAt?.toMillis?.() ?? 0,
          };
        })
        .sort((a, b) => b.approvedAtMs - a.approvedAtMs);
    } catch {
      console.warn('Could not load recent approvals:', error);
      return [];
    }
  }
}

export async function rejectUpiOrder(order: SaleOrder, reason = 'UTR not matched in UPI statement'): Promise<void> {
  if (!auth.currentUser || auth.currentUser.email !== SELLER_PAYOUT_EMAIL || !auth.currentUser.emailVerified) {
    throw new Error('Only the verified store owner can reject payments.');
  }
  const orderRef = doc(db, 'orders', order.id);
  try {
    await updateDoc(orderRef, {
      settlementStatus: 'rejected',
      reviewNote: reason.trim().slice(0, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export interface EmailSendResult {
  sent: boolean;
  configured: boolean;
  alreadySent?: boolean;
  error?: string;
}

export async function checkEmailDeliveryStatus(): Promise<boolean | null> {
  if (!auth.currentUser || auth.currentUser.email !== SELLER_PAYOUT_EMAIL || !auth.currentUser.emailVerified) {
    return null;
  }
  try {
    const token = await auth.currentUser.getIdToken();
    const res = await fetch('/api/email/status', {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { configured?: unknown };
    return typeof data.configured === 'boolean' ? data.configured : null;
  } catch {
    return null;
  }
}

export async function sendWelcomeEmail(user: User, displayName: string): Promise<EmailSendResult> {
  try {
    if (!user.emailVerified || !user.email) {
      return { sent: false, configured: false };
    }
    const token = await user.getIdToken();
    const res = await fetch('/api/email/welcome', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ displayName }),
    });
    if (!res.ok) {
      return { sent: false, configured: true, error: 'Could not deliver welcome email.' };
    }
    const data = (await res.json()) as Partial<EmailSendResult>;
    return {
      sent: Boolean(data.sent),
      configured: Boolean(data.configured),
      alreadySent: Boolean(data.alreadySent),
      error: typeof data.error === 'string' ? data.error : undefined,
    };
  } catch {
    return { sent: false, configured: false };
  }
}

export async function sendPurchaseVerifiedEmail(order: SaleOrder): Promise<EmailSendResult> {
  if (!auth.currentUser || auth.currentUser.email !== SELLER_PAYOUT_EMAIL || !auth.currentUser.emailVerified) {
    return { sent: false, configured: false, error: 'Owner verification required.' };
  }
  try {
    const token = await auth.currentUser.getIdToken();
    const res = await fetch('/api/email/purchase-verified', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        buyerEmail: order.buyerEmail,
        buyerName: sanitizeDisplayName(order.buyerName),
        orderCode: order.orderCode,
        edition: order.edition,
        utr: order.utr,
      }),
    });
    if (!res.ok) {
      return { sent: false, configured: true, error: 'Could not deliver receipt email.' };
    }
    const data = (await res.json()) as Partial<EmailSendResult>;
    return {
      sent: Boolean(data.sent),
      configured: Boolean(data.configured),
      alreadySent: Boolean(data.alreadySent),
      error: typeof data.error === 'string' ? data.error : undefined,
    };
  } catch {
    return { sent: false, configured: false, error: 'Email request failed.' };
  }
}
