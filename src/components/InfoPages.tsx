import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ClipboardList,
  Gamepad2,
  Info,
  Keyboard,
  Map,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import { DAILY_TAKEDOWN_LIMIT, GAME_TASKS, type TaskProgressStats } from '../game/types';
import type { GamepadDiagnostics } from '../game/inputManager';

export type InfoPageKey = 'guide' | 'tasks' | 'controls';

interface InfoPagesProps {
  page: InfoPageKey | null;
  onSelectPage: (page: InfoPageKey) => void;
  onClose: () => void;
  taskStats: TaskProgressStats;
  claimedTaskIds: string[];
  onClaimTask: (taskId: string) => void;
  onLaunchGame: (enableVirtualJoystick?: boolean) => void;
  getDiagnostics: () => GamepadDiagnostics;
  onDeadzoneChange: (dz: number) => void;
}

export function InfoPages({
  page,
  onSelectPage,
  onClose,
  taskStats,
  claimedTaskIds,
  onClaimTask,
  onLaunchGame,
  getDiagnostics,
  onDeadzoneChange,
}: InfoPagesProps) {
  const [diag, setDiag] = useState<GamepadDiagnostics>({
    connected: false,
    name: '',
    axes: [0, 0, 0, 0],
    pressedButtons: [],
  });
  const [deadzone, setDeadzone] = useState(0.16);

  useEffect(() => {
    if (!page) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [page, onClose]);

  useEffect(() => {
    if (page !== 'controls') return;
    setDiag(getDiagnostics());
    const timer = window.setInterval(() => {
      setDiag(getDiagnostics());
    }, 120);
    return () => window.clearInterval(timer);
  }, [page, getDiagnostics]);

  if (!page) return null;

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-[#0B0F14] text-[#F1F5F9]"
      role="dialog"
      aria-modal="true"
      aria-label={
        page === 'guide'
          ? 'What is Multiplayer Open World Game?'
          : page === 'tasks'
          ? 'City Tasks'
          : 'Keyboard and Joystick Controls'
      }
    >
      {/* Top sticky navigation bar */}
      <header className="sticky top-0 z-10 bg-[#0B0F14]/92 backdrop-blur-md border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#CBD5E1] hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </button>

          <nav className="flex items-center gap-1 sm:gap-2 overflow-x-auto">
            <button
              type="button"
              onClick={() => onSelectPage('guide')}
              className={`px-2.5 sm:px-4 py-1.5 rounded-md text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                page === 'guide'
                  ? 'bg-[#E85D2A]/18 text-[#FF8A5B] border border-[#E85D2A]/45'
                  : 'text-[#9AA7B8] hover:text-white border border-transparent hover:bg-white/5'
              }`}
            >
              <Info className="w-3.5 h-3.5" />
              Game Guide
            </button>
            <button
              type="button"
              onClick={() => onSelectPage('tasks')}
              className={`px-2.5 sm:px-4 py-1.5 rounded-md text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                page === 'tasks'
                  ? 'bg-[#E5A93B]/18 text-[#F6E2A2] border border-[#E5A93B]/45'
                  : 'text-[#9AA7B8] hover:text-white border border-transparent hover:bg-white/5'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              City Tasks
            </button>
            <button
              type="button"
              onClick={() => onSelectPage('controls')}
              className={`px-2.5 sm:px-4 py-1.5 rounded-md text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                page === 'controls'
                  ? 'bg-[#34D399]/18 text-[#6EE7B7] border border-[#34D399]/45'
                  : 'text-[#9AA7B8] hover:text-white border border-transparent hover:bg-white/5'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              Controls
            </button>
          </nav>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close page"
            className="p-2 rounded-md text-[#9AA7B8] hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
        {page === 'guide' ? (
          <section className="relative rounded-xl overflow-hidden border border-[#D4AF37]/45 bg-gradient-to-br from-[#1C212C] via-[#141821] to-[#0E1218] shadow-[0_20px_50px_-20px_rgba(232,93,42,0.32)]">
            <div className="h-1.5 w-full bg-gradient-to-r from-[#E85D2A] via-[#F3DF9A] to-[#34D399]" />

            <div className="p-6 sm:p-10 space-y-8">
              <div className="max-w-3xl space-y-3">
                <div className="text-xs font-mono-num font-semibold uppercase tracking-[0.2em] text-[#E85D2A]">
                  Quick Guide · Read in 5 Seconds
                </div>
                <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.02]">
                  What is <span className="text-[#F3DF9A]">Multiplayer Open World Game</span>?
                </h1>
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

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLaunchGame(false);
                  }}
                  className="px-6 py-3 bg-[#34D399] hover:bg-[#4ADE80] text-[#052E16] text-sm font-extrabold rounded-md transition-colors whitespace-nowrap"
                >
                  Play Sunline City Now
                </button>
                <button
                  type="button"
                  onClick={() => onSelectPage('controls')}
                  className="px-5 py-3 bg-[#18212D] hover:bg-[#243245] border border-white/12 text-[#F1F5F9] text-sm font-semibold rounded-md transition-colors whitespace-nowrap"
                >
                  View Controls
                </button>
              </div>
            </div>
          </section>
        ) : page === 'tasks' ? (
          <section>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
              <div>
                <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-balance">
                  City Tasks
                </h1>
                <p className="text-sm sm:text-base text-[#9AA7B8] mt-2 max-w-xl">
                  Complete open-world challenges while driving Sunline City to claim bonus cash, leaderboard score, and street respect.
                </p>
              </div>
              <div className="text-left md:text-right shrink-0">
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
                        <h2 className="font-display text-2xl font-bold text-[#F1F5F9]">
                          {task.title}
                        </h2>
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
                        onClick={() => {
                          onClose();
                          onLaunchGame(false);
                        }}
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
        ) : (
          <section>
            <div className="mb-10">
              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-balance">
                Keyboard &amp; Joystick Controls
              </h1>
              <p className="text-sm sm:text-base text-[#9AA7B8] mt-2 max-w-2xl">
                Switch effortlessly mid-chase between keyboard, any USB or Bluetooth game controller (Xbox, PlayStation, generic HID), or the built-in on-screen analog thumbstick.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {/* Keyboard */}
              <div className="bg-[#121821] border border-white/10 rounded-lg p-6 space-y-4">
                <div className="flex items-center gap-2.5 text-[#F1F5F9]">
                  <Keyboard className="w-5 h-5 text-[#E85D2A]" />
                  <h2 className="font-display text-2xl font-bold">Keyboard</h2>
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
                  <h2 className="font-display text-2xl font-bold">USB &amp; Bluetooth Joystick</h2>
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
                    <h2 className="font-display text-2xl font-bold">On-Screen Dual Sticks</h2>
                  </div>
                  <p className="text-sm text-[#9AA7B8] leading-relaxed">
                    Separate left <strong className="text-[#F1F5F9]">MOVE</strong> stick and right <strong className="text-[#FF8A5B]">AIM &amp; FIRE</strong> stick — drag 360° to rotate and shoot with a live laser sight, plus a dedicated <strong className="text-[#FDE047]">Punch</strong> button for hand fighting and Gas, Rev, Drift, Boost &amp; Enter.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLaunchGame(true);
                  }}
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
                  <span className="font-mono-num text-[#F1F5F9] w-8">
                    {Math.round(deadzone * 100)}%
                  </span>
                </label>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
