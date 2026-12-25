import { useEffect, useState } from 'react';
import { CheckCircle2, Crown, Mail, MailOpen, Sparkles, X } from 'lucide-react';
import type { PlayerLetter } from '../game/types';

interface LettersModalProps {
  open: boolean;
  letters: PlayerLetter[];
  loading: boolean;
  onClose: () => void;
  onReadLetter: (letterId: string) => void;
}

export function LettersModal({
  open,
  letters,
  loading,
  onClose,
  onReadLetter,
}: LettersModalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (letters.length === 0) {
      setSelectedId(null);
      return;
    }
    const stillExists = selectedId && letters.some((l) => l.id === selectedId);
    const activeId = stillExists ? selectedId : letters[0].id;
    setSelectedId(activeId);
    const target = letters.find((l) => l.id === activeId);
    if (target && !target.isRead) {
      onReadLetter(target.id);
    }
  }, [open, letters, selectedId, onReadLetter]);

  if (!open) return null;

  const activeLetter = letters.find((l) => l.id === selectedId) ?? letters[0] ?? null;

  const handleSelect = (letter: PlayerLetter) => {
    setSelectedId(letter.id);
    if (!letter.isRead) {
      onReadLetter(letter.id);
    }
  };

  const formatDate = (ms: number) =>
    new Date(ms).toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Player Letters Inbox"
    >
      <div className="w-full max-w-3xl max-h-[85vh] bg-[#0E131B] border border-white/15 rounded-xl overflow-hidden shadow-2xl flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4 bg-[#121821]">
          <div className="flex items-center gap-2.5">
            <Mail className="w-5 h-5 text-[#E5A93B]" />
            <div>
              <h2 className="font-display text-2xl font-bold text-[#F1F5F9] leading-none">
                Player Letters
              </h2>
              <p className="text-xs text-[#9AA7B8] mt-1">
                Welcome note &amp; verified purchase confirmations
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-md text-[#9AA7B8] hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Close letters"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {loading && letters.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#9AA7B8]">Loading your letters...</div>
        ) : letters.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <MailOpen className="w-8 h-8 text-[#64748B] mx-auto" />
            <p className="text-sm font-medium text-[#CBD5E1]">No letters yet</p>
            <p className="text-xs text-[#9AA7B8]">
              Your welcome letter and purchase verification receipts will appear here.
            </p>
          </div>
        ) : (
          <div className="grid md:grid-cols-[240px_1fr] flex-1 min-h-0 overflow-hidden">
            {/* Left Letter List */}
            <aside className="border-b md:border-b-0 md:border-r border-white/10 bg-[#0B0F14]/70 overflow-y-auto max-h-48 md:max-h-full">
              <ul className="divide-y divide-white/8">
                {letters.map((letter) => {
                  const selected = activeLetter?.id === letter.id;
                  const isVerified = letter.kind === 'purchase_verified';
                  return (
                    <li key={letter.id}>
                      <button
                        type="button"
                        onClick={() => handleSelect(letter)}
                        className={`w-full text-left px-4 py-3.5 transition-colors flex items-start gap-2.5 ${
                          selected
                            ? 'bg-[#18212D] border-l-2 border-[#E5A93B]'
                            : 'hover:bg-white/5 border-l-2 border-transparent'
                        }`}
                      >
                        {isVerified ? (
                          <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0 mt-0.5" />
                        ) : (
                          <Sparkles className="w-4 h-4 text-[#E5A93B] shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-xs truncate ${
                                !letter.isRead ? 'font-bold text-white' : 'font-medium text-[#CBD5E1]'
                              }`}
                            >
                              {isVerified ? 'Payment Verified' : 'Welcome Letter'}
                            </span>
                            {!letter.isRead && (
                              <span
                                className="w-2 h-2 rounded-full bg-[#34D399] shrink-0"
                                aria-label="Unread"
                              />
                            )}
                          </div>
                          <div className="text-[11px] text-[#9AA7B8] truncate mt-0.5">
                            {letter.title}
                          </div>
                          <div className="text-[10px] text-[#64748B] mt-1">
                            {formatDate(letter.createdAtMs)}
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </aside>

            {/* Right Letter Content */}
            {activeLetter && (
              <div className="p-6 overflow-y-auto space-y-5 bg-[#0E131B]">
                <div className="space-y-2 border-b border-white/10 pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-mono-num uppercase tracking-wider font-bold ${
                        activeLetter.kind === 'purchase_verified'
                          ? 'text-[#34D399]'
                          : 'text-[#E5A93B]'
                      }`}
                    >
                      {activeLetter.kind === 'purchase_verified' ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Verified Purchase Receipt
                        </>
                      ) : (
                        <>
                          <Crown className="w-3.5 h-3.5" />
                          Official Welcome Note
                        </>
                      )}
                    </span>
                    <span className="text-xs text-[#9AA7B8]">
                      {formatDate(activeLetter.createdAtMs)}
                    </span>
                  </div>
                  <h3 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight">
                    {activeLetter.title}
                  </h3>
                  <div className="text-xs text-[#9AA7B8]">
                    From: <span className="text-[#CBD5E1] font-medium">Sunline City Team (aravindkumarrf@gmail.com)</span>
                  </div>
                </div>

                {activeLetter.kind === 'purchase_verified' && activeLetter.orderCode && (
                  <div className="grid sm:grid-cols-3 gap-3 bg-[#121821] border border-[#34D399]/30 rounded-lg p-3.5 text-xs">
                    <div>
                      <div className="text-[#9AA7B8]">Order Code</div>
                      <div className="font-mono-num font-semibold text-white mt-0.5">
                        {activeLetter.orderCode}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#9AA7B8]">UTR Reference</div>
                      <div className="font-mono-num font-semibold text-[#E5A93B] mt-0.5">
                        {activeLetter.utr || '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#9AA7B8]">Amount Verified</div>
                      <div className="font-mono-num font-semibold text-[#34D399] mt-0.5">
                        {activeLetter.amountInr ? `₹${activeLetter.amountInr}` : 'Verified'}
                      </div>
                    </div>
                  </div>
                )}

                <div className="text-sm text-[#E2E8F0] leading-relaxed whitespace-pre-line">
                  {activeLetter.body}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
