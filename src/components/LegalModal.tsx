import { useState } from 'react';
import { Check, Copy, Mail, Shield, X } from 'lucide-react';
import {
  DAILY_TAKEDOWN_LIMIT,
  GAME_PRICE_INR,
  GAME_TRIAL_PRICE_INR,
  SELLER_PAYOUT_EMAIL,
} from '../game/types';

export type LegalPageKey = 'privacy' | 'terms' | 'refund' | 'contact';

interface LegalModalProps {
  page: LegalPageKey | null;
  onSelectPage: (page: LegalPageKey) => void;
  onClose: () => void;
}

const LEGAL_TABS: { key: LegalPageKey; label: string }[] = [
  { key: 'privacy', label: 'Privacy Policy' },
  { key: 'terms', label: 'Terms' },
  { key: 'refund', label: 'Refund Policy' },
  { key: 'contact', label: 'Contact' },
];

export function LegalModal({ page, onSelectPage, onClose }: LegalModalProps) {
  const [copiedEmail, setCopiedEmail] = useState(false);

  if (!page) return null;

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(SELLER_PAYOUT_EMAIL);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Policies and Support"
    >
      <div className="w-full max-w-2xl max-h-[88vh] bg-[#121821] border border-white/12 rounded-lg shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Shield className="w-4 h-4 text-[#E5A93B] shrink-0" />
            <h2 className="font-display text-2xl font-bold text-[#F1F5F9] truncate">
              Policies &amp; Support
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close policies dialog"
            className="p-1.5 rounded-md text-[#9AA7B8] hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-wrap gap-2 px-6 py-3 border-b border-white/8 bg-[#0B0F14]/45 shrink-0">
          {LEGAL_TABS.map((tab) => {
            const active = page === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onSelectPage(tab.key)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#E85D2A] text-white'
                    : 'bg-[#18212D] text-[#CBD5E1] hover:bg-[#233041] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="px-6 py-5 overflow-y-auto space-y-4 text-sm text-[#CBD5E1] leading-relaxed">
          {page === 'privacy' && (
            <>
              <div>
                <h3 className="font-display text-xl font-bold text-[#F1F5F9]">Privacy Policy</h3>
                <p className="text-xs text-[#9AA7B8] mt-0.5">Last updated: December 2026</p>
              </div>
              <p>
                Sunline City is an independent browser-based multiplayer driving game. We collect only the minimum information required to operate player accounts, cloud saves, multiplayer lobbies, and manual pass verification.
              </p>
              <div className="space-y-1.5">
                <h4 className="font-semibold text-[#F1F5F9]">Information We Collect</h4>
                <ul className="list-disc pl-5 space-y-1 text-[#9AA7B8]">
                  <li><strong className="text-[#CBD5E1]">Google Sign-In details:</strong> Name, email address, and profile avatar provided by Firebase Authentication when you sign in.</li>
                  <li><strong className="text-[#CBD5E1]">Gameplay records:</strong> Unlocked vehicles, in-game cash, heist stats, scores, and run history stored in Firebase Firestore for your profile and leaderboard.</li>
                  <li><strong className="text-[#CBD5E1]">Payment verification proof:</strong> When you buy a game pass via UPI, we store the order code, selected plan, amount, and the UTR reference ID you submit so the store owner can activate your pass. We never see or store your bank account number, UPI PIN, or card details.</li>
                  <li><strong className="text-[#CBD5E1]">Local browser storage:</strong> Task progress and controller preferences are stored in your browser&apos;s local storage for faster loading.</li>
                  <li><strong className="text-[#CBD5E1]">Usage analytics:</strong> We use Google Analytics to measure aggregate website visits, device types, and ad performance (such as page views and traffic sources).</li>
                </ul>
              </div>
              <div className="space-y-1.5">
                <h4 className="font-semibold text-[#F1F5F9]">How We Use &amp; Protect Data</h4>
                <p className="text-[#9AA7B8]">
                  Your data is used strictly to run the game, show your cloud garage and rankings, verify game pass orders, and provide support. We do not sell or rent your personal information to third parties. Security rules restrict private license and order records so only you and the verified store owner can view them.
                </p>
              </div>
              <div className="space-y-1.5">
                <h4 className="font-semibold text-[#F1F5F9]">Data Deletion Requests</h4>
                <p className="text-[#9AA7B8]">
                  You may request deletion of your profile, game history, or order notes at any time by emailing{' '}
                  <a href={`mailto:${SELLER_PAYOUT_EMAIL}`} className="text-[#E5A93B] hover:underline">
                    {SELLER_PAYOUT_EMAIL}
                  </a>{' '}
                  from your registered Google email address.
                </p>
              </div>
            </>
          )}

          {page === 'terms' && (
            <>
              <div>
                <h3 className="font-display text-xl font-bold text-[#F1F5F9]">Terms &amp; Conditions</h3>
                <p className="text-xs text-[#9AA7B8] mt-0.5">Last updated: December 2026</p>
              </div>
              <p>
                By accessing or playing Sunline City, you agree to these terms. Sunline City is an original, independent online game and is not affiliated with, sponsored by, or endorsed by any other game publisher or brand.
              </p>
              <div className="space-y-1.5">
                <h4 className="font-semibold text-[#F1F5F9]">Game Access Passes &amp; Pricing</h4>
                <ul className="list-disc pl-5 space-y-1 text-[#9AA7B8]">
                  <li><strong className="text-[#CBD5E1]">Monthly Subscription (₹{GAME_TRIAL_PRICE_INR}/month):</strong> Grants 30 days of online access once verified (subject to the daily player-takedown limit below). Paid manually via UPI each month — no auto-debit or automatic recurring charges.</li>
                  <li><strong className="text-[#CBD5E1]">Founders Edition All-Access Studio Pass (₹{GAME_PRICE_INR}):</strong> One-time payment tied permanently to your Google account granting ongoing access with no monthly fee to Sunline City (live today) plus future Sunline brand browser games we release as they launch (excludes separate paid native mobile/PC apps or third-party server products if ever offered independently; price may rise for new buyers as new games release; subject to the daily player-takedown limit below in Sunline City).</li>
                  <li>Payments are collected manually via UPI transfer and activated after the store owner verifies your submitted UTR reference ID — payment confirmation within 3 minutes (no hidden fees).</li>
                </ul>
              </div>
              <div className="space-y-1.5">
                <h4 className="font-semibold text-[#F1F5F9]">Fair-Play Daily Takedown Limit</h4>
                <p className="text-[#9AA7B8]">
                  In multiplayer combat, players can fight and shoot other players inside the city. Each player has a limit of <strong className="text-[#CBD5E1]">{DAILY_TAKEDOWN_LIMIT} player-vs-player takedowns per day</strong>. Once you are taken down {DAILY_TAKEDOWN_LIMIT} times in a single day, play pauses until the next day (the counter resets automatically at 12:00 AM IST on server time). Standard police busts do not count against this daily limit.
                </p>
              </div>
              <div className="space-y-1.5">
                <h4 className="font-semibold text-[#F1F5F9]">Player Conduct &amp; Age Suitability</h4>
                <p className="text-[#9AA7B8]">
                  Sunline City features arcade driving, fictional city chases, and player-vs-player shooting (with no real-money gambling or betting), intended for players aged 13 and older. Exploiting bugs, impersonating staff, submitting false UTR references, or disrupting multiplayer lobbies may result in access suspension.
                </p>
              </div>
              <div className="space-y-1.5">
                <h4 className="font-semibold text-[#F1F5F9]">Service Availability</h4>
                <p className="text-[#9AA7B8]">
                  We strive to keep multiplayer servers online continuously, though occasional restarts, updates, or maintenance windows may temporarily pause access.
                </p>
              </div>
            </>
          )}

          {page === 'refund' && (
            <>
              <div>
                <h3 className="font-display text-xl font-bold text-[#F1F5F9]">Refund &amp; Cancellation Policy</h3>
                <p className="text-xs text-[#9AA7B8] mt-0.5">Last updated: December 2026</p>
              </div>
              <p>
                All Sunline City passes are paid manually via UPI with no auto-renewal or automatic billing — if you choose the monthly plan, it simply expires after 30 days unless you renew it yourself.
              </p>
              <div className="space-y-1.5">
                <h4 className="font-semibold text-[#F1F5F9]">When Refunds Are Issued</h4>
                <ul className="list-disc pl-5 space-y-1 text-[#9AA7B8]">
                  <li><strong className="text-[#CBD5E1]">Duplicate or accidental payment:</strong> If you accidentally paid twice for the same pass, the extra amount will be refunded in full via UPI within 3–5 business days.</li>
                  <li><strong className="text-[#CBD5E1]">Unactivated or rejected order:</strong> If a verified payment cannot be activated on your account, we will either activate the pass manually or issue a full refund to the originating UPI handle.</li>
                  <li><strong className="text-[#CBD5E1]">Activated digital passes:</strong> Once a Monthly Subscription (₹{GAME_TRIAL_PRICE_INR}/month) or Founders Edition All-Access Studio Pass (₹{GAME_PRICE_INR}) is activated and used, it is generally non-refundable unless there is a confirmed technical failure preventing play that we cannot resolve. The disclosed {DAILY_TAKEDOWN_LIMIT}-takedowns-per-day gameplay limit is a standard game rule and does not constitute a technical failure.</li>
                </ul>
              </div>
              <div className="space-y-1.5">
                <h4 className="font-semibold text-[#F1F5F9]">How to Request a Refund</h4>
                <p className="text-[#9AA7B8]">
                  Email{' '}
                  <a href={`mailto:${SELLER_PAYOUT_EMAIL}`} className="text-[#E5A93B] hover:underline">
                    {SELLER_PAYOUT_EMAIL}
                  </a>{' '}
                  within 7 days of payment with your registered Google email, order code, and 12-digit UPI UTR reference number.
                </p>
              </div>
            </>
          )}

          {page === 'contact' && (
            <>
              <div>
                <h3 className="font-display text-xl font-bold text-[#F1F5F9]">Contact &amp; Support</h3>
                <p className="text-xs text-[#9AA7B8] mt-0.5">Independent online browser game support</p>
              </div>
              <p className="text-[#9AA7B8]">
                Need help activating your ₹{GAME_TRIAL_PRICE_INR}/month subscription or ₹{GAME_PRICE_INR} Founders Edition pass, reporting a bug, or requesting a refund or data deletion? Reach out directly by email.
              </p>

              <div className="bg-[#0B0F14]/75 border border-white/10 rounded-md p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs text-[#9AA7B8]">
                  <Mail className="w-4 h-4 text-[#E5A93B]" />
                  <span>Official Support Email</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <a
                    href={`mailto:${SELLER_PAYOUT_EMAIL}?subject=Sunline%20City%20Support`}
                    className="font-mono-num text-sm font-semibold text-[#F1F5F9] hover:text-[#E5A93B] transition-colors break-all"
                  >
                    {SELLER_PAYOUT_EMAIL}
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleCopyEmail()}
                    className="px-3 py-1.5 bg-[#18212D] hover:bg-[#233041] border border-white/12 rounded text-xs font-medium text-[#F1F5F9] flex items-center gap-1.5 transition-colors shrink-0"
                  >
                    {copiedEmail ? <Check className="w-3.5 h-3.5 text-[#34D399]" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedEmail ? 'Copied' : 'Copy Email'}
                  </button>
                </div>
                <p className="text-xs text-[#9AA7B8]">
                  Typical response time: 24–48 hours. For payment verification help, include your signed-in Google email, order code, and UPI UTR reference number.
                </p>
              </div>
            </>
          )}
        </div>

        <div className="px-6 py-3.5 border-t border-white/10 bg-[#0B0F14]/45 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-[#18212D] hover:bg-[#233041] text-[#F1F5F9] text-xs font-semibold rounded-md transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
