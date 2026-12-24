import { useMemo, useState, type FormEvent } from 'react';
import { Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { generateFixedPlayerIdentity, type PlayerGender } from '../game/types';

interface IdentitySetupModalProps {
  open: boolean;
  uid: string;
  initialName: string;
  busy: boolean;
  error: string;
  onConfirm: (input: { name: string; gender: PlayerGender }) => void;
}

export function IdentitySetupModal({
  open,
  uid,
  initialName,
  busy,
  error,
  onConfirm,
}: IdentitySetupModalProps) {
  const [name, setName] = useState(() => initialName.trim().slice(0, 24));
  const [gender, setGender] = useState<PlayerGender>('male');
  const [localError, setLocalError] = useState('');

  const preview = useMemo(() => {
    const cleaned = name.trim().replace(/[^a-zA-Z0-9\s\-]/g, '').replace(/\s+/g, ' ');
    if (cleaned.length < 2) return null;
    return generateFixedPlayerIdentity(cleaned, gender, uid);
  }, [name, gender, uid]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLocalError('');
    const cleaned = name.trim().replace(/[^a-zA-Z0-9\s\-]/g, '').replace(/\s+/g, ' ');
    if (cleaned.length < 2) {
      setLocalError('Please enter your player name (at least 2 letters).');
      return;
    }
    onConfirm({ name: cleaned, gender });
  };

  return (
    <div
      data-ui-control="true"
      className="fixed inset-0 z-50 bg-[#070A0F]/92 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-[#111722] border border-[#E5A93B]/35 rounded-xl shadow-[0_24px_80px_rgba(0,0,0,0.75)] overflow-hidden">
        <div className="h-1 w-full bg-gradient-to-r from-[#E85D2A] via-[#E5A93B] to-[#34D399]" />

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-lg bg-[#E5A93B]/15 border border-[#E5A93B]/40 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5 text-[#E5A93B]" />
            </div>
            <div>
              <div className="text-[11px] font-mono-num uppercase tracking-wider text-[#E5A93B] flex items-center gap-1">
                <Lock className="w-3 h-3" />
                One-Time Setup
              </div>
              <h2 className="font-display text-2xl font-bold text-[#F1F5F9] leading-tight mt-0.5">
                Create Your Fixed Player ID
              </h2>
              <p className="text-xs text-[#9AA7B8] mt-1 leading-relaxed">
                Enter your name and choose your gender once. Your unique Sunline City name is permanently locked and cannot be changed later.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#CBD5E1]">Player Name</span>
              <input
                type="text"
                maxLength={24}
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your name"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0F14] border border-white/15 focus:border-[#E5A93B] focus:outline-none text-sm text-[#F1F5F9] placeholder:text-[#64748B]"
              />
            </label>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-[#CBD5E1]">Gender (Fixed Forever)</span>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setGender('male')}
                  className={`py-2.5 px-3 rounded-lg border text-sm font-semibold transition-colors ${
                    gender === 'male'
                      ? 'bg-[#0EA5E9]/22 border-[#38BDF8] text-[#E0F2FE]'
                      : 'bg-[#0B0F14] border-white/12 text-[#9AA7B8] hover:text-[#F1F5F9]'
                  }`}
                >
                  Male ♂
                </button>
                <button
                  type="button"
                  onClick={() => setGender('female')}
                  className={`py-2.5 px-3 rounded-lg border text-sm font-semibold transition-colors ${
                    gender === 'female'
                      ? 'bg-[#EC4899]/22 border-[#F472B6] text-[#FCE7F3]'
                      : 'bg-[#0B0F14] border-white/12 text-[#9AA7B8] hover:text-[#F1F5F9]'
                  }`}
                >
                  Female ♀
                </button>
              </div>
            </div>
          </div>

          {/* Live Permanent Tag Preview */}
          <div className="rounded-lg border border-white/10 bg-[#0B0F14]/85 px-4 py-3 space-y-1">
            <div className="text-[11px] uppercase tracking-wider text-[#9AA7B8] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#34D399]" />
              Permanent In-Game Name &amp; ID Preview
            </div>
            {preview ? (
              <div className="font-mono-num text-lg font-bold text-[#F1F5F9] flex items-center gap-2">
                <span>{preview.fixedDisplayName}</span>
                <span className={gender === 'female' ? 'text-[#F472B6]' : 'text-[#38BDF8]'}>
                  {gender === 'female' ? '♀' : '♂'}
                </span>
              </div>
            ) : (
              <div className="text-xs text-[#64748B]">
                Enter your name to preview your locked unique ID.
              </div>
            )}
            <p className="text-[11px] text-[#E5A93B]/90 pt-0.5">
              Cannot be changed after saving.
            </p>
          </div>

          {(localError || error) && (
            <div className="text-xs text-[#FCA5A5] bg-[#7F1D1D]/40 border border-[#EF4444]/40 rounded-lg px-3.5 py-2.5">
              {localError || error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || !preview}
            className="w-full py-3 rounded-lg bg-[#E85D2A] hover:bg-[#F26E3C] disabled:bg-white/10 disabled:text-[#64748B] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
          >
            <Lock className="w-4 h-4" />
            {busy ? 'Locking Permanent ID...' : 'Lock Permanent Player ID'}
          </button>
        </form>
      </div>
    </div>
  );
}
