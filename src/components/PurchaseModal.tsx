import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Mail,
  Play,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { generateOrderCode } from '../firebase';
import {
  DAILY_TAKEDOWN_LIMIT,
  formatPassRemaining,
  FULL_GAME_PERKS,
  GAME_PRICE_INR,
  GAME_TRIAL_PRICE_INR,
  isSafeQrSrc,
  TRIAL_PERKS,
  UPI_ID_RE,
  UTR_RE,
  type GameLicense,
  type LicenseEdition,
  type SaleOrder,
  type StoreUpiConfig,
} from '../game/types';
import type { LegalPageKey } from './LegalModal';
import { trackBeginCheckout } from '../utils/analytics';

function buildUpiLink(config: StoreUpiConfig, amountInr: number, orderCode: string): string {
  const params = new URLSearchParams({
    pa: config.upiId,
    pn: config.payeeName,
    am: String(amountInr),
    cu: 'INR',
    tn: `Sunline ${orderCode}`,
  });
  return `upi://pay?${params.toString()}`;
}

interface PurchaseModalProps {
  open: boolean;
  initialPlan: LicenseEdition;
  isSignedIn: boolean;
  userEmail: string | null;
  authBusy: boolean;
  authError: string;
  license: GameLicense | null;
  trialRemainingSec: number | null;
  upiConfig: StoreUpiConfig | null;
  myOrders: SaleOrder[];
  purchaseBusy: boolean;
  purchaseError: string;
  onClose: () => void;
  onSignIn: () => void;
  onSubmitUpiPayment: (edition: LicenseEdition, orderCode: string, utr: string) => Promise<void>;
  onRefreshStatus: () => void;
  onPlayNow: () => void;
  onOpenLegal?: (page: LegalPageKey) => void;
}

export function PurchaseModal({
  open,
  initialPlan,
  isSignedIn,
  userEmail,
  authBusy,
  authError,
  license,
  trialRemainingSec,
  upiConfig,
  myOrders,
  purchaseBusy,
  purchaseError,
  onClose,
  onSignIn,
  onSubmitUpiPayment,
  onRefreshStatus,
  onPlayNow,
  onOpenLegal,
}: PurchaseModalProps) {
  const [selected, setSelected] = useState<LicenseEdition>(initialPlan);
  const [orderCode, setOrderCode] = useState(() => generateOrderCode());
  const [utr, setUtr] = useState('');
  const [localError, setLocalError] = useState('');
  const [copiedField, setCopiedField] = useState<'upi' | 'code' | null>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open) {
      const isActiveMonthly =
        license?.edition === 'trial' && trialRemainingSec !== null && trialRemainingSec > 0;
      const nextPlan: LicenseEdition = isActiveMonthly ? 'full' : initialPlan;
      setSelected(nextPlan);
      setOrderCode(generateOrderCode());
      setUtr('');
      setLocalError('');
      setCopiedField(null);
      if (!wasOpenRef.current && license?.edition !== 'full') {
        trackBeginCheckout(nextPlan);
      }
    }
    wasOpenRef.current = open;
  }, [open, initialPlan, license?.edition, trialRemainingSec]);

  const isTrialOwned = license?.edition === 'trial';
  const isTrialExpired = isTrialOwned && (trialRemainingSec === null || trialRemainingSec <= 0);
  const isFullOwned = license?.edition === 'full';
  const canPlayNow = isFullOwned || (isTrialOwned && !isTrialExpired);
  const isUpgrade = isTrialOwned && selected === 'full';

  const perks = selected === 'trial' ? TRIAL_PERKS : FULL_GAME_PERKS;
  const priceInr = selected === 'trial' ? GAME_TRIAL_PRICE_INR : GAME_PRICE_INR;
  const hasValidUpi = Boolean(upiConfig && UPI_ID_RE.test(upiConfig.upiId));
  const customQrUrl = isSafeQrSrc(upiConfig?.qrImageDataUrl) ? upiConfig.qrImageDataUrl : '';
  const hasPaymentMethod = hasValidUpi || Boolean(customQrUrl);
  const upiLink = hasValidUpi && upiConfig ? buildUpiLink(upiConfig, priceInr, orderCode) : '';

  const pendingOrder = myOrders.find(
    (o) => o.settlementStatus === 'pending_verification' && (isUpgrade ? o.edition === 'full' : true)
  );
  const latestRejectedOrder =
    !pendingOrder && myOrders.length > 0 && myOrders[0].settlementStatus === 'rejected'
      ? myOrders[0]
      : null;

  useEffect(() => {
    if (!open || !isSignedIn || customQrUrl || !upiLink || !qrCanvasRef.current || isFullOwned || pendingOrder) return;
    void QRCode.toCanvas(qrCanvasRef.current, upiLink, {
      width: 176,
      margin: 2,
      color: {
        dark: '#0B0F14',
        light: '#FFFFFF',
      },
    }).catch(() => {});
  }, [open, isSignedIn, customQrUrl, upiLink, isFullOwned, pendingOrder]);

  if (!open) return null;

  const handleCopy = async (text: string, field: 'upi' | 'code') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1600);
    } catch {
      // Clipboard API may be blocked in restricted contexts
    }
  };

  const handleSubmit = async () => {
    const cleanUtr = utr.trim().toUpperCase().replace(/\s+/g, '');
    if (!UTR_RE.test(cleanUtr)) {
      setLocalError('Enter a valid 8–32 character UTR / transaction reference ID from your UPI app.');
      return;
    }
    setLocalError('');
    await onSubmitUpiPayment(selected, orderCode, cleanUtr);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B0F14]/82 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="purchase-modal-title"
    >
      <div className="relative w-full max-w-xl bg-[#121821] border border-white/12 rounded-lg p-6 sm:p-7 space-y-5 max-h-[92vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 h-9 w-9 rounded-md hover:bg-white/8 text-[#9AA7B8] hover:text-[#F1F5F9] flex items-center justify-center transition-colors"
          aria-label="Close purchase modal"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="pr-8">
          <h2
            id="purchase-modal-title"
            className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#F1F5F9]"
          >
            {!isSignedIn
              ? 'Login Required'
              : isFullOwned
              ? 'Founding Owner Verified'
              : isTrialExpired
              ? 'Monthly Subscription Expired'
              : isTrialOwned
              ? 'Monthly Subscription Active'
              : 'Choose Your Membership'}
          </h2>
          <p className="text-sm text-[#9AA7B8] mt-1">
            {!isSignedIn
              ? 'Please sign in with your Gmail account first to view membership options and play Sunline City.'
              : isFullOwned
              ? 'Your Gmail account holds Founders Edition — Sunline City plus all future Sunline brand browser games.'
              : isTrialExpired
              ? `Your monthly pass has ended. Renew for ₹${GAME_TRIAL_PRICE_INR}/month or claim Founders Edition (₹${GAME_PRICE_INR}) for all current & future Sunline browser games.`
              : isTrialOwned
              ? `${formatPassRemaining(trialRemainingSec ?? 0)} remaining on your ₹${GAME_TRIAL_PRICE_INR}/month subscription. Upgrade anytime to Founders Edition (all Sunline browser games).`
              : `Monthly Subscription (₹${GAME_TRIAL_PRICE_INR}/month) or Founders Edition All-Access Studio Pass (₹${GAME_PRICE_INR}) via UPI.`}
          </p>
        </div>

        {/* Step 1: Gmail Sign-In */}
        <div className="bg-[#0B0F14]/70 border border-white/10 rounded-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            {isSignedIn ? (
              <CheckCircle2 className="w-5 h-5 text-[#34D399] shrink-0 mt-0.5" />
            ) : (
              <Mail className="w-5 h-5 text-[#E5A93B] shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <div className="text-xs text-[#9AA7B8]">
                {isSignedIn ? 'Step 1 · Gmail Account' : 'Gmail Account Required'}
              </div>
              <div className="text-sm font-semibold text-[#F1F5F9] truncate">
                {isSignedIn ? userEmail || 'Signed in with Google' : 'Sign in with Gmail to continue'}
              </div>
            </div>
          </div>

          {!isSignedIn && (
            <button
              type="button"
              disabled={authBusy}
              onClick={onSignIn}
              className="px-4 py-2 bg-[#F1F5F9] hover:bg-white text-[#0B0F14] text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {authBusy ? 'Signing in...' : 'Sign in with Gmail'}
            </button>
          )}
        </div>

        {authError && (
          <p className="text-xs text-[#FCA5A5] bg-[#7F1D1D]/40 border border-[#EF4444]/40 px-3 py-2 rounded-md">
            {authError}
          </p>
        )}

        {/* Active License Receipt */}
        {license && (
          <div
            className={`bg-[#0B0F14]/60 border rounded-md p-4 space-y-1.5 text-sm ${
              isTrialExpired ? 'border-[#E85D2A]/45' : 'border-[#34D399]/35'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`font-semibold flex items-center gap-1.5 ${
                  isTrialExpired ? 'text-[#E85D2A]' : 'text-[#34D399]'
                }`}
              >
                {isTrialOwned && <Clock className="w-4 h-4" />}
                {isFullOwned
                  ? 'Active · Founders Edition (Lifetime)'
                  : isTrialExpired
                  ? 'Expired · Monthly Subscription'
                  : `Active · Monthly Plan (${formatPassRemaining(trialRemainingSec ?? 0)} left)`}
              </span>
              <span className="font-mono-num text-xs text-[#9AA7B8]">{license.orderCode}</span>
            </div>
            <div className="text-xs text-[#9AA7B8] flex flex-wrap gap-x-4 gap-y-1">
              <span>Account: {license.email}</span>
              <span className="tabular-nums">Paid: ₹{license.priceInr}</span>
              <span>{license.checkoutMode === 'upi_manual' ? 'UPI verified' : 'Demo license'}</span>
            </div>
          </div>
        )}

        {/* Pending Verification State */}
        {!isFullOwned && pendingOrder && (
          <div className="bg-[#0B0F14]/75 border border-[#E5A93B]/50 rounded-md p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs text-[#E5A93B] font-semibold">Pending Owner Verification</div>
                <div className="text-sm font-semibold text-[#F1F5F9] mt-0.5">
                  {pendingOrder.edition === 'trial' ? 'Monthly Subscription' : 'Founders Edition'} · ₹{pendingOrder.amountInr}
                </div>
              </div>
              <button
                type="button"
                onClick={onRefreshStatus}
                className="px-3 py-1.5 bg-[#18212D] hover:bg-[#243245] border border-white/12 rounded-md text-xs font-medium text-[#E2E8F0] flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Check Status
              </button>
            </div>
            <div className="text-xs text-[#9AA7B8] space-y-1 font-mono-num">
              <div>Order Code: <span className="text-[#F1F5F9]">{pendingOrder.orderCode}</span></div>
              <div>Submitted UTR: <span className="text-[#F1F5F9]">{pendingOrder.utr}</span></div>
            </div>
            <p className="text-xs text-[#CBD5E1] leading-relaxed">
              <span className="text-[#E5A93B] font-semibold">Payment confirmation within 3 minutes:</span> The store owner will verify this payment in their UPI app and unlock <span className="text-white font-medium">{userEmail}</span>. Click <span className="text-white font-medium">Check Status</span> to refresh.
            </p>
          </div>
        )}

        {latestRejectedOrder && !isFullOwned && (
          <div className="text-xs text-[#FCA5A5] bg-[#7F1D1D]/35 border border-[#EF4444]/40 px-3.5 py-2.5 rounded-md space-y-1">
            <div className="font-semibold">Previous payment request was rejected</div>
            <div className="text-[#FCA5A5]/90">
              UTR {latestRejectedOrder.utr} ({latestRejectedOrder.orderCode}) — {latestRejectedOrder.reviewNote || 'Could not match payment.'} You can submit a corrected UTR below.
            </div>
          </div>
        )}

        {/* Step 2 & 3: Plan Selector + Manual UPI QR & UTR Form (Signed-in users only) */}
        {isSignedIn && !isFullOwned && !pendingOrder && (
          <>
            <div className="space-y-3">
              <div className="text-xs text-[#9AA7B8]">
                {isTrialOwned && !isTrialExpired ? 'Step 2 · Upgrade Plan' : 'Step 2 · Choose Plan'}
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                {(!isTrialOwned || isTrialExpired) && (
                  <button
                    type="button"
                    onClick={() => setSelected('trial')}
                    className={`text-left rounded-md p-4 border transition-colors ${
                      selected === 'trial'
                        ? 'bg-[#18212D] border-[#E85D2A]'
                        : 'bg-[#0B0F14]/50 border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display text-xl font-bold text-[#F1F5F9]">Monthly Subscription</span>
                      <span className="font-mono-num text-base font-semibold text-[#F1F5F9] shrink-0">
                        ₹{GAME_TRIAL_PRICE_INR}<span className="text-[11px] font-normal text-[#9AA7B8]">/mo</span>
                      </span>
                    </div>
                    <p className="text-xs text-[#9AA7B8] mt-1">
                      {isTrialExpired
                        ? `Renew 30-day access (${DAILY_TAKEDOWN_LIMIT} takedowns/day)`
                        : `30-day access · ${DAILY_TAKEDOWN_LIMIT} takedowns/day`}
                    </p>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelected('full')}
                  className={`text-left rounded-md p-4 border transition-colors ${
                    isTrialOwned && !isTrialExpired ? 'sm:col-span-2' : ''
                  } ${
                    selected === 'full'
                      ? 'bg-[#171A21] border-[#D4AF37]'
                      : 'bg-[#0B0F14]/50 border-white/10 hover:border-[#D4AF37]/50'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-display text-xl font-bold text-[#F3DF9A]">Founders Edition</span>
                    <span className="font-mono-num text-base font-semibold text-[#F3DF9A]">
                      ₹{GAME_PRICE_INR}
                    </span>
                  </div>
                  <p className="text-xs text-[#9AA7B8] mt-1">All Sunline browser games · Same Gmail ID</p>
                </button>
              </div>

              <ul className="space-y-1 pt-0.5 text-xs text-[#CBD5E1]">
                {perks.map((perk) => (
                  <li key={perk} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#34D399] shrink-0 mt-0.5" />
                    <span>{perk}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Step 3: Scan UPI QR / Pay Directly + Enter UTR */}
            <div className="border-t border-white/10 pt-5 space-y-4">
              <div className="text-xs text-[#9AA7B8]">Step 3 · Pay ₹{priceInr} via UPI &amp; Enter UTR</div>

              {!hasPaymentMethod || !upiConfig ? (
                <div className="bg-[#0B0F14]/70 border border-[#E5A93B]/40 rounded-md p-4 text-xs text-[#CBD5E1] leading-relaxed">
                  The store owner hasn&apos;t uploaded their payment QR code or UPI ID yet. Once they add it in the Owner Panel, it will appear right here for instant scanning.
                </div>
              ) : (
                <div className="bg-[#0B0F14]/75 border border-white/10 rounded-md p-4 flex flex-col sm:flex-row gap-5 items-center sm:items-start">
                  <div className="bg-white p-1.5 rounded-md shrink-0 w-[200px] h-[200px] flex items-center justify-center overflow-hidden">
                    {customQrUrl ? (
                      <img
                        src={customQrUrl}
                        alt={`Payment QR code for ₹${priceInr}`}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <canvas ref={qrCanvasRef} width={176} height={176} className="block" />
                    )}
                  </div>

                  <div className="flex-1 w-full space-y-3 text-xs">
                    <div>
                      <div className="text-[#9AA7B8]">
                        Scan QR with any UPI app to pay <span className="text-[#F1F5F9] font-semibold">₹{priceInr}</span>
                      </div>
                      {hasValidUpi && (
                        <div className="flex items-center justify-between gap-2 mt-2 bg-[#121821] border border-white/10 rounded px-2.5 py-2">
                          <span className="font-mono-num text-[#F1F5F9] truncate">{upiConfig.upiId}</span>
                          <button
                            type="button"
                            onClick={() => void handleCopy(upiConfig.upiId, 'upi')}
                            className="text-[#E5A93B] hover:text-white flex items-center gap-1 shrink-0 font-medium"
                          >
                            {copiedField === 'upi' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            {copiedField === 'upi' ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[#9AA7B8]">Order Note: </span>
                        <span className="font-mono-num text-[#F1F5F9]">{orderCode}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopy(orderCode, 'code')}
                        className="text-[#9AA7B8] hover:text-white flex items-center gap-1"
                      >
                        {copiedField === 'code' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        {copiedField === 'code' ? 'Copied' : 'Copy'}
                      </button>
                    </div>

                    {upiConfig.note && (
                      <p className="text-[#9AA7B8] leading-snug">{upiConfig.note}</p>
                    )}
                  </div>
                </div>
              )}

              {hasPaymentMethod && (
                <div className="space-y-2">
                  <label htmlFor="upi-utr-input" className="block text-xs text-[#CBD5E1] font-medium">
                    After paying ₹{priceInr}, paste your 12-digit UPI UTR / Transaction Reference ID
                  </label>
                  <input
                    id="upi-utr-input"
                    type="text"
                    value={utr}
                    onChange={(e) => setUtr(e.target.value.toUpperCase())}
                    placeholder="e.g. 435612345678"
                    maxLength={32}
                    disabled={!isSignedIn || purchaseBusy}
                    className="w-full px-3.5 py-2.5 bg-[#0B0F14] border border-white/15 focus:border-[#E85D2A] focus:outline-none rounded-md font-mono-num text-sm text-[#F1F5F9] placeholder:text-[#64748B] disabled:opacity-60"
                  />
                </div>
              )}
            </div>
          </>
        )}

        {(localError || purchaseError) && (
          <p className="text-xs text-[#FCA5A5] bg-[#7F1D1D]/40 border border-[#EF4444]/40 px-3 py-2 rounded-md">
            {localError || purchaseError}
          </p>
        )}

        {isSignedIn && !isFullOwned && (
          <div className="flex items-start gap-2.5 text-xs text-[#9AA7B8] border-t border-white/8 pt-4">
            <ShieldCheck className="w-4 h-4 text-[#9AA7B8] shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <p>
                Zero-fee direct UPI transfer — {selected === 'trial' ? '30-day manual renewal with no auto-debit.' : 'one-time lifetime payment with no auto-renewal.'} <span className="text-[#F1F5F9] font-medium">Payment confirmation within 3 minutes</span> after you submit your UTR.
              </p>
              <p className="text-[11px] text-[#CBD5E1]/90">
                Gameplay rule: Arcade PvP shooting allows <span className="text-[#F1F5F9] font-medium">{DAILY_TAKEDOWN_LIMIT} takedowns per day</span>. After {DAILY_TAKEDOWN_LIMIT} takedowns in a day, play resumes the next day (resets at 12:00 AM IST, server time).
              </p>
              {onOpenLegal && (
                <div className="flex flex-wrap items-center gap-3 text-[11px]">
                  <button
                    type="button"
                    onClick={() => onOpenLegal('terms')}
                    className="text-[#CBD5E1] hover:text-[#E5A93B] underline underline-offset-2 transition-colors"
                  >
                    Terms
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenLegal('refund')}
                    className="text-[#CBD5E1] hover:text-[#E5A93B] underline underline-offset-2 transition-colors"
                  >
                    Refund Policy
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenLegal('contact')}
                    className="text-[#CBD5E1] hover:text-[#E5A93B] underline underline-offset-2 transition-colors"
                  >
                    Contact Support
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {!isSignedIn && onOpenLegal && (
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#9AA7B8] border-t border-white/8 pt-4">
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="text-[#CBD5E1] hover:text-[#E5A93B] underline underline-offset-2 transition-colors"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('refund')}
              className="text-[#CBD5E1] hover:text-[#E5A93B] underline underline-offset-2 transition-colors"
            >
              Refund Policy
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('contact')}
              className="text-[#CBD5E1] hover:text-[#E5A93B] underline underline-offset-2 transition-colors"
            >
              Contact Support
            </button>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 text-xs font-medium text-[#CBD5E1] hover:text-white rounded-md transition-colors whitespace-nowrap"
          >
            Close
          </button>

          {canPlayNow && !isUpgrade && (
            <button
              type="button"
              onClick={onPlayNow}
              className="px-5 py-2.5 bg-[#18212D] hover:bg-[#243245] border border-white/15 text-[#F1F5F9] text-sm font-semibold rounded-md flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              Play Now
            </button>
          )}

          {!isSignedIn ? (
            <button
              type="button"
              disabled={authBusy}
              onClick={onSignIn}
              className="px-6 py-2.5 bg-[#E85D2A] hover:bg-[#F26E3C] text-white text-sm font-semibold rounded-md transition-colors whitespace-nowrap disabled:opacity-60"
            >
              {authBusy ? 'Signing in...' : 'Sign in with Gmail'}
            </button>
          ) : isFullOwned ? (
            <button
              type="button"
              onClick={onPlayNow}
              className="px-6 py-2.5 bg-[#E85D2A] hover:bg-[#F26E3C] text-white text-sm font-semibold rounded-md flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              Play Online Now
            </button>
          ) : pendingOrder ? (
            canPlayNow && (
              <button
                type="button"
                onClick={onPlayNow}
                className="px-5 py-2.5 bg-[#E85D2A] hover:bg-[#F26E3C] text-white text-sm font-semibold rounded-md flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                Continue Playing
              </button>
            )
          ) : (
            <div className="flex items-center gap-2.5">
              {canPlayNow && isUpgrade && (
                <button
                  type="button"
                  onClick={onPlayNow}
                  className="px-4 py-2.5 bg-[#18212D] hover:bg-[#243245] border border-white/15 text-[#F1F5F9] text-xs font-semibold rounded-md flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Continue Playing
                </button>
              )}
              <button
                type="button"
                disabled={!isSignedIn || !hasPaymentMethod || purchaseBusy}
                onClick={() => void handleSubmit()}
                className={`group relative overflow-hidden px-6 py-2.5 text-sm font-semibold rounded-md flex items-center gap-2 transition-all duration-300 whitespace-nowrap disabled:cursor-not-allowed disabled:bg-none disabled:bg-white/10 disabled:text-[#64748B] disabled:border-transparent disabled:shadow-none ${
                  selected === 'full'
                    ? 'bg-gradient-to-b from-[#F6E2A2] via-[#D9B146] to-[#A67C1E] text-[#120D02] border border-[#FCEEC1]/80 font-extrabold tracking-wide hover:brightness-110 shadow-[inset_0_1px_0_rgba(255,250,224,0.85),inset_0_-1px_0_rgba(102,68,8,0.45),0_10px_24px_-6px_rgba(212,175,55,0.5)]'
                    : 'bg-[#E85D2A] hover:bg-[#F26E3C] text-white'
                }`}
              >
                {selected === 'full' && !purchaseBusy && isSignedIn && hasPaymentMethod && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/45 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-[320%]"
                  />
                )}
                {selected === 'full' && <Crown className="w-4 h-4 relative z-10 stroke-[2.2]" />}
                <span className="relative z-10">
                  {purchaseBusy
                    ? 'Submitting...'
                    : `Submit ₹${priceInr} Payment Proof`}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
