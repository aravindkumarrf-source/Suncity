export type VehicleId =
  | 'coupe'
  | 'muscle'
  | 'jeep'
  | 'roadster'
  | 'pickup'
  | 'interceptor'
  | 'truck'
  | 'supercar';
export type ControlMode = 'auto' | 'keyboard' | 'joystick' | 'touch';
export type ControlUsed = 'keyboard' | 'joystick' | 'touch';
export type TimeOfDay = 'golden' | 'daylight' | 'dusk';
export type CameraMode = 'rotate' | 'fixed';
export type PlayerGender = 'male' | 'female';

export const PLAYER_CODE_PATTERN = /^[A-Z0-9\-]+$/;
export const OWNER_FIXED_DISPLAY_NAME = 'AK M 03';
export const OWNER_FIXED_PLAYER_CODE = 'M-03';
export const OWNER_FIXED_GENDER: PlayerGender = 'male';
export const PLAYER_MAX_HEALTH = 250;
export const PLAYER_START_ARMOR = 100;
export const BOT_MAX_HEALTH = 400;
export const GUARD_MODE_DURATION_SEC = 600; // 10 minutes active
export const GUARD_MODE_COOLDOWN_SEC = 600; // 10 minutes cooldown after deactivation/expiry

export function generateFixedPlayerIdentity(
  rawName: string,
  gender: PlayerGender,
  uidSeed = ''
): {
  chosenName: string;
  gender: PlayerGender;
  playerCode: string;
  fixedDisplayName: string;
} {
  const cleanedRaw = rawName.trim().replace(/[^a-zA-Z0-9\s\-]/g, '').replace(/\s+/g, ' ');
  const firstWord = (cleanedRaw.split(' ')[0] || 'Driver').slice(0, 14);
  const chosenName = (cleanedRaw || 'Driver').slice(0, 24);
  const gTag = gender === 'female' ? 'F' : 'M';

  // Deterministic 4-digit unique code derived from account UID + name + gender
  const seedStr = `${uidSeed}|${chosenName.toLowerCase()}|${gender}`;
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const unique4 = String((Math.abs(hash) % 9000) + 1000);
  const playerCode = `${gTag}-${unique4}`;
  const fixedDisplayName = `${firstWord}-${playerCode}`.slice(0, 40);

  return {
    chosenName,
    gender,
    playerCode,
    fixedDisplayName,
  };
}

export interface VehicleSpec {
  id: VehicleId;
  name: string;
  classLabel: string;
  price: number;
  maxSpeed: number;
  accel: number;
  handling: number;
  driftGrip: number;
  maxHealth: number;
  width: number;
  length: number;
  defaultPaint: string;
  description: string;
}

export const VEHICLE_SPECS: Record<VehicleId, VehicleSpec> = {
  coupe: {
    id: 'coupe',
    name: 'Solstice GT',
    classLabel: 'Sports Coupe',
    price: 0,
    maxSpeed: 315,
    accel: 265,
    handling: 2.8,
    driftGrip: 0.94,
    maxHealth: 100,
    width: 28,
    length: 54,
    defaultPaint: '#C83E2B',
    description: 'Balanced coastal coupe with predictable drift angles and quick recovery.',
  },
  muscle: {
    id: 'muscle',
    name: 'Vanguard V8',
    classLabel: 'Muscle Classic',
    price: 12000,
    maxSpeed: 340,
    accel: 295,
    handling: 2.5,
    driftGrip: 0.91,
    maxHealth: 125,
    width: 30,
    length: 58,
    defaultPaint: '#D97706',
    description: 'Heavy torque launcher built for sweeping power slides and ramming roadblocks.',
  },
  jeep: {
    id: 'jeep',
    name: 'Canyon 4x4',
    classLabel: 'Off-Road Jeep',
    price: 18000,
    maxSpeed: 305,
    accel: 280,
    handling: 2.9,
    driftGrip: 0.93,
    maxHealth: 185,
    width: 31,
    length: 56,
    defaultPaint: '#1E6B52',
    description: 'Boxy 4x4 with roof rack, rear spare wheel, chunky tires, and rugged corner armor.',
  },
  roadster: {
    id: 'roadster',
    name: 'Mira Spyder',
    classLabel: 'Open Roadster',
    price: 24000,
    maxSpeed: 355,
    accel: 320,
    handling: 3.05,
    driftGrip: 0.95,
    maxHealth: 90,
    width: 27,
    length: 50,
    defaultPaint: '#1E6B52',
    description: 'Featherweight convertible engineered for razor-sharp downtown alley turns.',
  },
  pickup: {
    id: 'pickup',
    name: 'Harbor Pickup',
    classLabel: 'Pickup Truck',
    price: 28000,
    maxSpeed: 325,
    accel: 285,
    handling: 2.55,
    driftGrip: 0.92,
    maxHealth: 210,
    width: 32,
    length: 66,
    defaultPaint: '#1D6B82',
    description: 'Heavy-duty crew cab with steel bull bar and ribbed open bed built to smash roadblocks.',
  },
  interceptor: {
    id: 'interceptor',
    name: 'Coastline Interceptor',
    classLabel: 'Pursuit Sedan',
    price: 40000,
    maxSpeed: 375,
    accel: 315,
    handling: 2.75,
    driftGrip: 0.95,
    maxHealth: 165,
    width: 30,
    length: 58,
    defaultPaint: '#2A3342',
    description: 'Reinforced chassis with high ram resistance and active strobe bar on boost.',
  },
  truck: {
    id: 'truck',
    name: 'Sunline Freighter',
    classLabel: 'Cargo Truck',
    price: 45000,
    maxSpeed: 265,
    accel: 205,
    handling: 2.1,
    driftGrip: 0.89,
    maxHealth: 260,
    width: 35,
    length: 84,
    defaultPaint: '#D8DEE6',
    description: 'Armored long-wheelbase hauler with dual rear axles and massive chase durability.',
  },
  supercar: {
    id: 'supercar',
    name: 'Helios Apex',
    classLabel: 'Hyper Coupe',
    price: 75000,
    maxSpeed: 425,
    accel: 380,
    handling: 3.1,
    driftGrip: 0.96,
    maxHealth: 115,
    width: 30,
    length: 56,
    defaultPaint: '#E85D2A',
    description: 'Low-slung harbor runaway built to outrun five-star coastal pursuit units.',
  },
};

export const VEHICLE_ORDER: VehicleId[] = [
  'coupe',
  'muscle',
  'jeep',
  'roadster',
  'pickup',
  'interceptor',
  'truck',
  'supercar',
];

export const PAINT_SWATCHES: { name: string; hex: string; founderOnly?: boolean }[] = [
  { name: 'Sunset Crimson', hex: '#C83E2B' },
  { name: 'Blaze Orange', hex: '#E85D2A' },
  { name: 'Amber Gold', hex: '#D97706' },
  { name: 'Harbor Emerald', hex: '#1E6B52' },
  { name: 'Pacific Teal', hex: '#1D6B82' },
  { name: 'Midnight Slate', hex: '#2A3342' },
  { name: 'Ivory Pearl', hex: '#D8DEE6' },
  { name: 'Burgundy Wine', hex: '#7A2334' },
  { name: 'Obsidian Gold (Founder)', hex: '#D4AF37', founderOnly: true },
  { name: 'Champagne Satin (Founder)', hex: '#E6D3A3', founderOnly: true },
];

export interface PlayerProfile {
  uid: string;
  displayName: string;
  gender?: PlayerGender;
  playerCode?: string;
  identityLocked?: boolean;
  photoURL?: string;
  cash: number;
  score: number;
  respect: number;
  heistsCompleted: number;
  escapesCompleted: number;
  selectedVehicle: VehicleId;
  selectedPaint: string;
  unlockedVehicles: VehicleId[];
  controlMode: ControlMode;
  isPublicLeaderboard: boolean;
}

export type LicenseEdition = 'trial' | 'full';

export const GAME_TRIAL_PRICE_INR = 7;
export const GAME_TRIAL_DURATION_SEC = 2592000; // 30 days (monthly subscription)
export const GAME_PRICE_INR = 791;
export const SELLER_PAYOUT_EMAIL = 'aravindkumarrf@gmail.com';
export const DAILY_TAKEDOWN_LIMIT = 30;
export const FREE_PLAY_DURATION_SEC = 1800; // 30 minutes per logged-in player per day (always available 24/7)
export const FREE_PLAY_START_HOUR = 0;
export const FREE_PLAY_END_HOUR = 24;

export function isFreePlayWindowOpen(): boolean {
  return true;
}

export function formatUntilFreePlayWindow(): string {
  return '0m';
}

export function formatFreePlayClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const IST_OFFSET_MS = 19800 * 1000; // UTC+5:30 (India Standard Time)

export function getIstDateKey(epochMs: number): string {
  const ist = new Date(epochMs + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatUntilNextIstMidnight(epochMs: number): string {
  const istMs = epochMs + IST_OFFSET_MS;
  const dayMs = 86400 * 1000;
  const nextMidnightIstMs = (Math.floor(istMs / dayMs) + 1) * dayMs;
  const diffMin = Math.max(1, Math.ceil((nextMidnightIstMs - istMs) / 60000));
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function getLocalDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatUntilTomorrow(now = new Date()): string {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  const diffMin = Math.max(1, Math.ceil((next.getTime() - now.getTime()) / 60000));
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function formatPassRemaining(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  if (safe >= 86400) {
    const d = Math.floor(safe / 86400);
    const h = Math.floor((safe % 86400) / 3600);
    return `${d}d ${h}h`;
  }
  if (safe >= 3600) {
    const h = Math.floor(safe / 3600);
    const m = Math.floor((safe % 3600) / 60);
    return `${h}h ${m}m`;
  }
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const TRIAL_PERKS: string[] = [
  `30 days of online access (${DAILY_TAKEDOWN_LIMIT} player takedowns per day rule)`,
  'Live multiplayer lobby with dual-stick 360° aim, keyboard & USB controls',
  'Manual monthly renewal via UPI — no auto-debit, upgrade anytime',
];

export const FULL_GAME_PERKS: string[] = [
  'All-Access Studio Pass: Sunline City (live now) + every future Sunline brand browser game on the same Gmail ID',
  `Lifetime access across devices (no monthly fee; ${DAILY_TAKEDOWN_LIMIT} takedowns/day rule)`,
  'Numbered Black & Gold Membership Card (download & share)',
  'Founders Badge, Gold Crest & exclusive gold/VIP cosmetics in current & future Sunline browser games',
];

export type OrderSettlementStatus =
  | 'pending_verification'
  | 'approved'
  | 'rejected'
  | 'demo_recorded';

export const UPI_ID_RE = /^[a-zA-Z0-9._\-]{2,64}@[a-zA-Z0-9]{2,32}$/;
export const UTR_RE = /^[A-Z0-9]{8,32}$/;
export const QR_DATA_URL_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
export const MAX_QR_DATA_URL_LEN = 180000;
export const DEFAULT_OWNER_QR_PATH = '/assets/aistudio/upi_qr_only.png';

export interface StoreUpiConfig {
  upiId: string;
  payeeName: string;
  note: string;
  qrImageDataUrl?: string;
  updatedAtMs: number;
}

export const DEFAULT_UPI_CONFIG: StoreUpiConfig = {
  upiId: 'aravindkumarrf@oksbi',
  payeeName: 'Sunline City',
  note: 'Scan to pay with any UPI app, then enter your UTR ID below.',
  qrImageDataUrl: DEFAULT_OWNER_QR_PATH,
  updatedAtMs: 0,
};

export function isSafeQrSrc(src: string | undefined | null): src is string {
  if (!src) return false;
  if (src === DEFAULT_OWNER_QR_PATH) return true;
  return src.length <= MAX_QR_DATA_URL_LEN && QR_DATA_URL_RE.test(src);
}

export interface GameLicense {
  uid: string;
  email: string;
  edition: LicenseEdition;
  priceInr: number;
  durationSec: number; // 2592000 (30 days) for monthly subscription, 0 for lifetime
  currency: 'INR';
  orderCode: string;
  status: 'active';
  checkoutMode: 'upi_manual' | 'demo';
  purchasedAtMs: number;
  expiresAtMs: number | null; // null for lifetime full game
}

export interface SaleOrder {
  id: string;
  orderCode: string;
  buyerUid: string;
  buyerEmail: string;
  buyerName: string;
  edition: LicenseEdition;
  amountInr: number;
  currency: 'INR';
  paymentMethod: 'upi_manual' | 'demo';
  utr: string;
  settlementStatus: OrderSettlementStatus;
  reviewNote?: string;
  payoutAccount: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface RecentApproval {
  id: string;
  buyerName: string;
  edition: LicenseEdition;
  approvedAtMs: number;
}

export type PlayerLetterKind = 'welcome' | 'purchase_verified';

export interface PlayerLetter {
  id: string;
  uid: string;
  kind: PlayerLetterKind;
  title: string;
  body: string;
  orderCode?: string;
  edition?: LicenseEdition;
  amountInr?: number;
  utr?: string;
  isRead: boolean;
  createdAtMs: number;
}

export interface RunSessionRecord {
  id: string;
  uid: string;
  displayName: string;
  cashEarned: number;
  scoreEarned: number;
  heistsDone: number;
  maxWanted: number;
  durationSec: number;
  vehicle: VehicleId;
  controlUsed: ControlUsed;
  createdAtMs: number;
}

export interface RemotePlayerState {
  id: string;
  name: string;
  playerNumber?: number;
  gender?: PlayerGender;
  identityLocked?: boolean;
  guardActive?: boolean;
  x: number;
  y: number;
  angle: number;
  speed: number;
  inVehicle: boolean;
  vehicleType: VehicleId;
  paint: string;
  wanted: number;
  health: number;
  carryingLoot: boolean;
  isBoosting: boolean;
  isFounder?: boolean;
  updatedAt: number;
}

export interface GameTask {
  id: string;
  title: string;
  description: string;
  metric: 'heists' | 'driftPoints' | 'escapes' | 'takedowns' | 'topSpeedMph';
  target: number;
  rewardCash: number;
  rewardScore: number;
  rewardRespect: number;
}

export const GAME_TASKS: GameTask[] = [
  {
    id: 'first-drop',
    title: 'First Score',
    description: 'Pick up a golden vault drop and deliver it safely.',
    metric: 'heists',
    target: 1,
    rewardCash: 3000,
    rewardScore: 500,
    rewardRespect: 150,
  },
  {
    id: 'drift-king',
    title: 'Drift King',
    description: 'Chain power slides with Space or A to earn 1,200 drift points.',
    metric: 'driftPoints',
    target: 1200,
    rewardCash: 2500,
    rewardScore: 400,
    rewardRespect: 120,
  },
  {
    id: 'speed-demon',
    title: 'Coastal Velocity',
    description: 'Hit 125 MPH in any car using Nitro Boost (Shift or Y).',
    metric: 'topSpeedMph',
    target: 125,
    rewardCash: 2000,
    rewardScore: 350,
    rewardRespect: 100,
  },
  {
    id: 'clean-escape',
    title: 'Clean Getaway',
    description: 'Outrun a police pursuit until your wanted heat clears.',
    metric: 'escapes',
    target: 1,
    rewardCash: 4000,
    rewardScore: 650,
    rewardRespect: 200,
  },
  {
    id: 'street-enforcer',
    title: 'Roadblock Breaker',
    description: 'Disable 2 chasing patrol cruisers with your weapon.',
    metric: 'takedowns',
    target: 2,
    rewardCash: 6000,
    rewardScore: 900,
    rewardRespect: 280,
  },
  {
    id: 'grand-heist',
    title: 'Harbor Mastermind',
    description: 'Complete 3 vault heist deliveries across Sunline City.',
    metric: 'heists',
    target: 3,
    rewardCash: 12000,
    rewardScore: 1800,
    rewardRespect: 500,
  },
];

export interface TaskProgressStats {
  heists: number;
  driftPoints: number;
  escapes: number;
  takedowns: number;
  topSpeedMph: number;
}

export interface GameHudSnapshot {
  phase: 'TITLE' | 'PLAYING' | 'PAUSED' | 'BUSTED';
  playerTag: string;
  gender: PlayerGender;
  cash: number;
  sessionCash: number;
  score: number;
  respect: number;
  health: number;
  maxHealth: number;
  armor: number;
  nitro: number;
  speedMph: number;
  wanted: number;
  escapeTimer: number;
  inVehicle: boolean;
  vehicleName: string;
  vehicleId: VehicleId;
  vehicleHealth: number;
  vehicleMaxHealth: number;
  canEnterVehicle: boolean;
  nearbyVehicleName: string;
  carryingLoot: boolean;
  lootValue: number;
  objectiveLabel: string;
  objectiveDistance: number;
  districtName: string;
  heistsCompleted: number;
  onlineCount: number;
  botCount: number;
  wsConnected: boolean;
  activeControl: ControlUsed;
  gamepadConnected: boolean;
  gamepadName: string;
  comboText: string;
  alertText: string;
  bustedReason: string;
  bustedByPlayer: boolean;
  timeOfDay: TimeOfDay;
  cameraMode: CameraMode;
  muted: boolean;
  guardActive: boolean;
  guardRemainingSec: number;
  guardCooldownSec: number;
  policeStop: PoliceStopPrompt | null;
  race?: RaceHudState | null;
  taskStats: TaskProgressStats;
}

export interface RaceHudState {
  active: boolean;
  trackName: string;
  lap: number;
  totalLaps: number;
  checkpoint: number;
  totalCheckpoints: number;
  elapsedSec: number;
  maxSec: number;
  goldSec: number;
  silverSec: number;
  bestSec: number | null;
  practiceOnly: boolean;
  nextLabel: string;
}

export interface PoliceStopPrompt {
  active: boolean;
  wanted: number;
  fineAmount: number;
  bailAmount: number;
  canAffordFine: boolean;
  hasLoot: boolean;
}

export interface ServerToClientMessage {
  type: 'welcome' | 'state:init' | 'players:snapshot' | 'player:joined' | 'player:updated' | 'player:left' | 'fx:shot' | 'fx:takedown' | 'event:feed' | 'pong';
  selfId?: string;
  selfNumber?: number;
  players?: RemotePlayerState[];
  player?: RemotePlayerState;
  id?: string;
  shooterId?: string;
  shooterName?: string;
  shooterGuard?: boolean;
  killerId?: string;
  killerName?: string;
  targetId?: string;
  targetName?: string;
  x?: number;
  y?: number;
  angle?: number;
  maxDist?: number;
  text?: string;
  author?: string;
  timestamp?: number;
}

export interface ClientToServerMessage {
  type: 'player:join' | 'player:update' | 'fx:shot' | 'fx:takedown' | 'event:announce' | 'ping';
  name?: string;
  gender?: PlayerGender;
  identityLocked?: boolean;
  guardActive?: boolean;
  x?: number;
  y?: number;
  angle?: number;
  speed?: number;
  inVehicle?: boolean;
  vehicleType?: VehicleId;
  paint?: string;
  wanted?: number;
  health?: number;
  carryingLoot?: boolean;
  isBoosting?: boolean;
  isFounder?: boolean;
  killerId?: string;
  killerName?: string;
  maxDist?: number;
  text?: string;
}

export function getDistrictName(x: number, y: number): string {
  if (x < 340) return 'West Shore Pier';
  if (x < 1060) return 'Oceanfront Strip';
  if (x < 2100 && y < 1260) return 'Downtown Plaza';
  if (x < 2100) return 'Palm Park';
  return 'Harbor Docks';
}
