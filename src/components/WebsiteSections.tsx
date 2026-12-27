import { useEffect, useState, type ChangeEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Crown,
  Gamepad2,
  Globe,
  Keyboard,
  Lock,
  Mail,
  Map,
  Play,
  RefreshCw,
  Search,
  Smartphone,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type { OwnerRegisteredPlayer } from '../firebase';
import {
  DAILY_TAKEDOWN_LIMIT,
  formatFreePlayClock,
  formatPassRemaining,
  FREE_PLAY_DURATION_SEC,
  FULL_GAME_PERKS,
  GAME_PRICE_INR,
  GAME_TASKS,
  GAME_TRIAL_PRICE_INR,
  isSafeQrSrc,
  MAX_QR_DATA_URL_LEN,
  PAINT_SWATCHES,
  QR_DATA_URL_RE,
  SELLER_PAYOUT_EMAIL,
  TRIAL_PERKS,
  VEHICLE_ORDER,
  VEHICLE_SPECS,
  type GameLicense,
  type LicenseEdition,
  type PlayerGender,
  type PlayerProfile,
  type RecentApproval,
  type RunSessionRecord,
  type SaleOrder,
  type StoreUpiConfig,
  type TaskProgressStats,
  type VehicleId,
} from '../game/types';
import type { GamepadDiagnostics } from '../game/inputManager';
import type { LegalPageKey } from './LegalModal';
import { FounderCard } from './FounderCard';

const IMG_GARAGE = '/src/assets/images/sunline_card_garage_1797870178261.jpg';
const IMG_DISTRICTS = '/src/assets/images/sunline_card_districts_1797870178336.jpg';
const IMG_HEIST = '/src/assets/images/sunline_card_heist_1797870178406.jpg';

const ALLOWED_QR_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

async function compressQrImage(file: File): Promise<string> {
  if (!ALLOWED_QR_TYPES.has(file.type)) {
    throw new Error('Please upload a PNG, JPG, or WebP QR code image.');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image file.'));
      el.src = objectUrl;
    });

    const attempts: { maxSide: number; mime: string; quality: number }[] = [
      { maxSide: 420, mime: 'image/webp', quality: 0.88 },
      { maxSide: 420, mime: 'image/jpeg', quality: 0.86 },
      { maxSide: 340, mime: 'image/jpeg', quality: 0.78 },
      { maxSide: 280, mime: 'image/jpeg', quality: 0.72 },
    ];

    for (const attempt of attempts) {
      const scale = Math.min(1, attempt.maxSide / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Could not process the QR code image in this browser.');
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const dataUrl = canvas.toDataURL(attempt.mime, attempt.quality);
      if (dataUrl.length <= MAX_QR_DATA_URL_LEN && QR_DATA_URL_RE.test(dataUrl)) {
        return dataUrl;
      }
    }

    throw new Error('Image is still too large. Please crop closely around the QR code and try again.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

interface WebsiteSectionsProps {
  profile: PlayerProfile | null;
  isSignedIn: boolean;
  isStoreOwner: boolean;
  license: GameLicense | null;
  trialRemainingSec: number | null;
  freePlayRemainingSec: number;
  freePlayWindowOpen: boolean;
  freePlayOpensInText: string;
  freePlayNotice: string;
  resetInText: string;
  hasPaidPlayAccess: boolean;
  upiConfig: StoreUpiConfig | null;
  myOrders: SaleOrder[];
  ownerOrders: SaleOrder[];
  ownerPlayers: OwnerRegisteredPlayer[];
  ownerTotalPlayers: number;
  ownerPlayersLoading: boolean;
  recentApprovals: RecentApproval[];
  ownerOrdersLoading: boolean;
  ownerActionBusyId: string | null;
  upiSaveBusy: boolean;
  upiSaveMessage: string;
  upiSaveError: string;
  ownerEmailConfigured?: boolean | null;
  localCash: number;
  selectedVehicle: VehicleId;
  selectedPaint: string;
  playerGender: PlayerGender;
  activeDriverName: string;
  isIdentityLocked: boolean;
  unlockedVehicles: VehicleId[];
  leaderboard: PlayerProfile[];
  leaderboardLoading: boolean;
  sessions: RunSessionRecord[];
  onlineCount: number;
  botCount: number;
  onRefreshLeaderboard: () => void;
  onRefreshOrders: () => void;
  onRefreshMyStatus: () => void;
  onSaveUpiConfig: (input: {
    upiId: string;
    payeeName: string;
    note: string;
    qrImageDataUrl?: string;
  }) => void;
  onApproveOrder: (order: SaleOrder) => void;
  onRejectOrder: (order: SaleOrder) => void;
  onSelectOrBuyVehicle: (id: VehicleId) => void;
  onSelectPaint: (hex: string) => void;
  onSignIn: () => void;
  onOpenPurchase: (plan?: LicenseEdition) => void;
  onLaunchGame: (enableVirtualJoystick?: boolean) => void;
  onStartFreePlay: () => void;
  getDiagnostics: () => GamepadDiagnostics;
  onDeadzoneChange: (dz: number) => void;
  taskStats: TaskProgressStats;
  claimedTaskIds: string[];
  onClaimTask: (taskId: string) => void;
  onOpenLegal: (page: LegalPageKey) => void;
}

export function WebsiteSections({
  profile,
  isSignedIn,
  isStoreOwner,
  license,
  trialRemainingSec,
  freePlayRemainingSec,
  freePlayWindowOpen,
  freePlayOpensInText,
  freePlayNotice,
  resetInText,
  hasPaidPlayAccess,
  upiConfig,
  myOrders,
  ownerOrders,
  ownerPlayers,
  ownerTotalPlayers,
  ownerPlayersLoading,
  recentApprovals,
  ownerOrdersLoading,
  ownerActionBusyId,
  upiSaveBusy,
  upiSaveMessage,
  upiSaveError,
  ownerEmailConfigured,
  localCash,
  selectedVehicle,
  selectedPaint,
  playerGender,
  activeDriverName,
  isIdentityLocked,
  unlockedVehicles,
  leaderboard,
  leaderboardLoading,
  sessions,
  onlineCount,
  botCount,
  onRefreshLeaderboard,
  onRefreshOrders,
  onRefreshMyStatus,
  onSaveUpiConfig,
  onApproveOrder,
  onRejectOrder,
  onSelectOrBuyVehicle,
  onSelectPaint,
  onSignIn,
  onOpenPurchase,
  onLaunchGame,
  onStartFreePlay,
  getDiagnostics,
  onDeadzoneChange,
  taskStats,
  claimedTaskIds,
  onClaimTask,
  onOpenLegal,
}: WebsiteSectionsProps) {
  const [diag, setDiag] = useState<GamepadDiagnostics>({
    connected: false,
    name: '',
    axes: [0, 0, 0, 0],
    pressedButtons: [],
  });
  const [deadzone, setDeadzone] = useState(0.16);
  const [upiIdInput, setUpiIdInput] = useState(upiConfig?.upiId ?? '');
  const [payeeNameInput, setPayeeNameInput] = useState(upiConfig?.payeeName ?? 'Sunline City');
  const [upiNoteInput, setUpiNoteInput] = useState(upiConfig?.note ?? '');
  const [qrImageInput, setQrImageInput] = useState<string>(upiConfig?.qrImageDataUrl ?? '');
  const [qrLocalError, setQrLocalError] = useState('');
  const [utrSearch, setUtrSearch] = useState('');
  const [showAccountsList, setShowAccountsList] = useState(false);

  useEffect(() => {
    if (upiConfig) {
      setUpiIdInput(upiConfig.upiId);
      setPayeeNameInput(upiConfig.payeeName);
      setUpiNoteInput(upiConfig.note);
      setQrImageInput(upiConfig.qrImageDataUrl ?? '');
    }
  }, [upiConfig]);

  const handleQrFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setQrLocalError('');
    try {
      const dataUrl = await compressQrImage(file);
      setQrImageInput(dataUrl);
    } catch (err) {
      setQrLocalError(err instanceof Error ? err.message : 'Could not load QR image.');
    }
  };

  useEffect(() => {
    const timer = window.setInterval(() => {
      setDiag(getDiagnostics());
    }, 120);
    return () => window.clearInterval(timer);
  }, [getDiagnostics]);

  const activeCash = profile ? profile.cash : localCash;
  const activeSpec = VEHICLE_SPECS[selectedVehicle];

  const pendingOrdersCount = ownerOrders.filter((o) => o.settlementStatus === 'pending_verification').length;
  const approvedRevenueInr = ownerOrders
    .filter((o) => o.settlementStatus === 'approved')
    .reduce((sum, o) => sum + o.amountInr, 0);
  const normalizedUtrQuery = utrSearch.trim().toUpperCase();
  const filteredOwnerOrders = normalizedUtrQuery
    ? ownerOrders.filter(
        (o) =>
          (o.utr || '').toUpperCase().includes(normalizedUtrQuery) ||
          (o.orderCode || '').toUpperCase().includes(normalizedUtrQuery) ||
          (o.buyerName || '').toUpperCase().includes(normalizedUtrQuery) ||
          (o.buyerEmail || '').toUpperCase().includes(normalizedUtrQuery)
      )
    : ownerOrders;
  const myPendingOrder = myOrders.find((o) => o.settlementStatus === 'pending_verification') ?? null;
  const isTrialOwned = license?.edition === 'trial';
  const isTrialActive = isTrialOwned && trialRemainingSec !== null && trialRemainingSec > 0;
  const isFullOwned = license?.edition === 'full';
  const formatTrial = formatPassRemaining;
  const formatApprovalTime = (ms: number) => {
    if (!ms) return 'Verified';
    const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  };
  void freePlayWindowOpen;
  void freePlayOpensInText;

  return (
    <div className="bg-[#0B0F14] text-[#F1F5F9]">
      {/* Section 0: Monthly Subscription (Rs 7/mo) or Founders Edition (Rs 791) */}
      <section id="buy" className="max-w-6xl mx-auto px-6 py-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono-num uppercase tracking-wider text-[#D4AF37] mb-2">
              <Crown className="w-3.5 h-3.5" />
              Sunline City Membership
            </div>
            <h2 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-balance">
              Play the <span className="text-[#F3DF9A]">Multiplayer Open World Game</span>
            </h2>
            <p className="text-sm sm:text-base text-[#9AA7B8] mt-2 max-w-2xl">
              {isSignedIn ? (
                <>
                  Start with our <span className="text-[#F1F5F9] font-medium">Monthly Subscription</span> for ₹{GAME_TRIAL_PRICE_INR}/month (30 days, manual UPI renewal), or claim the <span className="text-[#F3DF9A] font-medium">Founders Edition</span> for ₹{GAME_PRICE_INR} one-time lifetime ownership. Confirmation within 3 minutes via UPI.
                </>
              ) : (
                <>Sign in with your Gmail account to view membership options and enter Sunline City online.</>
              )}
            </p>
          </div>
          {license && (
            <div className="text-right shrink-0">
              <div className="text-xs text-[#9AA7B8]">Membership Status</div>
              <div
                className={`text-sm font-semibold tabular-nums ${
                  isFullOwned ? 'text-[#F3DF9A]' : isTrialActive ? 'text-[#34D399]' : 'text-[#E85D2A]'
                }`}
              >
                {isFullOwned
                  ? `Founding Owner · ${license.orderCode}`
                  : isTrialActive
                  ? `Monthly · ${formatTrial(trialRemainingSec ?? 0)} left`
                  : 'Monthly Expired'}
              </div>
            </div>
          )}
        </div>

        {isFullOwned && license && (
          <div className="mb-8">
            <FounderCard
              ownerName={profile?.displayName || license.email.split('@')[0] || 'Founding Owner'}
              license={license}
            />
          </div>
        )}

        {/* Eye-catching Multiplayer Open World Game Showcase */}
        <div className="relative rounded-xl overflow-hidden mb-10 border border-[#D4AF37]/45 bg-gradient-to-br from-[#1C212C] via-[#141821] to-[#0E1218] shadow-[0_20px_50px_-20px_rgba(232,93,42,0.32)]">
          {/* Bold Top Accent Strip */}
          <div className="h-1.5 w-full bg-gradient-to-r from-[#E85D2A] via-[#F3DF9A] to-[#34D399]" />

          <div className="p-6 sm:p-8 space-y-6">
            <div className="max-w-3xl space-y-2">
              <div className="text-xs font-mono-num font-semibold uppercase tracking-[0.2em] text-[#E85D2A]">
                Quick Guide · Read in 5 Seconds
              </div>
              <h3 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.02]">
                What is <span className="text-[#F3DF9A]">Multiplayer Open World Game</span>?
              </h3>
              <p className="text-base sm:text-lg text-[#E2E8F0] leading-relaxed pt-1">
                Play live with <strong className="text-white">real people</strong> inside <strong className="text-[#F3DF9A]">one huge free-roam city</strong> — drive anywhere, pull off heists, and outrun police chases right in your browser.
              </p>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div className="rounded-lg bg-[#0B0F14]/80 border border-[#E85D2A]/40 p-5 space-y-3">
                <div className="w-11 h-11 rounded-lg bg-[#E85D2A]/20 border border-[#E85D2A]/50 flex items-center justify-center">
                  <Users className="w-5 h-5 text-[#FF8A5B]" />
                </div>
                <div>
                  <div className="font-display text-2xl font-extrabold uppercase tracking-wide text-white leading-none">
                    Real Players
                  </div>
                  <p className="text-sm text-[#CBD5E1] mt-2 leading-snug">
                    Share the city live with <strong className="text-white">other humans</strong> — not just computer bots.
                  </p>
                </div>
              </div>

              <div className="rounded-lg bg-[#0B0F14]/80 border border-[#D4AF37]/45 p-5 space-y-3">
                <div className="w-11 h-11 rounded-lg bg-[#D4AF37]/20 border border-[#D4AF37]/50 flex items-center justify-center">
                  <Map className="w-5 h-5 text-[#F6E2A2]" />
                </div>
                <div>
                  <div className="font-display text-2xl font-extrabold uppercase tracking-wide text-[#F6E2A2] leading-none">
                    Go Anywhere
                  </div>
                  <p className="text-sm text-[#CBD5E1] mt-2 leading-snug">
                    Roam <strong className="text-white">all 4 city districts</strong> freely or race the <strong className="text-white">2-lap Grand Circuit</strong>.
                  </p>
                </div>
              </div>

              <div className="rounded-lg bg-[#0B0F14]/80 border border-[#34D399]/40 p-5 space-y-3">
                <div className="w-11 h-11 rounded-lg bg-[#34D399]/20 border border-[#34D399]/50 flex items-center justify-center">
                  <Gamepad2 className="w-5 h-5 text-[#6EE7B7]" />
                </div>
                <div>
                  <div className="font-display text-2xl font-extrabold uppercase tracking-wide text-white leading-none">
                    Any Device
                  </div>
                  <p className="text-sm text-[#CBD5E1] mt-2 leading-snug">
                    No download needed — <strong className="text-white">keyboard, controller, or dual-stick touch</strong>.
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-lg bg-[#7F1D1D]/25 border border-[#EF4444]/35 px-4 py-3 text-xs sm:text-sm text-[#FECACA] leading-relaxed">
              <strong className="text-white uppercase tracking-wide text-xs font-extrabold mr-1.5">Combat Rule:</strong>
              When players fight or shoot each other, you get <strong className="text-white">{DAILY_TAKEDOWN_LIMIT} takedowns per day</strong>. Once all {DAILY_TAKEDOWN_LIMIT} are used today, you can play again the next day.
            </div>
          </div>
        </div>

        {/* Daily 30-Minute Free Play Section (Always Available 24/7) & Website Details */}
        <div
          id="free-play"
          className="relative rounded-xl overflow-hidden mb-10 border-2 border-[#34D399]/65 bg-gradient-to-br from-[#062C1E] via-[#0F1B1D] to-[#111520] shadow-[0_24px_56px_-18px_rgba(52,211,153,0.42)]"
        >
          <div className="h-2 w-full bg-gradient-to-r from-[#34D399] via-[#F3DF9A] to-[#E85D2A]" />
          <div className="p-6 sm:p-8 space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-num text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#052E16] bg-[#34D399] px-2.5 py-0.5 rounded">
                    ALWAYS AVAILABLE
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono-num font-bold uppercase tracking-[0.14em] text-[#F3DF9A]">
                    <Clock className="w-3.5 h-3.5" />
                    Resets Every Day · Open 24/7
                  </span>
                </div>
                <h3 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.02]">
                  Play <span className="text-[#6EE7B7]">30 Minutes FREE</span> Every Day!
                </h3>
                <p className="text-sm sm:text-base text-[#E2E8F0] leading-relaxed">
                  Sign in with Gmail and jump into the live city with <strong className="text-[#6EE7B7]">{Math.floor(FREE_PLAY_DURATION_SEC / 60)} FREE minutes every single day</strong>. No offer hours or waiting window — <strong className="text-white">available 24/7 anytime</strong>, and resets automatically tomorrow.
                </p>
              </div>
              <div className="shrink-0 text-left md:text-right bg-[#0B0F14]/75 border border-white/12 rounded-lg px-4 py-3">
                <div className="text-[11px] uppercase tracking-wider text-[#9AA7B8]">Daily Free Offer</div>
                <div className="font-mono-num text-sm sm:text-base font-extrabold mt-0.5 text-[#34D399]">
                  ALWAYS OPEN · 24/7
                </div>
              </div>
            </div>

            {freePlayNotice && (
              <div className="rounded-lg bg-[#7F1D1D]/35 border border-[#EF4444]/45 px-4 py-2.5 text-xs sm:text-sm text-[#FECACA]">
                {freePlayNotice}
              </div>
            )}

            <div className="grid md:grid-cols-3 gap-4">
              {/* Rule 1: Daily 30 Min Limit */}
              <div className="rounded-lg bg-[#0B0F14]/82 border border-[#34D399]/45 p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-mono-num font-bold uppercase tracking-wider text-[#6EE7B7]">
                  <Clock className="w-4 h-4" />
                  30 Min Free Per Day
                </div>
                <div className="font-mono-num text-3xl font-extrabold text-white">
                  {isSignedIn && !hasPaidPlayAccess
                    ? freePlayRemainingSec > 0
                      ? `${formatFreePlayClock(freePlayRemainingSec)} left`
                      : `Resets in ${resetInText}`
                    : `${Math.floor(FREE_PLAY_DURATION_SEC / 60)}:00 / day`}
                </div>
                <p className="text-xs text-[#CBD5E1] leading-relaxed">
                  {isSignedIn && hasPaidPlayAccess
                    ? 'Your active membership already includes unlimited 24/7 play.'
                    : 'Every Gmail account receives 30 free minutes daily. Resets at 12:00 AM IST (server time).'}
                </p>
              </div>

              {/* Rule 2: Always Available */}
              <div className="rounded-lg bg-[#0B0F14]/82 border border-[#F3DF9A]/45 p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-mono-num font-bold uppercase tracking-wider text-[#F3DF9A]">
                  <Play className="w-4 h-4" />
                  Availability
                </div>
                <div className="font-display text-3xl font-extrabold text-white leading-tight">
                  24/7 Anytime
                </div>
                <p className="text-xs text-[#CBD5E1] leading-relaxed">
                  No fixed hours or offer schedule. Use your 30 daily free minutes whenever you want — morning, afternoon, or night.
                </p>
              </div>

              {/* Rule 3: Website Details */}
              <div className="rounded-lg bg-[#0B0F14]/82 border border-white/18 p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-mono-num font-bold uppercase tracking-wider text-[#CBD5E1]">
                  <Globe className="w-4 h-4 text-[#6EE7B7]" />
                  Website Details
                </div>
                <div className="space-y-1.5 text-xs text-[#CBD5E1]">
                  <div className="font-semibold text-white">Sunline City · Multiplayer Open World Game</div>
                  <div className="flex items-center gap-1.5 text-[#6EE7B7] font-mono-num break-all">
                    <Globe className="w-3.5 h-3.5 shrink-0" />
                    <span>{typeof window !== 'undefined' ? window.location.origin : 'Sunline City Web App'}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[#CBD5E1] break-all">
                    <Mail className="w-3.5 h-3.5 shrink-0 text-[#9AA7B8]" />
                    <a
                      href={`mailto:${SELLER_PAYOUT_EMAIL}`}
                      className="hover:text-white underline underline-offset-2"
                    >
                      {SELLER_PAYOUT_EMAIL}
                    </a>
                  </div>
                  <div className="text-[11px] text-[#9AA7B8] pt-1 border-t border-white/8">
                    No download · Browser game (Keyboard, USB Controller, Dual-Stick Touch) · {DAILY_TAKEDOWN_LIMIT} PvP takedowns/day ·{' '}
                    <button
                      type="button"
                      onClick={() => onOpenLegal('contact')}
                      className="text-[#E5A93B] hover:underline"
                    >
                      Support &amp; Policies
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-white/12">
              <div className="text-xs sm:text-sm text-[#CBD5E1]">
                {!isSignedIn
                  ? 'Sign in with Gmail to play 30 minutes FREE every single day — always available 24/7.'
                  : hasPaidPlayAccess
                  ? 'Paid membership active — play anytime with no time limit.'
                  : freePlayRemainingSec <= 0
                  ? `You have used today's 30 free minutes. Next refill in ${resetInText}, or unlock a plan below for unlimited play!`
                  : `Ready to drive — ${formatFreePlayClock(freePlayRemainingSec)} remaining in today's free play allowance.`}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {!isSignedIn ? (
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="px-6 py-3 bg-[#34D399] hover:bg-[#4ADE80] text-[#052E16] text-sm font-extrabold rounded-md transition-all shadow-[0_10px_28px_-8px_rgba(52,211,153,0.65)] hover:-translate-y-0.5 flex items-center gap-2 whitespace-nowrap"
                  >
                    <Lock className="w-4 h-4" />
                    Play 30 Min FREE Daily (Sign in)
                  </button>
                ) : hasPaidPlayAccess ? (
                  <button
                    type="button"
                    onClick={() => onLaunchGame()}
                    className="px-6 py-3 bg-[#34D399] hover:bg-[#4ADE80] text-[#052E16] text-sm font-extrabold rounded-md transition-colors flex items-center gap-2 whitespace-nowrap"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Full Access · Play Online
                  </button>
                ) : freePlayRemainingSec > 0 ? (
                  <button
                    type="button"
                    onClick={onStartFreePlay}
                    className="px-6 py-3 bg-[#34D399] hover:bg-[#4ADE80] text-[#052E16] text-sm font-extrabold rounded-md transition-all shadow-[0_10px_28px_-8px_rgba(52,211,153,0.65)] hover:-translate-y-0.5 flex items-center gap-2 whitespace-nowrap tabular-nums"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Play Free Now ({formatFreePlayClock(freePlayRemainingSec)} left)
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="px-5 py-3 bg-[#18212D] border border-white/15 text-[#9AA7B8] text-sm font-semibold rounded-md flex items-center gap-2 whitespace-nowrap cursor-not-allowed tabular-nums"
                  >
                    <Clock className="w-4 h-4" />
                    Daily Limit Reached · Resets in {resetInText}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {!isSignedIn ? (
          <div className="bg-[#121821] border border-white/12 rounded-lg p-8 sm:p-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="flex items-start gap-4 max-w-xl">
              <div className="w-12 h-12 rounded-lg bg-[#E5A93B]/15 border border-[#E5A93B]/40 flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5 text-[#E5A93B]" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-3xl font-bold text-[#F1F5F9] leading-tight">
                  Login Required
                </h3>
                <p className="text-sm text-[#9AA7B8] leading-relaxed">
                  Please sign in with your Gmail account to access membership plans, unlock the game, and save your progress across devices.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onSignIn}
              className="px-6 py-3 bg-[#E85D2A] hover:bg-[#F26E3C] text-white text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              Sign in with Gmail
            </button>
          </div>
        ) : (
        <div className="grid md:grid-cols-2 gap-6 items-stretch">
          {/* Monthly Subscription (Rs 7/mo) */}
          <div className="bg-[#121821] border border-white/10 rounded-lg p-6 sm:p-7 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-baseline justify-between gap-4">
                <div>
                  <div className="text-[11px] font-mono-num uppercase tracking-wider text-[#E5A93B]">
                    30-Day Subscription
                  </div>
                  <h3 className="font-display text-3xl font-bold text-[#F1F5F9]">Monthly Subscription</h3>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-mono-num text-3xl font-semibold text-[#F1F5F9]">
                    ₹{GAME_TRIAL_PRICE_INR}<span className="text-base font-normal text-[#9AA7B8]">/month</span>
                  </span>
                  <div className="text-[11px] text-[#9AA7B8]">30-day access · {DAILY_TAKEDOWN_LIMIT} takedowns/day</div>
                </div>
              </div>
              <ul className="space-y-2.5 text-sm text-[#CBD5E1]">
                {TRIAL_PERKS.map((perk) => (
                  <li key={perk} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#34D399] shrink-0 mt-0.5" />
                    <span>{perk}</span>
                  </li>
                ))}
              </ul>
            </div>

            {isFullOwned ? (
              <div className="w-full py-3 text-center text-xs font-medium text-[#9AA7B8] border border-white/8 rounded-md">
                Included in Founders Edition
              </div>
            ) : isTrialActive ? (
              <button
                type="button"
                onClick={() => onLaunchGame(false)}
                className="w-full py-3 bg-[#34D399]/15 border border-[#34D399]/40 text-[#34D399] text-sm font-semibold rounded-md transition-colors whitespace-nowrap tabular-nums"
              >
                Play Now ({formatTrial(trialRemainingSec ?? 0)} left)
              </button>
            ) : isTrialOwned ? (
              <button
                type="button"
                onClick={() => onOpenPurchase('trial')}
                className="w-full py-3 bg-[#F1F5F9] hover:bg-white text-[#0B0F14] text-sm font-semibold rounded-md transition-colors whitespace-nowrap"
              >
                Renew Monthly Subscription (₹{GAME_TRIAL_PRICE_INR}/month)
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenPurchase('trial')}
                className="w-full py-3 bg-[#F1F5F9] hover:bg-white text-[#0B0F14] text-sm font-semibold rounded-md transition-colors whitespace-nowrap"
              >
                Start Monthly Subscription (₹{GAME_TRIAL_PRICE_INR}/month)
              </button>
            )}
          </div>

          {/* Founders Edition Lifetime Ownership (Rs 791) */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#12161E] via-[#171A21] to-[#0D1016] border border-[#D4AF37]/60 rounded-lg p-6 sm:p-7 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-baseline justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-1 text-[11px] font-mono-num uppercase tracking-wider text-[#F3DF9A]">
                    <Crown className="w-3 h-3 text-[#D4AF37]" />
                    Signature Ownership
                  </div>
                  <h3 className="font-display text-3xl font-bold text-[#F8FAFC]">Founders Edition</h3>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-mono-num text-3xl font-semibold text-[#F3DF9A]">₹{GAME_PRICE_INR}</span>
                  <div className="text-[11px] text-[#D4AF37]">One-time · {DAILY_TAKEDOWN_LIMIT} takedowns/day</div>
                </div>
              </div>
              <ul className="space-y-2.5 text-sm text-[#E2E8F0]">
                {FULL_GAME_PERKS.map((perk) => (
                  <li key={perk} className="flex items-start gap-2.5">
                    <Crown className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
                    <span>{perk}</span>
                  </li>
                ))}
              </ul>
            </div>

            {isFullOwned ? (
              <button
                type="button"
                onClick={() => onLaunchGame(false)}
                className="group relative overflow-hidden w-full py-3.5 bg-gradient-to-b from-[#231E12] to-[#14110A] border border-[#D4AF37]/65 text-[#F6E2A2] text-sm font-bold tracking-wide rounded-md flex items-center justify-center gap-2 transition-all duration-300 hover:border-[#F6E2A2] shadow-[inset_0_1px_0_rgba(246,226,162,0.28),0_8px_24px_-8px_rgba(212,175,55,0.4)] whitespace-nowrap"
              >
                <Crown className="w-4 h-4 text-[#D4AF37]" />
                Founding Owner — Enter City
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenPurchase('full')}
                className="group relative overflow-hidden w-full py-3.5 px-5 bg-gradient-to-b from-[#F6E2A2] via-[#D9B146] to-[#A67C1E] text-[#120D02] border border-[#FCEEC1]/80 text-sm font-extrabold tracking-wide rounded-md flex items-center justify-center gap-2.5 transition-all duration-300 hover:brightness-110 hover:-translate-y-0.5 active:translate-y-0 shadow-[inset_0_1px_0_rgba(255,250,224,0.85),inset_0_-1px_0_rgba(102,68,8,0.45),0_12px_32px_-6px_rgba(212,175,55,0.58)] whitespace-nowrap"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/45 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-[320%]"
                />
                <Crown className="w-4 h-4 relative z-10 stroke-[2.2]" />
                <span className="relative z-10">Claim Founders Edition</span>
                <span className="relative z-10 font-mono-num font-bold pl-2.5 border-l border-[#120D02]/25">
                  ₹{GAME_PRICE_INR}
                </span>
              </button>
            )}
          </div>
        </div>
        )}

        {/* Public-Safe Last 5 Approved Player Unique Names List (Zero PII) */}
        <div className="mt-6 bg-[#121821] border border-[#34D399]/25 rounded-lg p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#34D399]" />
              <h3 className="font-display text-xl sm:text-2xl font-bold text-[#F1F5F9]">
                Last 5 Approved Players
              </h3>
            </div>
            <span className="text-xs text-[#9AA7B8]">
              Recently verified unique player IDs
            </span>
          </div>
          {recentApprovals.length === 0 ? (
            <p className="text-xs sm:text-sm text-[#9AA7B8]">
              Newly approved player unique names will appear here automatically right after verification.
            </p>
          ) : (
            <ul className="divide-y divide-white/8">
              {recentApprovals.slice(0, 5).map((item, idx) => (
                <li
                  key={item.id}
                  className="py-2.5 flex items-center justify-between gap-4 text-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono-num text-xs font-semibold text-[#64748B] w-5 shrink-0">
                      #{idx + 1}
                    </span>
                    <span className="font-mono-num font-semibold text-[#F1F5F9] truncate">
                      {item.buyerName}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`text-xs font-semibold ${
                        item.edition === 'full' ? 'text-[#F3DF9A]' : 'text-[#6EE7B7]'
                      }`}
                    >
                      {item.edition === 'full' ? 'Founders' : 'Monthly'}
                    </span>
                    <span className="text-xs text-[#9AA7B8] tabular-nums">
                      {formatApprovalTime(item.approvedAtMs)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Buyer Pending UPI Verification Banner */}
        {myPendingOrder && !isFullOwned && (
          <div className="mt-6 bg-[#121821] border border-[#E5A93B]/50 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-[#E5A93B]">
                UPI Payment Pending Owner Approval
              </div>
              <div className="text-sm font-medium text-[#F1F5F9] tabular-nums">
                {myPendingOrder.edition === 'trial' ? 'Monthly Subscription' : 'Founders Edition'} (₹{myPendingOrder.amountInr}) · Order {myPendingOrder.orderCode} · UTR {myPendingOrder.utr}
              </div>
              <p className="text-xs text-[#9AA7B8]">
                <span className="text-[#E5A93B] font-medium">Payment confirmation within 3 minutes:</span> Once the store owner verifies your UTR in their UPI app, your Gmail account unlocks immediately.
              </p>
            </div>
            <button
              type="button"
              onClick={onRefreshMyStatus}
              className="px-4 py-2 bg-[#18212D] hover:bg-[#233041] border border-white/15 rounded-md text-xs font-semibold text-[#F1F5F9] flex items-center gap-2 transition-colors whitespace-nowrap self-start sm:self-auto"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Check Approval
            </button>
          </div>
        )}

        {/* Owner-Only UPI Setup & Payment Approval Panel */}
        {isStoreOwner && (
          <div className="mt-10 bg-[#121821] border border-white/12 rounded-lg p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-2xl font-bold text-[#F1F5F9]">Owner UPI Setup &amp; Approvals</h3>
                <p className="text-xs text-[#9AA7B8] mt-0.5">
                  Visible only to {SELLER_PAYOUT_EMAIL} · Customers pay your UPI ID directly with zero gateway keys.
                </p>
              </div>
              <button
                type="button"
                onClick={onRefreshOrders}
                className="px-3.5 py-2 bg-[#18212D] hover:bg-[#233041] border border-white/12 rounded-md text-xs font-medium text-[#E2E8F0] flex items-center gap-2 transition-colors whitespace-nowrap self-start sm:self-auto"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh Data
              </button>
            </div>

            {/* UPI ID & Custom QR Code Configuration Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setQrLocalError('');
                onSaveUpiConfig({
                  upiId: upiIdInput,
                  payeeName: payeeNameInput,
                  note: upiNoteInput,
                  qrImageDataUrl: qrImageInput || undefined,
                });
              }}
              className="bg-[#0B0F14]/70 border border-white/10 rounded-md p-4 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[#F1F5F9]">Your Receiving QR Code &amp; UPI Details</div>
                <div className={`text-xs font-medium ${upiConfig ? 'text-[#34D399]' : 'text-[#E5A93B]'}`}>
                  {upiConfig?.qrImageDataUrl && upiConfig?.upiId
                    ? `Live: Custom QR + ${upiConfig.upiId}`
                    : upiConfig?.qrImageDataUrl
                    ? 'Live: Custom QR code active'
                    : upiConfig?.upiId
                    ? `Live on checkout: ${upiConfig.upiId}`
                    : 'Action needed: upload your QR or add UPI ID'}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-4 items-start">
                {/* Custom QR Preview / Upload */}
                <div className="flex items-center gap-3 shrink-0">
                  {isSafeQrSrc(qrImageInput) ? (
                    <div className="bg-white p-1 rounded-md w-24 h-24 flex items-center justify-center shrink-0 overflow-hidden">
                      <img
                        src={qrImageInput}
                        alt="Uploaded payment QR code preview"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : (
                    <div className="w-24 h-24 rounded-md border border-dashed border-white/20 bg-[#121821] flex items-center justify-center text-[10px] text-[#9AA7B8] text-center px-2 shrink-0">
                      No custom QR yet
                    </div>
                  )}
                  <div className="flex flex-col gap-2">
                    <label className="cursor-pointer px-3 py-2 bg-[#18212D] hover:bg-[#243245] border border-white/15 rounded-md text-xs font-semibold text-[#F1F5F9] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap">
                      <Upload className="w-3.5 h-3.5 text-[#E5A93B]" />
                      {qrImageInput ? 'Replace QR' : 'Upload QR Image'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => void handleQrFileChange(e)}
                        className="sr-only"
                      />
                    </label>
                    {qrImageInput && (
                      <button
                        type="button"
                        onClick={() => setQrImageInput('')}
                        className="text-left text-[11px] text-[#FCA5A5] hover:underline"
                      >
                        Remove QR image
                      </button>
                    )}
                    <span className="text-[11px] text-[#64748B]">PNG / JPG / WebP</span>
                  </div>
                </div>

                {/* Text Fields */}
                <div className="flex-1 w-full grid sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <input
                      type="text"
                      value={upiIdInput}
                      onChange={(e) => setUpiIdInput(e.target.value)}
                      placeholder="UPI ID (optional if QR uploaded, e.g. name@paytm)"
                      className="w-full px-3 py-2 bg-[#121821] border border-white/15 focus:border-[#E85D2A] focus:outline-none rounded-md font-mono-num text-xs text-[#F1F5F9] placeholder:text-[#64748B]"
                    />
                  </div>
                  <input
                    type="text"
                    value={payeeNameInput}
                    onChange={(e) => setPayeeNameInput(e.target.value)}
                    placeholder="Your Name / Studio"
                    maxLength={60}
                    required
                    className="px-3 py-2 bg-[#121821] border border-white/15 focus:border-[#E85D2A] focus:outline-none rounded-md text-xs text-[#F1F5F9] placeholder:text-[#64748B]"
                  />
                  <input
                    type="text"
                    value={upiNoteInput}
                    onChange={(e) => setUpiNoteInput(e.target.value)}
                    placeholder="Optional note (e.g. Verified in 5 mins)"
                    maxLength={120}
                    className="px-3 py-2 bg-[#121821] border border-white/15 focus:border-[#E85D2A] focus:outline-none rounded-md text-xs text-[#F1F5F9] placeholder:text-[#64748B]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs">
                  {(qrLocalError || upiSaveError) && (
                    <span className="text-[#FCA5A5]">{qrLocalError || upiSaveError}</span>
                  )}
                  {!qrLocalError && !upiSaveError && upiSaveMessage && (
                    <span className="text-[#34D399]">{upiSaveMessage}</span>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={upiSaveBusy}
                  className="px-4 py-2 bg-[#E85D2A] hover:bg-[#F26E3C] text-white text-xs font-semibold rounded-md transition-colors whitespace-nowrap disabled:opacity-60"
                >
                  {upiSaveBusy ? 'Saving...' : 'Save Payment QR & Details'}
                </button>
              </div>
            </form>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-y border-white/8 py-4 text-sm">
              <button
                type="button"
                onClick={() => setShowAccountsList((v) => !v)}
                className="text-left group rounded-md -m-1.5 p-1.5 hover:bg-white/5 transition-colors"
              >
                <div className="text-xs text-[#9AA7B8] flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#38BDF8]" />
                  Registered Accounts
                </div>
                <div className="font-mono-num text-xl font-semibold text-[#38BDF8] mt-0.5">
                  {ownerPlayersLoading ? '...' : ownerTotalPlayers.toLocaleString('en-IN')}
                </div>
                <div className="text-[11px] text-[#64748B] group-hover:text-[#9AA7B8] mt-0.5">
                  {showAccountsList ? 'Hide list' : 'View recent sign-ups'}
                </div>
              </button>
              <div>
                <div className="text-xs text-[#9AA7B8]">Pending Approvals</div>
                <div className={`font-mono-num text-xl font-semibold mt-0.5 ${pendingOrdersCount > 0 ? 'text-[#E5A93B]' : 'text-[#F1F5F9]'}`}>
                  {pendingOrdersCount}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#9AA7B8]">Approved UPI Total</div>
                <div className="font-mono-num text-xl font-semibold text-[#34D399] mt-0.5">
                  ₹{approvedRevenueInr.toLocaleString('en-IN')}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#9AA7B8]">Total Submissions</div>
                <div className="font-mono-num text-xl font-semibold text-[#F1F5F9] mt-0.5">
                  {ownerOrders.length}
                </div>
              </div>
            </div>

            {showAccountsList && (
              <div className="bg-[#0B0F14]/70 border border-white/10 rounded-md p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[#F1F5F9]">
                      Recent Customer Accounts ({ownerTotalPlayers} total)
                    </div>
                    <div className="text-[11px] text-[#9AA7B8]">
                      Showing latest {ownerPlayers.length} signed-up player profiles (newest first).
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAccountsList(false)}
                    className="text-xs text-[#9AA7B8] hover:text-white"
                  >
                    Close
                  </button>
                </div>

                {ownerPlayersLoading ? (
                  <p className="text-xs text-[#9AA7B8]">Loading registered accounts...</p>
                ) : ownerPlayers.length === 0 ? (
                  <p className="text-xs text-[#9AA7B8]">No registered player accounts found yet.</p>
                ) : (
                  <div className="overflow-x-auto max-h-72 overflow-y-auto border-t border-white/8">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-[#0B0F14] text-[#9AA7B8] border-b border-white/8">
                        <tr>
                          <th className="py-2 pr-3 font-medium">Player</th>
                          <th className="py-2 px-3 font-medium">Joined</th>
                          <th className="py-2 px-3 font-medium text-right">Wallet</th>
                          <th className="py-2 pl-3 font-medium text-right">Score</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/6">
                        {ownerPlayers.map((p) => {
                          const gMark = p.gender === 'female' ? ' ♀' : p.gender === 'male' ? ' ♂' : '';
                          const joined = p.createdAtMs
                            ? new Date(p.createdAtMs).toLocaleDateString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                              })
                            : '—';
                          return (
                            <tr key={p.uid} className="hover:bg-white/[0.03]">
                              <td className="py-2 pr-3 text-[#F1F5F9] whitespace-nowrap">
                                <span className="font-medium">{p.displayName}</span>
                                <span className="text-[#9AA7B8]">{gMark}</span>
                                {p.playerCode && !p.displayName.includes(p.playerCode) && (
                                  <span className="ml-1.5 font-mono-num text-[10px] text-[#64748B]">
                                    {p.playerCode}
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-3 text-[#9AA7B8] whitespace-nowrap">{joined}</td>
                              <td className="py-2 px-3 font-mono-num text-[#34D399] text-right whitespace-nowrap">
                                ${p.cash.toLocaleString('en-US')}
                              </td>
                              <td className="py-2 pl-3 font-mono-num text-[#CBD5E1] text-right whitespace-nowrap">
                                {p.score.toLocaleString('en-US')}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {ownerEmailConfigured === false && (
              <div className="rounded-md border border-[#E5A93B]/30 bg-[#E5A93B]/10 px-3.5 py-2.5 text-xs text-[#FDE68A]">
                In-app Welcome &amp; Purchase Verification letters are active. To also send real Gmail emails, set <span className="font-mono-num">SMTP_USER</span> and your 16-character Gmail App Password as <span className="font-mono-num">SMTP_PASS</span> in your host environment settings.
              </div>
            )}
            {ownerEmailConfigured === true && (
              <div className="text-xs text-[#34D399]">
                Real email delivery is active — Welcome &amp; Purchase Verification emails send automatically to customers.
              </div>
            )}

            {ownerOrdersLoading ? (
              <p className="text-sm text-[#9AA7B8]">Loading payment submissions...</p>
            ) : ownerOrders.length === 0 ? (
              <p className="text-sm text-[#9AA7B8]">
                No buyer payment proofs yet. When a customer pays ₹{GAME_TRIAL_PRICE_INR} or ₹{GAME_PRICE_INR} via UPI and submits their UTR, it will appear here for approval.
              </p>
            ) : (
              <div className="space-y-3">
                {/* UTR Ref Search Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={utrSearch}
                      onChange={(e) => setUtrSearch(e.target.value)}
                      placeholder="Search by UTR Ref, Order Code, Name, or Gmail..."
                      className="w-full pl-9 pr-8 py-2 bg-[#0B0F14] border border-white/15 focus:border-[#E85D2A] focus:outline-none rounded-md font-mono-num text-xs text-[#F1F5F9] placeholder:text-[#64748B]"
                    />
                    {utrSearch && (
                      <button
                        type="button"
                        onClick={() => setUtrSearch('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9AA7B8] hover:text-white"
                        aria-label="Clear search"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="text-xs text-[#9AA7B8] tabular-nums shrink-0">
                    Showing {filteredOwnerOrders.length} of {ownerOrders.length} orders
                  </div>
                </div>

                {filteredOwnerOrders.length === 0 ? (
                  <div className="py-6 text-center text-sm text-[#9AA7B8] border border-white/8 rounded-md bg-[#0B0F14]/40">
                    No submissions match <span className="font-mono-num text-[#F1F5F9]">{utrSearch.trim()}</span>.{' '}
                    <button
                      type="button"
                      onClick={() => setUtrSearch('')}
                      className="text-[#E5A93B] hover:underline ml-1"
                    >
                      Clear search
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="border-b border-white/10 text-xs text-[#9AA7B8]">
                        <tr>
                          <th className="py-2.5 pr-4 font-medium">Order / Plan</th>
                          <th className="py-2.5 pr-4 font-medium">Player / Buyer Gmail</th>
                          <th className="py-2.5 pr-4 font-medium">UTR Ref</th>
                          <th className="py-2.5 pr-4 font-medium text-right">Amount</th>
                          <th className="py-2.5 font-medium text-right">Action / Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/6">
                        {filteredOwnerOrders.map((o) => {
                          const busy = ownerActionBusyId === o.id;
                          return (
                            <tr key={o.id}>
                              <td className="py-3 pr-4">
                                <div className="font-mono-num text-xs text-[#F1F5F9]">{o.orderCode}</div>
                                <div className="text-[11px] text-[#9AA7B8]">
                                  {o.edition === 'trial' ? 'Monthly Plan' : 'Founders Edition'}
                                </div>
                              </td>
                              <td className="py-3 pr-4">
                                <div className="font-mono-num text-xs text-[#F1F5F9]">{o.buyerName}</div>
                                <div className="text-[11px] text-[#9AA7B8]">{o.buyerEmail}</div>
                              </td>
                              <td className="py-3 pr-4 font-mono-num text-xs text-[#E5A93B]">
                                {o.utr || '—'}
                              </td>
                              <td className="py-3 pr-4 text-right font-mono-num text-xs text-[#34D399]">
                                ₹{o.amountInr}
                              </td>
                              <td className="py-3 text-right">
                                {o.settlementStatus === 'pending_verification' ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => onApproveOrder(o)}
                                      className="px-2.5 py-1.5 bg-[#34D399] hover:bg-[#4ADE80] text-[#0B0F14] text-xs font-semibold rounded flex items-center gap-1 transition-colors disabled:opacity-50 whitespace-nowrap"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      {busy ? 'Saving...' : 'Approve'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => onRejectOrder(o)}
                                      className="px-2 py-1.5 bg-transparent hover:bg-[#7F1D1D]/40 border border-white/15 text-[#FCA5A5] text-xs font-medium rounded flex items-center gap-1 transition-colors disabled:opacity-50"
                                      title="Reject payment proof"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ) : o.settlementStatus === 'approved' ? (
                                  <span className="text-xs font-medium text-[#34D399]">Approved</span>
                                ) : o.settlementStatus === 'rejected' ? (
                                  <span className="text-xs font-medium text-[#FCA5A5]">Rejected</span>
                                ) : (
                                  <span className="text-xs text-[#9AA7B8]">Legacy demo</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Section 1: City Tasks & Rewards */}
      <section id="tasks" className="max-w-6xl mx-auto px-6 py-20 border-t border-white/8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div>
            <h2 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-balance">
              01. City Tasks
            </h2>
            <p className="text-sm sm:text-base text-[#9AA7B8] mt-2 max-w-xl">
              Complete open-world challenges while driving Sunline City to claim bonus cash, leaderboard score, and street respect.
            </p>
          </div>
          <div className="text-right shrink-0">
            <div className="text-xs text-[#9AA7B8]">Tasks Completed</div>
            <div className="font-mono-num text-2xl font-semibold text-[#E5A93B]">
              {claimedTaskIds.length}/{GAME_TASKS.length}
            </div>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
          {GAME_TASKS.map((task) => {
            const value = taskStats[task.metric];
            const clamped = Math.min(value, task.target);
            const pct = Math.max(0, Math.min(100, (clamped / task.target) * 100));
            const claimed = claimedTaskIds.includes(task.id);
            const ready = !claimed && value >= task.target;

            return (
              <div
                key={task.id}
                className={`bg-[#121821] border rounded-lg p-5 flex flex-col justify-between gap-4 ${
                  ready ? 'border-[#34D399]/60' : 'border-white/10'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="font-display text-2xl font-bold text-[#F1F5F9]">{task.title}</h3>
                    <span
                      className={`font-mono-num text-xs font-semibold shrink-0 ${
                        claimed ? 'text-[#34D399]' : ready ? 'text-[#E5A93B]' : 'text-[#9AA7B8]'
                      }`}
                    >
                      {claimed
                        ? 'Claimed'
                        : `${clamped.toLocaleString()}/${task.target.toLocaleString()}`}
                    </span>
                  </div>
                  <p className="text-sm text-[#9AA7B8] leading-relaxed">{task.description}</p>
                  <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-200 ${
                        claimed || ready ? 'bg-[#34D399]' : 'bg-[#E5A93B]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="text-xs font-mono-num text-[#CBD5E1] flex items-center gap-2">
                    <span className="text-[#34D399]">+${task.rewardCash.toLocaleString()}</span>
                    <span aria-hidden="true" className="text-[#64748B]">·</span>
                    <span>+{task.rewardScore} score</span>
                    <span aria-hidden="true" className="text-[#64748B]">·</span>
                    <span>+{task.rewardRespect} rep</span>
                  </div>
                </div>

                {claimed ? (
                  <div className="w-full py-2.5 text-center text-xs font-semibold text-[#34D399] border border-[#34D399]/35 rounded-md flex items-center justify-center gap-1.5">
                    <Check className="w-3.5 h-3.5" />
                    Reward Claimed
                  </div>
                ) : ready ? (
                  <button
                    type="button"
                    onClick={() => onClaimTask(task.id)}
                    className="w-full py-2.5 bg-[#34D399] hover:bg-[#4ADE80] text-[#0B0F14] text-xs font-semibold rounded-md transition-colors whitespace-nowrap"
                  >
                    Claim +${task.rewardCash.toLocaleString()}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onLaunchGame(false)}
                    className="w-full py-2.5 bg-[#18212D] hover:bg-[#233041] border border-white/10 text-[#E2E8F0] text-xs font-medium rounded-md transition-colors whitespace-nowrap"
                  >
                    Play to Progress
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 2: Garage & Vehicle Customizer */}
      <section id="garage" className="max-w-6xl mx-auto px-6 py-20 border-t border-white/8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div>
            <h2 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-balance">
              02. Coastal Garage
            </h2>
            <p className="text-sm sm:text-base text-[#9AA7B8] mt-2 max-w-xl">
              Unlock rides with banked heist cash and pick your custom coat. Signed-in Google profiles sync your garage across every session.
            </p>
          </div>
          <div className="text-right shrink-0">
            <div className="text-xs text-[#9AA7B8]">Available Cash</div>
            <div className="font-mono-num text-2xl font-semibold text-[#34D399]">
              ${activeCash.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="grid lg:grid-cols-12 gap-8 items-stretch">
          {/* Showcase visual */}
          <div className="lg:col-span-5 flex flex-col justify-between bg-[#121821] border border-white/10 rounded-lg overflow-hidden">
            <div className="relative aspect-[4/3] w-full bg-[#18212D] overflow-hidden">
              <img
                src={IMG_GARAGE}
                alt="Sunline City open-air coastal garage"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F14]/90 via-transparent to-transparent" />
              <div className="absolute bottom-4 left-4 right-4">
                <div className="text-xs text-[#E5A93B] font-medium">{activeSpec.classLabel}</div>
                <div className="font-display text-3xl font-bold text-white">{activeSpec.name}</div>
              </div>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-sm text-[#9AA7B8] leading-relaxed">{activeSpec.description}</p>

              {/* Spec bars */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="flex justify-between text-[#9AA7B8] mb-1">
                    <span>Top Speed</span>
                    <span className="font-mono-num text-[#F1F5F9]">{Math.round(activeSpec.maxSpeed * 0.34)} mph</span>
                  </div>
                  <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                    <div className="h-full bg-[#E85D2A]" style={{ width: `${(activeSpec.maxSpeed / 425) * 100}%` }} />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[#9AA7B8] mb-1">
                    <span>Armor</span>
                    <span className="font-mono-num text-[#F1F5F9]">{activeSpec.maxHealth}</span>
                  </div>
                  <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                    <div className="h-full bg-[#34D399]" style={{ width: `${(activeSpec.maxHealth / 165) * 100}%` }} />
                  </div>
                </div>
              </div>

              {/* Paint Swatches */}
              <div className="pt-2 border-t border-white/8">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span className="text-xs text-[#9AA7B8]">Paint Finish</span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#D4AF37]">
                    <Crown className="w-3 h-3" />
                    {isFullOwned ? 'Founder Finishes Unlocked' : 'Gold Finishes: Founders Only'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {PAINT_SWATCHES.map((sw) => {
                    const active = selectedPaint.toLowerCase() === sw.hex.toLowerCase();
                    const locked = Boolean(sw.founderOnly && !isFullOwned);
                    return (
                      <button
                        key={sw.hex}
                        type="button"
                        onClick={() => onSelectPaint(sw.hex)}
                        title={locked ? `${sw.name} — Unlock with Founders Edition` : sw.name}
                        className={`relative w-7 h-7 rounded-full border-2 transition-transform flex items-center justify-center ${
                          active
                            ? 'border-white scale-110'
                            : sw.founderOnly
                            ? 'border-[#D4AF37]/80 hover:scale-105'
                            : 'border-white/15 hover:scale-105'
                        }`}
                        style={{ backgroundColor: sw.hex }}
                        aria-label={`Select paint ${sw.name}`}
                      >
                        {locked && <Lock className="w-3 h-3 text-[#0B0F14] drop-shadow" />}
                        {sw.founderOnly && !locked && (
                          <Crown className="w-3 h-3 text-[#0B0F14]/80" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Locked Permanent Player ID (Read-Only) */}
              <div className="pt-3 border-t border-white/8">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-xs text-[#9AA7B8]">Permanent Player ID</span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#34D399]">
                    <Lock className="w-3 h-3" />
                    {isIdentityLocked ? 'Locked · Fixed' : 'Set on Sign-In'}
                  </span>
                </div>
                <div className="rounded-md bg-[#0B0F14] border border-white/10 px-3 py-2 flex items-center justify-between gap-2">
                  <span className="font-mono-num text-xs font-semibold text-[#F1F5F9] truncate">
                    {activeDriverName}
                  </span>
                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      playerGender === 'female' ? 'text-[#F472B6]' : 'text-[#38BDF8]'
                    }`}
                  >
                    {isIdentityLocked
                      ? playerGender === 'female'
                        ? 'Female ♀'
                        : 'Male ♂'
                      : 'Pending'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Vehicle selector list */}
          <div className="lg:col-span-7 flex flex-col divide-y divide-white/8 border-y border-white/8">
            {VEHICLE_ORDER.map((id) => {
              const spec = VEHICLE_SPECS[id];
              const unlocked = unlockedVehicles.includes(id);
              const isActive = selectedVehicle === id;
              const canAfford = activeCash >= spec.price;

              return (
                <div
                  key={id}
                  className={`py-4 px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                    isActive ? 'bg-[#121821]' : 'hover:bg-[#121821]/50'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#9AA7B8]">
                      <span>{spec.classLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{Math.round(spec.maxSpeed * 0.34)} mph</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{spec.maxHealth} HP</span>
                    </div>
                    <h3 className="font-display text-2xl font-bold text-[#F1F5F9] mt-0.5">{spec.name}</h3>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {!unlocked && (
                      <span className="font-mono-num text-sm text-[#E5A93B]">
                        ${spec.price.toLocaleString()}
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={!unlocked && !canAfford}
                      onClick={() => onSelectOrBuyVehicle(id)}
                      className={`px-4 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/40'
                          : unlocked
                          ? 'bg-[#18212D] hover:bg-[#233041] text-[#F1F5F9]'
                          : canAfford
                          ? 'bg-[#E85D2A] hover:bg-[#F26E3C] text-white'
                          : 'bg-white/5 text-[#64748B] cursor-not-allowed'
                      }`}
                    >
                      {isActive ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Equipped
                        </>
                      ) : unlocked ? (
                        'Equip Ride'
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          Buy Vehicle
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}

            <div className="pt-5 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[#9AA7B8]">
                {isSignedIn
                  ? 'Garage unlocks save automatically to your Google account.'
                  : 'Playing as guest. Sign in with Google to keep unlocks across devices.'}
              </span>
              <button
                type="button"
                onClick={() => onLaunchGame(false)}
                className="px-4 py-2 bg-[#E85D2A] hover:bg-[#F26E3C] text-white text-xs font-semibold rounded-md transition-colors whitespace-nowrap"
              >
                Drive Equipped Ride
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Controls & Joystick Support Lab */}
      <section id="controls" className="max-w-6xl mx-auto px-6 py-20 border-t border-white/8">
        <div className="mb-10">
          <h2 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-balance">
            03. Keyboard &amp; Joystick Controls
          </h2>
          <p className="text-sm sm:text-base text-[#9AA7B8] mt-2 max-w-2xl">
            Switch effortlessly mid-chase between keyboard, any USB or Bluetooth game controller (Xbox, PlayStation, generic HID), or the built-in on-screen analog thumbstick.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {/* Keyboard */}
          <div className="bg-[#121821] border border-white/10 rounded-lg p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-[#F1F5F9]">
              <Keyboard className="w-5 h-5 text-[#E85D2A]" />
              <h3 className="font-display text-2xl font-bold">Keyboard</h3>
            </div>
            <dl className="space-y-2.5 text-sm">
              <div className="flex justify-between border-b border-white/6 pb-2">
                <dt className="text-[#9AA7B8]">Drive / Walk</dt>
                <dd className="font-mono-num text-[#F1F5F9]">W A S D / Arrows</dd>
              </div>
              <div className="flex justify-between border-b border-white/6 pb-2">
                <dt className="text-[#9AA7B8]">Drift / Handbrake</dt>
                <dd className="font-mono-num text-[#F1F5F9]">Space</dd>
              </div>
              <div className="flex justify-between border-b border-white/6 pb-2">
                <dt className="text-[#9AA7B8]">Nitro Boost</dt>
                <dd className="font-mono-num text-[#F1F5F9]">Shift</dd>
              </div>
              <div className="flex justify-between border-b border-white/6 pb-2">
                <dt className="text-[#9AA7B8]">Enter / Exit Car</dt>
                <dd className="font-mono-num text-[#F1F5F9]">E or F</dd>
              </div>
              <div className="flex justify-between border-b border-white/6 pb-2">
                <dt className="text-[#9AA7B8]">Aim &amp; Fire</dt>
                <dd className="font-mono-num text-[#F1F5F9]">Mouse + Click / J</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#9AA7B8]">Hand Fight (Punch)</dt>
                <dd className="font-mono-num text-[#F1F5F9]">Q or H</dd>
              </div>
            </dl>
          </div>

          {/* USB / Bluetooth Joystick */}
          <div className="bg-[#121821] border border-white/10 rounded-lg p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-[#F1F5F9]">
              <Gamepad2 className="w-5 h-5 text-[#E5A93B]" />
              <h3 className="font-display text-2xl font-bold">USB &amp; Bluetooth Joystick</h3>
            </div>
            <dl className="space-y-2.5 text-sm">
              <div className="flex justify-between border-b border-white/6 pb-2">
                <dt className="text-[#9AA7B8]">Steer / Move</dt>
                <dd className="font-mono-num text-[#F1F5F9]">Left Stick / D-Pad</dd>
              </div>
              <div className="flex justify-between border-b border-white/6 pb-2">
                <dt className="text-[#9AA7B8]">Gas / Reverse</dt>
                <dd className="font-mono-num text-[#F1F5F9]">RT / LT Triggers</dd>
              </div>
              <div className="flex justify-between border-b border-white/6 pb-2">
                <dt className="text-[#9AA7B8]">Drift / Boost</dt>
                <dd className="font-mono-num text-[#F1F5F9]">A (×) / Y (△)</dd>
              </div>
              <div className="flex justify-between border-b border-white/6 pb-2">
                <dt className="text-[#9AA7B8]">Enter / Exit Car</dt>
                <dd className="font-mono-num text-[#F1F5F9]">B (○)</dd>
              </div>
              <div className="flex justify-between border-b border-white/6 pb-2">
                <dt className="text-[#9AA7B8]">Aim &amp; Fire</dt>
                <dd className="font-mono-num text-[#F1F5F9]">Right Stick (360°) + X / RB</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#9AA7B8]">Hand Fight (Punch)</dt>
                <dd className="font-mono-num text-[#F1F5F9]">R3 (Stick Click)</dd>
              </div>
            </dl>
          </div>

          {/* Virtual On-Screen Joystick */}
          <div className="bg-[#121821] border border-white/10 rounded-lg p-6 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5 text-[#F1F5F9]">
                <Smartphone className="w-5 h-5 text-[#34D399]" />
                <h3 className="font-display text-2xl font-bold">On-Screen Dual Sticks</h3>
              </div>
              <p className="text-sm text-[#9AA7B8] leading-relaxed">
                Separate left <strong className="text-[#F1F5F9]">MOVE</strong> stick and right <strong className="text-[#FF8A5B]">AIM &amp; FIRE</strong> stick — drag 360° to rotate and shoot with a live laser sight, plus a dedicated <strong className="text-[#FDE047]">Punch</strong> button for hand fighting and Gas, Rev, Drift, Boost &amp; Enter.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onLaunchGame(true)}
              className="w-full py-2.5 bg-[#18212D] hover:bg-[#243245] border border-white/12 text-[#F1F5F9] text-sm font-semibold rounded-md transition-colors whitespace-nowrap"
            >
              Launch with Dual-Stick Controls
            </button>
          </div>
        </div>

        {/* Live Gamepad Diagnostics Strip */}
        <div className="mt-6 bg-[#121821] border border-white/10 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-1 min-w-0">
            <div className="text-xs text-[#9AA7B8]">Controller Status</div>
            <div className="text-sm font-semibold text-[#F1F5F9] truncate">
              {diag.connected
                ? `Connected: ${diag.name}`
                : 'No USB or Bluetooth controller detected — press any button to wake'}
            </div>
            {diag.connected && diag.pressedButtons.length > 0 && (
              <div className="text-xs font-mono-num text-[#E5A93B]">
                Active buttons: {diag.pressedButtons.join(', ')}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-6 shrink-0">
            <div className="flex items-center gap-4 text-xs font-mono-num text-[#9AA7B8]">
              <span>LX {diag.axes[0]?.toFixed(2) ?? '0.00'}</span>
              <span>LY {diag.axes[1]?.toFixed(2) ?? '0.00'}</span>
              <span>RX {diag.axes[2]?.toFixed(2) ?? '0.00'}</span>
              <span>RY {diag.axes[3]?.toFixed(2) ?? '0.00'}</span>
            </div>
            <label className="flex items-center gap-3 text-xs text-[#9AA7B8]">
              <span className="whitespace-nowrap">Stick Deadzone</span>
              <input
                type="range"
                min={0.05}
                max={0.35}
                step={0.01}
                value={deadzone}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setDeadzone(v);
                  onDeadzoneChange(v);
                }}
                className="accent-[#E85D2A] w-24"
              />
              <span className="font-mono-num text-[#F1F5F9] w-8">{Math.round(deadzone * 100)}%</span>
            </label>
          </div>
        </div>
      </section>

      {/* Section 4: Districts & Heists */}
      <section id="districts" className="max-w-6xl mx-auto px-6 py-20 border-t border-white/8">
        <div className="mb-10">
          <h2 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-balance">
            04. Four Districts, One Live City
          </h2>
          <p className="text-sm sm:text-base text-[#9AA7B8] mt-2 max-w-2xl">
            Every player connects to the same real-time Sunline lobby. Pick up vault hauls across Oceanfront Strip, Downtown Plaza, Palm Park, and Harbor Docks, then outrun the pursuit to safe drop zones.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6 items-stretch">
          <article className="bg-[#121821] border border-white/10 rounded-lg overflow-hidden flex flex-col">
            <div className="aspect-[4/3] w-full bg-[#18212D] overflow-hidden">
              <img
                src={IMG_DISTRICTS}
                alt="Aerial map of Sunline City coastal peninsula districts"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 space-y-2">
              <div className="text-xs text-[#9AA7B8]">Oceanfront · Downtown · Palm Park · Harbor</div>
              <h3 className="font-display text-2xl font-bold text-[#F1F5F9]">Open Coastal Grid</h3>
              <p className="text-sm text-[#9AA7B8] leading-relaxed">
                Wide two-lane boulevards built for high-speed power slides, a wooden ocean pier overlooking the bay, and tight harbor container corridors that break line-of-sight from patrol units.
              </p>
            </div>
          </article>

          <article className="bg-[#121821] border border-white/10 rounded-lg overflow-hidden flex flex-col">
            <div className="aspect-[4/3] w-full bg-[#18212D] overflow-hidden">
              <img
                src={IMG_HEIST}
                alt="Twilight police pursuit drift through downtown Sunline City"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 space-y-2">
              <div className="text-xs text-[#9AA7B8]">
                1–5 Star Heat · Real-Time Multiplayer · {onlineCount + botCount} Active in City
              </div>
              <h3 className="font-display text-2xl font-bold text-[#F1F5F9]">Vault Runs &amp; Evades</h3>
              <p className="text-sm text-[#9AA7B8] leading-relaxed">
                Trigger instant pursuits by grabbing golden heist drops. Earn cash and respect for banking cargo, chaining drifts to recharge nitro, and losing patrol cars before the escape timer clears.
              </p>
            </div>
          </article>
        </div>
      </section>

      {/* Section 5: Global Leaderboard & Run History */}
      <section id="leaderboard" className="max-w-6xl mx-auto px-6 py-20 border-t border-white/8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <h2 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-balance">
              05. Global Leaderboard
            </h2>
            <p className="text-sm sm:text-base text-[#9AA7B8] mt-2">
              Top drivers persisted in the cloud via Google Sign-In.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshLeaderboard}
            className="px-3.5 py-2 bg-[#121821] hover:bg-[#18212D] border border-white/12 rounded-md text-xs font-medium text-[#E2E8F0] flex items-center gap-2 transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh Rankings
          </button>
        </div>

        <div className="grid lg:grid-cols-12 gap-8 items-start">
          {/* Leaderboard Table */}
          <div className="lg:col-span-8 bg-[#121821] border border-white/10 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="border-b border-white/10 text-xs text-[#9AA7B8]">
                  <tr>
                    <th className="py-3 px-4 font-medium">Rank</th>
                    <th className="py-3 px-4 font-medium">Driver</th>
                    <th className="py-3 px-4 font-medium">Ride</th>
                    <th className="py-3 px-4 font-medium text-right">Drops</th>
                    <th className="py-3 px-4 font-medium text-right">Cash</th>
                    <th className="py-3 px-4 font-medium text-right">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6">
                  {leaderboardLoading ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-[#9AA7B8]">
                        Loading rankings...
                      </td>
                    </tr>
                  ) : leaderboard.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-[#9AA7B8]">
                        No ranked drivers yet. Sign in with Google and bank your first heist drop to claim #1.
                      </td>
                    </tr>
                  ) : (
                    leaderboard.map((row, idx) => {
                      const isMe = profile?.uid === row.uid;
                      return (
                        <tr key={row.uid} className={isMe ? 'bg-[#E85D2A]/10' : ''}>
                          <td className="py-3 px-4 font-mono-num text-[#9AA7B8]">{idx + 1}</td>
                          <td className="py-3 px-4 font-medium text-[#F1F5F9] max-w-[200px]">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="truncate">{row.displayName}</span>
                              {row.gender && (
                                <span
                                  className={`text-xs shrink-0 ${
                                    row.gender === 'female' ? 'text-[#F472B6]' : 'text-[#38BDF8]'
                                  }`}
                                >
                                  {row.gender === 'female' ? '♀' : '♂'}
                                </span>
                              )}
                              {isMe && isFullOwned && (
                                <span
                                  title="Founding Owner"
                                  className="inline-flex items-center gap-0.5 text-[10px] font-mono-num uppercase tracking-wide text-[#F3DF9A] border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-1.5 py-0.5 rounded shrink-0"
                                >
                                  <Crown className="w-2.5 h-2.5 text-[#D4AF37]" />
                                  Owner
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-[#9AA7B8] whitespace-nowrap">
                            {VEHICLE_SPECS[row.selectedVehicle]?.name ?? 'Solstice GT'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num text-[#E2E8F0]">
                            {row.heistsCompleted}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num text-[#34D399]">
                            ${row.cash.toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num font-semibold text-[#F1F5F9]">
                            {row.score.toLocaleString()}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Personal Recent Runs */}
          <div className="lg:col-span-4 bg-[#121821] border border-white/10 rounded-lg p-5 space-y-4">
            <h3 className="font-display text-2xl font-bold text-[#F1F5F9]">Your Recent Runs</h3>
            {!isSignedIn ? (
              <div className="space-y-4 py-2">
                <p className="text-sm text-[#9AA7B8] leading-relaxed">
                  Sign in with Google to save your heist history, banked cash, and unlocked garage cars automatically.
                </p>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="w-full py-2.5 bg-white hover:bg-[#E2E8F0] text-[#0B0F14] text-sm font-semibold rounded-md transition-colors"
                >
                  Sign in with Google
                </button>
              </div>
            ) : sessions.length === 0 ? (
              <p className="text-sm text-[#9AA7B8]">
                No completed runs recorded yet. Play a session to log your stats here.
              </p>
            ) : (
              <ul className="divide-y divide-white/8 text-sm">
                {sessions.slice(0, 6).map((s) => (
                  <li key={s.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-medium text-[#F1F5F9] truncate">
                        {VEHICLE_SPECS[s.vehicle]?.name ?? s.vehicle}
                      </div>
                      <div className="text-xs text-[#9AA7B8] tabular-nums">
                        {s.heistsDone} drops · {s.controlUsed} · {s.durationSec}s
                      </div>
                    </div>
                    <div className="text-right shrink-0 font-mono-num">
                      <div className="text-[#34D399]">+${s.cashEarned.toLocaleString()}</div>
                      <div className="text-xs text-[#9AA7B8]">{s.scoreEarned.toLocaleString()} pts</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      <footer className="border-t border-white/8 max-w-6xl mx-auto px-6 py-10 space-y-5 text-xs text-[#9AA7B8]">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <span>Sunline City Online · Independent Browser Game</span>
          <div className="flex flex-wrap items-center justify-center gap-5">
            <a href="#tasks" className="hover:text-[#F1F5F9] transition-colors">Tasks</a>
            <a href="#garage" className="hover:text-[#F1F5F9] transition-colors">Garage</a>
            <a href="#controls" className="hover:text-[#F1F5F9] transition-colors">Controls</a>
            <a href="#districts" className="hover:text-[#F1F5F9] transition-colors">Districts</a>
            <a href="#leaderboard" className="hover:text-[#F1F5F9] transition-colors">Leaderboard</a>
          </div>
        </div>
        <div className="pt-4 border-t border-white/6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span>© 2026 Sunline City. Support: {SELLER_PAYOUT_EMAIL}</span>
          <nav aria-label="Policies and support" className="flex flex-wrap items-center justify-center gap-5">
            <a
              href="/privacy"
              onClick={(e) => {
                e.preventDefault();
                onOpenLegal('privacy');
              }}
              className="hover:text-[#F1F5F9] transition-colors"
            >
              Privacy Policy
            </a>
            <a
              href="/terms"
              onClick={(e) => {
                e.preventDefault();
                onOpenLegal('terms');
              }}
              className="hover:text-[#F1F5F9] transition-colors"
            >
              Terms
            </a>
            <a
              href="/refund"
              onClick={(e) => {
                e.preventDefault();
                onOpenLegal('refund');
              }}
              className="hover:text-[#F1F5F9] transition-colors"
            >
              Refund Policy
            </a>
            <a
              href="/contact"
              onClick={(e) => {
                e.preventDefault();
                onOpenLegal('contact');
              }}
              className="hover:text-[#F1F5F9] transition-colors"
            >
              Contact
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
