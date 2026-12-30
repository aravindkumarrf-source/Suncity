import {
  BUILDINGS,
  DROPOFF_POINTS,
  HEIST_POINTS,
  HOSPITALS,
  PIER_RECT,
  RACE_CHECKPOINTS,
  RACE_COOLDOWN_SEC,
  RACE_GOLD_SEC,
  RACE_LAPS,
  RACE_MAX_SEC,
  RACE_SILVER_SEC,
  RACE_START,
  RACE_TRACK_NAME,
  ROAD_WIDTH,
  ROAD_X,
  ROAD_Y,
  TOLL_GATES,
  TREES,
  WATER_ZONES,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  resolveCircleBuildingCollisions,
} from './cityData';
import { GameAudio } from './audio';
import { InputManager, type GamepadDiagnostics } from './inputManager';
import {
  BOT_MAX_HEALTH,
  GUARD_MODE_COOLDOWN_SEC,
  GUARD_MODE_DURATION_SEC,
  PLAYER_MAX_HEALTH,
  PLAYER_START_ARMOR,
  VEHICLE_SPECS,
  getDistrictName,
  type CameraMode,
  type ClientToServerMessage,
  type ControlUsed,
  type GameHudSnapshot,
  type PlayerGender,
  type RemotePlayerState,
  type ServerToClientMessage,
  type TimeOfDay,
  type VehicleId,
} from './types';

interface VehicleEntity {
  id: string;
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  type: VehicleId;
  paint: string;
  health: number;
  maxHealth: number;
  isPolice: boolean;
  isTraffic: boolean;
  driverId: string | null; // 'player' | null | 'ai'
  aiAxis: 'x' | 'y';
  aiDir: 1 | -1;
  aiLaneOffset: number;
  sirenPhase: number;
  hitFlash: number;
}

interface PedEntity {
  x: number;
  y: number;
  angle: number;
  speed: number;
  shirt: string;
  axis: 'x' | 'y';
  dir: 1 | -1;
  panicTimer: number;
  gender: PlayerGender;
}

interface BotPlayerEntity {
  id: string;
  name: string;
  x: number;
  y: number;
  angle: number;
  shirt: string;
  health: number;
  maxHealth: number;
  patrolAxis: 'x' | 'y';
  patrolDir: 1 | -1;
  hostile: boolean;
  hostileTimer: number;
  fireCooldown: number;
  punchCooldown: number;
  hitFlash: number;
  respawnTimer: number;
  punchAnim: number;
  punchAngle: number;
  gender: PlayerGender;
  strafeDir: 1 | -1;
  strafeTimer: number;
  burstLeft: number;
  retreatTimer: number;
  hasRetreated: boolean;
  pushCloseTimer: number;
  seekingHospitalId: string | null;
  hospitalPauseTimer: number;
  hospitalSlideTimer: number;
  isHealingAtHospital: boolean;
}

interface PoliceOfficerEntity {
  id: string;
  carId: string;
  x: number;
  y: number;
  angle: number;
  state: 'approaching' | 'demanding' | 'chasing' | 'returning';
  demandDismissed: boolean;
  health: number;
  maxHealth: number;
  hitFlash: number;
  fireCooldown: number;
  punchCooldown: number;
  punchAnim: number;
  punchAngle: number;
  returnTimer: number;
  gender: PlayerGender;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  fromPlayer: boolean;
  color: string;
  shooterId?: string;
  shooterName?: string;
  shooterGuard?: boolean;
  botName?: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  kind: 'smoke' | 'spark' | 'text' | 'ring';
  text?: string;
}

interface SkidMark {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  alpha: number;
}

export interface FeedItem {
  id: string;
  text: string;
  timestamp: number;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: GameHudSnapshot) => void;
  onFeedEvent: (item: FeedItem) => void;
  onProgressSave: (delta: {
    cash: number;
    score: number;
    respect: number;
    heistsCompleted: number;
    escapesCompleted: number;
  }) => void;
  onRunEnded: (summary: {
    cashEarned: number;
    scoreEarned: number;
    heistsDone: number;
    maxWanted: number;
    durationSec: number;
    vehicle: VehicleId;
    controlUsed: ControlUsed;
  }) => void;
  onPvpTakedown?: (killerName: string) => void;
}

const TIME_PALETTES: Record<
  TimeOfDay,
  {
    ground: string;
    sand: string;
    ocean: string;
    oceanDeep: string;
    road: string;
    sidewalk: string;
    park: string;
    shadow: string;
    ambientOverlay: string;
    lightsOn: boolean;
    sunDx: number;
    sunDy: number;
  }
> = {
  golden: {
    ground: '#2D343B',
    sand: '#D4B684',
    ocean: '#1E6E7D',
    oceanDeep: '#124957',
    road: '#2B3139',
    sidewalk: '#6E6B66',
    park: '#3D6A4A',
    shadow: 'rgba(11, 15, 22, 0.36)',
    ambientOverlay: 'rgba(232, 132, 58, 0.08)',
    lightsOn: true,
    sunDx: 1,
    sunDy: 0.72,
  },
  daylight: {
    ground: '#3A4248',
    sand: '#DEC69A',
    ocean: '#238296',
    oceanDeep: '#175B6C',
    road: '#343B44',
    sidewalk: '#86898D',
    park: '#467B52',
    shadow: 'rgba(12, 18, 28, 0.28)',
    ambientOverlay: 'rgba(255, 250, 235, 0.02)',
    lightsOn: false,
    sunDx: 0.7,
    sunDy: 0.85,
  },
  dusk: {
    ground: '#1F2630',
    sand: '#8B7B68',
    ocean: '#144154',
    oceanDeep: '#0B2836',
    road: '#212730',
    sidewalk: '#474F59',
    park: '#264639',
    shadow: 'rgba(4, 7, 12, 0.52)',
    ambientOverlay: 'rgba(19, 32, 66, 0.24)',
    lightsOn: true,
    sunDx: 1.15,
    sunDy: 0.48,
  },
};

const TRAFFIC_PAINTS = ['#D8DEE6', '#8E9BAA', '#3D6E8F', '#B65B43', '#496E5B', '#C9A24B', '#525E6E'];
const SHIRT_COLORS = ['#E85D2A', '#E5A93B', '#38BDF8', '#F1F5F9', '#D946EF', '#10B981', '#F43F5E'];

function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class SunlineEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private minimapCtx: CanvasRenderingContext2D | null = null;
  private callbacks: EngineCallbacks;
  public input: InputManager;
  public audio: GameAudio;

  private rafId: number | null = null;
  private lastTime = 0;
  private timeSec = 0;
  private hudThrottle = 0;

  // Game State
  private phase: 'TITLE' | 'PLAYING' | 'PAUSED' | 'BUSTED' = 'TITLE';
  private timeOfDay: TimeOfDay = 'golden';

  // Player Profile Mirror
  private playerName = 'Driver';
  private playerGender: PlayerGender = 'male';
  private identityLocked = false;
  private guardActiveUntilMs = 0;
  private guardCooldownUntilMs = 0;
  private lastGuardNoticeAt = -10;
  private cash = 2500;
  private score = 0;
  private respect = 0;
  private heistsCompleted = 0;
  private escapesCompleted = 0;
  private preferredVehicle: VehicleId = 'coupe';
  private preferredPaint = '#C83E2B';
  private isFounder = false;

  // Session run stats
  private sessionCash = 0;
  private sessionScore = 0;
  private sessionHeists = 0;
  private sessionMaxWanted = 0;
  private sessionStartSec = 0;
  private bustedReason = '';
  private bustedByPlayer = false;
  private lastPvpAttacker: { id: string; name: string; at: number } | null = null;

  // Lifetime task stats (seeded from profile / local state)
  private totalDriftPoints = 0;
  private totalTakedowns = 0;
  private peakSpeedMph = 0;

  // Player avatar
  private playerX = 1020;
  private playerY = 1280;
  private playerAngle = 0;
  private playerAimAngle = 0;
  private lastManualAimAngle: number | null = null;
  private isAimingSightActive = false;
  private playerHealth = PLAYER_MAX_HEALTH;
  private playerMaxHealth = PLAYER_MAX_HEALTH;
  private playerArmor = PLAYER_START_ARMOR;
  private nitro = 100;
  private currentVehicle: VehicleEntity | null = null;
  private fireCooldown = 0;
  private punchCooldown = 0;
  private playerPunchAnim = 0;
  private playerPunchAngle = 0;
  private damageFlash = 0;
  private wanted = 0;
  private escapeTimer = 0;
  private policeDispatchDelay = 0;
  private pendingPoliceBackup = false;
  private hospitalCooldown = 0;
  private hospitalCombatPause = 0;
  private hospitalActiveId: string | null = null;
  private hospitalMode: 'fast' | 'basic' | null = null;
  private hospitalProgress = 0;
  private hospitalRatePerSec = 0;
  private hospitalStartMissingHp = 0;
  private hospitalNoticeTimer = 0;
  // Street Race Track (2-lap Sunline Grand Circuit)
  private raceActive = false;
  private raceLap = 1;
  private raceCpIndex = 0;
  private raceElapsedSec = 0;
  private raceCooldownSec = 0;
  private racePracticeOnly = false;
  private raceNoticeTimer = 0;
  private raceBestSec: number | null = (() => {
    try {
      const raw = window.localStorage.getItem('sunline_race_best_sec');
      const val = raw ? Number(raw) : NaN;
      return Number.isFinite(val) && val > 10 ? val : null;
    } catch {
      return null;
    }
  })();
  private driftScoreAccum = 0;
  private comboText = '';
  private comboTimer = 0;
  private alertText = '';
  private alertTimer = 0;
  private lastActiveControl: ControlUsed = 'keyboard';
  private playerIsBoosting = false;

  // Heist Objective
  private carryingLoot = false;
  private lootValue = 0;
  private activeHeistIdx = 0;
  private activeDropoffIdx = 0;

  // Camera
  private camX = 1020;
  private camY = 1280;
  private camAngle = 0;
  private cameraMode: CameraMode = 'rotate';
  private shake = 0;

  // World entities
  private vehicles: VehicleEntity[] = [];
  private peds: PedEntity[] = [];
  private bots: BotPlayerEntity[] = [];
  private officers: PoliceOfficerEntity[] = [];
  private policeStopCooldown = 0;
  private playerOnFootSpeed = 0;
  private bullets: Bullet[] = [];
  private particles: Particle[] = [];
  private skids: SkidMark[] = [];
  private tollStates = new Map<string, { cooldown: number; status: 'idle' | 'paid' | 'alert'; statusTimer: number }>();

  // Real-time WebSocket Multiplayer
  private ws: WebSocket | null = null;
  private selfId: string | null = null;
  private selfNumber: number | null = null;
  private wsConnected = false;
  private wsReconnectTimer: number | null = null;
  private wsSendTimer = 0;
  private wsIdleHeartbeat = 0;
  private wsLastSentKey = '';
  private seenTakedownKeys = new Set<string>();
  private remotePlayers = new Map<string, RemotePlayerState & { rx: number; ry: number; ra: number }>();

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.callbacks = callbacks;
    this.input = new InputManager();
    this.audio = new GameAudio();

    this.loadGuardState();
    this.initWorld();
    this.resize();
    window.addEventListener('resize', this.resize);
    this.input.attach();
    this.connectWebSocket();
  }

  private loadGuardState() {
    try {
      const raw = window.localStorage.getItem('sunline_guard_state_v1');
      if (!raw) return;
      const parsed = JSON.parse(raw) as { activeUntilMs?: unknown; cooldownUntilMs?: unknown };
      const now = Date.now();
      const activeUntil = typeof parsed.activeUntilMs === 'number' && Number.isFinite(parsed.activeUntilMs) ? parsed.activeUntilMs : 0;
      const cooldownUntil = typeof parsed.cooldownUntilMs === 'number' && Number.isFinite(parsed.cooldownUntilMs) ? parsed.cooldownUntilMs : 0;
      if (activeUntil > now) {
        this.guardActiveUntilMs = Math.min(activeUntil, now + GUARD_MODE_DURATION_SEC * 1000);
        this.guardCooldownUntilMs = 0;
      } else if (activeUntil > 0 && activeUntil <= now) {
        // Guard finished while away — apply remaining 10-min cooldown from expiry time
        const derivedCooldown = activeUntil + GUARD_MODE_COOLDOWN_SEC * 1000;
        this.guardActiveUntilMs = 0;
        this.guardCooldownUntilMs = derivedCooldown > now ? derivedCooldown : 0;
      } else if (cooldownUntil > now) {
        this.guardActiveUntilMs = 0;
        this.guardCooldownUntilMs = Math.min(cooldownUntil, now + GUARD_MODE_COOLDOWN_SEC * 1000);
      }
    } catch {
      // ignore storage errors
    }
  }

  private saveGuardState() {
    try {
      window.localStorage.setItem(
        'sunline_guard_state_v1',
        JSON.stringify({
          activeUntilMs: this.guardActiveUntilMs,
          cooldownUntilMs: this.guardCooldownUntilMs,
        })
      );
    } catch {
      // ignore storage errors
    }
  }

  private isGuardActive(now = Date.now()): boolean {
    if (this.guardActiveUntilMs > 0 && now >= this.guardActiveUntilMs) {
      this.guardActiveUntilMs = 0;
      this.guardCooldownUntilMs = now + GUARD_MODE_COOLDOWN_SEC * 1000;
      this.saveGuardState();
      this.emitAlert('Guard Mode ended — 10 min cooldown started');
      this.pushGuardUpdateWs();
    }
    return this.guardActiveUntilMs > now;
  }

  public toggleGuardMode(): boolean {
    const now = Date.now();
    if (this.isGuardActive(now)) {
      this.guardActiveUntilMs = 0;
      this.guardCooldownUntilMs = now + GUARD_MODE_COOLDOWN_SEC * 1000;
      this.saveGuardState();
      this.emitAlert('Guard Mode OFF — 10 min cooldown started');
      this.pushGuardUpdateWs();
      this.pushHud();
      return false;
    }
    if (this.guardCooldownUntilMs > now) {
      const left = Math.ceil((this.guardCooldownUntilMs - now) / 1000);
      const m = Math.floor(left / 60);
      const s = left % 60;
      this.emitAlert(`Guard Mode recharging (${m}:${String(s).padStart(2, '0')} left)`);
      this.pushHud();
      return false;
    }
    this.guardActiveUntilMs = now + GUARD_MODE_DURATION_SEC * 1000;
    this.guardCooldownUntilMs = 0;
    this.saveGuardState();
    this.emitAlert('Guard Mode ON (10 min) — PvP blocked, bots OK');
    this.pushGuardUpdateWs();
    this.pushHud();
    return true;
  }

  private pushGuardUpdateWs() {
    if (!this.wsConnected || this.ws?.readyState !== WebSocket.OPEN) return;
    this.sendWs({
      type: 'player:update',
      name: this.playerName,
      gender: this.playerGender,
      identityLocked: this.identityLocked,
      guardActive: this.guardActiveUntilMs > Date.now(),
      x: Math.round(this.playerX * 10) / 10,
      y: Math.round(this.playerY * 10) / 10,
      angle: Math.round(this.playerAngle * 100) / 100,
      speed: this.currentVehicle ? Math.round(Math.hypot(this.currentVehicle.vx, this.currentVehicle.vy)) : 0,
      inVehicle: Boolean(this.currentVehicle),
      vehicleType: this.currentVehicle?.type ?? this.preferredVehicle,
      paint: this.currentVehicle?.paint ?? this.preferredPaint,
      wanted: this.wanted,
      health: Math.round(this.playerHealth),
      carryingLoot: this.carryingLoot,
      isBoosting: this.playerIsBoosting,
      isFounder: this.isFounder,
    });
  }

  public setMinimapCanvas(el: HTMLCanvasElement | null) {
    this.minimapCanvas = el;
    this.minimapCtx = el ? el.getContext('2d') : null;
  }

  public setPlayerIdentity(opts: {
    name: string;
    cash: number;
    score: number;
    respect: number;
    heistsCompleted: number;
    escapesCompleted: number;
    selectedVehicle: VehicleId;
    selectedPaint: string;
    isFounder?: boolean;
    gender?: PlayerGender;
    identityLocked?: boolean;
  }) {
    this.playerName = opts.name;
    if (opts.gender) {
      this.playerGender = opts.gender;
    }
    this.identityLocked = Boolean(opts.identityLocked);
    this.cash = opts.cash;
    this.score = opts.score;
    this.respect = opts.respect;
    this.heistsCompleted = opts.heistsCompleted;
    this.escapesCompleted = opts.escapesCompleted;
    this.preferredVehicle = opts.selectedVehicle;
    this.preferredPaint = opts.selectedPaint;
    this.isFounder = Boolean(opts.isFounder);

    // Update starter vehicle look if player hasn't stolen a different car yet
    const starter = this.vehicles.find((v) => v.id === 'player-garage-car');
    if (starter) {
      const spec = VEHICLE_SPECS[this.preferredVehicle];
      starter.type = this.preferredVehicle;
      starter.paint = this.preferredPaint;
      starter.maxHealth = spec.maxHealth;
      starter.health = Math.min(starter.health, spec.maxHealth);
      if (this.phase === 'TITLE') {
        starter.health = spec.maxHealth;
      }
    }

    if (this.wsConnected && this.ws?.readyState === WebSocket.OPEN) {
      this.sendWs({
        type: 'player:join',
        name: this.playerName,
        gender: this.playerGender,
        identityLocked: this.identityLocked,
        guardActive: this.isGuardActive(),
        x: this.playerX,
        y: this.playerY,
        angle: this.playerAngle,
        inVehicle: Boolean(this.currentVehicle),
        vehicleType: this.currentVehicle?.type ?? this.preferredVehicle,
        paint: this.currentVehicle?.paint ?? this.preferredPaint,
        wanted: this.wanted,
        health: this.playerHealth,
        carryingLoot: this.carryingLoot,
        isBoosting: false,
        isFounder: this.isFounder,
      });
    }
    this.pushHud();
  }

  public setTimeOfDay(t: TimeOfDay) {
    this.timeOfDay = t;
  }

  public setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
    this.pushHud();
  }

  public toggleCameraMode(): CameraMode {
    this.cameraMode = this.cameraMode === 'rotate' ? 'fixed' : 'rotate';
    this.pushHud();
    return this.cameraMode;
  }

  public payPoliceFine() {
    if (this.phase !== 'PLAYING' || this.wanted <= 0) return;
    const fine = this.wanted * 150;
    if (this.cash < fine) {
      this.emitAlert(`Need $${fine} to pay the spot fine — surrender or run!`);
      this.pushHud();
      return;
    }
    this.cash -= fine;
    this.wanted = 0;
    this.escapeTimer = 0;
    this.policeDispatchDelay = 0;
    this.pendingPoliceBackup = false;
    this.policeStopCooldown = 6;
    for (const o of this.officers) {
      o.state = 'returning';
      o.demandDismissed = true;
    }
    this.audio.playCash();
    this.spawnPopup(this.playerX, this.playerY - 36, `Fine Paid -$${fine}`, '#34D399');
    this.emitAlert(`Spot fine paid (-$${fine}) — You are free to go.`);
    this.callbacks.onProgressSave({
      cash: this.cash,
      score: this.score,
      respect: this.respect,
      heistsCompleted: this.heistsCompleted,
      escapesCompleted: this.escapesCompleted,
    });
    this.pushHud();
  }

  public surrenderToPolice() {
    if (this.phase !== 'PLAYING' || this.wanted <= 0) return;
    const bail = Math.min(Math.round(this.cash), this.wanted * 100);
    const hadLoot = this.carryingLoot;
    this.cash = Math.max(0, this.cash - bail);
    this.carryingLoot = false;
    this.lootValue = 0;
    this.wanted = 0;
    this.escapeTimer = 0;
    this.policeDispatchDelay = 0;
    this.pendingPoliceBackup = false;
    this.policeStopCooldown = 6;
    for (const o of this.officers) {
      o.state = 'returning';
      o.demandDismissed = true;
    }
    this.audio.playDoor();
    this.spawnPopup(this.playerX, this.playerY - 36, 'Surrendered · Cleared', '#E5A93B');
    const details = hadLoot
      ? `Loot seized & $${bail} bail paid — Wanted cleared.`
      : bail > 0
      ? `Surrendered — $${bail} bail paid, Wanted cleared.`
      : 'Surrendered — Wanted cleared.';
    this.emitAlert(details);
    this.callbacks.onProgressSave({
      cash: this.cash,
      score: this.score,
      respect: this.respect,
      heistsCompleted: this.heistsCompleted,
      escapesCompleted: this.escapesCompleted,
    });
    this.pushHud();
  }

  public refusePoliceStop() {
    for (const o of this.officers) {
      if (o.state === 'demanding' || o.state === 'approaching') {
        o.demandDismissed = true;
        o.state = 'chasing';
      }
    }
    this.emitAlert('Officer pursuing — run or fight back!');
    this.pushHud();
  }

  public seedTaskStats(stats: { driftPoints: number; takedowns: number; topSpeedMph: number }) {
    this.totalDriftPoints = Math.max(this.totalDriftPoints, stats.driftPoints);
    this.totalTakedowns = Math.max(this.totalTakedowns, stats.takedowns);
    this.peakSpeedMph = Math.max(this.peakSpeedMph, stats.topSpeedMph);
  }

  public awardTaskReward(reward: { title: string; cash: number; score: number; respect: number }) {
    this.cash += reward.cash;
    this.score += reward.score;
    this.respect += reward.respect;
    this.sessionCash += reward.cash;
    this.sessionScore += reward.score;
    this.audio.playCash();
    this.spawnPopup(this.playerX, this.playerY - 40, `TASK +$${reward.cash.toLocaleString()}`, '#34D399');
    this.emitAlert(`Task Reward Claimed: ${reward.title} (+$${reward.cash.toLocaleString()})`);
    this.callbacks.onProgressSave({
      cash: this.cash,
      score: this.score,
      respect: this.respect,
      heistsCompleted: this.heistsCompleted,
      escapesCompleted: this.escapesCompleted,
    });
    this.pushHud();
  }

  public toggleMute(): boolean {
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    return next;
  }

  public getDiagnostics(): GamepadDiagnostics {
    return this.input.getDiagnostics();
  }

  public startGame() {
    this.audio.unlock();
    this.phase = 'PLAYING';
    if (this.playerHealth <= 0) {
      this.resetRun();
    }
    this.sessionStartSec = this.timeSec;
    this.camAngle = this.cameraMode === 'rotate' ? this.playerAngle + Math.PI / 2 : 0;
    this.emitAlert('Follow the golden marker to grab the vault drop.');
    this.pushHud();
  }

  public pauseGame() {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      this.pushHud();
    }
  }

  public resumeGame() {
    if (this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
      this.pushHud();
    }
  }

  public resetRun() {
    this.initWorld();
    this.phase = 'PLAYING';
    this.playerHealth = this.playerMaxHealth;
    this.playerArmor = PLAYER_START_ARMOR;
    this.nitro = 100;
    this.wanted = 0;
    this.escapeTimer = 0;
    this.policeDispatchDelay = 0;
    this.pendingPoliceBackup = false;
    this.hospitalCooldown = 0;
    this.hospitalCombatPause = 0;
    this.hospitalActiveId = null;
    this.hospitalMode = null;
    this.hospitalProgress = 0;
    this.hospitalRatePerSec = 0;
    this.hospitalStartMissingHp = 0;
    this.hospitalNoticeTimer = 0;
    this.raceActive = false;
    this.raceLap = 1;
    this.raceCpIndex = 0;
    this.raceElapsedSec = 0;
    this.racePracticeOnly = false;
    this.raceNoticeTimer = 0;
    this.carryingLoot = false;
    this.lootValue = 0;
    this.sessionCash = 0;
    this.sessionScore = 0;
    this.sessionHeists = 0;
    this.sessionMaxWanted = 0;
    this.sessionStartSec = this.timeSec;
    this.bustedReason = '';
    this.bustedByPlayer = false;
    this.lastPvpAttacker = null;
    this.comboText = '';
    this.driftScoreAccum = 0;
    this.punchCooldown = 0;
    this.playerPunchAnim = 0;
    this.policeStopCooldown = 0;
    this.playerOnFootSpeed = 0;
    this.tollStates.clear();
    this.emitAlert('Back on the strip — fresh ride ready.');
    this.pushHud();
  }

  public start() {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this.resize);
    this.input.detach();
    if (this.wsReconnectTimer !== null) {
      window.clearTimeout(this.wsReconnectTimer);
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.audio.updateLoop(0, false, false, 0, false, 0);
  }

  private resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.canvas.width = Math.floor(width * dpr);
    this.canvas.height = Math.floor(height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  private initWorld() {
    this.vehicles = [];
    this.peds = [];
    this.bots = [];
    this.officers = [];
    this.bullets = [];
    this.particles = [];
    this.skids = [];
    this.policeStopCooldown = 0;
    this.playerOnFootSpeed = 0;

    // Spawn player's garage car right on central boulevard
    const spec = VEHICLE_SPECS[this.preferredVehicle];
    const playerCar: VehicleEntity = {
      id: 'player-garage-car',
      x: 1020,
      y: 1296,
      angle: 0,
      vx: 0,
      vy: 0,
      type: this.preferredVehicle,
      paint: this.preferredPaint,
      health: spec.maxHealth,
      maxHealth: spec.maxHealth,
      isPolice: this.preferredVehicle === 'interceptor',
      isTraffic: false,
      driverId: 'player',
      aiAxis: 'x',
      aiDir: 1,
      aiLaneOffset: 24,
      sirenPhase: 0,
      hitFlash: 0,
    };
    this.vehicles.push(playerCar);
    this.currentVehicle = playerCar;
    this.playerX = playerCar.x;
    this.playerY = playerCar.y;
    this.playerAngle = playerCar.angle;
    this.camX = playerCar.x;
    this.camY = playerCar.y;

    // A few parked showcase rides near intersections for instant carjacking
    const parked: { x: number; y: number; type: VehicleId; paint: string; angle: number }[] = [
      { x: 465, y: 1280, type: 'roadster', paint: '#1E6B52', angle: Math.PI / 2 },
      { x: 1580, y: 1185, type: 'supercar', paint: '#E85D2A', angle: 0 },
      { x: 2140, y: 1190, type: 'muscle', paint: '#D97706', angle: Math.PI / 2 },
      { x: 1020, y: 690, type: 'coupe', paint: '#1D6B82', angle: -Math.PI / 2 },
      { x: 1062, y: 1280, type: 'jeep', paint: '#1E6B52', angle: Math.PI / 2 },
      { x: 2140, y: 1715, type: 'pickup', paint: '#1D6B82', angle: Math.PI / 2 },
      { x: 2740, y: 1620, type: 'truck', paint: '#D8DEE6', angle: -Math.PI / 2 },
    ];
    parked.forEach((p, idx) => {
      const s = VEHICLE_SPECS[p.type];
      this.vehicles.push({
        id: `parked-${idx}`,
        x: p.x,
        y: p.y,
        angle: p.angle,
        vx: 0,
        vy: 0,
        type: p.type,
        paint: p.paint,
        health: s.maxHealth,
        maxHealth: s.maxHealth,
        isPolice: false,
        isTraffic: false,
        driverId: null,
        aiAxis: 'x',
        aiDir: 1,
        aiLaneOffset: 24,
        sirenPhase: 0,
        hitFlash: 0,
      });
    });

    // AI Civilian traffic across roads
    const poolTypes: VehicleId[] = ['coupe', 'jeep', 'muscle', 'pickup', 'roadster', 'coupe', 'truck', 'jeep'];
    ROAD_Y.forEach((ry, i) => {
      for (let j = 0; j < 2; j++) {
        const dir: 1 | -1 = (i + j) % 2 === 0 ? 1 : -1;
        const type = poolTypes[(i + j) % poolTypes.length];
        const s = VEHICLE_SPECS[type];
        this.vehicles.push({
          id: `traf-h-${i}-${j}`,
          x: 560 + j * 1120 + (i % 2) * 280,
          y: ry + dir * 28,
          angle: dir === 1 ? 0 : Math.PI,
          vx: 0,
          vy: 0,
          type,
          paint: TRAFFIC_PAINTS[(i * 3 + j) % TRAFFIC_PAINTS.length],
          health: s.maxHealth,
          maxHealth: s.maxHealth,
          isPolice: false,
          isTraffic: true,
          driverId: 'ai',
          aiAxis: 'x',
          aiDir: dir,
          aiLaneOffset: dir * 28,
          sirenPhase: 0,
          hitFlash: 0,
        });
      }
    });

    ROAD_X.forEach((rx, i) => {
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const type = poolTypes[i % poolTypes.length];
      const s = VEHICLE_SPECS[type];
      this.vehicles.push({
        id: `traf-v-${i}`,
        x: rx + dir * -28,
        y: 480 + (i % 3) * 520,
        angle: dir === 1 ? Math.PI / 2 : -Math.PI / 2,
        vx: 0,
        vy: 0,
        type,
        paint: TRAFFIC_PAINTS[(i * 2 + 1) % TRAFFIC_PAINTS.length],
        health: s.maxHealth,
        maxHealth: s.maxHealth,
        isPolice: false,
        isTraffic: true,
        driverId: 'ai',
        aiAxis: 'y',
        aiDir: dir,
        aiLaneOffset: dir * -28,
        sirenPhase: 0,
        hitFlash: 0,
      });
    });

    // Spawn 2 initial patrol cruisers (inactive until wanted > 0)
    this.spawnPoliceCar(2140, 760);
    this.spawnPoliceCar(420, 1800);

    // Sidewalk pedestrians
    for (let i = 0; i < 28; i++) {
      const alongX = i % 2 === 0;
      const roadIdx = i % 5;
      const x = alongX ? 460 + ((i * 273) % 2180) : ROAD_X[roadIdx] + (i % 4 < 2 ? 78 : -78);
      const y = alongX ? ROAD_Y[roadIdx] + (i % 4 < 2 ? 78 : -78) : 340 + ((i * 317) % 1750);
      this.peds.push({
        x,
        y,
        angle: alongX ? 0 : Math.PI / 2,
        speed: 38 + (i % 5) * 9,
        shirt: SHIRT_COLORS[i % SHIRT_COLORS.length],
        axis: alongX ? 'x' : 'y',
        dir: i % 3 === 0 ? -1 : 1,
        panicTimer: 0,
        gender: i % 2 === 0 ? 'male' : 'female',
      });
    }

    // Spawn 14 clearly labeled AI rival bots (7 Male + 7 Female mixed names) across all 4 districts
    const botRoster: {
      name: string;
      gender: PlayerGender;
      x: number;
      y: number;
      shirt: string;
      axis: 'x' | 'y';
      dir: 1 | -1;
    }[] = [
      { name: 'ARJUN', gender: 'male', x: 1180, y: 1250, shirt: '#9333EA', axis: 'x', dir: 1 },
      { name: 'NOVA', gender: 'female', x: 920, y: 1220, shirt: '#EC4899', axis: 'x', dir: -1 },
      { name: 'KAI', gender: 'male', x: 1560, y: 1240, shirt: '#0EA5E9', axis: 'y', dir: 1 },
      { name: 'PRIYA', gender: 'female', x: 1020, y: 840, shirt: '#14B8A6', axis: 'x', dir: 1 },
      { name: 'RAX', gender: 'male', x: 2060, y: 1240, shirt: '#F97316', axis: 'y', dir: -1 },
      { name: 'MAYA', gender: 'female', x: 560, y: 1320, shirt: '#84CC16', axis: 'x', dir: 1 },
      { name: 'JAX', gender: 'male', x: 1340, y: 1250, shirt: '#A855F7', axis: 'x', dir: -1 },
      { name: 'MIA', gender: 'female', x: 740, y: 760, shirt: '#F43F5E', axis: 'x', dir: 1 },
      { name: 'REX', gender: 'male', x: 1680, y: 740, shirt: '#22D3EE', axis: 'x', dir: -1 },
      { name: 'ZOE', gender: 'female', x: 1280, y: 1740, shirt: '#EAB308', axis: 'x', dir: 1 },
      { name: 'LEO', gender: 'male', x: 2380, y: 1240, shirt: '#FB7185', axis: 'y', dir: 1 },
      { name: 'SARA', gender: 'female', x: 480, y: 1760, shirt: '#2DD4BF', axis: 'y', dir: -1 },
      { name: 'NYX', gender: 'female', x: 1920, y: 1780, shirt: '#818CF8', axis: 'x', dir: -1 },
      { name: 'VEX', gender: 'male', x: 2540, y: 820, shirt: '#FB923C', axis: 'y', dir: 1 },
    ];
    botRoster.forEach((b, idx) => {
      const safe = resolveCircleBuildingCollisions(b.x, b.y, 13);
      this.bots.push({
        id: `bot-${idx}`,
        name: b.name,
        x: safe.x,
        y: safe.y,
        angle: b.axis === 'x' ? (b.dir === 1 ? 0 : Math.PI) : (b.dir === 1 ? Math.PI / 2 : -Math.PI / 2),
        shirt: b.shirt,
        health: BOT_MAX_HEALTH,
        maxHealth: BOT_MAX_HEALTH,
        patrolAxis: b.axis,
        patrolDir: b.dir,
        hostile: false,
        hostileTimer: 0,
        fireCooldown: 0.4 + (idx % 6) * 0.1,
        punchCooldown: 0,
        hitFlash: 0,
        respawnTimer: 0,
        punchAnim: 0,
        punchAngle: 0,
        gender: b.gender,
        strafeDir: idx % 2 === 0 ? 1 : -1,
        strafeTimer: 1.2 + (idx % 4) * 0.35,
        burstLeft: 2,
        retreatTimer: 0,
        hasRetreated: false,
        pushCloseTimer: 0,
        seekingHospitalId: null,
        hospitalPauseTimer: 0,
        hospitalSlideTimer: 0,
        isHealingAtHospital: false,
      });
    });

    this.activeHeistIdx = 0;
    this.activeDropoffIdx = 0;
  }

  private spawnPoliceCar(x: number, y: number) {
    const s = VEHICLE_SPECS.interceptor;
    this.vehicles.push({
      id: `cop-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      x,
      y,
      angle: 0,
      vx: 0,
      vy: 0,
      type: 'interceptor',
      paint: '#1F2937',
      health: s.maxHealth,
      maxHealth: s.maxHealth,
      isPolice: true,
      isTraffic: false,
      driverId: 'ai',
      aiAxis: 'x',
      aiDir: 1,
      aiLaneOffset: 0,
      sirenPhase: Math.random() * 10,
      hitFlash: 0,
    });
  }

  private connectWebSocket() {
    if (this.wsReconnectTimer !== null) {
      window.clearTimeout(this.wsReconnectTimer);
      this.wsReconnectTimer = null;
    }
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    try {
      const ws = new WebSocket(url);
      this.ws = ws;
      this.wsLastSentKey = '';
      this.wsIdleHeartbeat = 0;

      ws.onopen = () => {
        this.wsConnected = true;
        this.sendWs({
          type: 'player:join',
          name: this.playerName,
          gender: this.playerGender,
          identityLocked: this.identityLocked,
          guardActive: this.isGuardActive(),
          x: this.playerX,
          y: this.playerY,
          angle: this.playerAngle,
          inVehicle: Boolean(this.currentVehicle),
          vehicleType: this.currentVehicle?.type ?? this.preferredVehicle,
          paint: this.currentVehicle?.paint ?? this.preferredPaint,
          wanted: this.wanted,
          health: this.playerHealth,
          carryingLoot: this.carryingLoot,
          isBoosting: false,
          isFounder: this.isFounder,
        });
      };

      ws.onmessage = (evt) => {
        let msg: ServerToClientMessage;
        try {
          msg = JSON.parse(evt.data) as ServerToClientMessage;
        } catch {
          return;
        }
        if (msg.type === 'welcome' && msg.players) {
          this.selfId = msg.selfId ?? null;
          this.selfNumber = typeof msg.selfNumber === 'number' ? msg.selfNumber : null;
          this.remotePlayers.clear();
          for (const p of msg.players) {
            this.remotePlayers.set(p.id, { ...p, rx: p.x, ry: p.y, ra: p.angle });
          }
          this.pushHud();
        } else if (msg.type === 'players:snapshot' && Array.isArray(msg.players)) {
          const aliveIds = new Set<string>();
          for (const p of msg.players) {
            if (!p || !p.id || (this.selfId && p.id === this.selfId)) continue;
            aliveIds.add(p.id);
            const existing = this.remotePlayers.get(p.id);
            if (existing) {
              Object.assign(existing, p);
            } else {
              this.remotePlayers.set(p.id, {
                ...p,
                rx: p.x,
                ry: p.y,
                ra: p.angle,
              });
            }
          }
          for (const id of Array.from(this.remotePlayers.keys())) {
            if (!aliveIds.has(id)) {
              this.remotePlayers.delete(id);
            }
          }
        } else if ((msg.type === 'player:joined' || msg.type === 'player:updated') && msg.player) {
          if (this.selfId && msg.player.id === this.selfId) return;
          const existing = this.remotePlayers.get(msg.player.id);
          if (existing) {
            Object.assign(existing, msg.player);
          } else {
            this.remotePlayers.set(msg.player.id, {
              ...msg.player,
              rx: msg.player.x,
              ry: msg.player.y,
              ra: msg.player.angle,
            });
          }
        } else if (msg.type === 'player:left' && msg.id) {
          this.remotePlayers.delete(msg.id);
        } else if (msg.type === 'fx:shot' && typeof msg.x === 'number' && typeof msg.y === 'number' && typeof msg.angle === 'number') {
          const speed = 860;
          const maxDist =
            typeof msg.maxDist === 'number' && Number.isFinite(msg.maxDist)
              ? Math.max(0, Math.min(558, msg.maxDist))
              : 473;
          const life = Math.min(0.55, maxDist / speed);
          if (life > 0) {
            this.bullets.push({
              x: msg.x,
              y: msg.y,
              vx: Math.cos(msg.angle) * speed,
              vy: Math.sin(msg.angle) * speed,
              life,
              fromPlayer: false,
              color: msg.shooterId ? '#FF6B35' : '#FBBF24',
              shooterId: msg.shooterId,
              shooterName: msg.shooterName,
              shooterGuard: Boolean(msg.shooterGuard),
            });
          }
        } else if (msg.type === 'fx:takedown' && msg.killerId && msg.targetName) {
          if (this.selfId && msg.killerId === this.selfId) {
            const dedupKey = `${msg.targetId || msg.targetName}:${Math.floor((msg.timestamp || Date.now()) / 3000)}`;
            if (this.seenTakedownKeys.has(dedupKey)) return;
            this.seenTakedownKeys.add(dedupKey);
            if (this.seenTakedownKeys.size > 40) {
              const first = this.seenTakedownKeys.values().next().value;
              if (first) this.seenTakedownKeys.delete(first);
            }
            this.score += 800;
            this.sessionScore += 800;
            this.cash += 1500;
            this.sessionCash += 1500;
            this.respect += 200;
            this.totalTakedowns += 1;
            this.alertText = `Takedown! You eliminated ${msg.targetName} (+$1,500)`;
            this.alertTimer = 3.2;
            this.spawnPopup(this.playerX, this.playerY - 34, '+$1,500 Takedown', '#F6E2A2');
            this.audio.playCrash(0.85);
            this.callbacks.onProgressSave({
              cash: this.cash,
              score: this.score,
              respect: this.respect,
              heistsCompleted: this.heistsCompleted,
              escapesCompleted: this.escapesCompleted,
            });
          }
        } else if (msg.type === 'event:feed' && msg.text) {
          this.callbacks.onFeedEvent({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            text: msg.text,
            timestamp: msg.timestamp || Date.now(),
          });
        }
      };

      ws.onclose = () => {
        this.wsConnected = false;
        this.remotePlayers.clear();
        this.ws = null;
        this.wsReconnectTimer = window.setTimeout(() => this.connectWebSocket(), 3500);
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch {
      this.wsConnected = false;
    }
  }

  private sendWs(msg: ClientToServerMessage) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  private emitAlert(text: string) {
    this.alertText = text;
    this.alertTimer = 3.2;
  }

  private spawnPopup(x: number, y: number, text: string, color = '#E5A93B') {
    this.particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 18,
      vy: -52,
      size: 16,
      life: 1.25,
      maxLife: 1.25,
      color,
      kind: 'text',
      text,
    });
  }

  private spawnSparks(x: number, y: number, count = 8, color = '#FBBF24') {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 190;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2.5 + Math.random() * 2.5,
        life: 0.25 + Math.random() * 0.25,
        maxLife: 0.5,
        color,
        kind: 'spark',
      });
    }
  }

  private spawnSmoke(x: number, y: number, size = 8, color = 'rgba(220, 224, 232, 0.48)') {
    this.particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 32,
      vy: (Math.random() - 0.5) * 32,
      size,
      life: 0.55,
      maxLife: 0.55,
      color,
      kind: 'smoke',
    });
  }

  private findNearestEnterableVehicle(maxDist = 86): VehicleEntity | null {
    let best: VehicleEntity | null = null;
    let bestD = maxDist;
    for (const v of this.vehicles) {
      if (v === this.currentVehicle) continue;
      const d = Math.hypot(v.x - this.playerX, v.y - this.playerY);
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  private spawnBackupPoliceCruiser() {
    const activeCops = this.vehicles.filter((v) => v.isPolice && v !== this.currentVehicle).length;
    const targetCops = Math.min(5, this.wanted);
    if (activeCops < targetCops) {
      // Spawn backup cruisers far across the city so they visibly arrive from another district
      const ang = Math.random() * Math.PI * 2;
      const spawnDist = 1350 + Math.random() * 300;
      const sx = Math.max(220, Math.min(WORLD_WIDTH - 220, this.playerX + Math.cos(ang) * spawnDist));
      const sy = Math.max(200, Math.min(WORLD_HEIGHT - 200, this.playerY + Math.sin(ang) * spawnDist));
      this.spawnPoliceCar(sx, sy);
    }
  }

  private getEscapeDurationForStars(stars: number): number {
    const table = [0, 7, 9, 11, 13, 14];
    return table[Math.min(5, Math.max(0, stars))] ?? 14;
  }

  private addWanted(stars: number, immediate = false) {
    const prev = this.wanted;
    this.wanted = Math.min(5, Math.max(this.wanted, stars));
    if (this.wanted > this.sessionMaxWanted) this.sessionMaxWanted = this.wanted;
    // Faster escape cooldown at 1–2 Stars (7s / 9s), scaling up to 14s at 5 Stars
    this.escapeTimer = this.getEscapeDurationForStars(this.wanted);

    if (prev === 0 && this.wanted > 0 && !immediate) {
      // Generous head start before police dispatch reacts and sends backup
      this.policeDispatchDelay = this.wanted === 1 ? 12.0 : 8.0;
      this.pendingPoliceBackup = true;
      this.emitAlert(
        `Wanted Level ${this.wanted} — Police notified! Move out (${Math.ceil(this.policeDispatchDelay)}s head start)`
      );
    } else if (immediate) {
      this.policeDispatchDelay = 0;
    }

    if (this.wanted > prev) {
      if (prev > 0 || immediate) {
        this.emitAlert(`Wanted Level ${this.wanted} — Lose the pursuit!`);
      }
      if (this.policeDispatchDelay > 0) {
        this.pendingPoliceBackup = true;
      } else {
        this.spawnBackupPoliceCruiser();
      }
    }
  }

  private update(dt: number) {
    this.timeSec += dt;

    // Interpolate remote players smoothly at all times
    for (const rp of this.remotePlayers.values()) {
      rp.rx += (rp.x - rp.rx) * Math.min(1, dt * 10);
      rp.ry += (rp.y - rp.ry) * Math.min(1, dt * 10);
      const da = normalizeAngle(rp.angle - rp.ra);
      rp.ra += da * Math.min(1, dt * 10);
    }

    // Gentle living city camera orbit on Title Screen
    if (this.phase === 'TITLE') {
      this.updateTrafficAndPeds(dt, false);
      this.updateBots(dt, false);
      const targetX = 1140 + Math.cos(this.timeSec * 0.14) * 280;
      const targetY = 1220 + Math.sin(this.timeSec * 0.11) * 180;
      this.camX += (targetX - this.camX) * dt * 1.4;
      this.camY += (targetY - this.camY) * dt * 1.4;
      this.camAngle += normalizeAngle(0 - this.camAngle) * Math.min(1, dt * 4);
      this.audio.updateLoop(0, false, false, 0, false, this.timeSec);
      return;
    }

    const inp = this.input.poll();
    this.lastActiveControl = inp.activeControl;

    if (inp.pauseJustPressed) {
      if (this.phase === 'PLAYING') {
        this.pauseGame();
        return;
      } else if (this.phase === 'PAUSED') {
        this.resumeGame();
      }
    }

    if (this.phase !== 'PLAYING') {
      this.audio.updateLoop(0, false, false, 0, false, this.timeSec);
      return;
    }

    if (this.comboTimer > 0) this.comboTimer -= dt;
    if (this.alertTimer > 0) this.alertTimer -= dt;
    if (this.damageFlash > 0) this.damageFlash -= dt;
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.punchCooldown > 0) this.punchCooldown -= dt;
    if (this.playerPunchAnim > 0) this.playerPunchAnim -= dt;
    if (this.policeStopCooldown > 0) this.policeStopCooldown -= dt;
    if (this.policeDispatchDelay > 0) {
      this.policeDispatchDelay = Math.max(0, this.policeDispatchDelay - dt);
      if (this.policeDispatchDelay <= 0 && this.pendingPoliceBackup && this.wanted > 0) {
        this.pendingPoliceBackup = false;
        this.spawnBackupPoliceCruiser();
      }
    }
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 28);

    // Quick vehicle repair/flip key (R or L1)
    if (inp.repairJustPressed && this.currentVehicle) {
      if (this.cash >= 250 && this.currentVehicle.health < this.currentVehicle.maxHealth) {
        this.cash -= 250;
        this.currentVehicle.health = this.currentVehicle.maxHealth;
        this.spawnPopup(this.currentVehicle.x, this.currentVehicle.y - 30, 'Repaired -$250', '#10B981');
        this.audio.playDoor();
      }
    }

    // Enter / Exit Vehicle (E / F / Gamepad B / Touch button)
    if (inp.enterJustPressed) {
      if (this.currentVehicle) {
        const v = this.currentVehicle;
        v.driverId = null;
        this.playerX = v.x + Math.cos(v.angle - Math.PI / 2) * 34;
        this.playerY = v.y + Math.sin(v.angle - Math.PI / 2) * 34;
        const safe = resolveCircleBuildingCollisions(this.playerX, this.playerY, 14);
        this.playerX = safe.x;
        this.playerY = safe.y;
        this.currentVehicle = null;
        this.audio.playDoor();
      } else {
        const near = this.findNearestEnterableVehicle(92);
        if (near) {
          if (near.isPolice) {
            this.addWanted(2, true);
          } else if (near.isTraffic) {
            // Only alert police if a patrol car or officer is nearby to witness the car theft
            const witnessedByCar = this.vehicles.some(
              (v) => v.isPolice && v !== near && Math.hypot(v.x - near.x, v.y - near.y) < 720
            );
            const witnessedByOfficer = this.officers.some(
              (o) => Math.hypot(o.x - near.x, o.y - near.y) < 620
            );
            if (witnessedByCar || witnessedByOfficer) {
              this.addWanted(1);
            } else {
              this.emitAlert('Vehicle hijacked — no police nearby. Drive clean!');
            }
          }
          near.driverId = 'player';
          near.isTraffic = false;
          this.currentVehicle = near;
          this.playerX = near.x;
          this.playerY = near.y;
          this.audio.playDoor();
          this.spawnPopup(near.x, near.y - 28, VEHICLE_SPECS[near.type].name, '#F1F5F9');
        }
      }
    }

    let isBoosting = false;
    let speedRatio = 0;

    if (this.currentVehicle) {
      const v = this.currentVehicle;
      const spec = VEHICLE_SPECS[v.type];
      const forwardX = Math.cos(v.angle);
      const forwardY = Math.sin(v.angle);
      const rightX = -forwardY;
      const rightY = forwardX;

      let fwdSpeed = v.vx * forwardX + v.vy * forwardY;
      let latSpeed = v.vx * rightX + v.vy * rightY;

      // Combine analog triggers and stick/keyboard Y axis
      let throttleInput = inp.throttleAxis - inp.brakeAxis;
      if (Math.abs(throttleInput) < 0.05) {
        throttleInput = -inp.moveY;
      }
      const steerInput = inp.moveX;

      if (inp.boost && this.nitro > 4 && Math.abs(throttleInput) >= 0) {
        isBoosting = true;
        this.nitro = Math.max(0, this.nitro - dt * 36);
        throttleInput = Math.max(throttleInput, 1);
      } else {
        this.nitro = Math.min(100, this.nitro + dt * 7);
      }

      const maxSpd = spec.maxSpeed * (isBoosting ? 1.22 : 1);
      const accelForce = spec.accel * (isBoosting ? 1.3 : 1);

      if (throttleInput > 0.05) {
        // Progressive acceleration: smooth launch, gentler pull near top speed
        const speedFactor = Math.max(0.32, 1 - (Math.max(0, fwdSpeed) / maxSpd) * 0.62);
        fwdSpeed += throttleInput * accelForce * speedFactor * dt;
      } else if (throttleInput < -0.05) {
        if (fwdSpeed > 40) {
          fwdSpeed += throttleInput * accelForce * 1.65 * dt; // firm, controlled braking
        } else {
          fwdSpeed += throttleInput * accelForce * 0.52 * dt; // gentle reverse
        }
      } else {
        // Natural rolling coast-down when letting off the gas
        fwdSpeed *= Math.pow(0.18, dt);
      }

      if (inp.drift) {
        fwdSpeed *= Math.pow(0.5, dt);
      } else if (Math.abs(steerInput) > 0.35 && fwdSpeed > 150) {
        // Subtle automatic slowdown on tight turns so cars stay planted
        fwdSpeed *= Math.pow(0.72, dt * Math.abs(steerInput));
      }

      fwdSpeed = Math.max(-spec.maxSpeed * 0.36, Math.min(maxSpd, fwdSpeed));

      // Speed-sensitive steering: snappy at low speed, calmer at high speed
      const steerAuthority = Math.min(1, Math.abs(fwdSpeed) / 75);
      const speedNorm = Math.min(1, Math.abs(fwdSpeed) / Math.max(1, spec.maxSpeed));
      const highSpeedSoften = 1 - speedNorm * 0.36;
      const dirSign = fwdSpeed >= -5 ? 1 : -1;
      const turnRate = spec.handling * highSpeedSoften * (inp.drift ? 1.26 : 1);
      v.angle += steerInput * turnRate * steerAuthority * dirSign * dt;

      // Lateral tire grip (planted when cruising, smooth tail-out when drifting)
      const grip = inp.drift ? 0.72 : Math.pow(1 - spec.driftGrip, dt * 11);
      latSpeed *= inp.drift ? Math.pow(0.28, dt) : grip;

      const nfX = Math.cos(v.angle);
      const nfY = Math.sin(v.angle);
      const nrX = -nfY;
      const nrY = nfX;
      v.vx = nfX * fwdSpeed + nrX * latSpeed;
      v.vy = nfY * fwdSpeed + nrY * latSpeed;

      const prevX = v.x;
      const prevY = v.y;
      v.x += v.vx * dt;
      v.y += v.vy * dt;

      const col = resolveCircleBuildingCollisions(v.x, v.y, spec.width * 0.56);
      v.x = col.x;
      v.y = col.y;
      if (col.collided) {
        const impactSpeed = Math.hypot(v.vx, v.vy);
        if (impactSpeed > 130) {
          const dmg = (impactSpeed - 120) * 0.032;
          v.health = Math.max(0, v.health - dmg);
          this.shake = Math.min(10, impactSpeed / 58);
          this.audio.playCrash(impactSpeed / 520);
          this.spawnSparks(v.x - col.nx * 14, v.y - col.ny * 14, 7, '#F59E0B');
        }
        const dot = v.vx * col.nx + v.vy * col.ny;
        if (dot < 0) {
          v.vx -= 1.35 * dot * col.nx;
          v.vy -= 1.35 * dot * col.ny;
          v.vx *= 0.62;
          v.vy *= 0.62;
        }
      }

      // Skid marks + drift smoke + nitro gain
      if ((inp.drift || Math.abs(latSpeed) > 85) && Math.abs(fwdSpeed) > 95) {
        const backX = v.x - nfX * (spec.length * 0.36);
        const backY = v.y - nfY * (spec.length * 0.36);
        const prevBackX = prevX - nfX * (spec.length * 0.36);
        const prevBackY = prevY - nfY * (spec.length * 0.36);
        this.skids.push({
          x1: prevBackX + nrX * 9,
          y1: prevBackY + nrY * 9,
          x2: backX + nrX * 9,
          y2: backY + nrY * 9,
          alpha: 0.42,
        });
        this.skids.push({
          x1: prevBackX - nrX * 9,
          y1: prevBackY - nrY * 9,
          x2: backX - nrX * 9,
          y2: backY - nrY * 9,
          alpha: 0.42,
        });
        if (this.skids.length > 260) this.skids.splice(0, 2);
        if (Math.random() < 0.6) {
          this.spawnSmoke(backX + (Math.random() - 0.5) * 14, backY + (Math.random() - 0.5) * 14, 7 + Math.random() * 6);
        }
        this.nitro = Math.min(100, this.nitro + dt * 16);
        this.driftScoreAccum += dt * 120;
        if (this.driftScoreAccum > 160) {
          this.comboText = `Drift +${Math.round(this.driftScoreAccum)}`;
          this.comboTimer = 1.1;
        }
      } else if (this.driftScoreAccum > 120) {
        const bonus = Math.round(this.driftScoreAccum);
        this.score += bonus;
        this.sessionScore += bonus;
        this.totalDriftPoints += bonus;
        this.respect += Math.round(bonus * 0.25);
        this.spawnPopup(v.x, v.y - 34, `+${bonus} DRIFT`, '#E5A93B');
        this.driftScoreAccum = 0;
      } else {
        this.driftScoreAccum = 0;
      }

      if (isBoosting && Math.random() < 0.85) {
        const bx = v.x - nfX * (spec.length * 0.5);
        const by = v.y - nfY * (spec.length * 0.5);
        this.particles.push({
          x: bx,
          y: by,
          vx: -nfX * 120 + (Math.random() - 0.5) * 35,
          vy: -nfY * 120 + (Math.random() - 0.5) * 35,
          size: 5 + Math.random() * 5,
          life: 0.18,
          maxLife: 0.18,
          color: Math.random() < 0.5 ? '#F59E0B' : '#E85D2A',
          kind: 'spark',
        });
      }

      // If vehicle is destroyed, bail out damaged
      if (v.health <= 0) {
        this.spawnSparks(v.x, v.y, 24, '#F97316');
        this.spawnSmoke(v.x, v.y, 28, 'rgba(30, 30, 34, 0.8)');
        this.audio.playCrash(1);
        this.shake = 12;
        this.damagePlayer(25, 'Vehicle wrecked');
        v.health = v.maxHealth * 0.45;
        v.vx = 0;
        v.vy = 0;
      }

      this.playerX = v.x;
      this.playerY = v.y;
      this.playerAngle = v.angle;
      const curMph = Math.round(Math.hypot(v.vx, v.vy) * 0.34);
      if (curMph > this.peakSpeedMph) this.peakSpeedMph = curMph;
      this.playerOnFootSpeed = 0;
      speedRatio = Math.hypot(v.vx, v.vy) / spec.maxSpeed;
    } else {
      // On-foot movement (screen-relative so Up/Left/Right/Down match rotated map)
      const cosC = Math.cos(this.camAngle);
      const sinC = Math.sin(this.camAngle);
      let mx = inp.moveX * cosC - inp.moveY * sinC;
      let my = inp.moveX * sinC + inp.moveY * cosC;
      const len = Math.hypot(mx, my);
      if (len > 1) {
        mx /= len;
        my /= len;
      }
      const walkSpeed = inp.boost ? 240 : 172;
      if (inp.boost && len > 0.1) {
        this.nitro = Math.max(0, this.nitro - dt * 15);
      } else {
        this.nitro = Math.min(100, this.nitro + dt * 10);
      }
      this.playerX += mx * walkSpeed * dt;
      this.playerY += my * walkSpeed * dt;
      const col = resolveCircleBuildingCollisions(this.playerX, this.playerY, 13);
      this.playerX = col.x;
      this.playerY = col.y;
      this.playerOnFootSpeed = len * walkSpeed;
      if (len > 0.1) {
        this.playerAngle = Math.atan2(my, mx);
      }
    }

    // Aiming (Rotatable Touch Aim Stick / Right Analog Stick OR Mouse OR Movement Direction)
    this.isAimingSightActive = inp.hasStickAim || inp.fire;
    if (inp.hasStickAim) {
      const cosC = Math.cos(this.camAngle);
      const sinC = Math.sin(this.camAngle);
      const worldAimX = inp.aimX * cosC - inp.aimY * sinC;
      const worldAimY = inp.aimX * sinC + inp.aimY * cosC;
      this.playerAimAngle = Math.atan2(worldAimY, worldAimX);
      this.lastManualAimAngle = this.playerAimAngle;
    } else if (inp.mouseMovedRecently) {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const dx = inp.mouseScreenX - w / 2;
      const dy = inp.mouseScreenY - h / 2;
      const cosC = Math.cos(this.camAngle);
      const sinC = Math.sin(this.camAngle);
      const worldMouseX = this.camX + dx * cosC - dy * sinC;
      const worldMouseY = this.camY + dx * sinC + dy * cosC;
      this.playerAimAngle = Math.atan2(worldMouseY - this.playerY, worldMouseX - this.playerX);
      this.lastManualAimAngle = null;
    } else if (inp.fire && this.lastManualAimAngle !== null) {
      this.playerAimAngle = this.lastManualAimAngle;
    } else {
      this.playerAimAngle = this.playerAngle;
      this.lastManualAimAngle = null;
    }

    // Firing weapon (drive-by or on-foot)
    if (inp.fire && this.fireCooldown <= 0) {
      this.fireCooldown = 0.145;
      this.hospitalCombatPause = 2.5;
      const muzzleDist = this.currentVehicle ? 28 : 16;
      const bx = this.playerX + Math.cos(this.playerAimAngle) * muzzleDist;
      const by = this.playerY + Math.sin(this.playerAimAngle) * muzzleDist;
      const bulletSpeed = 900;
      const maxVisibleDist = this.getVisibleRayDistance(bx, by, this.playerAimAngle);
      const maxDist = Math.min(558, maxVisibleDist);
      const maxLife = maxDist / bulletSpeed;
      if (maxLife > 0 && this.isWorldPointVisible(bx, by)) {
        this.bullets.push({
          x: bx,
          y: by,
          vx: Math.cos(this.playerAimAngle) * bulletSpeed,
          vy: Math.sin(this.playerAimAngle) * bulletSpeed,
          life: maxLife,
          fromPlayer: true,
          color: '#FDE047',
        });
      }
      this.spawnSparks(bx, by, 3, '#FBBF24');
      this.audio.playShot();
      this.shake = Math.max(this.shake, 2.2);
      if (maxDist > 0) {
        this.sendWs({
          type: 'fx:shot',
          x: bx,
          y: by,
          angle: this.playerAimAngle,
          maxDist: Math.round(maxDist),
        });
      }
    }

    // Hand Fighting (Melee Punch — on foot via Q / H / Punch button / R3)
    if (inp.punch && this.punchCooldown <= 0) {
      if (this.currentVehicle) {
        if (this.alertTimer <= 0.6) {
          this.emitAlert('Exit car (E) to hand-fight.');
        }
        this.punchCooldown = 0.45;
      } else {
        this.punchCooldown = 0.36;
        this.hospitalCombatPause = 2.5;
        this.playerPunchAnim = 0.22;
        this.playerPunchAngle = this.playerAimAngle;
        this.playerAngle = this.playerAimAngle;
        this.audio.playCrash(0.26);

        const reachX = this.playerX + Math.cos(this.playerAimAngle) * 30;
        const reachY = this.playerY + Math.sin(this.playerAimAngle) * 30;
        let landed = false;

        // Punch bots
        for (const bot of this.bots) {
          if (bot.respawnTimer > 0) continue;
          const dPlayer = Math.hypot(bot.x - this.playerX, bot.y - this.playerY);
          const dReach = Math.hypot(bot.x - reachX, bot.y - reachY);
          if (dPlayer < 56 || dReach < 44) {
            bot.health -= 12;
            bot.hitFlash = 0.18;
            bot.hospitalPauseTimer = 2.5;
            this.tryAggroBot(bot);
            const kx = Math.cos(this.playerAimAngle) * 14;
            const ky = Math.sin(this.playerAimAngle) * 14;
            const pushed = resolveCircleBuildingCollisions(bot.x + kx, bot.y + ky, 13);
            bot.x = pushed.x;
            bot.y = pushed.y;
            this.spawnSparks(bot.x, bot.y, 7, '#FDE047');
            this.spawnPopup(bot.x, bot.y - 26, '-12', '#FDE047');
            this.shake = Math.max(this.shake, 3.6);
            landed = true;
            if (bot.health <= 0) {
              this.defeatBot(bot);
            }
          }
        }

        // Punch vehicles
        for (const v of this.vehicles) {
          if (v === this.currentVehicle) continue;
          if (Math.hypot(v.x - reachX, v.y - reachY) < 48) {
            v.health -= 12;
            v.hitFlash = 0.12;
            this.spawnSparks(reachX, reachY, 5, '#F59E0B');
            this.shake = Math.max(this.shake, 2.5);
            if (v.isPolice) this.addWanted(1);
            landed = true;
          }
        }

        // Punch police officers on foot
        for (let oi = this.officers.length - 1; oi >= 0; oi--) {
          const o = this.officers[oi];
          if (Math.hypot(o.x - this.playerX, o.y - this.playerY) < 56 || Math.hypot(o.x - reachX, o.y - reachY) < 44) {
            o.health -= 28;
            o.hitFlash = 0.18;
            o.demandDismissed = true;
            o.state = 'chasing';
            this.addWanted(Math.max(2, this.wanted), true);
            const kx = Math.cos(this.playerAimAngle) * 14;
            const ky = Math.sin(this.playerAimAngle) * 14;
            const pushed = resolveCircleBuildingCollisions(o.x + kx, o.y + ky, 13);
            o.x = pushed.x;
            o.y = pushed.y;
            this.spawnSparks(o.x, o.y, 7, '#60A5FA');
            this.spawnPopup(o.x, o.y - 26, '-28', '#93C5FD');
            landed = true;
            if (o.health <= 0) {
              this.spawnSmoke(o.x, o.y, 16, 'rgba(30,34,42,0.72)');
              const car = this.vehicles.find((vv) => vv.id === o.carId);
              if (car) car.driverId = 'ai';
              this.officers.splice(oi, 1);
            }
          }
        }

        // Startle nearby pedestrians
        for (const p of this.peds) {
          if (Math.hypot(p.x - reachX, p.y - reachY) < 44) {
            p.panicTimer = 4.0;
            const px = Math.cos(this.playerAimAngle) * 12;
            const py = Math.sin(this.playerAimAngle) * 12;
            p.x += px;
            p.y += py;
            landed = true;
          }
        }

        if (!landed) {
          this.spawnSparks(reachX, reachY, 2, 'rgba(255,255,255,0.6)');
        }
      }
    }

    // Update AI Traffic, Police, Officers, Bots & Pedestrians
    this.updateTrafficAndPeds(dt, true);
    this.updatePoliceOfficers(dt, true);
    this.updateBots(dt, true);

    // Check Heist Objectives
    this.updateObjectives(dt);
    this.updateTollGates(dt);
    this.updateHospitals(dt);
    this.updateRace(dt);

    // Update Bullets
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0) {
        this.bullets.splice(i, 1);
        continue;
      }
      if (b.fromPlayer && !this.isWorldPointVisible(b.x, b.y)) {
        this.bullets.splice(i, 1);
        continue;
      }
      const wall = resolveCircleBuildingCollisions(b.x, b.y, 2);
      if (wall.collided) {
        this.spawnSparks(b.x, b.y, 4, '#E2E8F0');
        this.bullets.splice(i, 1);
        continue;
      }

      if (b.fromPlayer) {
        let hit = false;
        for (const v of this.vehicles) {
          if (v === this.currentVehicle) continue;
          if (Math.hypot(b.x - v.x, b.y - v.y) < 26) {
            v.health -= 22;
            v.hitFlash = 0.14;
            this.spawnSparks(b.x, b.y, 6, '#F59E0B');
            if (v.isPolice) this.addWanted(2, true);
            if (v.health <= 0) {
              this.spawnSmoke(v.x, v.y, 26, 'rgba(35,35,40,0.85)');
              this.spawnSparks(v.x, v.y, 18, '#F97316');
              this.audio.playCrash(0.95);
              if (v.isPolice) {
                this.score += 650;
                this.sessionScore += 650;
                this.cash += 750;
                this.sessionCash += 750;
                this.respect += 120;
                this.totalTakedowns += 1;
                this.spawnPopup(v.x, v.y - 26, '+$750 Takedown', '#E5A93B');
                this.callbacks.onProgressSave({
                  cash: this.cash,
                  score: this.score,
                  respect: this.respect,
                  heistsCompleted: this.heistsCompleted,
                  escapesCompleted: this.escapesCompleted,
                });
              }
              v.health = v.maxHealth;
              v.x = ROAD_X[Math.floor(Math.random() * ROAD_X.length)];
              v.y = 220;
            }
            hit = true;
            break;
          }
        }
        if (!hit) {
          for (let oi = this.officers.length - 1; oi >= 0; oi--) {
            const o = this.officers[oi];
            if (Math.hypot(b.x - o.x, b.y - o.y) < 18) {
              o.health -= 24;
              o.hitFlash = 0.16;
              o.demandDismissed = true;
              o.state = 'chasing';
              this.addWanted(Math.max(2, this.wanted), true);
              this.spawnSparks(b.x, b.y, 7, '#60A5FA');
              this.spawnPopup(o.x, o.y - 26, '-24', '#93C5FD');
              if (o.health <= 0) {
                this.spawnSmoke(o.x, o.y, 16, 'rgba(30,34,42,0.72)');
                const car = this.vehicles.find((vv) => vv.id === o.carId);
                if (car) car.driverId = 'ai';
                this.officers.splice(oi, 1);
              }
              hit = true;
              break;
            }
          }
        }
        if (!hit) {
          for (const bot of this.bots) {
            if (bot.respawnTimer > 0) continue;
            if (Math.hypot(b.x - bot.x, b.y - bot.y) < 18) {
              bot.health -= 5;
              bot.hitFlash = 0.16;
              bot.hospitalPauseTimer = 2.5;
              this.tryAggroBot(bot);
              this.spawnSparks(b.x, b.y, 7, '#F97316');
              this.spawnPopup(bot.x, bot.y - 26, '-5', '#FDBA74');
              if (bot.health <= 0) {
                this.defeatBot(bot);
              }
              hit = true;
              break;
            }
          }
        }
        if (!hit) {
          for (const rp of this.remotePlayers.values()) {
            if (Math.hypot(b.x - rp.rx, b.y - rp.ry) < (rp.inVehicle ? 26 : 16)) {
              this.spawnSparks(b.x, b.y, 7, '#FF6B35');
              hit = true;
              break;
            }
          }
        }
        if (hit) this.bullets.splice(i, 1);
      } else {
        // Enemy police, bot rival, or human rival player shot hitting player
        if (Math.hypot(b.x - this.playerX, b.y - this.playerY) < (this.currentVehicle ? 26 : 15)) {
          if (b.shooterId && b.shooterName) {
            const shooterRemote = this.remotePlayers.get(b.shooterId);
            if (this.isGuardActive() || b.shooterGuard || shooterRemote?.guardActive) {
              // Guard Mode: no real player vs real player damage in either direction
              this.spawnSparks(b.x, b.y, 5, '#38BDF8');
              if (this.timeSec - this.lastGuardNoticeAt > 1.8) {
                this.lastGuardNoticeAt = this.timeSec;
                this.spawnPopup(this.playerX, this.playerY - 30, 'GUARDED', '#38BDF8');
              }
              this.bullets.splice(i, 1);
              continue;
            }
            this.lastPvpAttacker = {
              id: b.shooterId,
              name: b.shooterName,
              at: this.timeSec,
            };
            this.damagePlayer(
              this.currentVehicle ? 3 : 5,
              `Taken down by ${b.shooterName}`,
              true
            );
          } else if (b.botName) {
            this.damagePlayer(
              this.currentVehicle ? 3 : 5,
              `Defeated by ${b.botName}`,
              false
            );
          } else {
            this.damagePlayer(this.currentVehicle ? 2 : 4, 'Cornered by SCPD', false);
          }
          this.spawnSparks(b.x, b.y, 5, '#EF4444');
          this.bullets.splice(i, 1);
        } else if (b.shooterId) {
          // Stop rival bullets visually on other remote players standing in the line of fire
          for (const rp of this.remotePlayers.values()) {
            if (rp.id === b.shooterId) continue;
            if (Math.hypot(b.x - rp.rx, b.y - rp.ry) < (rp.inVehicle ? 26 : 16)) {
              this.spawnSparks(b.x, b.y, 5, rp.guardActive ? '#38BDF8' : '#FF6B35');
              this.bullets.splice(i, 1);
              break;
            }
          }
        }
      }
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.kind === 'smoke') {
        p.size += dt * 16;
      }
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    // Smooth camera follow with velocity look-ahead & optional heading-up rotation
    const lookX = this.currentVehicle ? this.currentVehicle.vx * 0.22 : 0;
    const lookY = this.currentVehicle ? this.currentVehicle.vy * 0.22 : 0;
    this.camX += (this.playerX + lookX - this.camX) * Math.min(1, dt * 6.5);
    this.camY += (this.playerY + lookY - this.camY) * Math.min(1, dt * 6.5);

    if (this.cameraMode === 'rotate') {
      if (this.currentVehicle) {
        const targetCamAngle = this.playerAngle + Math.PI / 2;
        this.camAngle += normalizeAngle(targetCamAngle - this.camAngle) * Math.min(1, dt * 5.2);
      }
      // On foot in rotate mode, hold heading steady so strafing & 360° aiming feel natural
    } else {
      this.camAngle += normalizeAngle(0 - this.camAngle) * Math.min(1, dt * 7);
    }

    // Update audio engine
    this.playerIsBoosting = isBoosting;
    this.audio.updateLoop(speedRatio, Boolean(this.currentVehicle), isBoosting, this.wanted, true, this.timeSec);

    // Broadcast state to WebSocket server (~10.5Hz, skipping identical idle packets except 1.5s keepalive)
    this.wsSendTimer += dt;
    this.wsIdleHeartbeat += dt;
    if (this.wsSendTimer >= 0.095 && this.wsConnected) {
      this.wsSendTimer = 0;
      const qx = Math.round(this.playerX * 10) / 10;
      const qy = Math.round(this.playerY * 10) / 10;
      const qa = Math.round(this.playerAngle * 100) / 100;
      const qspd = this.currentVehicle ? Math.round(Math.hypot(this.currentVehicle.vx, this.currentVehicle.vy)) : 0;
      const qhp = Math.round(this.playerHealth);
      const qVeh = this.currentVehicle?.type ?? this.preferredVehicle;
      const qPaint = this.currentVehicle?.paint ?? this.preferredPaint;
      const qGuard = this.isGuardActive();
      const qInVeh = Boolean(this.currentVehicle);
      const stateKey = `${qx}|${qy}|${qa}|${qspd}|${qhp}|${qInVeh ? 1 : 0}|${qVeh}|${qPaint}|${this.wanted}|${this.carryingLoot ? 1 : 0}|${isBoosting ? 1 : 0}|${qGuard ? 1 : 0}|${this.playerName}`;
      if (stateKey !== this.wsLastSentKey || this.wsIdleHeartbeat >= 1.5) {
        this.wsLastSentKey = stateKey;
        this.wsIdleHeartbeat = 0;
        this.sendWs({
          type: 'player:update',
          name: this.playerName,
          gender: this.playerGender,
          identityLocked: this.identityLocked,
          guardActive: qGuard,
          x: qx,
          y: qy,
          angle: qa,
          speed: qspd,
          inVehicle: qInVeh,
          vehicleType: qVeh,
          paint: qPaint,
          wanted: this.wanted,
          health: qhp,
          carryingLoot: this.carryingLoot,
          isBoosting,
          isFounder: this.isFounder,
        });
      }
    }

    // Throttled HUD snapshot push (~15Hz)
    this.hudThrottle += dt;
    if (this.hudThrottle >= 0.065) {
      this.hudThrottle = 0;
      this.pushHud();
    }
  }

  private isPoliceStandoffActive(combatActive: boolean): boolean {
    if (!combatActive || this.wanted <= 0 || this.currentVehicle !== null || this.policeStopCooldown > 0) {
      return false;
    }
    if (this.officers.some((o) => o.state === 'chasing' || o.demandDismissed)) {
      return false;
    }
    const officerConfronting = this.officers.some((o) => o.state === 'approaching' || o.state === 'demanding');
    return officerConfronting || this.playerOnFootSpeed < 30;
  }

  private updateTrafficAndPeds(dt: number, combatActive: boolean) {
    let copSeesPlayer = false;
    const policeStandoff = this.isPoliceStandoffActive(combatActive);
    const holdingFire =
      policeStandoff || this.officers.some((o) => o.state === 'demanding' || o.state === 'approaching');

    for (const v of this.vehicles) {
      if (v.hitFlash > 0) v.hitFlash -= dt;
      if (v === this.currentVehicle) continue;

      if (v.isPolice) {
        v.sirenPhase += dt * 11;
        const officerIsOut = v.driverId === null;
        if (officerIsOut) {
          // Officer stepped out of the cruiser — car brakes cleanly with lights flashing
          v.vx *= Math.pow(0.06, dt);
          v.vy *= Math.pow(0.06, dt);
          if (combatActive && this.wanted > 0 && Math.hypot(this.playerX - v.x, this.playerY - v.y) < 440) {
            copSeesPlayer = true;
          }
        } else if (combatActive && this.wanted > 0 && this.policeDispatchDelay <= 0) {
          const dx = this.playerX - v.x;
          const dy = this.playerY - v.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 380) copSeesPlayer = true;

          const desiredAngle = Math.atan2(dy, dx);
          const diff = normalizeAngle(desiredAngle - v.angle);
          v.angle += Math.max(-2.6 * dt, Math.min(2.6 * dt, diff));

          // Relaxed speeds at 1–2 Stars, intense pursuit at 3–5 Stars
          const starSpeeds = [0, 125, 150, 215, 245, 275];
          const baseSpd = starSpeeds[Math.min(5, this.wanted)] ?? 150;
          let moveSpd = baseSpd;

          if (policeStandoff) {
            // Same cool standoff rules for ALL police cruisers: stop cleanly around the scene, don't push or shoot
            if (dist <= 165) {
              moveSpd = 0;
            } else if (dist < 275) {
              moveSpd = Math.min(90, baseSpd * ((dist - 165) / 110));
            }
          } else if (!this.currentVehicle && dist <= 115) {
            // Even during an on-foot pursuit, ease up close instead of ramming/pushing the player
            moveSpd = 0;
          } else if (dist <= 78) {
            moveSpd = baseSpd * 0.45;
          }

          if (moveSpd === 0) {
            v.vx *= Math.pow(0.05, dt);
            v.vy *= Math.pow(0.05, dt);
          } else {
            // Stop smoothly if another police cruiser is directly blocking ahead
            const aheadBlocked = this.vehicles.some((other) => {
              if (!other.isPolice || other === v || other === this.currentVehicle) return false;
              const odx = other.x - v.x;
              const ody = other.y - v.y;
              const odist = Math.hypot(odx, ody);
              if (odist > 90 || odist < 1) return false;
              const fwdDot = (odx * Math.cos(v.angle) + ody * Math.sin(v.angle)) / odist;
              return fwdDot > 0.55;
            });

            if (aheadBlocked) {
              v.vx *= Math.pow(0.05, dt);
              v.vy *= Math.pow(0.05, dt);
            } else {
              v.vx = Math.cos(v.angle) * moveSpd;
              v.vy = Math.sin(v.angle) * moveSpd;
              v.x += v.vx * dt;
              v.y += v.vy * dt;

              const col = resolveCircleBuildingCollisions(v.x, v.y, 18);
              v.x = col.x;
              v.y = col.y;
              if (col.collided) {
                v.angle += 0.9 * dt;
              }
            }
          }

          // Police shoot occasionally when close and wanted >= 2 (hold fire during standoff or officer demand)
          if (!holdingFire && this.wanted >= 2 && dist < 340 && Math.random() < dt * (0.45 + this.wanted * 0.14)) {
            const shotA = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.14;
            this.bullets.push({
              x: v.x + Math.cos(shotA) * 26,
              y: v.y + Math.sin(shotA) * 26,
              vx: Math.cos(shotA) * 560,
              vy: Math.sin(shotA) * 560,
              life: 0.72,
              fromPlayer: false,
              color: '#F87171',
            });
          }
        } else {
          // Idle patrol cruise
          v.vx *= Math.pow(0.15, dt);
          v.vy *= Math.pow(0.15, dt);
        }
      } else if (v.isTraffic && v.driverId === 'ai') {
        const cruise = 135;
        const fx = v.aiAxis === 'x' ? v.aiDir : 0;
        const fy = v.aiAxis === 'x' ? 0 : v.aiDir;
        v.angle = v.aiAxis === 'x' ? (v.aiDir === 1 ? 0 : Math.PI) : v.aiDir === 1 ? Math.PI / 2 : -Math.PI / 2;

        let targetSpeed = cruise;

        // Smoothly brake to a stop when the local player (on foot) enters this vehicle's pathway
        if (combatActive && !this.currentVehicle) {
          const pdx = this.playerX - v.x;
          const pdy = this.playerY - v.y;
          const fwd = pdx * fx + pdy * fy;
          const lat = Math.abs(pdx * -fy + pdy * fx);
          if (fwd > -10 && fwd < 130 && lat < 34) {
            targetSpeed = fwd <= 52 ? 0 : Math.min(targetSpeed, cruise * ((fwd - 52) / 78));
          }
        }

        // Also brake smoothly when any remote player on foot is inside the pathway
        if (targetSpeed > 0) {
          for (const rp of this.remotePlayers.values()) {
            if (rp.inVehicle) continue;
            const rdx = rp.x - v.x;
            const rdy = rp.y - v.y;
            const fwd = rdx * fx + rdy * fy;
            const lat = Math.abs(rdx * -fy + rdy * fx);
            if (fwd > -10 && fwd < 130 && lat < 34) {
              targetSpeed = fwd <= 52 ? 0 : Math.min(targetSpeed, cruise * ((fwd - 52) / 78));
            }
          }
        }

        // Queue politely behind another vehicle stopped or slowed ahead in the same lane
        if (targetSpeed > 0) {
          for (const other of this.vehicles) {
            if (other === v) continue;
            const odx = other.x - v.x;
            const ody = other.y - v.y;
            const fwd = odx * fx + ody * fy;
            const lat = Math.abs(odx * -fy + ody * fx);
            if (fwd > 18 && fwd < 96 && lat < 28) {
              targetSpeed = fwd <= 62 ? 0 : Math.min(targetSpeed, cruise * ((fwd - 62) / 34));
            }
          }
        }

        const currentSpd = v.vx * fx + v.vy * fy;
        const rate = targetSpeed < currentSpd ? 260 : 140;
        const nextSpd =
          targetSpeed < currentSpd
            ? Math.max(targetSpeed, currentSpd - rate * dt)
            : Math.min(targetSpeed, currentSpd + rate * dt);

        v.vx = fx * nextSpd;
        v.vy = fy * nextSpd;
        v.x += v.vx * dt;
        v.y += v.vy * dt;

        if (v.aiAxis === 'x') {
          if (v.x > WORLD_WIDTH - 220) v.x = 320;
          if (v.x < 300) v.x = WORLD_WIDTH - 240;
        } else {
          if (v.y > WORLD_HEIGHT - 120) v.y = 140;
          if (v.y < 120) v.y = WORLD_HEIGHT - 140;
        }
      } else {
        v.vx *= Math.pow(0.18, dt);
        v.vy *= Math.pow(0.18, dt);
      }

      // Vehicle-to-player collision
      if (combatActive) {
        const dx = this.playerX - v.x;
        const dy = this.playerY - v.y;
        const dist = Math.hypot(dx, dy);
        const minDist = this.currentVehicle ? 34 : 26;
        if (dist < minDist && dist > 0.01) {
          const nx = dx / dist;
          const ny = dy / dist;
          const push = (minDist - dist) * 0.6;
          if (this.currentVehicle) {
            this.currentVehicle.x += nx * push;
            this.currentVehicle.y += ny * push;
            v.x -= nx * push;
            v.y -= ny * push;
            const relSpd = Math.hypot(this.currentVehicle.vx - v.vx, this.currentVehicle.vy - v.vy);
            if (relSpd > 140) {
              this.shake = Math.min(9, relSpd / 55);
              this.spawnSparks((this.playerX + v.x) / 2, (this.playerY + v.y) / 2, 6);
              this.audio.playCrash(relSpd / 480);
              if (v.isPolice) this.addWanted(Math.max(1, this.wanted));
            }
          } else {
            const vehicleSpeed = Math.hypot(v.vx, v.vy);
            const yieldToPlayer =
              v.isPolice && (v.driverId === null || policeStandoff || vehicleSpeed < 60);
            if (yieldToPlayer) {
              // Cool standoff: police car yields its spot instead of shoving the player
              v.x -= nx * push;
              v.y -= ny * push;
              v.vx = 0;
              v.vy = 0;
            } else {
              // Gently slow/stop vehicle and nudge player slowly out of the bumper pathway
              v.vx *= Math.pow(0.04, dt);
              v.vy *= Math.pow(0.04, dt);
              const gentleNudge = Math.min(1.6, (minDist - dist) * 0.28);
              const nudged = resolveCircleBuildingCollisions(
                this.playerX + nx * gentleNudge,
                this.playerY + ny * gentleNudge,
                12
              );
              this.playerX = nudged.x;
              this.playerY = nudged.y;
            }
          }
        }
      }
    }

    // Keep police cruisers neatly separated so backup cars park calmly around the scene
    const cops = this.vehicles.filter((v) => v.isPolice && v !== this.currentVehicle);
    for (let i = 0; i < cops.length; i++) {
      for (let j = i + 1; j < cops.length; j++) {
        const a = cops[i];
        const b = cops[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d < 70 && d > 0.01) {
          const nx = dx / d;
          const ny = dy / d;
          const sep = (70 - d) * 0.5;
          a.x -= nx * sep;
          a.y -= ny * sep;
          b.x += nx * sep;
          b.y += ny * sep;
        }
      }
    }

    // Escape countdown when no cop sees you (starts after dispatch head start ends)
    if (combatActive && this.wanted > 0 && this.policeDispatchDelay <= 0) {
      if (copSeesPlayer) {
        const escapeMax = this.getEscapeDurationForStars(this.wanted);
        this.escapeTimer = Math.min(escapeMax, this.escapeTimer + dt * 0.75);
      } else {
        this.escapeTimer -= dt;
        if (this.escapeTimer <= 0) {
          const escapeBonus = this.wanted * 500;
          this.wanted = 0;
          this.pendingPoliceBackup = false;
          this.escapesCompleted += 1;
          this.cash += escapeBonus;
          this.sessionCash += escapeBonus;
          this.score += escapeBonus;
          this.sessionScore += escapeBonus;
          this.respect += escapeBonus * 0.3;
          this.audio.playCash();
          this.spawnPopup(this.playerX, this.playerY - 36, `Evaded +$${escapeBonus}`, '#10B981');
          this.emitAlert('Pursuit lost — Heat cleared!');
          this.callbacks.onProgressSave({
            cash: this.cash,
            score: this.score,
            respect: this.respect,
            heistsCompleted: this.heistsCompleted,
            escapesCompleted: this.escapesCompleted,
          });
        }
      }
    }

    // Pedestrians
    for (const p of this.peds) {
      if (p.panicTimer > 0) p.panicTimer -= dt;
      const spd = p.panicTimer > 0 ? p.speed * 2.1 : p.speed;
      if (p.axis === 'x') {
        p.x += p.dir * spd * dt;
        p.angle = p.dir === 1 ? 0 : Math.PI;
        if (p.x > 2920) p.dir = -1;
        if (p.x < 340) p.dir = 1;
      } else {
        p.y += p.dir * spd * dt;
        p.angle = p.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
        if (p.y > 2240) p.dir = -1;
        if (p.y < 180) p.dir = 1;
      }
      if (combatActive && Math.hypot(p.x - this.playerX, p.y - this.playerY) < 90) {
        p.panicTimer = 2.0;
      }
    }
  }

  private defeatBot(bot: BotPlayerEntity) {
    this.spawnSmoke(bot.x, bot.y, 18, 'rgba(30, 34, 42, 0.72)');
    this.spawnSparks(bot.x, bot.y, 14, '#F59E0B');
    this.audio.playCrash(0.8);
    this.cash += 350;
    this.sessionCash += 350;
    this.score += 300;
    this.sessionScore += 300;
    this.respect += 60;
    this.totalTakedowns += 1;
    this.spawnPopup(bot.x, bot.y - 34, '+$350 Bot KO', '#34D399');
    this.emitAlert(`Knocked out ${bot.name} (+$350)`);
    this.callbacks.onProgressSave({
      cash: this.cash,
      score: this.score,
      respect: this.respect,
      heistsCompleted: this.heistsCompleted,
      escapesCompleted: this.escapesCompleted,
    });
    bot.respawnTimer = 10;
    bot.hostile = false;
    bot.hostileTimer = 0;
    bot.health = 0;
    bot.seekingHospitalId = null;
    bot.hospitalPauseTimer = 0;
    bot.hospitalSlideTimer = 0;
    bot.isHealingAtHospital = false;
  }

  private findNearestHospital(x: number, y: number) {
    let best = HOSPITALS[0];
    let bestDist = Infinity;
    for (const h of HOSPITALS) {
      const d = Math.hypot(h.x - x, h.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = h;
      }
    }
    return best;
  }

  private tryAggroBot(bot: BotPlayerEntity) {
    // Low-health bots keep fleeing to the hospital instead of turning back to duel
    if (bot.seekingHospitalId && bot.health <= bot.maxHealth * 0.35) {
      bot.hospitalPauseTimer = 2.5;
      return;
    }
    if (bot.hostile && bot.hostileTimer > 0) {
      bot.hostileTimer = 25;
      return;
    }
    const anotherBotAttacking = this.bots.some(
      (other) => other !== bot && other.respawnTimer <= 0 && other.hostile && other.hostileTimer > 0
    );
    if (anotherBotAttacking) {
      return;
    }
    bot.hostile = true;
    bot.hostileTimer = 25;
  }

  private updateBots(dt: number, combatActive: boolean) {
    let activeAttackerId: string | null = null;
    for (const bot of this.bots) {
      if (bot.hitFlash > 0) bot.hitFlash -= dt;
      if (bot.fireCooldown > 0) bot.fireCooldown -= dt;
      if (bot.punchCooldown > 0) bot.punchCooldown -= dt;
      if (bot.punchAnim > 0) bot.punchAnim -= dt;
      if (bot.hospitalPauseTimer > 0) bot.hospitalPauseTimer = Math.max(0, bot.hospitalPauseTimer - dt);
      if (bot.hospitalSlideTimer > 0) bot.hospitalSlideTimer = Math.max(0, bot.hospitalSlideTimer - dt);
      bot.isHealingAtHospital = false;

      if (bot.respawnTimer > 0) {
        bot.respawnTimer -= dt;
        if (bot.respawnTimer <= 0) {
          bot.health = bot.maxHealth;
          bot.hostile = false;
          bot.hostileTimer = 0;
          bot.retreatTimer = 0;
          bot.hasRetreated = false;
          bot.burstLeft = 2 + Math.floor(Math.random() * 2);
          bot.strafeDir = Math.random() < 0.5 ? 1 : -1;
          bot.strafeTimer = 1.1 + Math.random() * 1.2;
          bot.pushCloseTimer = 0;
          bot.seekingHospitalId = null;
          bot.hospitalPauseTimer = 0;
          bot.hospitalSlideTimer = 0;
          bot.isHealingAtHospital = false;
          const rx = ROAD_X[Math.floor(Math.random() * ROAD_X.length)];
          const ry = ROAD_Y[Math.floor(Math.random() * ROAD_Y.length)];
          const safe = resolveCircleBuildingCollisions(rx + (Math.random() < 0.5 ? 74 : -74), ry + (Math.random() < 0.5 ? 74 : -74), 13);
          bot.x = safe.x;
          bot.y = safe.y;
        }
        continue;
      }

      // Low-health retreat: run to the nearest hospital and heal slower than real players (18s full heal)
      if (!bot.seekingHospitalId && bot.health > 0 && bot.health <= bot.maxHealth * 0.35) {
        const nearest = this.findNearestHospital(bot.x, bot.y);
        bot.seekingHospitalId = nearest.id;
        bot.hostile = false;
        bot.hostileTimer = 0;
        bot.retreatTimer = 0;
        bot.pushCloseTimer = 0;
        if (this.isWorldPointVisible(bot.x, bot.y)) {
          this.spawnPopup(bot.x, bot.y - 32, 'Running to hospital', '#FCA5A5');
        }
      }

      if (bot.seekingHospitalId) {
        const targetHosp =
          HOSPITALS.find((h) => h.id === bot.seekingHospitalId) ??
          this.findNearestHospital(bot.x, bot.y);
        const hdx = targetHosp.x - bot.x;
        const hdy = targetHosp.y - bot.y;
        const hdist = Math.hypot(hdx, hdy);

        if (hdist > targetHosp.radius - 10) {
          // Run smoothly toward hospital pad, sliding perpendicular around building corners if blocked
          const ux = hdx / (hdist || 1);
          const uy = hdy / (hdist || 1);
          let rx = ux;
          let ry = uy;
          if (bot.hospitalSlideTimer > 0) {
            rx = ux * 0.35 - uy * bot.strafeDir * 0.94;
            ry = uy * 0.35 + ux * bot.strafeDir * 0.94;
            const rlen = Math.hypot(rx, ry) || 1;
            rx /= rlen;
            ry /= rlen;
          }
          const runSpd = 138;
          bot.x += rx * runSpd * dt;
          bot.y += ry * runSpd * dt;
          bot.angle = Math.atan2(ry, rx);
          const col = resolveCircleBuildingCollisions(bot.x, bot.y, 13);
          bot.x = col.x;
          bot.y = col.y;
          if (col.collided) {
            if (bot.hospitalSlideTimer <= 0) {
              bot.strafeDir = Math.random() < 0.5 ? 1 : -1;
            }
            bot.hospitalSlideTimer = 0.65;
          }
        } else {
          // On the hospital pad: heal strictly slower than real players (18s for 0→100% vs player 6s Fast / 12s Basic)
          const BOT_FULL_HEAL_SEC = 18.0;
          if (bot.hospitalPauseTimer <= 0) {
            bot.isHealingAtHospital = true;
            bot.health = Math.min(bot.maxHealth, bot.health + (bot.maxHealth / BOT_FULL_HEAL_SEC) * dt);
          }
          if (bot.health >= bot.maxHealth - 0.1) {
            bot.health = bot.maxHealth;
            bot.seekingHospitalId = null;
            bot.hasRetreated = false;
            bot.hospitalPauseTimer = 0;
            bot.hospitalSlideTimer = 0;
            bot.isHealingAtHospital = false;
            if (this.isWorldPointVisible(bot.x, bot.y)) {
              this.spawnPopup(bot.x, bot.y - 32, 'Healed', '#34D399');
            }
          }
        }
        continue;
      }

      if (bot.hostile && combatActive) {
        if (activeAttackerId !== null && activeAttackerId !== bot.id) {
          // Strict 1v1 rule: never allow a second bot to attack while another bot is already attacking
          bot.hostile = false;
          bot.hostileTimer = 0;
          bot.retreatTimer = 0;
          bot.hasRetreated = false;
          continue;
        }
        bot.hostileTimer -= dt;
        if (bot.hostileTimer <= 0) {
          bot.hostile = false;
          bot.retreatTimer = 0;
          bot.hasRetreated = false;
          continue;
        }
        activeAttackerId = bot.id;

        const dx = this.playerX - bot.x;
        const dy = this.playerY - bot.y;
        const dist = Math.hypot(dx, dy) || 1;
        const toPlayerX = dx / dist;
        const toPlayerY = dy / dist;
        bot.angle = Math.atan2(dy, dx);

        // Update strafe weave direction switching like a real player dodging shots
        bot.strafeTimer -= dt;
        if (bot.strafeTimer <= 0) {
          bot.strafeDir = bot.strafeDir === 1 ? -1 : 1;
          bot.strafeTimer = 1.8 + Math.random() * 1.6;
          // Occasionally decide to close in for a melee flank when on foot
          if (!this.currentVehicle && dist < 170 && Math.random() < 0.14) {
            bot.pushCloseTimer = 0.75 + Math.random() * 0.45;
          }
        }
        if (bot.pushCloseTimer > 0) bot.pushCloseTimer -= dt;

        // Trigger one tactical retreat/flank maneuver when dropped below 35% health
        if (!bot.hasRetreated && bot.health < bot.maxHealth * 0.35) {
          bot.hasRetreated = true;
          bot.retreatTimer = 2.1 + Math.random() * 0.8;
          bot.strafeDir = Math.random() < 0.5 ? 1 : -1;
        }
        if (bot.retreatTimer > 0) {
          bot.retreatTimer -= dt;
        }

        // Dynamic radial + perpendicular strafe movement (calm, readable player-like pace)
        let radial = 0;
        let strafeWeight = 0.9;
        let moveSpd = 94;

        if (bot.retreatTimer > 0) {
          // Jog diagonally back & sideways to flank/break line of fire
          radial = -0.82;
          strafeWeight = 0.75;
          moveSpd = 118;
        } else if (this.currentVehicle) {
          // Keep safe flanking distance around vehicles and circle sideways
          if (dist > 245) {
            radial = 0.95;
            strafeWeight = 0.32;
            moveSpd = 108;
          } else if (dist < 155) {
            radial = -0.85;
            strafeWeight = 0.75;
            moveSpd = 104;
          } else {
            radial = 0;
            strafeWeight = 1.0;
            moveSpd = 96;
          }
        } else if (bot.pushCloseTimer > 0 && dist > 40) {
          // Measured melee approach weaving slightly left/right
          radial = 0.95;
          strafeWeight = 0.4;
          moveSpd = 112;
        } else if (dist > 205) {
          // Close gap smoothly while dodging diagonally
          radial = 0.95;
          strafeWeight = 0.38;
          moveSpd = 108;
        } else if (dist < 95) {
          // Step back & circle if player rushes too close during a gunfight
          radial = -0.7;
          strafeWeight = 0.85;
          moveSpd = 98;
        } else {
          // Ideal duel range: steady, readable side-to-side strafing
          radial = Math.sin(this.timeSec * 1.4 + bot.strafeTimer) * 0.16;
          strafeWeight = 1.0;
          moveSpd = 92;
        }

        const perpX = -toPlayerY * bot.strafeDir;
        const perpY = toPlayerX * bot.strafeDir;
        let mx = toPlayerX * radial + perpX * strafeWeight;
        let my = toPlayerY * radial + perpY * strafeWeight;
        const mlen = Math.hypot(mx, my) || 1;
        mx /= mlen;
        my /= mlen;

        bot.x += mx * moveSpd * dt;
        bot.y += my * moveSpd * dt;
        const col = resolveCircleBuildingCollisions(bot.x, bot.y, 13);
        bot.x = col.x;
        bot.y = col.y;
        if (col.collided) {
          // Bounce strafe direction off building walls so bots slide around corners cleanly
          bot.strafeDir = bot.strafeDir === 1 ? -1 : 1;
          bot.strafeTimer = 0.8 + Math.random() * 0.8;
        }

        // Retaliate with hand fighting up close
        if (dist < 56 && bot.punchCooldown <= 0) {
          bot.punchCooldown = 0.72 + Math.random() * 0.22;
          bot.punchAnim = 0.22;
          bot.punchAngle = bot.angle;
          // Hop back out slightly after swinging so it feels active
          bot.pushCloseTimer = 0;
          bot.strafeDir = bot.strafeDir === 1 ? -1 : 1;
          this.audio.playCrash(0.22);
          this.spawnSparks(this.playerX, this.playerY, 4, '#EF4444');
          this.damagePlayer(
            this.currentVehicle ? 2 : 4,
            `Defeated by ${bot.name}`,
            false
          );
        } else if (dist >= 56 && dist < 390 && bot.fireCooldown <= 0) {
          // Human-like 2–3 shot bursts with slight movement aim spread and natural reload pauses
          if (bot.burstLeft <= 0) {
            bot.burstLeft = 2 + Math.floor(Math.random() * 2);
          }
          bot.burstLeft -= 1;
          bot.fireCooldown =
            bot.burstLeft > 0
              ? 0.17 + Math.random() * 0.08
              : 0.9 + Math.random() * 0.55;
          const spread = bot.retreatTimer > 0 ? 0.24 : 0.18;
          const shotA = bot.angle + (Math.random() - 0.5) * spread;
          const bx = bot.x + Math.cos(shotA) * 18;
          const by = bot.y + Math.sin(shotA) * 18;
          this.bullets.push({
            x: bx,
            y: by,
            vx: Math.cos(shotA) * 620,
            vy: Math.sin(shotA) * 620,
            life: 0.68,
            fromPlayer: false,
            color: '#FB923C',
            botName: bot.name,
          });
          this.spawnSparks(bx, by, 2, '#F97316');
          this.audio.playShot();
        }
      } else {
        // Calm sidewalk/roadside patrol
        const patrolSpd = 52;
        if (bot.patrolAxis === 'x') {
          bot.x += bot.patrolDir * patrolSpd * dt;
          bot.angle = bot.patrolDir === 1 ? 0 : Math.PI;
          if (bot.x > 2680) bot.patrolDir = -1;
          if (bot.x < 420) bot.patrolDir = 1;
        } else {
          bot.y += bot.patrolDir * patrolSpd * dt;
          bot.angle = bot.patrolDir === 1 ? Math.PI / 2 : -Math.PI / 2;
          if (bot.y > 2120) bot.patrolDir = -1;
          if (bot.y < 280) bot.patrolDir = 1;
        }
        const col = resolveCircleBuildingCollisions(bot.x, bot.y, 13);
        bot.x = col.x;
        bot.y = col.y;
        if (col.collided) {
          bot.patrolDir = bot.patrolDir === 1 ? -1 : 1;
        }
      }
    }
  }

  private updatePoliceOfficers(dt: number, combatActive: boolean) {
    // Deploy an officer from the nearest police cruiser when the player exits their car with a wanted level
    if (
      combatActive &&
      this.wanted > 0 &&
      this.policeDispatchDelay <= 0 &&
      !this.currentVehicle &&
      this.officers.length === 0 &&
      this.policeStopCooldown <= 0
    ) {
      let nearestCopCar: VehicleEntity | null = null;
      let bestDist = 290;
      for (const v of this.vehicles) {
        if (!v.isPolice || v === this.currentVehicle || v.driverId === null) continue;
        const d = Math.hypot(v.x - this.playerX, v.y - this.playerY);
        if (d < bestDist) {
          bestDist = d;
          nearestCopCar = v;
        }
      }
      if (nearestCopCar) {
        nearestCopCar.driverId = null;
        nearestCopCar.vx *= 0.25;
        nearestCopCar.vy *= 0.25;
        const ox = nearestCopCar.x + Math.cos(nearestCopCar.angle - Math.PI / 2) * 30;
        const oy = nearestCopCar.y + Math.sin(nearestCopCar.angle - Math.PI / 2) * 30;
        const safe = resolveCircleBuildingCollisions(ox, oy, 13);
        this.officers.push({
          id: `officer-${Date.now().toString(36)}`,
          carId: nearestCopCar.id,
          x: safe.x,
          y: safe.y,
          angle: Math.atan2(this.playerY - safe.y, this.playerX - safe.x),
          state: 'approaching',
          demandDismissed: false,
          health: 100,
          maxHealth: 100,
          hitFlash: 0,
          fireCooldown: 0.6,
          punchCooldown: 0,
          punchAnim: 0,
          punchAngle: 0,
          returnTimer: 0,
          gender: Math.random() < 0.45 ? 'female' : 'male',
        });
        this.audio.playDoor();
        this.emitAlert('SCPD officer exited cruiser — Surrender or pay spot fine!');
      }
    }

    for (let i = this.officers.length - 1; i >= 0; i--) {
      const o = this.officers[i];
      if (o.hitFlash > 0) o.hitFlash -= dt;
      if (o.fireCooldown > 0) o.fireCooldown -= dt;
      if (o.punchCooldown > 0) o.punchCooldown -= dt;
      if (o.punchAnim > 0) o.punchAnim -= dt;

      const car = this.vehicles.find((v) => v.id === o.carId);
      const distPlayer = Math.hypot(this.playerX - o.x, this.playerY - o.y);

      // Return officer to patrol cruiser if player drove away, cleared wanted level, or is too far
      if (
        o.state !== 'returning' &&
        (this.wanted === 0 || this.currentVehicle !== null || distPlayer > 380)
      ) {
        o.state = 'returning';
      }

      if (o.state === 'returning') {
        o.returnTimer += dt;
        if (!car || o.returnTimer > 4 || Math.hypot(car.x - o.x, car.y - o.y) < 34) {
          if (car && car !== this.currentVehicle) car.driverId = 'ai';
          this.officers.splice(i, 1);
          continue;
        }
        const a = Math.atan2(car.y - o.y, car.x - o.x);
        o.angle = a;
        o.x += Math.cos(a) * 125 * dt;
        o.y += Math.sin(a) * 125 * dt;
        const safe = resolveCircleBuildingCollisions(o.x, o.y, 13);
        o.x = safe.x;
        o.y = safe.y;
        continue;
      }

      const dx = this.playerX - o.x;
      const dy = this.playerY - o.y;
      o.angle = Math.atan2(dy, dx);

      if (o.state === 'approaching') {
        if (distPlayer <= 72) {
          o.state = 'demanding';
          this.pushHud();
        } else {
          o.x += Math.cos(o.angle) * 128 * dt;
          o.y += Math.sin(o.angle) * 128 * dt;
          const safe = resolveCircleBuildingCollisions(o.x, o.y, 13);
          o.x = safe.x;
          o.y = safe.y;
        }
      } else if (o.state === 'demanding') {
        // Follow slowly if player edges away slightly, keep prompt open
        if (distPlayer > 125) {
          o.state = 'approaching';
        }
      } else if (o.state === 'chasing') {
        if (distPlayer > 46) {
          o.x += Math.cos(o.angle) * 138 * dt;
          o.y += Math.sin(o.angle) * 138 * dt;
          const safe = resolveCircleBuildingCollisions(o.x, o.y, 13);
          o.x = safe.x;
          o.y = safe.y;
        }
        if (distPlayer < 56 && o.punchCooldown <= 0) {
          o.punchCooldown = 0.85;
          o.punchAnim = 0.22;
          o.punchAngle = o.angle;
          this.audio.playCrash(0.22);
          this.spawnSparks(this.playerX, this.playerY, 4, '#60A5FA');
          this.damagePlayer(6, 'Arrested by SCPD Officer', false);
        } else if (this.wanted >= 2 && distPlayer >= 56 && distPlayer < 320 && o.fireCooldown <= 0) {
          o.fireCooldown = 1.05;
          const shotA = o.angle + (Math.random() - 0.5) * 0.14;
          const bx = o.x + Math.cos(shotA) * 18;
          const by = o.y + Math.sin(shotA) * 18;
          this.bullets.push({
            x: bx,
            y: by,
            vx: Math.cos(shotA) * 580,
            vy: Math.sin(shotA) * 580,
            life: 0.65,
            fromPlayer: false,
            color: '#60A5FA',
          });
          this.audio.playShot();
        }
      }
    }
  }

  private updateObjectives(_dt: number) {
    if (!this.carryingLoot) {
      const target = HEIST_POINTS[this.activeHeistIdx];
      if (Math.hypot(this.playerX - target.x, this.playerY - target.y) < 56) {
        this.carryingLoot = true;
        this.lootValue = target.reward ?? 7500;
        this.activeDropoffIdx = (this.activeDropoffIdx + 1) % DROPOFF_POINTS.length;
        const drop = DROPOFF_POINTS[this.activeDropoffIdx];
        this.addWanted(Math.min(5, 1 + Math.floor(this.heistsCompleted / 2) + 1));
        this.audio.playCash();
        this.spawnPopup(target.x, target.y - 30, `Grabbed $${this.lootValue.toLocaleString()}!`, '#E5A93B');
        this.emitAlert(`Deliver the drop to ${drop.name}`);
        this.sendWs({
          type: 'event:announce',
          text: `${this.playerName} grabbed the ${target.name} haul`,
        });
      }
    } else {
      const drop = DROPOFF_POINTS[this.activeDropoffIdx];
      if (Math.hypot(this.playerX - drop.x, this.playerY - drop.y) < 62) {
        const payout = this.lootValue;
        this.carryingLoot = false;
        this.lootValue = 0;
        this.cash += payout;
        this.sessionCash += payout;
        this.score += payout;
        this.sessionScore += payout;
        this.respect += Math.round(payout * 0.2);
        this.heistsCompleted += 1;
        this.sessionHeists += 1;
        this.playerHealth = Math.min(this.playerMaxHealth, this.playerHealth + 60);
        this.activeHeistIdx = (this.activeHeistIdx + 1) % HEIST_POINTS.length;
        this.audio.playCash();
        this.spawnPopup(drop.x, drop.y - 32, `BANKED +$${payout.toLocaleString()}`, '#10B981');
        this.emitAlert('Haul banked! Next contract marked.');
        this.sendWs({
          type: 'event:announce',
          text: `${this.playerName} banked $${payout.toLocaleString()} at ${drop.name}`,
        });
        this.callbacks.onProgressSave({
          cash: this.cash,
          score: this.score,
          respect: this.respect,
          heistsCompleted: this.heistsCompleted,
          escapesCompleted: this.escapesCompleted,
        });
      }
    }
  }

  private getTollState(gateId: string) {
    let st = this.tollStates.get(gateId);
    if (!st) {
      st = { cooldown: 0, status: 'idle', statusTimer: 0 };
      this.tollStates.set(gateId, st);
    }
    return st;
  }

  private updateTollGates(dt: number) {
    for (const gate of TOLL_GATES) {
      const st = this.getTollState(gate.id);
      if (st.cooldown > 0) st.cooldown = Math.max(0, st.cooldown - dt);
      if (st.statusTimer > 0) {
        st.statusTimer = Math.max(0, st.statusTimer - dt);
        if (st.statusTimer <= 0) st.status = 'idle';
      }

      if (this.phase !== 'PLAYING' || !this.currentVehicle || st.cooldown > 0) continue;

      const vx = this.currentVehicle.x;
      const vy = this.currentVehicle.y;
      const halfAlong = 34;
      const halfAcross = ROAD_WIDTH * 0.54;
      const inside =
        gate.axis === 'horizontal'
          ? Math.abs(vx - gate.x) < halfAlong && Math.abs(vy - gate.y) < halfAcross
          : Math.abs(vx - gate.x) < halfAcross && Math.abs(vy - gate.y) < halfAlong;

      if (!inside) continue;

      st.cooldown = 5.5;
      if (this.cash >= gate.fee) {
        this.cash -= gate.fee;
        st.status = 'paid';
        st.statusTimer = 3.2;
        this.audio.playCash();
        this.spawnPopup(gate.x, gate.y - 34, `TOLL -$${gate.fee}`, '#34D399');
        this.emitAlert(`Auto-paid $${gate.fee} at ${gate.name}.`);
        this.callbacks.onProgressSave({
          cash: this.cash,
          score: this.score,
          respect: this.respect,
          heistsCompleted: this.heistsCompleted,
          escapesCompleted: this.escapesCompleted,
        });
      } else {
        // No money for toll: police stop the vehicle, arrest the player, and deduct 1 daily takedown
        this.currentVehicle.vx = 0;
        this.currentVehicle.vy = 0;
        st.status = 'alert';
        st.statusTimer = 4.2;
        this.addWanted(Math.max(2, this.wanted));
        this.shake = Math.max(this.shake, 7);
        this.audio.playCrash(0.65);
        this.spawnPopup(gate.x, gate.y - 36, 'NO MONEY! POLICE!', '#EF4444');
        this.sendWs({
          type: 'event:announce',
          text: `${this.playerName} couldn't pay $${gate.fee} at ${gate.name} — arrested by police!`,
        });
        this.phase = 'BUSTED';
        this.bustedByPlayer = false;
        this.bustedReason = `Arrested at ${gate.name} (Unpaid $${gate.fee} toll · -1 takedown)`;
        this.lastPvpAttacker = null;
        this.callbacks.onPvpTakedown?.('Toll Police');
        this.callbacks.onRunEnded({
          cashEarned: Math.round(this.sessionCash),
          scoreEarned: Math.round(this.sessionScore),
          heistsDone: this.sessionHeists,
          maxWanted: this.sessionMaxWanted,
          durationSec: Math.max(1, Math.round(this.timeSec - this.sessionStartSec)),
          vehicle: this.currentVehicle.type,
          controlUsed: this.lastActiveControl,
        });
        this.pushHud();
        return;
      }
    }
  }

  private updateHospitals(dt: number) {
    if (this.hospitalCooldown > 0) this.hospitalCooldown = Math.max(0, this.hospitalCooldown - dt);
    if (this.hospitalCombatPause > 0) this.hospitalCombatPause = Math.max(0, this.hospitalCombatPause - dt);
    if (this.hospitalNoticeTimer > 0) this.hospitalNoticeTimer = Math.max(0, this.hospitalNoticeTimer - dt);

    const FAST_FEE = 250;
    const FAST_FULL_SEC = 6.0;
    const FAST_MIN_SEC = 2.0;
    const BASIC_FULL_SEC = 12.0;
    const BASIC_MIN_SEC = 3.5;

    let activeHosp = null;
    for (const h of HOSPITALS) {
      const dist = Math.hypot(this.playerX - h.x, this.playerY - h.y);
      if (dist <= h.radius) {
        activeHosp = h;
        break;
      }
    }

    if (!activeHosp) {
      if (this.hospitalActiveId) {
        if (this.playerHealth < this.playerMaxHealth - 1) {
          this.spawnPopup(this.playerX, this.playerY - 34, 'Care paused (left pad)', '#F59E0B');
        }
        this.hospitalActiveId = null;
        this.hospitalMode = null;
        this.hospitalProgress = 0;
        this.hospitalRatePerSec = 0;
        this.hospitalStartMissingHp = 0;
      }
      return;
    }

    // Already at full HP
    if (this.playerHealth >= this.playerMaxHealth - 0.1) {
      this.hospitalActiveId = null;
      this.hospitalMode = null;
      this.hospitalProgress = 0;
      this.hospitalRatePerSec = 0;
      this.hospitalStartMissingHp = 0;
      return;
    }

    // Require slowing down if driving through
    if (this.currentVehicle) {
      const spd = Math.hypot(this.currentVehicle.vx, this.currentVehicle.vy);
      if (spd > 110) {
        if (this.hospitalNoticeTimer <= 0) {
          this.emitAlert(`${activeHosp.name}: Slow down to receive care.`);
          this.hospitalNoticeTimer = 2.5;
        }
        return;
      }
    }

    // Cooldown after a completed heal (prevents camping)
    if (this.hospitalCooldown > 0) {
      if (this.hospitalNoticeTimer <= 0) {
        this.emitAlert(`${activeHosp.name}: Ready in ${Math.ceil(this.hospitalCooldown)}s.`);
        this.hospitalNoticeTimer = 2.5;
      }
      return;
    }

    // Start new treatment session when entering the pad while hurt
    if (this.hospitalActiveId !== activeHosp.id) {
      const missing = Math.max(1, this.playerMaxHealth - this.playerHealth);
      this.hospitalActiveId = activeHosp.id;
      this.hospitalStartMissingHp = missing;
      this.hospitalProgress = 0;

      if (this.cash >= FAST_FEE) {
        this.cash -= FAST_FEE;
        const duration = Math.max(FAST_MIN_SEC, (missing / this.playerMaxHealth) * FAST_FULL_SEC);
        this.hospitalMode = 'fast';
        this.hospitalRatePerSec = missing / duration;
        this.audio.playCash();
        this.spawnPopup(activeHosp.x, activeHosp.y - 42, `Fast Care -$${FAST_FEE} (${duration.toFixed(1)}s)`, '#34D399');
        this.emitAlert(`${activeHosp.name}: Fast Care started — stay inside (${duration.toFixed(1)}s)`);
        this.callbacks.onProgressSave({
          cash: this.cash,
          score: this.score,
          respect: this.respect,
          heistsCompleted: this.heistsCompleted,
          escapesCompleted: this.escapesCompleted,
        });
      } else {
        const duration = Math.max(BASIC_MIN_SEC, (missing / this.playerMaxHealth) * BASIC_FULL_SEC);
        this.hospitalMode = 'basic';
        this.hospitalRatePerSec = missing / duration;
        this.spawnPopup(activeHosp.x, activeHosp.y - 42, `Basic Care Free (${duration.toFixed(1)}s)`, '#38BDF8');
        this.emitAlert(`${activeHosp.name}: Free Basic Care started — stay inside (${duration.toFixed(1)}s)`);
      }
    }

    // Pause healing during active combat (shooting or taking damage)
    if (this.hospitalCombatPause > 0) {
      if (this.hospitalNoticeTimer <= 0) {
        this.spawnPopup(this.playerX, this.playerY - 36, 'Care paused (combat)', '#F59E0B');
        this.hospitalNoticeTimer = 2.0;
      }
      return;
    }

    this.playerHealth = Math.min(this.playerMaxHealth, this.playerHealth + this.hospitalRatePerSec * dt);
    this.hospitalProgress = Math.max(
      0,
      Math.min(1, 1 - (this.playerMaxHealth - this.playerHealth) / Math.max(1, this.hospitalStartMissingHp))
    );

    if (this.playerHealth >= this.playerMaxHealth - 0.1) {
      this.playerHealth = this.playerMaxHealth;
      this.hospitalCooldown = 15;
      this.hospitalActiveId = null;
      this.hospitalMode = null;
      this.hospitalProgress = 0;
      this.hospitalRatePerSec = 0;
      this.hospitalStartMissingHp = 0;
      this.audio.playCash();
      this.spawnPopup(activeHosp.x, activeHosp.y - 42, 'Fully Healed! +HP', '#34D399');
      this.emitAlert(`${activeHosp.name}: Fully healed!`);
    }
  }

  public cancelRace() {
    if (!this.raceActive) return;
    this.raceActive = false;
    this.raceLap = 1;
    this.raceCpIndex = 0;
    this.raceElapsedSec = 0;
    this.racePracticeOnly = false;
    this.emitAlert('Race cancelled.');
    this.pushHud();
  }

  private formatRaceClock(sec: number): string {
    const safe = Math.max(0, sec);
    const mins = Math.floor(safe / 60);
    const rem = safe - mins * 60;
    return `${mins}:${rem.toFixed(1).padStart(4, '0')}`;
  }

  private updateRace(dt: number) {
    if (this.raceCooldownSec > 0) this.raceCooldownSec = Math.max(0, this.raceCooldownSec - dt);
    if (this.raceNoticeTimer > 0) this.raceNoticeTimer = Math.max(0, this.raceNoticeTimer - dt);

    if (!this.raceActive) {
      const distStart = Math.hypot(this.playerX - RACE_START.x, this.playerY - RACE_START.y);
      if (distStart <= RACE_START.radius) {
        if (!this.currentVehicle) {
          if (this.raceNoticeTimer <= 0) {
            this.emitAlert(`${RACE_TRACK_NAME}: Enter a car to start the 2-lap race!`);
            this.raceNoticeTimer = 3.0;
          }
          return;
        }
        this.raceActive = true;
        this.raceLap = 1;
        this.raceCpIndex = 0;
        this.raceElapsedSec = 0;
        this.racePracticeOnly = this.raceCooldownSec > 0;
        this.audio.playCash();
        this.spawnPopup(
          RACE_START.x,
          RACE_START.y - 46,
          this.racePracticeOnly ? 'PRACTICE LAP GO!' : 'RACE STARTED · 2 LAPS!',
          '#FACC15'
        );
        this.emitAlert(
          this.racePracticeOnly
            ? `${RACE_TRACK_NAME} (Practice — paid cooldown ${Math.ceil(this.raceCooldownSec)}s)`
            : `${RACE_TRACK_NAME}: 2 laps! Gold ≤ ${this.formatRaceClock(RACE_GOLD_SEC)} ($5,000)`
        );
      }
      return;
    }

    // Active race ticking
    this.raceElapsedSec += dt;
    if (this.raceElapsedSec >= RACE_MAX_SEC) {
      this.raceActive = false;
      this.raceLap = 1;
      this.raceCpIndex = 0;
      this.audio.playCrash(0.3);
      this.spawnPopup(this.playerX, this.playerY - 38, 'TIME UP!', '#EF4444');
      this.emitAlert(`${RACE_TRACK_NAME}: Time limit reached (${this.formatRaceClock(RACE_MAX_SEC)}). Try again!`);
      return;
    }

    if (!this.currentVehicle) {
      if (this.raceNoticeTimer <= 0) {
        this.emitAlert('Get back in a car to pass checkpoints!');
        this.raceNoticeTimer = 3.0;
      }
      return;
    }

    const cp = RACE_CHECKPOINTS[this.raceCpIndex];
    if (!cp) return;
    const distCp = Math.hypot(this.playerX - cp.x, this.playerY - cp.y);
    if (distCp <= cp.radius) {
      this.audio.playCash();
      const nextIdx = this.raceCpIndex + 1;
      if (nextIdx >= RACE_CHECKPOINTS.length) {
        // Crossed Start/Finish line!
        if (this.raceLap < RACE_LAPS) {
          this.raceLap += 1;
          this.raceCpIndex = 0;
          this.spawnPopup(cp.x, cp.y - 46, `FINAL LAP ${this.raceLap}/${RACE_LAPS}!`, '#38BDF8');
          this.emitAlert(`Final Lap! Current time: ${this.formatRaceClock(this.raceElapsedSec)}`);
        } else {
          // Finished full 2-lap race!
          const finishSec = this.raceElapsedSec;
          const timeStr = this.formatRaceClock(finishSec);
          const isNewBest = this.raceBestSec === null || finishSec < this.raceBestSec;
          let tier = 'BRONZE';
          let reward = 1500;
          if (finishSec <= RACE_GOLD_SEC) {
            tier = 'GOLD';
            reward = 5000;
          } else if (finishSec <= RACE_SILVER_SEC) {
            tier = 'SILVER';
            reward = 3000;
          }
          const pbBonus = !this.racePracticeOnly && isNewBest ? 1500 : 0;
          const totalPayout = this.racePracticeOnly ? 0 : reward + pbBonus;

          if (isNewBest) {
            this.raceBestSec = finishSec;
            try {
              window.localStorage.setItem('sunline_race_best_sec', finishSec.toFixed(2));
            } catch {
              // ignore storage errors
            }
          }

          if (totalPayout > 0) {
            this.cash += totalPayout;
            this.sessionCash += totalPayout;
            const scoreBonus = tier === 'GOLD' ? 900 : tier === 'SILVER' ? 550 : 300;
            this.score += scoreBonus;
            this.sessionScore += scoreBonus;
            this.respect += Math.round(scoreBonus * 0.4);
            this.raceCooldownSec = RACE_COOLDOWN_SEC;
            this.spawnPopup(
              cp.x,
              cp.y - 48,
              `${tier}! +$${totalPayout.toLocaleString()} (${timeStr})`,
              tier === 'GOLD' ? '#FACC15' : '#34D399'
            );
            this.emitAlert(
              `${RACE_TRACK_NAME}: ${tier} finish in ${timeStr} — +$${totalPayout.toLocaleString()}${pbBonus > 0 ? ' (New Best!)' : ''}!`
            );
            this.callbacks.onProgressSave({
              cash: this.cash,
              score: this.score,
              respect: this.respect,
              heistsCompleted: this.heistsCompleted,
              escapesCompleted: this.escapesCompleted,
            });
          } else {
            this.spawnPopup(
              cp.x,
              cp.y - 48,
              `FINISHED ${timeStr}${isNewBest ? ' · NEW BEST!' : ''}`,
              '#38BDF8'
            );
            this.emitAlert(`Practice finish: ${timeStr}${isNewBest ? ' (New personal best!)' : ''}`);
          }

          this.sendWs({
            type: 'event:announce',
            text: `${this.playerName} finished ${RACE_TRACK_NAME} (${RACE_LAPS} laps) in ${timeStr} [${tier}]`,
          });

          this.raceActive = false;
          this.raceLap = 1;
          this.raceCpIndex = 0;
          this.raceElapsedSec = 0;
          this.racePracticeOnly = false;
        }
      } else {
        this.raceCpIndex = nextIdx;
        const nextCp = RACE_CHECKPOINTS[nextIdx];
        this.spawnPopup(cp.x, cp.y - 36, `CP ${nextIdx}/${RACE_CHECKPOINTS.length}`, '#FACC15');
        if (nextCp) {
          this.emitAlert(`Next: ${nextCp.label} (${nextIdx + 1}/${RACE_CHECKPOINTS.length})`);
        }
      }
    }
  }

  private damagePlayer(amount: number, reason: string, fromPvp = false) {
    if (this.phase !== 'PLAYING') return;
    this.hospitalCombatPause = 2.5;
    if (this.playerArmor > 0) {
      const absorbed = Math.min(this.playerArmor, amount * 0.65);
      this.playerArmor -= absorbed;
      this.playerHealth -= amount - absorbed;
    } else {
      this.playerHealth -= amount;
    }
    this.damageFlash = 0.22;
    this.shake = Math.max(this.shake, 4.5);

    if (this.playerHealth <= 0) {
      this.playerHealth = 0;
      this.phase = 'BUSTED';
      const recentAttacker =
        this.lastPvpAttacker && this.timeSec - this.lastPvpAttacker.at <= 6
          ? this.lastPvpAttacker
          : null;
      if (fromPvp || recentAttacker) {
        const killerName = recentAttacker?.name || 'Rival Driver';
        this.bustedByPlayer = true;
        this.bustedReason = reason.startsWith('Taken down by ') ? reason : `Taken down by ${killerName}`;
        this.sendWs({
          type: 'fx:takedown',
          killerId: recentAttacker?.id,
          killerName,
        });
        this.callbacks.onPvpTakedown?.(killerName);
      } else {
        this.bustedByPlayer = false;
        this.bustedReason = reason;
        // Count every defeat (street rival, officer, police, or hazard) against the 30/day server takedown limit
        this.callbacks.onPvpTakedown?.(reason || 'Sunline City');
      }
      this.lastPvpAttacker = null;
      this.callbacks.onRunEnded({
        cashEarned: Math.round(this.sessionCash),
        scoreEarned: Math.round(this.sessionScore),
        heistsDone: this.sessionHeists,
        maxWanted: this.sessionMaxWanted,
        durationSec: Math.max(1, Math.round(this.timeSec - this.sessionStartSec)),
        vehicle: this.currentVehicle?.type ?? this.preferredVehicle,
        controlUsed: this.lastActiveControl,
      });
      this.pushHud();
    }
  }

  private pushHud() {
    const objPoint = this.carryingLoot
      ? DROPOFF_POINTS[this.activeDropoffIdx]
      : HEIST_POINTS[this.activeHeistIdx];
    const objDist = Math.round(Math.hypot(objPoint.x - this.playerX, objPoint.y - this.playerY) / 4);
    const nearby = !this.currentVehicle ? this.findNearestEnterableVehicle(92) : null;
    const speedPx = this.currentVehicle ? Math.hypot(this.currentVehicle.vx, this.currentVehicle.vy) : 0;
    const diag = this.input.getDiagnostics();

    this.callbacks.onHudUpdate({
      phase: this.phase,
      playerTag: this.getLocalPlayerTag(),
      gender: this.playerGender,
      cash: Math.round(this.cash),
      sessionCash: Math.round(this.sessionCash),
      score: Math.round(this.score),
      respect: Math.round(this.respect),
      health: Math.round(this.playerHealth),
      maxHealth: this.playerMaxHealth,
      armor: Math.round(this.playerArmor),
      nitro: Math.round(this.nitro),
      speedMph: Math.round(speedPx * 0.34),
      wanted: this.wanted,
      escapeTimer: Math.max(0, Math.round(this.escapeTimer)),
      inVehicle: Boolean(this.currentVehicle),
      vehicleName: this.currentVehicle ? VEHICLE_SPECS[this.currentVehicle.type].name : 'On Foot',
      vehicleId: this.currentVehicle?.type ?? this.preferredVehicle,
      vehicleHealth: this.currentVehicle ? Math.round(this.currentVehicle.health) : 0,
      vehicleMaxHealth: this.currentVehicle ? this.currentVehicle.maxHealth : 100,
      canEnterVehicle: Boolean(nearby),
      nearbyVehicleName: nearby ? VEHICLE_SPECS[nearby.type].name : '',
      carryingLoot: this.carryingLoot,
      lootValue: this.lootValue,
      objectiveLabel: this.carryingLoot ? `Drop: ${objPoint.name}` : `Heist: ${objPoint.name}`,
      objectiveDistance: objDist,
      districtName: getDistrictName(this.playerX, this.playerY),
      heistsCompleted: this.heistsCompleted,
      onlineCount: this.remotePlayers.size + 1,
      botCount: this.bots.filter((b) => b.respawnTimer <= 0).length,
      wsConnected: this.wsConnected,
      activeControl: this.lastActiveControl,
      gamepadConnected: diag.connected,
      gamepadName: diag.name,
      comboText: this.comboTimer > 0 ? this.comboText : '',
      alertText: this.alertTimer > 0 ? this.alertText : '',
      bustedReason: this.bustedReason,
      bustedByPlayer: this.bustedByPlayer,
      timeOfDay: this.timeOfDay,
      cameraMode: this.cameraMode,
      muted: this.audio.isMuted(),
      guardActive: this.isGuardActive(),
      guardRemainingSec: Math.max(0, Math.ceil((this.guardActiveUntilMs - Date.now()) / 1000)),
      guardCooldownSec: this.isGuardActive()
        ? 0
        : Math.max(0, Math.ceil((this.guardCooldownUntilMs - Date.now()) / 1000)),
      policeStop: (() => {
        const demanding = this.officers.find((o) => o.state === 'demanding' && !o.demandDismissed);
        if (!demanding || this.wanted <= 0 || this.currentVehicle) return null;
        const fineAmount = this.wanted * 150;
        const bailAmount = Math.min(Math.round(this.cash), this.wanted * 100);
        return {
          active: true,
          wanted: this.wanted,
          fineAmount,
          bailAmount,
          canAffordFine: this.cash >= fineAmount,
          hasLoot: this.carryingLoot,
        };
      })(),
      race: this.raceActive
        ? {
            active: true,
            trackName: RACE_TRACK_NAME,
            lap: this.raceLap,
            totalLaps: RACE_LAPS,
            checkpoint: this.raceCpIndex + 1,
            totalCheckpoints: RACE_CHECKPOINTS.length,
            elapsedSec: this.raceElapsedSec,
            maxSec: RACE_MAX_SEC,
            goldSec: RACE_GOLD_SEC,
            silverSec: RACE_SILVER_SEC,
            bestSec: this.raceBestSec,
            practiceOnly: this.racePracticeOnly,
            nextLabel: RACE_CHECKPOINTS[this.raceCpIndex]?.label ?? 'Finish',
          }
        : null,
      taskStats: {
        heists: this.heistsCompleted,
        driftPoints: Math.round(this.totalDriftPoints),
        escapes: this.escapesCompleted,
        takedowns: this.totalTakedowns,
        topSpeedMph: this.peakSpeedMph,
      },
    });
  }

  private isWorldPointVisible(x: number, y: number, margin = 0): boolean {
    const halfW = window.innerWidth / 2 + margin;
    const halfH = window.innerHeight / 2 + margin;
    const dx = x - this.camX;
    const dy = y - this.camY;
    if (Math.abs(this.camAngle) <= 0.0001) {
      return Math.abs(dx) <= halfW && Math.abs(dy) <= halfH;
    }
    const c = Math.cos(-this.camAngle);
    const s = Math.sin(-this.camAngle);
    const sx = dx * c - dy * s;
    const sy = dx * s + dy * c;
    return Math.abs(sx) <= halfW && Math.abs(sy) <= halfH;
  }

  private getVisibleRayDistance(ox: number, oy: number, angle: number): number {
    const halfW = window.innerWidth / 2;
    const halfH = window.innerHeight / 2;
    const dx = ox - this.camX;
    const dy = oy - this.camY;
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    let sx = dx;
    let sy = dy;
    let vx = ux;
    let vy = uy;
    if (Math.abs(this.camAngle) > 0.0001) {
      const c = Math.cos(-this.camAngle);
      const s = Math.sin(-this.camAngle);
      sx = dx * c - dy * s;
      sy = dx * s + dy * c;
      vx = ux * c - uy * s;
      vy = ux * s + uy * c;
    }
    if (Math.abs(sx) > halfW || Math.abs(sy) > halfH) return 0;
    const tx = vx > 1e-6 ? (halfW - sx) / vx : vx < -1e-6 ? (-halfW - sx) / vx : Infinity;
    const ty = vy > 1e-6 ? (halfH - sy) / vy : vy < -1e-6 ? (-halfH - sy) / vy : Infinity;
    return Math.max(0, Math.min(tx, ty));
  }

  private render() {
    const ctx = this.ctx;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pal = TIME_PALETTES[this.timeOfDay];

    ctx.fillStyle = pal.oceanDeep;
    ctx.fillRect(0, 0, w, h);

    const sx = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    const sy = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;

    ctx.save();
    ctx.translate(Math.round(w / 2 + sx), Math.round(h / 2 + sy));
    if (Math.abs(this.camAngle) > 0.0001) {
      ctx.rotate(-this.camAngle);
    }
    ctx.translate(-this.camX, -this.camY);

    // Base coastal ground
    ctx.fillStyle = pal.ground;
    ctx.fillRect(220, 0, WORLD_WIDTH - 220, WORLD_HEIGHT);

    // Sandy Beach strip
    ctx.fillStyle = pal.sand;
    ctx.fillRect(225, 0, 108, WORLD_HEIGHT);

    // Palm Park grass
    ctx.fillStyle = pal.park;
    ctx.fillRect(1084, 1344, 432, 392);
    // Stone walkways in park
    ctx.fillStyle = pal.sidewalk;
    ctx.fillRect(1285, 1344, 26, 392);
    ctx.fillRect(1084, 1545, 432, 24);

    // Animated Ocean Bay
    ctx.fillStyle = pal.ocean;
    ctx.fillRect(0, 0, 232, WORLD_HEIGHT);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 3;
    for (let y = 0; y < WORLD_HEIGHT; y += 64) {
      const waveOffset = Math.sin(this.timeSec * 1.4 + y * 0.04) * 14;
      ctx.beginPath();
      ctx.moveTo(205 + waveOffset * 0.4, y);
      ctx.quadraticCurveTo(222 + waveOffset, y + 18, 210 + waveOffset * 0.3, y + 36);
      ctx.stroke();
    }

    // Park pond
    const pond = WATER_ZONES[1];
    ctx.fillStyle = pal.ocean;
    ctx.beginPath();
    ctx.roundRect(pond.x, pond.y, pond.w, pond.h, 28);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Wooden Pier
    ctx.fillStyle = '#5D4430';
    ctx.fillRect(PIER_RECT.x, PIER_RECT.y, PIER_RECT.w, PIER_RECT.h);
    ctx.strokeStyle = '#3B2A1D';
    ctx.lineWidth = 2;
    for (let px = PIER_RECT.x; px < PIER_RECT.x + PIER_RECT.w; px += 16) {
      ctx.beginPath();
      ctx.moveTo(px, PIER_RECT.y);
      ctx.lineTo(px, PIER_RECT.y + PIER_RECT.h);
      ctx.stroke();
    }
    ctx.strokeStyle = '#9B7B5C';
    ctx.lineWidth = 6;
    ctx.strokeRect(PIER_RECT.x, PIER_RECT.y, PIER_RECT.w, PIER_RECT.h);

    // Sidewalks & Road Network
    ctx.fillStyle = pal.sidewalk;
    for (const ry of ROAD_Y) {
      ctx.fillRect(290, ry - ROAD_WIDTH / 2 - 14, WORLD_WIDTH - 340, ROAD_WIDTH + 28);
    }
    for (const rx of ROAD_X) {
      ctx.fillRect(rx - ROAD_WIDTH / 2 - 14, 120, ROAD_WIDTH + 28, WORLD_HEIGHT - 160);
    }

    // Asphalt roads
    ctx.fillStyle = pal.road;
    for (const ry of ROAD_Y) {
      ctx.fillRect(300, ry - ROAD_WIDTH / 2, WORLD_WIDTH - 360, ROAD_WIDTH);
    }
    for (const rx of ROAD_X) {
      ctx.fillRect(rx - ROAD_WIDTH / 2, 130, ROAD_WIDTH, WORLD_HEIGHT - 180);
    }

    // Dashed golden centerlines
    ctx.strokeStyle = 'rgba(229, 169, 59, 0.65)';
    ctx.lineWidth = 3;
    ctx.setLineDash([20, 22]);
    for (const ry of ROAD_Y) {
      ctx.beginPath();
      ctx.moveTo(310, ry);
      ctx.lineTo(WORLD_WIDTH - 80, ry);
      ctx.stroke();
    }
    for (const rx of ROAD_X) {
      ctx.beginPath();
      ctx.moveTo(rx, 140);
      ctx.lineTo(rx, WORLD_HEIGHT - 60);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Intersection zebra crosswalks
    ctx.fillStyle = 'rgba(241, 245, 249, 0.42)';
    for (const rx of ROAD_X) {
      for (const ry of ROAD_Y) {
        for (let s = -48; s <= 36; s += 16) {
          ctx.fillRect(rx + s, ry - ROAD_WIDTH / 2 - 2, 8, 18);
          ctx.fillRect(rx + s, ry + ROAD_WIDTH / 2 - 16, 8, 18);
        }
      }
    }

    // Toll gate asphalt hazard markings
    this.renderTollGateMarkings(ctx);

    // Tire skid marks
    ctx.strokeStyle = 'rgba(12, 14, 18, 0.55)';
    ctx.lineWidth = 4;
    for (const s of this.skids) {
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }

    // Sunline Grand Circuit Start/Finish Gate & Active Race Checkpoints
    {
      const racePulse = 0.5 + 0.5 * Math.sin(this.timeSec * 5.0);
      ctx.save();
      // Checkered Start/Finish line painted across road at RACE_START
      const sq = 10;
      const cols = 12;
      const rows = 2;
      const ox = RACE_START.x - (cols * sq) / 2;
      const oy = RACE_START.y - (rows * sq) / 2;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.92)';
          ctx.fillRect(ox + c * sq, oy + r * sq, sq, sq);
        }
      }
      if (!this.raceActive) {
        const ready = this.raceCooldownSec <= 0;
        ctx.strokeStyle = ready ? '#FACC15' : '#38BDF8';
        ctx.lineWidth = 2.6;
        ctx.globalAlpha = 0.45 + racePulse * 0.45;
        ctx.beginPath();
        ctx.arc(RACE_START.x, RACE_START.y, RACE_START.radius * 0.85, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.translate(RACE_START.x, RACE_START.y);
        if (Math.abs(this.camAngle) > 0.0001) ctx.rotate(this.camAngle);
        ctx.font = '700 10px Manrope, sans-serif';
        ctx.textAlign = 'center';
        const rLabel = ready
          ? 'RACE · 2 LAPS · UP TO $5,000'
          : `PRACTICE RACE (${Math.ceil(this.raceCooldownSec)}s)`;
        const rw = ctx.measureText(rLabel).width;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.fillRect(-rw / 2 - 6, -RACE_START.radius - 12, rw + 12, 16);
        ctx.fillStyle = ready ? '#FDE047' : '#7DD3FC';
        ctx.fillText(rLabel, 0, -RACE_START.radius - 1);
      } else {
        const cp = RACE_CHECKPOINTS[this.raceCpIndex];
        const nextCp = RACE_CHECKPOINTS[(this.raceCpIndex + 1) % RACE_CHECKPOINTS.length];
        if (nextCp && nextCp !== cp) {
          // Subtle preview ring for the turn after this checkpoint
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.arc(nextCp.x, nextCp.y, nextCp.radius * 0.65, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        if (cp) {
          // Active checkpoint beacon
          ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
          ctx.beginPath();
          ctx.arc(cp.x, cp.y, cp.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 4;
          ctx.globalAlpha = 0.65 + racePulse * 0.35;
          ctx.beginPath();
          ctx.arc(cp.x, cp.y, cp.radius - 6 + racePulse * 8, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.save();
          ctx.translate(cp.x, cp.y);
          if (Math.abs(this.camAngle) > 0.0001) ctx.rotate(this.camAngle);
          ctx.font = '800 11px Manrope, sans-serif';
          ctx.textAlign = 'center';
          const cpLabel =
            this.raceCpIndex === RACE_CHECKPOINTS.length - 1
              ? this.raceLap < RACE_LAPS
                ? `LAP ${this.raceLap + 1}`
                : 'FINISH'
              : `CP ${this.raceCpIndex + 1}`;
          const cw = ctx.measureText(cpLabel).width;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
          ctx.fillRect(-cw / 2 - 6, -cp.radius - 16, cw + 12, 16);
          ctx.fillStyle = '#FDE047';
          ctx.fillText(cpLabel, 0, -cp.radius - 4);
          ctx.restore();

          // Directional chevron orbiting around player pointing straight to next checkpoint
          const ang = Math.atan2(cp.y - this.playerY, cp.x - this.playerX);
          const ax = this.playerX + Math.cos(ang) * 58;
          const ay = this.playerY + Math.sin(ang) * 58;
          ctx.save();
          ctx.translate(ax, ay);
          ctx.rotate(ang);
          ctx.fillStyle = '#FACC15';
          ctx.strokeStyle = '#0B0F14';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(10, 0);
          ctx.lineTo(-6, -6);
          ctx.lineTo(-3, 0);
          ctx.lineTo(-6, 6);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();
    }

    // Hospital healing pads (real players only)
    const hospPulse = 0.5 + 0.5 * Math.sin(this.timeSec * 3.8);
    for (const h of HOSPITALS) {
      const isTreating = this.hospitalActiveId === h.id;
      const isPaused = isTreating && this.hospitalCombatPause > 0;
      const ringColor = isTreating
        ? isPaused
          ? '#F59E0B'
          : this.hospitalMode === 'fast'
            ? '#34D399'
            : '#38BDF8'
        : '#EF4444';
      ctx.save();
      // Base pad fill
      ctx.fillStyle = isTreating ? 'rgba(16, 185, 129, 0.14)' : 'rgba(255, 255, 255, 0.12)';
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
      ctx.fill();
      // Outer border ring
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = isTreating ? 3.5 : 2.2;
      ctx.globalAlpha = isTreating ? 0.9 : 0.45 + hospPulse * 0.35;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
      ctx.stroke();
      // Progress arc while healing
      if (isTreating && this.hospitalProgress > 0) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(
          h.x,
          h.y,
          h.radius - 4,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * this.hospitalProgress
        );
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // Medical emblem circle + red cross in center
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.beginPath();
      ctx.arc(h.x, h.y, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(h.x - 10, h.y - 3.5, 20, 7);
      ctx.fillRect(h.x - 3.5, h.y - 10, 7, 20);
      // Upright label
      ctx.translate(h.x, h.y);
      if (Math.abs(this.camAngle) > 0.0001) ctx.rotate(this.camAngle);
      ctx.font = '700 10px Manrope, sans-serif';
      ctx.textAlign = 'center';
      const label = isTreating
        ? isPaused
          ? 'CARE PAUSED'
          : this.hospitalMode === 'fast'
            ? `FAST CARE ${Math.round(this.hospitalProgress * 100)}%`
            : `BASIC CARE ${Math.round(this.hospitalProgress * 100)}%`
        : 'HOSPITAL · $250 FAST';
      const lw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
      ctx.fillRect(-lw / 2 - 5, -h.radius - 18, lw + 10, 15);
      ctx.fillStyle = isTreating ? ringColor : '#FCA5A5';
      ctx.fillText(label, 0, -h.radius - 7);
      ctx.restore();
    }

    // Active Objective Beacon (Heist pickup or Safe Dropoff)
    const obj = this.carryingLoot
      ? DROPOFF_POINTS[this.activeDropoffIdx]
      : HEIST_POINTS[this.activeHeistIdx];
    const pulse = 0.5 + 0.5 * Math.sin(this.timeSec * 5.2);
    const beaconColor = this.carryingLoot ? '#10B981' : '#E5A93B';
    ctx.save();
    ctx.strokeStyle = beaconColor;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.55 + pulse * 0.4;
    ctx.beginPath();
    ctx.arc(obj.x, obj.y, 38 + pulse * 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = beaconColor;
    ctx.beginPath();
    ctx.arc(obj.x, obj.y, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Icon diamond in center
    ctx.fillStyle = beaconColor;
    ctx.beginPath();
    ctx.moveTo(obj.x, obj.y - 12);
    ctx.lineTo(obj.x + 12, obj.y);
    ctx.lineTo(obj.x, obj.y + 12);
    ctx.lineTo(obj.x - 12, obj.y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Pedestrians (mixed male & female)
    for (const p of this.peds) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.arc(3, 4, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.rotate(p.angle);
      ctx.fillStyle = p.shirt;
      ctx.beginPath();
      if (p.gender === 'female') {
        ctx.ellipse(0, 0, 4.9, 7.2, 0, 0, Math.PI * 2);
      } else {
        ctx.ellipse(0, 0, 5.6, 8.6, 0, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.fillStyle = '#E5B994';
      ctx.beginPath();
      ctx.arc(1, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();
      if (p.gender === 'female') {
        ctx.fillStyle = '#271E1B';
        ctx.beginPath();
        ctx.arc(-0.2, 0, 3.8, Math.PI * 0.45, Math.PI * 1.55);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(-4.6, 0, 2.1, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#1E293B';
        ctx.beginPath();
        ctx.arc(0.1, 0, 3.6, Math.PI * 0.55, Math.PI * 1.45);
        ctx.fill();
      }
      ctx.restore();
    }

    // Remote Multiplayer Players (in cars or on foot) — unique Name + gender + guard shield + live health bar
    for (const rp of this.remotePlayers.values()) {
      const rpGender: PlayerGender = rp.gender === 'female' ? 'female' : 'male';
      const rpGenderMark = rpGender === 'female' ? '♀' : '♂';
      const rpGuardMark = rp.guardActive ? ' 🛡' : '';
      if (rp.guardActive) {
        const pulse = 0.5 + 0.5 * Math.sin(this.timeSec * 4.5);
        ctx.save();
        ctx.strokeStyle = `rgba(56, 189, 248, ${0.5 + pulse * 0.35})`;
        ctx.fillStyle = `rgba(56, 189, 248, ${0.07 + pulse * 0.05})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(rp.rx, rp.ry, rp.inVehicle ? 38 : 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      if (rp.inVehicle) {
        this.drawVehicle(ctx, rp.rx, rp.ry, rp.ra, rp.vehicleType, rp.paint, false, rp.isBoosting, 0, pal.lightsOn, false);
      } else {
        this.drawOnFootPlayer(ctx, rp.rx, rp.ry, rp.ra, rpGender === 'female' ? '#F472B6' : '#38BDF8', rp.ra, rpGender);
      }
      const remoteBase = rp.identityLocked
        ? `${rp.name} ${rpGenderMark}`
        : `${rp.playerNumber ? `${rp.name} #${rp.playerNumber}` : rp.name} ${rpGenderMark}`;
      const remoteLabel = `${remoteBase}${rpGuardMark}`;
      this.drawPlayerTagAndHealth(
        ctx,
        rp.rx,
        rp.ry,
        rp.isFounder ? `★ ${remoteLabel}` : remoteLabel,
        rp.health,
        PLAYER_MAX_HEALTH,
        { isFounder: Boolean(rp.isFounder), isSelf: false }
      );
    }

    // AI Street Rival characters (clean nameplates, no [BOT] clutter)
    for (const bot of this.bots) {
      if (bot.respawnTimer > 0) continue;

      if (bot.isHealingAtHospital) {
        const healPulse = 0.5 + 0.5 * Math.sin(this.timeSec * 6);
        ctx.save();
        ctx.strokeStyle = `rgba(52, 211, 153, ${0.5 + healPulse * 0.45})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(bot.x, bot.y, 19 + healPulse * 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (bot.hostile) {
        const ringPulse = 0.5 + 0.5 * Math.sin(this.timeSec * 8);
        ctx.save();
        ctx.strokeStyle = `rgba(239, 68, 68, ${0.45 + ringPulse * 0.45})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bot.x, bot.y, 19 + ringPulse * 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      this.drawOnFootPlayer(
        ctx,
        bot.x,
        bot.y,
        bot.angle,
        bot.hitFlash > 0 ? '#FFFFFF' : bot.shirt,
        bot.angle,
        bot.gender
      );

      if (bot.punchAnim > 0) {
        this.drawPunchArc(ctx, bot.x, bot.y, bot.punchAngle, bot.punchAnim / 0.22, '#F87171');
      }

      // Floating nameplate + HP bar (kept upright regardless of camera rotation)
      ctx.save();
      ctx.translate(bot.x, bot.y);
      if (Math.abs(this.camAngle) > 0.0001) ctx.rotate(this.camAngle);
      ctx.font = '700 10px Manrope, sans-serif';
      const label = bot.name;
      const tw = ctx.measureText(label).width;
      const tagX = -tw / 2 - 5;
      const tagY = -38;
      ctx.fillStyle = bot.hostile ? 'rgba(69, 10, 10, 0.92)' : 'rgba(15, 23, 42, 0.82)';
      ctx.fillRect(tagX, tagY, tw + 10, 15);
      ctx.strokeStyle = bot.hostile ? 'rgba(239, 68, 68, 0.9)' : 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(tagX, tagY, tw + 10, 15);
      ctx.fillStyle = bot.hostile ? '#FCA5A5' : '#E2E8F0';
      ctx.textAlign = 'center';
      ctx.fillText(label, 0, -27);

      // Compact HP bar always visible under bot nameplate
      {
        const bw = 34;
        const hpRatio = Math.max(0, Math.min(1, bot.health / bot.maxHealth));
        ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
        ctx.fillRect(-bw / 2, -21, bw, 4);
        ctx.fillStyle = bot.isHealingAtHospital
          ? '#34D399'
          : hpRatio > 0.6
          ? '#34D399'
          : hpRatio > 0.3
          ? '#F59E0B'
          : '#EF4444';
        ctx.fillRect(-bw / 2, -21, bw * hpRatio, 4);
        if (bot.isHealingAtHospital) {
          ctx.fillStyle = '#34D399';
          ctx.font = '800 11px Manrope, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText('+', bw / 2 + 3, -16);
        }
      }
      ctx.restore();
    }

    // On-Foot SCPD Officers (exit patrol cars when player gets out with wanted > 0)
    for (const o of this.officers) {
      if (o.state === 'demanding' || o.state === 'approaching') {
        const redOn = Math.sin(this.timeSec * 10) > 0;
        ctx.save();
        ctx.strokeStyle = redOn ? 'rgba(239, 68, 68, 0.72)' : 'rgba(59, 130, 246, 0.78)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(o.x, o.y, 20 + Math.sin(this.timeSec * 6) * 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      this.drawOnFootPlayer(
        ctx,
        o.x,
        o.y,
        o.angle,
        o.hitFlash > 0 ? '#FFFFFF' : '#1E3A8A',
        o.angle,
        o.gender
      );

      if (o.punchAnim > 0) {
        this.drawPunchArc(ctx, o.x, o.y, o.punchAngle, o.punchAnim / 0.22, '#60A5FA');
      }

      // Upright SCPD Officer badge label + HP bar
      ctx.save();
      ctx.translate(o.x, o.y);
      if (Math.abs(this.camAngle) > 0.0001) ctx.rotate(this.camAngle);
      ctx.font = '700 10px Manrope, sans-serif';
      const label = o.state === 'demanding' ? 'SCPD · STOP!' : 'SCPD Officer';
      const tw = ctx.measureText(label).width;
      const tagX = -tw / 2 - 5;
      const tagY = -38;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fillRect(tagX, tagY, tw + 10, 15);
      ctx.strokeStyle = Math.sin(this.timeSec * 10) > 0 ? '#EF4444' : '#3B82F6';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(tagX, tagY, tw + 10, 15);
      ctx.fillStyle = '#DBEAFE';
      ctx.textAlign = 'center';
      ctx.fillText(label, 0, -27);

      if (o.health < o.maxHealth) {
        const bw = 32;
        const hpRatio = Math.max(0, o.health / o.maxHealth);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
        ctx.fillRect(-bw / 2, -21, bw, 4);
        ctx.fillStyle = '#3B82F6';
        ctx.fillRect(-bw / 2, -21, bw * hpRatio, 4);
      }
      ctx.restore();
    }

    // All Vehicles
    for (const v of this.vehicles) {
      const isBoost = v === this.currentVehicle && this.playerIsBoosting;
      this.drawVehicle(
        ctx,
        v.x,
        v.y,
        v.angle,
        v.type,
        v.paint,
        v.isPolice,
        isBoost,
        v.sirenPhase,
        pal.lightsOn,
        v.hitFlash > 0
      );
    }

    // Local On-Foot Player
    if (!this.currentVehicle) {
      this.drawOnFootPlayer(
        ctx,
        this.playerX,
        this.playerY,
        this.playerAngle,
        this.playerGender === 'female' ? '#EC4899' : '#E85D2A',
        this.playerAimAngle,
        this.playerGender
      );
      if (this.playerPunchAnim > 0) {
        this.drawPunchArc(
          ctx,
          this.playerX,
          this.playerY,
          this.playerPunchAngle,
          this.playerPunchAnim / 0.22,
          '#FDE047'
        );
      }
    }

    // Local Guard Mode Shield Aura (blocks PvP both ways; bots still active)
    const localGuardOn = this.isGuardActive();
    if (localGuardOn && (this.phase === 'PLAYING' || this.phase === 'PAUSED')) {
      const pulse = 0.5 + 0.5 * Math.sin(this.timeSec * 4.5);
      ctx.save();
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.55 + pulse * 0.35})`;
      ctx.fillStyle = `rgba(56, 189, 248, ${0.08 + pulse * 0.05})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(this.playerX, this.playerY, this.currentVehicle ? 39 : 23, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Local Player floating unique Name + gender + guard badge + live health bar (kept upright)
    if (this.phase === 'PLAYING' || this.phase === 'PAUSED') {
      const genderMark = this.playerGender === 'female' ? '♀' : '♂';
      const guardMark = localGuardOn ? ' 🛡' : '';
      const localLabel = `${this.getLocalPlayerTag()} ${genderMark}${guardMark}`;
      this.drawPlayerTagAndHealth(
        ctx,
        this.playerX,
        this.playerY,
        this.isFounder ? `★ ${localLabel}` : localLabel,
        this.playerHealth,
        this.playerMaxHealth,
        { isFounder: this.isFounder, isSelf: true }
      );
    }

    // Live Rotatable Aim Sightline (visible while aiming/shooting on foot or from vehicle)
    if (this.isAimingSightActive && this.phase === 'PLAYING') {
      const startDist = this.currentVehicle ? 30 : 18;
      const endDist = startDist + 115;
      const sx = this.playerX + Math.cos(this.playerAimAngle) * startDist;
      const sy = this.playerY + Math.sin(this.playerAimAngle) * startDist;
      const ex = this.playerX + Math.cos(this.playerAimAngle) * endDist;
      const ey = this.playerY + Math.sin(this.playerAimAngle) * endDist;
      ctx.save();
      ctx.setLineDash([7, 6]);
      ctx.strokeStyle = 'rgba(255, 138, 91, 0.78)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ex, ey, 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Bullets
    for (const b of this.bullets) {
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - b.vx * 0.025, b.y - b.vy * 0.025);
      ctx.stroke();
    }

    // Toll gate overhead canopies, side booths & animated barrier arms (above vehicles)
    this.renderTollGates(ctx);

    // Buildings (drawn above ground with crisp directional drop shadows & rooftop detail)
    for (const b of BUILDINGS) {
      // Cast sun shadow
      ctx.fillStyle = pal.shadow;
      ctx.fillRect(b.x + b.height * pal.sunDx * 0.55, b.y + b.height * pal.sunDy * 0.55, b.w, b.h);

      // Subtle side extrusion lip
      ctx.fillStyle = b.wallColor;
      ctx.fillRect(b.x, b.y + 6, b.w, b.h);

      // Main rooftop
      ctx.fillStyle = b.roofColor;
      ctx.fillRect(b.x, b.y, b.w, b.h);

      // Crisp parapet trim
      ctx.strokeStyle = b.trimColor;
      ctx.lineWidth = b.kind === 'tower' ? 4 : 2.5;
      ctx.strokeRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4);

      if (b.kind === 'tower') {
        // Rooftop glass deck / mechanical penthouses
        ctx.fillStyle = 'rgba(15, 23, 34, 0.35)';
        ctx.fillRect(b.x + 18, b.y + 18, b.w - 36, b.h - 36);
        if (b.w >= 160 && b.h >= 160) {
          ctx.strokeStyle = 'rgba(229, 169, 59, 0.38)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(b.x + b.w / 2, b.y + b.h / 2, 26, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (b.kind === 'container') {
        ctx.strokeStyle = 'rgba(0,0,0,0.22)';
        ctx.lineWidth = 2;
        for (let cx = b.x + 14; cx < b.x + b.w - 8; cx += 14) {
          ctx.beginPath();
          ctx.moveTo(cx, b.y + 4);
          ctx.lineTo(cx, b.y + b.h - 4);
          ctx.stroke();
        }
      }
    }

    // Swaying Palm & Park Trees
    for (const t of TREES) {
      const sway = Math.sin(this.timeSec * 1.6 + t.x * 0.03) * 2.5;
      ctx.fillStyle = pal.shadow;
      ctx.beginPath();
      ctx.arc(t.x + 9, t.y + 8, t.r * 0.85, 0, Math.PI * 2);
      ctx.fill();

      if (t.kind === 'palm') {
        ctx.save();
        ctx.translate(t.x + sway, t.y + sway * 0.4);
        ctx.fillStyle = '#3B6F46';
        for (let f = 0; f < 6; f++) {
          ctx.save();
          ctx.rotate((f * Math.PI) / 3 + 0.2);
          ctx.beginPath();
          ctx.ellipse(t.r * 0.55, 0, t.r * 0.65, t.r * 0.22, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = '#6A523B';
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = '#2F6642';
        ctx.beginPath();
        ctx.arc(t.x + sway * 0.3, t.y, t.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4B8A5B';
        ctx.beginPath();
        ctx.arc(t.x - 4 + sway * 0.3, t.y - 4, t.r * 0.62, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Particles & Floating Text Popups
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      if (p.kind === 'text' && p.text) {
        ctx.save();
        ctx.translate(p.x, p.y);
        if (Math.abs(this.camAngle) > 0.0001) ctx.rotate(this.camAngle);
        ctx.font = '700 15px Barlow Condensed, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#0B0F14';
        ctx.fillText(p.text, 1, 1);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, 0, 0);
        ctx.restore();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // Diegetic Objective Direction Arrow around Player
    if (this.phase === 'PLAYING') {
      const dx = obj.x - this.playerX;
      const dy = obj.y - this.playerY;
      const dist = Math.hypot(dx, dy);
      if (dist > 110) {
        const ang = Math.atan2(dy, dx);
        const ax = this.playerX + Math.cos(ang) * 58;
        const ay = this.playerY + Math.sin(ang) * 58;
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(ang);
        ctx.fillStyle = beaconColor;
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(-6, -6);
        ctx.lineTo(-3, 0);
        ctx.lineTo(-6, 6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.restore();

    // Atmospheric tint overlay
    ctx.fillStyle = pal.ambientOverlay;
    ctx.fillRect(0, 0, w, h);

    // Subtle damage vignette
    if (this.damageFlash > 0) {
      ctx.fillStyle = `rgba(220, 38, 38, ${this.damageFlash * 0.9})`;
      ctx.fillRect(0, 0, w, h);
    }

    // Render Radar Minimap
    this.renderMinimap();
  }

  private drawOnFootPlayer(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number,
    color: string,
    aimAngle: number,
    gender: PlayerGender = 'male'
  ) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,0.36)';
    ctx.beginPath();
    ctx.arc(3, 5, gender === 'female' ? 9.2 : 10.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(aimAngle);
    // Shoulders
    ctx.fillStyle = color;
    ctx.beginPath();
    if (gender === 'female') {
      ctx.ellipse(0, 0, 7.1, 10.2, 0, 0, Math.PI * 2);
    } else {
      ctx.ellipse(0, 0, 8.2, 12.2, 0, 0, Math.PI * 2);
    }
    ctx.fill();
    // Extended aim arm
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(4, gender === 'female' ? 2.5 : 3, 12, gender === 'female' ? 3 : 3.5);
    // Head
    ctx.fillStyle = '#F0C7A4';
    ctx.beginPath();
    ctx.arc(0, 0, gender === 'female' ? 5.9 : 6.2, 0, Math.PI * 2);
    ctx.fill();
    if (gender === 'female') {
      // Longer dark hair + swept ponytail with gold band
      ctx.fillStyle = '#271E1B';
      ctx.beginPath();
      ctx.arc(-0.8, 0, 5.7, Math.PI * 0.42, Math.PI * 1.58);
      ctx.fill();
      ctx.fillStyle = '#D4AF37';
      ctx.fillRect(-6.8, -1.6, 1.8, 3.2);
      ctx.fillStyle = '#271E1B';
      ctx.beginPath();
      ctx.ellipse(-9.2, 0, 3.4, 2.3, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Short trim hair
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(-1, 0, 5.4, Math.PI * 0.5, Math.PI * 1.5);
      ctx.fill();
    }
    ctx.restore();
    void angle;
  }

  private getLocalPlayerTag(): string {
    if (this.identityLocked) return this.playerName;
    return this.selfNumber !== null ? `${this.playerName} #${this.selfNumber}` : this.playerName;
  }

  private drawPlayerTagAndHealth(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    label: string,
    health: number,
    maxHealth: number,
    opts: { isFounder: boolean; isSelf: boolean }
  ) {
    const safeMax = Math.max(1, maxHealth);
    const clampedHp = Math.max(0, Math.min(safeMax, Math.round(health)));
    const hpRatio = clampedHp / safeMax;
    const hpColor = hpRatio > 0.6 ? '#34D399' : hpRatio > 0.3 ? '#F59E0B' : '#EF4444';

    ctx.save();
    ctx.translate(x, y);
    if (Math.abs(this.camAngle) > 0.0001) ctx.rotate(this.camAngle);

    ctx.font = '700 10.5px Manrope, sans-serif';
    const text = `${label}`;
    const tw = ctx.measureText(text).width;
    const barW = Math.max(46, tw + 10);
    const boxW = barW + 4;
    const boxX = -boxW / 2;
    const boxY = -49;

    ctx.fillStyle = opts.isFounder
      ? 'rgba(18, 16, 10, 0.9)'
      : opts.isSelf
      ? 'rgba(6, 44, 30, 0.88)'
      : 'rgba(11, 15, 20, 0.84)';
    ctx.fillRect(boxX, boxY, boxW, 25);
    ctx.strokeStyle = opts.isFounder
      ? 'rgba(212, 175, 55, 0.9)'
      : opts.isSelf
      ? 'rgba(52, 211, 153, 0.85)'
      : 'rgba(56, 189, 248, 0.6)';
    ctx.lineWidth = 1;
    ctx.strokeRect(boxX, boxY, boxW, 25);

    ctx.fillStyle = opts.isFounder ? '#F3DF9A' : opts.isSelf ? '#D1FAE5' : '#E0F2FE';
    ctx.textAlign = 'center';
    ctx.fillText(text, 0, boxY + 11.5);

    // Health bar track + fill + numeric value
    const trackX = -barW / 2;
    const trackY = boxY + 16;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.fillRect(trackX, trackY, barW, 5);
    ctx.fillStyle = hpColor;
    ctx.fillRect(trackX, trackY, barW * hpRatio, 5);

    ctx.restore();
  }

  private drawPunchArc(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number,
    progress: number,
    color: string
  ) {
    const t = Math.max(0, Math.min(1, progress));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.25 + t * 0.7;
    ctx.lineWidth = 4 + t * 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(4, 0, 26 + (1 - t) * 8, -0.78, 0.78);
    ctx.stroke();

    // Extended punch fist dot
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(24 + (1 - t) * 10, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawVehicle(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number,
    type: VehicleId,
    paint: string,
    isPolice: boolean,
    isBoosting: boolean,
    sirenPhase: number,
    lightsOn: boolean,
    hitFlash: boolean
  ) {
    const spec = VEHICLE_SPECS[type];
    const hw = spec.length / 2;
    const hh = spec.width / 2;
    const bodyFill = hitFlash ? '#FFFFFF' : paint;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    // Headlight cones
    if (lightsOn) {
      const coneLen = type === 'truck' ? 125 : type === 'supercar' ? 115 : 98;
      const grad = ctx.createLinearGradient(hw, 0, hw + coneLen, 0);
      grad.addColorStop(0, 'rgba(255, 240, 195, 0.36)');
      grad.addColorStop(1, 'rgba(255, 240, 195, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(hw - 2, -hh + 3);
      ctx.lineTo(hw + coneLen, -hh - 22);
      ctx.lineTo(hw + coneLen, hh + 22);
      ctx.lineTo(hw - 2, hh - 3);
      ctx.closePath();
      ctx.fill();

      // Jeep roof fog-light glow
      if (type === 'jeep') {
        const roofGrad = ctx.createLinearGradient(6, 0, hw + 78, 0);
        roofGrad.addColorStop(0, 'rgba(254, 240, 138, 0.22)');
        roofGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.fillStyle = roofGrad;
        ctx.beginPath();
        ctx.moveTo(6, -hh + 4);
        ctx.lineTo(hw + 78, -hh - 16);
        ctx.lineTo(hw + 78, hh + 16);
        ctx.lineTo(6, hh - 4);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Twin boost exhaust flames (behind rear bumper)
    if (isBoosting) {
      const flicker = 0.8 + Math.random() * 0.45;
      const flameLen = (type === 'supercar' ? 20 : 14) * flicker;
      const exhaustOffsets = type === 'truck' ? [-8, 8] : [-6, 6];
      for (const ey of exhaustOffsets) {
        const fg = ctx.createLinearGradient(-hw, ey, -hw - flameLen, ey);
        fg.addColorStop(0, type === 'supercar' ? '#38BDF8' : '#FEF08A');
        fg.addColorStop(0.5, '#F97316');
        fg.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(-hw + 1, ey - 3.2);
        ctx.lineTo(-hw - flameLen, ey);
        ctx.lineTo(-hw + 1, ey + 3.2);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Contact shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
    ctx.beginPath();
    ctx.roundRect(
      -hw + 3,
      -hh + 5,
      spec.length + (type === 'jeep' ? 2 : 0),
      spec.width,
      type === 'supercar' ? 10 : type === 'truck' ? 4 : 7
    );
    ctx.fill();

    // ---- Tires (per vehicle silhouette) ----
    ctx.fillStyle = '#0F1318';
    if (type === 'jeep') {
      // Chunky protruding off-road tires
      ctx.fillRect(hw - 16, -hh - 3.5, 12, 5.5);
      ctx.fillRect(hw - 16, hh - 2, 12, 5.5);
      ctx.fillRect(-hw + 5, -hh - 3.5, 12, 5.5);
      ctx.fillRect(-hw + 5, hh - 2, 12, 5.5);
    } else if (type === 'truck') {
      // Front steer wheels + dual heavy rear axles
      ctx.fillRect(hw - 17, -hh - 2.5, 12, 4.5);
      ctx.fillRect(hw - 17, hh - 2, 12, 4.5);
      ctx.fillRect(-hw + 22, -hh - 3, 11, 5);
      ctx.fillRect(-hw + 22, hh - 2, 11, 5);
      ctx.fillRect(-hw + 8, -hh - 3, 11, 5);
      ctx.fillRect(-hw + 8, hh - 2, 11, 5);
    } else if (type === 'pickup') {
      ctx.fillRect(hw - 17, -hh - 2.5, 11, 4.5);
      ctx.fillRect(hw - 17, hh - 2, 11, 4.5);
      ctx.fillRect(-hw + 8, -hh - 2.5, 12, 4.5);
      ctx.fillRect(-hw + 8, hh - 2, 12, 4.5);
    } else if (type === 'muscle') {
      // Slightly wider rear drag tires
      ctx.fillRect(hw - 15, -hh - 2, 10, 4);
      ctx.fillRect(hw - 15, hh - 2, 10, 4);
      ctx.fillRect(-hw + 6, -hh - 2.8, 12, 4.8);
      ctx.fillRect(-hw + 6, hh - 2, 12, 4.8);
    } else {
      ctx.fillRect(hw - 15, -hh - 2, 10, 4);
      ctx.fillRect(hw - 15, hh - 2, 10, 4);
      ctx.fillRect(-hw + 6, -hh - 2, 10, 4);
      ctx.fillRect(-hw + 6, hh - 2, 10, 4);
    }

    // ---- Bespoke Chassis & Surface Details ----
    if (type === 'truck') {
      // Dark steel chassis rails connecting cab & cargo box
      ctx.fillStyle = '#1E2530';
      ctx.fillRect(-hw + 6, -hh + 6, spec.length - 18, spec.width - 12);

      // Rear ribbed aluminum/white cargo box (huge recognizable silhouette)
      ctx.fillStyle = hitFlash ? '#FFFFFF' : '#E2E8F0';
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, spec.length * 0.72, spec.width, 3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-hw + 1, -hh + 1, spec.length * 0.72 - 2, spec.width - 2);
      // Roof panel ribs
      ctx.fillStyle = 'rgba(100, 116, 139, 0.22)';
      for (let rx = -hw + 8; rx < -hw + spec.length * 0.72 - 6; rx += 9) {
        ctx.fillRect(rx, -hh + 3, 2, spec.width - 6);
      }
      // Subtle side accent stripe in selected paint
      ctx.fillStyle = bodyFill;
      ctx.fillRect(-hw + 4, -hh + 1, spec.length * 0.64, 2.5);
      ctx.fillRect(-hw + 4, hh - 3.5, spec.length * 0.64, 2.5);

      // Front flat-nose painted cab
      const cabX = hw - 22;
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.roundRect(cabX, -hh + 2, 22, spec.width - 4, 4);
      ctx.fill();
      // Wide truck windshield
      ctx.fillStyle = '#13202E';
      ctx.beginPath();
      ctx.roundRect(cabX + 12, -hh + 5, 7, spec.width - 10, 2);
      ctx.fill();
      // Roof fairing highlight & amber clearance lights
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(cabX + 2, -hh + 6, 8, spec.width - 12);
      ctx.fillStyle = '#F59E0B';
      for (const cy of [-9, -3, 3, 9]) {
        ctx.fillRect(cabX + 11, cy - 1, 2, 2);
      }
      // Wide side mirrors
      ctx.fillStyle = '#1E2530';
      ctx.fillRect(cabX + 13, -hh - 2.5, 4, 4);
      ctx.fillRect(cabX + 13, hh - 1.5, 4, 4);
      // Chrome front grille
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(hw - 1.5, -hh + 7, 2, spec.width - 14);
      // Taillights
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-hw, -hh + 3, 2.5, 6);
      ctx.fillRect(-hw, hh - 9, 2.5, 6);
      // Headlights
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(hw - 2.5, -hh + 3.5, 2.5, 5.5);
      ctx.fillRect(hw - 2.5, hh - 9, 2.5, 5.5);
    } else if (type === 'pickup') {
      // Crew cab + recessed open cargo bed
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, spec.length, spec.width, 5);
      ctx.fill();

      // Open dark ribbed cargo bed at rear
      ctx.fillStyle = '#1C222B';
      ctx.beginPath();
      ctx.roundRect(-hw + 3, -hh + 4, spec.length * 0.44, spec.width - 8, 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      for (let by = -hh + 7; by <= hh - 8; by += 4.5) {
        ctx.fillRect(-hw + 5, by, spec.length * 0.44 - 4, 1.5);
      }
      // Chrome tailgate trim & bed side rails
      ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
      ctx.fillRect(-hw + 3, -hh + 2, spec.length * 0.43, 1.8);
      ctx.fillRect(-hw + 3, hh - 3.8, spec.length * 0.43, 1.8);

      // Front crew cabin & windshield
      ctx.fillStyle = '#15202C';
      ctx.beginPath();
      ctx.roundRect(-2, -hh + 3.5, 19, spec.width - 7, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(0, -hh + 5, 11, spec.width - 10);

      // Hood power dome crease
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(19, -hh + 6, spec.length * 0.16, 1.5);
      ctx.fillRect(19, hh - 7.5, spec.length * 0.16, 1.5);

      // Side mirrors
      ctx.fillStyle = '#11151B';
      ctx.fillRect(12, -hh - 2.5, 4, 3);
      ctx.fillRect(12, hh - 0.5, 4, 3);

      // Heavy front steel bull bar
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(hw - 1.5, -hh + 5, 3, spec.width - 10);
      ctx.fillStyle = '#475569';
      ctx.fillRect(hw + 0.5, -9, 2, 18);

      // Headlights & Taillights
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(hw - 3, -hh + 2.5, 3, 6);
      ctx.fillRect(hw - 3, hh - 8.5, 3, 6);
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-hw, -hh + 2.5, 2.8, 6.5);
      ctx.fillRect(-hw, hh - 9, 2.8, 6.5);
    } else if (type === 'jeep') {
      // Boxy armored 4x4 silhouette with flared fender arches
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, spec.length, spec.width, 3);
      ctx.fill();

      // Matte black fender flares around all 4 wheels
      ctx.fillStyle = '#1B2129';
      ctx.fillRect(hw - 17, -hh - 1.2, 14, 2.8);
      ctx.fillRect(hw - 17, hh - 1.6, 14, 2.8);
      ctx.fillRect(-hw + 4, -hh - 1.2, 14, 2.8);
      ctx.fillRect(-hw + 4, hh - 1.6, 14, 2.8);

      // Rugged black cabin hardtop + front windshield
      ctx.fillStyle = '#161C24';
      ctx.beginPath();
      ctx.roundRect(-hw + 4, -hh + 3, spec.length * 0.62, spec.width - 6, 3);
      ctx.fill();
      // Roof rack cage & twin crossbars
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-hw + 7, -hh + 5.5, spec.length * 0.44, spec.width - 11);
      ctx.beginPath();
      ctx.moveTo(-12, -hh + 5.5);
      ctx.lineTo(-12, hh - 5.5);
      ctx.moveTo(-2, -hh + 5.5);
      ctx.lineTo(-2, hh - 5.5);
      ctx.stroke();

      // Roof LED fog-light bar
      ctx.fillStyle = lightsOn ? '#FEF08A' : '#CBD5E1';
      ctx.fillRect(8, -hh + 6, 2.5, spec.width - 12);

      // Front hood vents & grille slats
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(14, -6, 6, 3);
      ctx.fillRect(14, 3, 6, 3);
      // Front winch bumper
      ctx.fillStyle = '#334155';
      ctx.fillRect(hw - 1, -hh + 4, 3, spec.width - 8);

      // Rear-mounted full-size spare tire
      ctx.fillStyle = '#11151B';
      ctx.beginPath();
      ctx.roundRect(-hw - 4.5, -7, 5, 14, 2);
      ctx.fill();
      ctx.fillStyle = '#64748B';
      ctx.fillRect(-hw - 3, -3.5, 2, 7);

      // Side mirrors
      ctx.fillStyle = '#11151B';
      ctx.fillRect(10, -hh - 2.5, 3.5, 2.8);
      ctx.fillRect(10, hh - 0.3, 3.5, 2.8);

      // Round off-road headlights & square taillights
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(hw - 2.5, -hh + 6, 2.8, 0, Math.PI * 2);
      ctx.arc(hw - 2.5, hh - 6, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-hw, -hh + 3, 2.5, 5);
      ctx.fillRect(-hw, hh - 8, 2.5, 5);
    } else if (type === 'supercar') {
      // Sculpted wedge hypercar body with wide rear haunches
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(hw, -hh * 0.42);
      ctx.quadraticCurveTo(hw + 2, 0, hw, hh * 0.42);
      ctx.lineTo(hw - 10, hh * 0.92);
      ctx.lineTo(2, hh * 0.88);
      ctx.lineTo(-8, hh);
      ctx.lineTo(-hw + 2, hh);
      ctx.lineTo(-hw, hh * 0.8);
      ctx.lineTo(-hw, -hh * 0.8);
      ctx.lineTo(-hw + 2, -hh);
      ctx.lineTo(-8, -hh);
      ctx.lineTo(2, -hh * 0.88);
      ctx.lineTo(hw - 10, -hh * 0.92);
      ctx.closePath();
      ctx.fill();

      // Side aero intakes
      ctx.fillStyle = 'rgba(10, 14, 20, 0.72)';
      ctx.beginPath();
      ctx.moveTo(4, -hh + 1.2);
      ctx.lineTo(-9, -hh + 1.2);
      ctx.lineTo(-7, -hh + 4.8);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(4, hh - 1.2);
      ctx.lineTo(-9, hh - 1.2);
      ctx.lineTo(-7, hh - 4.8);
      ctx.closePath();
      ctx.fill();

      // Teardrop glass canopy
      ctx.fillStyle = '#111A24';
      ctx.beginPath();
      ctx.ellipse(2, 0, 15, hh - 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      // Glass reflection highlight
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.beginPath();
      ctx.ellipse(5, -2.2, 8, 2.2, -0.1, 0, Math.PI * 2);
      ctx.fill();

      // Rear glass engine bay with V12 louvers
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.roundRect(-hw + 6, -6.5, 13, 13, 2);
      ctx.fill();
      ctx.fillStyle = '#E5A93B';
      ctx.fillRect(-hw + 9, -4.2, 7, 1.8);
      ctx.fillRect(-hw + 9, 2.4, 7, 1.8);

      // Sharp carbon rear GT wing
      ctx.fillStyle = '#0F141B';
      ctx.fillRect(-hw - 1, -hh - 1.2, 4.5, spec.width + 2.4);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(-hw - 0.5, -hh + 1, 1.4, spec.width - 2);

      // Sharp angled LED headlights & laser taillight bar
      ctx.fillStyle = '#E0F2FE';
      ctx.fillRect(hw - 6, -hh + 4, 5, 2.5);
      ctx.fillRect(hw - 6, hh - 6.5, 5, 2.5);
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-hw + 0.5, -hh + 3, 2, spec.width - 6);
    } else if (type === 'roadster') {
      // Sleek open-top convertible with curved fenders
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(hw, -hh * 0.55);
      ctx.quadraticCurveTo(hw + 1, 0, hw, hh * 0.55);
      ctx.lineTo(hw - 8, hh);
      ctx.lineTo(-hw + 6, hh);
      ctx.quadraticCurveTo(-hw, hh, -hw, hh * 0.5);
      ctx.lineTo(-hw, -hh * 0.5);
      ctx.quadraticCurveTo(-hw, -hh, -hw + 6, -hh);
      ctx.lineTo(hw - 8, -hh);
      ctx.closePath();
      ctx.fill();

      // Open dark cockpit interior
      ctx.fillStyle = '#18202A';
      ctx.beginPath();
      ctx.roundRect(-hw + 8, -hh + 4, 21, spec.width - 8, 4);
      ctx.fill();
      // Twin tan leather bucket seats
      ctx.fillStyle = '#A67247';
      ctx.beginPath();
      ctx.roundRect(-hw + 11, -hh + 5.5, 8.5, 6.8, 2);
      ctx.roundRect(-hw + 11, hh - 12.3, 8.5, 6.8, 2);
      ctx.fill();
      // Roll hoops behind headrests
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(-hw + 9.5, -5, 2.4, 0, Math.PI * 2);
      ctx.arc(-hw + 9.5, 5, 2.4, 0, Math.PI * 2);
      ctx.stroke();
      // Slim curved glass windshield
      ctx.fillStyle = '#38BDF8';
      ctx.globalAlpha = 0.55;
      ctx.fillRect(3, -hh + 4.5, 4, spec.width - 9);
      ctx.globalAlpha = 1;
      // Side mirrors
      ctx.fillStyle = bodyFill;
      ctx.fillRect(4, -hh - 2.2, 3.2, 2.5);
      ctx.fillRect(4, hh - 0.3, 3.2, 2.5);
      // Small lip spoiler
      ctx.fillStyle = 'rgba(15, 23, 42, 0.5)';
      ctx.fillRect(-hw + 1, -hh + 5, 2.5, spec.width - 10);
      // Lights
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(hw - 4, -hh + 3, 3.5, 4.5);
      ctx.fillRect(hw - 4, hh - 7.5, 3.5, 4.5);
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-hw, -hh + 3, 2.5, 5.5);
      ctx.fillRect(-hw, hh - 8.5, 2.5, 5.5);
    } else if (type === 'muscle') {
      // Wide-shouldered classic muscle body
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, spec.length, spec.width, 5);
      ctx.fill();
      // Twin bold racing stripes
      ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.fillRect(-hw + 2, -4.2, spec.length - 4, 2.8);
      ctx.fillRect(-hw + 2, 1.4, spec.length - 4, 2.8);
      // Raised chrome hood blower / scoop
      ctx.fillStyle = '#1E2530';
      ctx.fillRect(hw - 19, -4.5, 11, 9);
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(hw - 11, -3.6, 3.2, 7.2);
      // Cabin & angled fastback glass
      ctx.fillStyle = '#141D28';
      ctx.beginPath();
      ctx.roundRect(-hw * 0.62, -hh + 4, spec.length * 0.48, spec.width - 8, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(-hw * 0.36, -hh + 5.5, spec.length * 0.24, spec.width - 11);
      // Ducktail rear spoiler
      ctx.fillStyle = '#11151B';
      ctx.fillRect(-hw, -hh + 1.5, 3.2, spec.width - 3);
      // Quad round headlights & triple tail slats
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(hw - 3, -hh + 3, 3, 5.5);
      ctx.fillRect(hw - 3, hh - 8.5, 3, 5.5);
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-hw, -hh + 2.5, 2.6, 7);
      ctx.fillRect(-hw, hh - 9.5, 2.6, 7);
    } else {
      // Solstice GT (coupe) & Coastline Interceptor (pursuit sedan)
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      if (isPolice) {
        ctx.roundRect(-hw, -hh, spec.length, spec.width, 5);
      } else {
        // Tapered sports coupe silhouette
        ctx.moveTo(hw, -hh * 0.65);
        ctx.quadraticCurveTo(hw + 1.5, 0, hw, hh * 0.65);
        ctx.lineTo(hw - 9, hh);
        ctx.lineTo(-hw + 4, hh);
        ctx.quadraticCurveTo(-hw, hh, -hw, hh * 0.72);
        ctx.lineTo(-hw, -hh * 0.72);
        ctx.quadraticCurveTo(-hw, -hh, -hw + 4, -hh);
        ctx.lineTo(hw - 9, -hh);
        ctx.closePath();
      }
      ctx.fill();

      if (isPolice) {
        // Classic white doors/roof pursuit livery
        ctx.fillStyle = '#F1F5F9';
        ctx.fillRect(-10, -hh + 1, 20, spec.width - 2);
        // Heavy front pursuit push bumper
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(hw - 0.5, -hh + 4, 3.5, spec.width - 8);
        ctx.fillStyle = '#475569';
        ctx.fillRect(hw + 1.5, -7.5, 2, 15);
      } else {
        // Twin subtle hood aero vents
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(hw - 17, -hh + 6, 7, 2.5);
        ctx.fillRect(hw - 17, hh - 8.5, 7, 2.5);
      }

      // Cabin & windshield
      ctx.fillStyle = '#151F2B';
      ctx.beginPath();
      ctx.roundRect(-hw * 0.52, -hh + 4, spec.length * 0.48, spec.width - 8, 4);
      ctx.fill();
      ctx.fillStyle = isPolice ? '#F8FAFC' : 'rgba(255,255,255,0.18)';
      ctx.fillRect(-hw * 0.28, -hh + 5.5, spec.length * 0.24, spec.width - 11);

      // Side mirrors
      ctx.fillStyle = isPolice ? '#0F172A' : bodyFill;
      ctx.fillRect(5, -hh - 2.3, 3.5, 2.5);
      ctx.fillRect(5, hh - 0.2, 3.5, 2.5);

      // Sleek rear lip spoiler
      ctx.fillStyle = '#11151B';
      ctx.fillRect(-hw + 0.5, -hh + 3, 3, spec.width - 6);

      // Headlights & Taillights
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(hw - 3.5, -hh + 3, 3.2, 5.5);
      ctx.fillRect(hw - 3.5, hh - 8.5, 3.2, 5.5);
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-hw, -hh + 3, 2.8, 6);
      ctx.fillRect(-hw, hh - 9, 2.8, 6);
    }

    // Police flashing roof lightbar
    if (isPolice && (this.wanted > 0 || isBoosting)) {
      const redOn = Math.sin(sirenPhase) > 0;
      ctx.fillStyle = redOn ? '#EF4444' : '#3B82F6';
      ctx.fillRect(-2, -hh + 5, 5, 8);
      ctx.fillStyle = redOn ? '#3B82F6' : '#EF4444';
      ctx.fillRect(-2, hh - 13, 5, 8);

      ctx.fillStyle = redOn ? 'rgba(239,68,68,0.28)' : 'rgba(59,130,246,0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private renderTollGateMarkings(ctx: CanvasRenderingContext2D) {
    const span = ROAD_WIDTH + 6;
    for (const gate of TOLL_GATES) {
      ctx.save();
      ctx.translate(gate.x, gate.y);
      if (gate.axis === 'vertical') ctx.rotate(Math.PI / 2);

      // Amber stop bar stripes on asphalt
      ctx.fillStyle = 'rgba(229, 169, 59, 0.28)';
      ctx.fillRect(-26, -span / 2, 52, span);

      ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-26, -span / 2);
      ctx.lineTo(-26, span / 2);
      ctx.moveTo(26, -span / 2);
      ctx.lineTo(26, span / 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
      for (let y = -span / 2 + 6; y < span / 2 - 8; y += 18) {
        ctx.fillRect(-5, y, 10, 10);
      }

      ctx.restore();
    }
  }

  private renderTollGates(ctx: CanvasRenderingContext2D) {
    const span = ROAD_WIDTH + 22;
    const half = span / 2;
    for (const gate of TOLL_GATES) {
      const st = this.getTollState(gate.id);
      const isPaid = st.status === 'paid';
      const isAlert = st.status === 'alert';
      const accent = isAlert ? '#EF4444' : isPaid ? '#34D399' : '#E5A93B';
      const flashAlpha = isAlert ? 0.55 + 0.45 * Math.sin(this.timeSec * 18) : 1;

      ctx.save();
      ctx.translate(gate.x, gate.y);
      if (gate.axis === 'vertical') ctx.rotate(Math.PI / 2);

      // Barrier arms (swing out of lane when paid)
      const armOffset = isPaid ? 22 : 0;
      ctx.fillStyle = isAlert ? '#EF4444' : isPaid ? '#34D399' : '#F8FAFC';
      ctx.fillRect(-2, -half + 10, 4, (half - 14) - armOffset);
      ctx.fillRect(-2, 4 + armOffset, 4, (half - 14) - armOffset);
      if (!isPaid && !isAlert) {
        ctx.fillStyle = '#EF4444';
        for (let sy = -half + 14; sy < -8; sy += 16) ctx.fillRect(-2, sy, 4, 7);
        for (let sy = 8; sy < half - 14; sy += 16) ctx.fillRect(-2, sy, 4, 7);
      }

      // Canopy shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      ctx.fillRect(-10, -half - 10, 26, span + 20);

      // Side toll booths (on both road shoulders, clear of lane)
      for (const sideY of [-half - 10, half - 8]) {
        ctx.fillStyle = '#1E293B';
        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-18, sideY, 36, 18, 4);
        ctx.fill();
        ctx.stroke();

        // Status beacon light on booth
        ctx.fillStyle = accent;
        ctx.globalAlpha = flashAlpha;
        ctx.beginPath();
        ctx.arc(0, sideY + 9, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // Overhead gantry beam
      ctx.fillStyle = '#111827';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-11, -half - 2, 22, span + 4, 4);
      ctx.fill();
      ctx.stroke();

      // Subtle glowing center lane indicator strip
      ctx.fillStyle = accent;
      ctx.globalAlpha = isPaid ? 0.9 : 0.72 * flashAlpha;
      ctx.fillRect(-2.5, -half + 12, 5, span - 24);
      ctx.globalAlpha = 1;

      ctx.restore();

      // Readable un-rotated price / status label above gate
      ctx.save();
      const label = isAlert ? 'NO MONEY! POLICE' : isPaid ? 'PAID ✓' : `TOLL $${gate.fee}`;
      ctx.font = '700 11px Inter, system-ui, sans-serif';
      const tw = ctx.measureText(label).width;
      const ly = gate.axis === 'horizontal' ? gate.y - half - 22 : gate.y - 44;
      ctx.fillStyle = 'rgba(11, 15, 20, 0.88)';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(gate.x - tw / 2 - 7, ly - 9, tw + 14, 18, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isAlert ? '#FCA5A5' : isPaid ? '#6EE7B7' : '#F3DF9A';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, gate.x, ly);
      ctx.restore();
    }
  }

  private renderMinimap() {
    if (!this.minimapCanvas || !this.minimapCtx) return;
    const mctx = this.minimapCtx;
    const mw = this.minimapCanvas.width;
    const mh = this.minimapCanvas.height;
    const scaleX = mw / WORLD_WIDTH;
    const scaleY = mh / WORLD_HEIGHT;

    mctx.clearRect(0, 0, mw, mh);
    mctx.fillStyle = '#142B36';
    mctx.fillRect(0, 0, mw, mh);

    mctx.save();
    if (this.cameraMode === 'rotate' && Math.abs(this.camAngle) > 0.0001) {
      // Center on player, slightly zoomed, and rotate to match heading-up view
      const zoom = 1.65;
      mctx.translate(mw / 2, mh / 2);
      mctx.rotate(-this.camAngle);
      mctx.scale(zoom, zoom);
      mctx.translate(-this.playerX * scaleX, -this.playerY * scaleY);
    }

    mctx.fillStyle = '#142B36';
    mctx.fillRect(-mw, -mh, mw * 3, mh * 3);
    mctx.fillStyle = '#212A34';
    mctx.fillRect(225 * scaleX, 0, (WORLD_WIDTH - 225) * scaleX, mh);

    // Roads
    mctx.strokeStyle = '#3B4654';
    mctx.lineWidth = Math.max(2, ROAD_WIDTH * scaleX);
    for (const ry of ROAD_Y) {
      mctx.beginPath();
      mctx.moveTo(290 * scaleX, ry * scaleY);
      mctx.lineTo(mw, ry * scaleY);
      mctx.stroke();
    }
    for (const rx of ROAD_X) {
      mctx.beginPath();
      mctx.moveTo(rx * scaleX, 120 * scaleY);
      mctx.lineTo(rx * scaleX, mh);
      mctx.stroke();
    }

    // Buildings
    mctx.fillStyle = '#11161D';
    for (const b of BUILDINGS) {
      mctx.fillRect(b.x * scaleX, b.y * scaleY, b.w * scaleX, b.h * scaleY);
    }

    // Toll gate markers
    for (const gate of TOLL_GATES) {
      const st = this.getTollState(gate.id);
      mctx.fillStyle = st.status === 'alert' ? '#EF4444' : st.status === 'paid' ? '#34D399' : '#E5A93B';
      if (gate.axis === 'horizontal') {
        mctx.fillRect(gate.x * scaleX - 1.5, gate.y * scaleY - 5, 3, 10);
      } else {
        mctx.fillRect(gate.x * scaleX - 5, gate.y * scaleY - 1.5, 10, 3);
      }
    }

    // Hospital markers ('H' medical badge)
    for (const h of HOSPITALS) {
      const hx = h.x * scaleX;
      const hy = h.y * scaleY;
      mctx.fillStyle = '#FFFFFF';
      mctx.fillRect(hx - 4.5, hy - 4.5, 9, 9);
      mctx.strokeStyle = '#DC2626';
      mctx.lineWidth = 1;
      mctx.strokeRect(hx - 4.5, hy - 4.5, 9, 9);
      mctx.fillStyle = '#DC2626';
      mctx.font = '700 7px Manrope, sans-serif';
      mctx.textAlign = 'center';
      mctx.textBaseline = 'middle';
      mctx.fillText('H', hx, hy + 0.5);
    }

    // Race circuit route line & checkered 'R' start/checkpoint marker
    mctx.save();
    mctx.strokeStyle = this.raceActive ? 'rgba(250, 204, 21, 0.72)' : 'rgba(250, 204, 21, 0.3)';
    mctx.lineWidth = this.raceActive ? 1.8 : 1.2;
    mctx.setLineDash([3, 3]);
    mctx.beginPath();
    mctx.moveTo(RACE_START.x * scaleX, RACE_START.y * scaleY);
    for (const cp of RACE_CHECKPOINTS) {
      mctx.lineTo(cp.x * scaleX, cp.y * scaleY);
    }
    mctx.stroke();
    mctx.setLineDash([]);
    // Start/Finish 'R' badge
    const rx = RACE_START.x * scaleX;
    const ry = RACE_START.y * scaleY;
    mctx.fillStyle = '#0B0F14';
    mctx.fillRect(rx - 4.5, ry - 4.5, 9, 9);
    mctx.strokeStyle = '#FACC15';
    mctx.lineWidth = 1;
    mctx.strokeRect(rx - 4.5, ry - 4.5, 9, 9);
    mctx.fillStyle = '#FACC15';
    mctx.font = '700 7px Manrope, sans-serif';
    mctx.textAlign = 'center';
    mctx.textBaseline = 'middle';
    mctx.fillText('R', rx, ry + 0.5);
    if (this.raceActive) {
      const activeCp = RACE_CHECKPOINTS[this.raceCpIndex];
      if (activeCp) {
        mctx.fillStyle = '#FACC15';
        mctx.beginPath();
        mctx.arc(activeCp.x * scaleX, activeCp.y * scaleY, 4.5, 0, Math.PI * 2);
        mctx.fill();
      }
    }
    mctx.restore();

    // Objective blip
    const obj = this.carryingLoot
      ? DROPOFF_POINTS[this.activeDropoffIdx]
      : HEIST_POINTS[this.activeHeistIdx];
    mctx.fillStyle = this.carryingLoot ? '#10B981' : '#E5A93B';
    mctx.beginPath();
    mctx.arc(obj.x * scaleX, obj.y * scaleY, 4.5, 0, Math.PI * 2);
    mctx.fill();

    // Police blips when wanted
    if (this.wanted > 0) {
      mctx.fillStyle = Math.sin(this.timeSec * 10) > 0 ? '#EF4444' : '#3B82F6';
      for (const v of this.vehicles) {
        if (v.isPolice && v !== this.currentVehicle) {
          mctx.beginPath();
          mctx.arc(v.x * scaleX, v.y * scaleY, 3, 0, Math.PI * 2);
          mctx.fill();
        }
      }
    }

    // On-foot SCPD officers on minimap
    for (const o of this.officers) {
      mctx.fillStyle = Math.sin(this.timeSec * 10) > 0 ? '#EF4444' : '#3B82F6';
      mctx.beginPath();
      mctx.arc(o.x * scaleX, o.y * scaleY, 3, 0, Math.PI * 2);
      mctx.fill();
    }

    // AI Bot rivals (purple calm, red when hostile)
    for (const bot of this.bots) {
      if (bot.respawnTimer > 0) continue;
      mctx.fillStyle = bot.hostile ? '#EF4444' : '#C084FC';
      mctx.beginPath();
      mctx.arc(bot.x * scaleX, bot.y * scaleY, 2.8, 0, Math.PI * 2);
      mctx.fill();
    }

    // Remote online players
    mctx.fillStyle = '#38BDF8';
    for (const rp of this.remotePlayers.values()) {
      mctx.beginPath();
      mctx.arc(rp.rx * scaleX, rp.ry * scaleY, 3.2, 0, Math.PI * 2);
      mctx.fill();
    }

    // Local player arrow
    mctx.save();
    mctx.translate(this.playerX * scaleX, this.playerY * scaleY);
    mctx.rotate(this.playerAngle);
    mctx.fillStyle = '#FFFFFF';
    mctx.beginPath();
    mctx.moveTo(5.5, 0);
    mctx.lineTo(-4, -3.8);
    mctx.lineTo(-4, 3.8);
    mctx.closePath();
    mctx.fill();
    mctx.restore();

    mctx.restore();

    // North indicator on rotating minimap
    if (this.cameraMode === 'rotate' && Math.abs(this.camAngle) > 0.0001) {
      const r = Math.min(mw, mh) / 2 - 12;
      const nx = mw / 2 + Math.sin(-this.camAngle) * r;
      const ny = mh / 2 - Math.cos(-this.camAngle) * r;
      mctx.fillStyle = '#EF4444';
      mctx.beginPath();
      mctx.arc(nx, ny, 7, 0, Math.PI * 2);
      mctx.fill();
      mctx.fillStyle = '#FFFFFF';
      mctx.font = '700 8px Manrope, sans-serif';
      mctx.textAlign = 'center';
      mctx.textBaseline = 'middle';
      mctx.fillText('N', nx, ny + 0.5);
    }
  }
}
