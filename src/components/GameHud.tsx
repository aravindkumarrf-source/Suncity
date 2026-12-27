import {
  CarFront,
  Check,
  Compass,
  Flag,
  Gamepad2,
  Home,
  ListChecks,
  Pause,
  Play,
  RotateCcw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Star,
  Sun,
  Moon,
  Sunset,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useState, type RefObject } from 'react';
import type { FeedItem } from '../game/engine';
import { formatFreePlayClock, formatPassRemaining, GAME_TASKS, type GameHudSnapshot, type TimeOfDay } from '../game/types';

interface GameHudProps {
  hud: GameHudSnapshot;
  minimapRef: RefObject<HTMLCanvasElement | null>;
  feed: FeedItem[];
  showVirtualJoystick: boolean;
  trialRemainingSec: number | null;
  freePlayRemainingSec: number | null;
  dailyLivesLeft: number;
  dailyLimit: number;
  resetInText: string;
  onToggleVirtualJoystick: () => void;
  onToggleCameraMode: () => void;
  onToggleGuardMode: () => void;
  onToggleMute: () => void;
  onCycleTime: (next: TimeOfDay) => void;
  onPause: () => void;
  onResume: () => void;
  onRespawn: () => void;
  onExitToSite: () => void;
  onPayPoliceFine: () => void;
  onSurrenderPolice: () => void;
  onRefusePolice: () => void;
  onCancelRace?: () => void;
  claimedTaskIds: string[];
  onClaimTask: (taskId: string) => void;
}

const NEXT_TIME: Record<TimeOfDay, TimeOfDay> = {
  golden: 'daylight',
  daylight: 'dusk',
  dusk: 'golden',
};

export function GameHud({
  hud,
  minimapRef,
  feed,
  showVirtualJoystick,
  trialRemainingSec,
  freePlayRemainingSec,
  dailyLivesLeft,
  dailyLimit,
  resetInText,
  onToggleVirtualJoystick,
  onToggleCameraMode,
  onToggleGuardMode,
  onToggleMute,
  onCycleTime,
  onPause,
  onResume,
  onRespawn,
  onExitToSite,
  onPayPoliceFine,
  onSurrenderPolice,
  onRefusePolice,
  onCancelRace,
  claimedTaskIds,
  onClaimTask,
}: GameHudProps) {
  const [tasksOpen, setTasksOpen] = useState(false);
  const TimeIcon = hud.timeOfDay === 'golden' ? Sunset : hud.timeOfDay === 'daylight' ? Sun : Moon;
  const readyTaskCount = GAME_TASKS.filter(
    (t) => hud.taskStats[t.metric] >= t.target && !claimedTaskIds.includes(t.id)
  ).length;

  return (
    <div data-ui-control="true" className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* Top Bar HUD */}
      <div className="flex items-start justify-between gap-4 p-4 sm:p-5">
        {/* Top Left: Objective & Live Lobby Info */}
        <div className="flex flex-col gap-1.5 max-w-xs">
          <div className="bg-[#0B0F14]/82 border border-white/12 backdrop-blur-sm rounded-md px-3.5 py-2">
            <div className="text-[11px] font-medium text-[#9AA7B8] flex items-center gap-2">
              <span>{hud.districtName}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{hud.objectiveDistance}m</span>
            </div>
            <div
              className={`text-sm font-semibold truncate ${
                hud.carryingLoot ? 'text-[#34D399]' : 'text-[#E5A93B]'
              }`}
            >
              {hud.objectiveLabel}
            </div>
          </div>

          {/* Always-Visible Player Identity (#Number) & Health Level (Phone + Desktop) */}
          <div className="bg-[#0B0F14]/86 border border-white/14 backdrop-blur-sm rounded-md px-3 py-2 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-[#F1F5F9] truncate max-w-[155px]">
                {hud.playerTag} {hud.gender === 'female' ? '♀' : '♂'}
                {hud.guardActive ? ' 🛡' : ''}
              </span>
              <span
                className={`font-mono-num font-bold shrink-0 ${
                  hud.health / hud.maxHealth > 0.6
                    ? 'text-[#34D399]'
                    : hud.health / hud.maxHealth > 0.3
                    ? 'text-[#E5A93B]'
                    : 'text-[#FCA5A5]'
                }`}
              >
                HP {hud.health}/{hud.maxHealth}
              </span>
            </div>
            <div className="h-2 bg-white/12 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-100 ${
                  hud.health / hud.maxHealth > 0.6
                    ? 'bg-[#34D399]'
                    : hud.health / hud.maxHealth > 0.3
                    ? 'bg-[#F59E0B]'
                    : 'bg-[#EF4444]'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, (hud.health / hud.maxHealth) * 100))}%` }}
              />
            </div>
            {hud.inVehicle && hud.vehicleMaxHealth > 0 && (
              <div className="flex items-center justify-between gap-2 text-[10px] text-[#9AA7B8]">
                <span className="truncate">{hud.vehicleName}</span>
                <span className="font-mono-num">
                  Car {Math.round((hud.vehicleHealth / hud.vehicleMaxHealth) * 100)}%
                </span>
              </div>
            )}
          </div>

          <div className="text-xs text-[#D1DAE5] px-1 flex flex-wrap items-center gap-2 drop-shadow">
            <span className="tabular-nums">
              {hud.onlineCount} {hud.onlineCount === 1 ? 'player' : 'players'} online
            </span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{hud.activeControl}</span>
            {hud.guardActive && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num font-semibold text-[#7DD3FC]">
                  Guard {formatFreePlayClock(hud.guardRemainingSec)} (PvP OFF)
                </span>
              </>
            )}
            {trialRemainingSec !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className={`font-mono-num ${
                    trialRemainingSec <= 86400 ? 'text-[#FCA5A5]' : 'text-[#E5A93B]'
                  }`}
                >
                  Monthly {formatPassRemaining(trialRemainingSec)} left
                </span>
              </>
            )}
            {freePlayRemainingSec !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className={`font-mono-num font-semibold ${
                    freePlayRemainingSec <= 20
                      ? 'text-[#FCA5A5]'
                      : freePlayRemainingSec <= 60
                      ? 'text-[#E5A93B]'
                      : 'text-[#6EE7B7]'
                  }`}
                >
                  Free Trial {formatFreePlayClock(freePlayRemainingSec)} left
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span
              className={`font-mono-num font-semibold ${
                dailyLivesLeft <= 0
                  ? 'text-[#FCA5A5]'
                  : dailyLivesLeft === 1
                  ? 'text-[#E5A93B]'
                  : 'text-[#34D399]'
              }`}
            >
              Lives {dailyLivesLeft}/{dailyLimit}
            </span>
            {hud.gamepadConnected && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#E5A93B]">Controller ready</span>
              </>
            )}
          </div>

          {feed.length > 0 && (
            <div className="hidden sm:flex flex-col gap-1 pt-1">
              {feed.slice(-2).map((item) => (
                <div
                  key={item.id}
                  className="text-xs text-[#E2E8F0]/85 bg-[#0B0F14]/60 px-2.5 py-1 rounded max-w-[260px] truncate"
                >
                  {item.text}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Center Alerts, Active Race Telemetry, Police Stop Prompt & Drift Combo */}
        <div className="flex flex-col items-center gap-1.5 pt-1 text-center">
          {hud.race?.active && (
            <div className="pointer-events-auto bg-[#0B0F14]/90 border border-[#FACC15]/60 backdrop-blur-sm rounded-md px-3.5 py-2 flex items-center gap-3 shadow-lg">
              <Flag className="w-4 h-4 text-[#FACC15] shrink-0" />
              <div className="text-left leading-tight">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#FDE047]">
                  Lap {hud.race.lap}/{hud.race.totalLaps} · CP {hud.race.checkpoint}/{hud.race.totalCheckpoints}
                  {hud.race.practiceOnly ? ' · Practice' : ''}
                </div>
                <div className="font-mono-num text-sm font-bold text-white flex items-center gap-2">
                  <span>
                    {Math.floor(hud.race.elapsedSec / 60)}:
                    {(hud.race.elapsedSec % 60).toFixed(1).padStart(4, '0')}
                  </span>
                  <span className="text-[10px] font-normal text-[#9AA7B8]">
                    Gold {Math.floor(hud.race.goldSec / 60)}:
                    {String(hud.race.goldSec % 60).padStart(2, '0')}
                  </span>
                </div>
              </div>
              {onCancelRace && (
                <button
                  type="button"
                  onClick={onCancelRace}
                  className="ml-1 p-1 rounded hover:bg-white/10 text-[#9AA7B8] hover:text-white transition-colors"
                  aria-label="Cancel race"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
          <div className="hidden md:flex flex-col items-center gap-1.5">
          {hud.alertText && !hud.policeStop?.active && (
            <div className="bg-[#0B0F14]/85 border border-white/15 px-4 py-1.5 rounded-md text-sm font-medium text-[#F1F5F9]">
              {hud.alertText}
            </div>
          )}
          {hud.comboText && (
            <div className="font-display text-2xl font-bold tracking-wide text-[#E5A93B] drop-shadow">
              {hud.comboText}
            </div>
          )}
          </div>
        </div>

        {/* Top Right: Cash, Score, Wanted & Compact Utility Buttons */}
        <div className="flex flex-col items-end gap-2">
          <div className="bg-[#0B0F14]/82 border border-white/12 backdrop-blur-sm rounded-md px-3.5 py-2 text-right">
            <div className="font-mono-num text-xl font-semibold text-[#34D399] leading-none">
              ${hud.cash.toLocaleString()}
            </div>
            <div className="text-[11px] text-[#9AA7B8] mt-1 tabular-nums flex items-center justify-end gap-2">
              <span>Score {hud.score.toLocaleString()}</span>
              <span aria-hidden="true">·</span>
              <span>{hud.heistsCompleted} drops</span>
            </div>
          </div>

          {/* Wanted Stars */}
          <div className="flex items-center gap-1 px-1" aria-label={`Wanted level ${hud.wanted} of 5`}>
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                className={`w-4 h-4 ${
                  star <= hud.wanted
                    ? 'fill-[#E5A93B] text-[#E5A93B]'
                    : 'fill-black/40 text-white/25'
                }`}
              />
            ))}
            {hud.wanted > 0 && hud.escapeTimer > 0 && (
              <span className="ml-1.5 font-mono-num text-xs text-[#F1F5F9] bg-[#0B0F14]/75 px-1.5 py-0.5 rounded">
                {hud.escapeTimer}s
              </span>
            )}
          </div>

          {/* Functional Compact Action Bar */}
          <div className="pointer-events-auto flex flex-wrap justify-end items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleGuardMode}
              disabled={!hud.guardActive && hud.guardCooldownSec > 0}
              title={
                hud.guardActive
                  ? 'Guard Mode ON (10 min): No PvP with real players, bots OK. Click to turn OFF (starts 10 min cooldown).'
                  : hud.guardCooldownSec > 0
                  ? `Guard Mode recharging (${formatFreePlayClock(hud.guardCooldownSec)} left)`
                  : 'Turn ON Guard Mode for 10 minutes (blocks real-player PvP; bots still active)'
              }
              className={`h-9 px-2.5 rounded-md border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap tabular-nums ${
                hud.guardActive
                  ? 'bg-[#0EA5E9]/28 border-[#38BDF8] text-[#E0F2FE] hover:bg-[#0EA5E9]/38'
                  : hud.guardCooldownSec > 0
                  ? 'bg-[#0B0F14]/70 border-white/10 text-[#64748B] cursor-not-allowed'
                  : 'bg-[#0B0F14]/80 border-[#38BDF8]/45 text-[#BAE6FD] hover:bg-[#0EA5E9]/18'
              }`}
            >
              {hud.guardActive ? (
                <ShieldCheck className="w-3.5 h-3.5 text-[#7DD3FC]" />
              ) : (
                <Shield className="w-3.5 h-3.5" />
              )}
              <span>
                {hud.guardActive
                  ? `Guard ${formatFreePlayClock(hud.guardRemainingSec)}`
                  : hud.guardCooldownSec > 0
                  ? `CD ${formatFreePlayClock(hud.guardCooldownSec)}`
                  : 'Guard'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setTasksOpen((v) => !v)}
              title="Toggle city tasks"
              className={`h-9 px-2.5 rounded-md border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap tabular-nums ${
                tasksOpen
                  ? 'bg-[#E5A93B] border-[#E5A93B] text-[#0B0F14]'
                  : readyTaskCount > 0
                  ? 'bg-[#34D399]/20 border-[#34D399]/60 text-[#34D399] hover:bg-[#34D399]/30'
                  : 'bg-[#0B0F14]/80 border-white/15 text-[#E2E8F0] hover:bg-[#18212D]'
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {readyTaskCount > 0
                  ? `Claim (${readyTaskCount})`
                  : `Tasks ${claimedTaskIds.length}/${GAME_TASKS.length}`}
              </span>
            </button>
            <button
              type="button"
              onClick={onToggleVirtualJoystick}
              title={showVirtualJoystick ? 'Hide on-screen joystick' : 'Show on-screen joystick'}
              className={`h-9 px-2.5 rounded-md border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                showVirtualJoystick
                  ? 'bg-[#E85D2A] border-[#E85D2A] text-white'
                  : 'bg-[#0B0F14]/80 border-white/15 text-[#E2E8F0] hover:bg-[#18212D]'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Joystick</span>
            </button>
            <button
              type="button"
              onClick={onToggleCameraMode}
              title={
                hud.cameraMode === 'rotate'
                  ? 'Camera: Rotating map (click to fix North-Up)'
                  : 'Camera: Fixed North-Up (click to rotate with steering)'
              }
              className={`h-9 px-2.5 rounded-md border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                hud.cameraMode === 'rotate'
                  ? 'bg-[#D4AF37]/20 border-[#D4AF37]/60 text-[#F3DF9A] hover:bg-[#D4AF37]/30'
                  : 'bg-[#0B0F14]/80 border-white/15 text-[#E2E8F0] hover:bg-[#18212D]'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{hud.cameraMode === 'rotate' ? 'Cam: Rotate' : 'Cam: Fixed'}</span>
            </button>
            <button
              type="button"
              onClick={() => onCycleTime(NEXT_TIME[hud.timeOfDay])}
              title="Switch time of day"
              className="h-9 w-9 rounded-md bg-[#0B0F14]/80 border border-white/15 text-[#E2E8F0] hover:bg-[#18212D] flex items-center justify-center transition-colors"
            >
              <TimeIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              title={hud.muted ? 'Unmute audio' : 'Mute audio'}
              className="h-9 w-9 rounded-md bg-[#0B0F14]/80 border border-white/15 text-[#E2E8F0] hover:bg-[#18212D] flex items-center justify-center transition-colors"
            >
              {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onPause}
              title="Pause game"
              className="h-9 w-9 rounded-md bg-[#0B0F14]/80 border border-white/15 text-[#E2E8F0] hover:bg-[#18212D] flex items-center justify-center transition-colors"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          {/* Collapsible City Tasks Panel */}
          {tasksOpen && hud.phase === 'PLAYING' && (
            <div className="pointer-events-auto w-80 max-w-[calc(100vw-2rem)] bg-[#0B0F14]/92 border border-white/12 backdrop-blur-md rounded-md overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[#F1F5F9]">City Tasks</div>
                  <div className="text-[11px] text-[#9AA7B8] tabular-nums">
                    {claimedTaskIds.length}/{GAME_TASKS.length} claimed
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setTasksOpen(false)}
                  aria-label="Close tasks panel"
                  className="p-1 text-[#9AA7B8] hover:text-[#F1F5F9] rounded"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-white/8">
                {GAME_TASKS.map((task) => {
                  const value = hud.taskStats[task.metric];
                  const clamped = Math.min(value, task.target);
                  const pct = Math.max(0, Math.min(100, (clamped / task.target) * 100));
                  const claimed = claimedTaskIds.includes(task.id);
                  const ready = !claimed && value >= task.target;
                  return (
                    <div key={task.id} className="px-3.5 py-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#F1F5F9] truncate">{task.title}</span>
                        <span
                          className={`font-mono-num shrink-0 ${
                            claimed
                              ? 'text-[#34D399]'
                              : ready
                              ? 'text-[#E5A93B]'
                              : 'text-[#9AA7B8]'
                          }`}
                        >
                          {claimed ? 'Done' : `${clamped.toLocaleString()}/${task.target.toLocaleString()}`}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#9AA7B8] leading-snug">{task.description}</p>
                      <div className="h-1 bg-white/10 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all duration-150 ${
                            claimed || ready ? 'bg-[#34D399]' : 'bg-[#E5A93B]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
                        <span className="font-mono-num text-[#CBD5E1]">
                          +${task.rewardCash.toLocaleString()} · +{task.rewardScore} pts
                        </span>
                        {claimed ? (
                          <span className="text-[#34D399] flex items-center gap-1 font-medium">
                            <Check className="w-3 h-3" />
                            Claimed
                          </span>
                        ) : ready ? (
                          <button
                            type="button"
                            onClick={() => onClaimTask(task.id)}
                            className="px-2.5 py-1 bg-[#34D399] hover:bg-[#4ADE80] text-[#0B0F14] font-semibold rounded text-[11px] transition-colors"
                          >
                            Claim
                          </button>
                        ) : (
                          <span className="text-[#64748B]">In progress</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Left: Radar Minimap & Vitals (hidden behind virtual joystick on touch) */}
      <div
        className={`fixed left-4 bottom-4 sm:left-5 sm:bottom-5 flex flex-col gap-2 transition-opacity ${
          showVirtualJoystick ? 'hidden md:flex md:bottom-44' : 'flex'
        }`}
      >
        <div className="bg-[#0B0F14]/85 border border-white/15 rounded-md p-1.5 backdrop-blur-sm">
          <canvas ref={minimapRef} width={168} height={126} className="block rounded-sm" />
          <div className="mt-1.5 space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono-num text-[#9AA7B8] w-7">HP</span>
              <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-100 ${
                    hud.health / hud.maxHealth > 0.6
                      ? 'bg-[#34D399]'
                      : hud.health / hud.maxHealth > 0.3
                      ? 'bg-[#F59E0B]'
                      : 'bg-[#EF4444]'
                  }`}
                  style={{ width: `${Math.max(0, Math.min(100, (hud.health / hud.maxHealth) * 100))}%` }}
                />
              </div>
              <span className="text-[10px] font-mono-num text-[#E2E8F0] w-6 text-right">{hud.health}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono-num text-[#9AA7B8] w-7">NOS</span>
              <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#E5A93B] transition-all duration-100"
                  style={{ width: `${Math.max(0, Math.min(100, hud.nitro))}%` }}
                />
              </div>
              <span className="text-[10px] font-mono-num text-[#E2E8F0] w-6 text-right">{hud.nitro}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Right: Speedometer & Vehicle Prompt */}
      <div
        className={`fixed right-4 bottom-4 sm:right-5 sm:bottom-5 flex flex-col items-end gap-2 ${
          showVirtualJoystick ? 'hidden md:flex md:bottom-44' : 'flex'
        }`}
      >
        {!hud.inVehicle && hud.canEnterVehicle && (
          <div className="bg-[#0B0F14]/88 border border-[#E5A93B]/60 px-3 py-1.5 rounded-md text-xs font-medium text-[#F1F5F9] flex items-center gap-2">
            <CarFront className="w-3.5 h-3.5 text-[#E5A93B]" />
            <span>Press E or B to drive {hud.nearbyVehicleName}</span>
          </div>
        )}
        <div className="bg-[#0B0F14]/82 border border-white/12 backdrop-blur-sm rounded-md px-3.5 py-2 text-right min-w-[126px]">
          <div className="font-mono-num text-2xl font-semibold text-[#F1F5F9] leading-none">
            {hud.inVehicle ? hud.speedMph : 'FOOT'}
            {hud.inVehicle && <span className="text-xs text-[#9AA7B8] ml-1">MPH</span>}
          </div>
          <div className="text-[11px] text-[#9AA7B8] mt-1 truncate max-w-[160px]">{hud.vehicleName}</div>
        </div>
      </div>

      {/* SCPD Officer On-Foot Confrontation Prompt (Surrender / Spot Fine / Run) */}
      {hud.policeStop?.active && hud.phase === 'PLAYING' && (
        <div className="pointer-events-auto fixed top-20 sm:top-6 left-1/2 -translate-x-1/2 z-30 w-[calc(100vw-2rem)] max-w-sm bg-[#0B0F14]/94 border border-[#3B82F6]/65 rounded-lg shadow-[0_12px_36px_rgba(0,0,0,0.65)] overflow-hidden backdrop-blur-md">
          <div className="h-1 w-full bg-gradient-to-r from-[#EF4444] via-[#3B82F6] to-[#EF4444]" />
          <div className="p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <div className="h-9 w-9 rounded-md bg-[#1E3A8A]/70 border border-[#60A5FA]/50 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-4 h-4 text-[#93C5FD]" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-mono-num uppercase tracking-wider text-[#93C5FD]">
                  SCPD Officer · {hud.policeStop.wanted}★ Wanted
                </div>
                <p className="text-sm font-semibold text-[#F1F5F9] leading-snug mt-0.5">
                  &ldquo;Hands up! Surrender now or pay the spot fine.&rdquo;
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={!hud.policeStop.canAffordFine}
                onClick={onPayPoliceFine}
                className="px-2 py-2.5 rounded-md bg-[#10B981] hover:bg-[#34D399] disabled:bg-white/10 disabled:text-[#64748B] text-[#0B0F14] text-xs font-bold transition-colors whitespace-nowrap"
              >
                Fine ${hud.policeStop.fineAmount}
              </button>
              <button
                type="button"
                onClick={onSurrenderPolice}
                className="px-2 py-2.5 rounded-md bg-[#E5A93B] hover:bg-[#F5B94D] text-[#0B0F14] text-xs font-bold transition-colors whitespace-nowrap"
              >
                Surrender
              </button>
              <button
                type="button"
                onClick={onRefusePolice}
                className="px-2 py-2.5 rounded-md bg-[#18212D] hover:bg-[#243245] border border-white/20 text-[#F1F5F9] text-xs font-semibold transition-colors whitespace-nowrap"
              >
                Run
              </button>
            </div>

            <p className="text-[11px] text-[#9AA7B8] leading-snug">
              {hud.policeStop.hasLoot
                ? `Surrender clears Wanted (loot seized + $${hud.policeStop.bailAmount} bail). Spot fine keeps your loot.`
                : hud.policeStop.bailAmount > 0
                ? `Surrender clears Wanted ($${hud.policeStop.bailAmount} bail). Fine clears immediately.`
                : 'Choose to clear your Wanted level, or tap Run to escape.'}
            </p>
          </div>
        </div>
      )}

      {/* Pause Overlay */}
      {hud.phase === 'PAUSED' && (
        <div className="pointer-events-auto fixed inset-0 z-40 bg-[#0B0F14]/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#121821] border border-white/12 rounded-lg p-6 space-y-5">
            <div>
              <h2 className="font-display text-4xl font-bold tracking-tight text-[#F1F5F9]">Paused</h2>
              <p className="text-sm text-[#9AA7B8] mt-1">
                {hud.districtName} · ${hud.cash.toLocaleString()} banked
              </p>
            </div>

            <div className="text-xs text-[#9AA7B8] border-t border-white/10 pt-3 space-y-1.5">
              <div className="flex justify-between">
                <span>Move / Steer</span>
                <span className="font-mono-num text-[#F1F5F9]">WASD / Left Stick</span>
              </div>
              <div className="flex justify-between">
                <span>Drift / Handbrake</span>
                <span className="font-mono-num text-[#F1F5F9]">Space / A Button</span>
              </div>
              <div className="flex justify-between">
                <span>Nitro Boost / Sprint</span>
                <span className="font-mono-num text-[#F1F5F9]">Shift / Y Button</span>
              </div>
              <div className="flex justify-between">
                <span>Enter / Exit Car</span>
                <span className="font-mono-num text-[#F1F5F9]">E or F / B Button</span>
              </div>
              <div className="flex justify-between">
                <span>Aim &amp; Fire</span>
                <span className="font-mono-num text-[#F1F5F9]">Mouse / Aim Stick / Right Stick</span>
              </div>
              <div className="flex justify-between">
                <span>Hand Fight (Punch)</span>
                <span className="font-mono-num text-[#F1F5F9]">Q or H / Punch Btn / R3</span>
              </div>
              <div className="flex justify-between items-center pt-1">
                <span>Map Camera</span>
                <button
                  type="button"
                  onClick={onToggleCameraMode}
                  className="font-mono-num text-xs px-2.5 py-1 rounded bg-[#18212D] hover:bg-[#243245] border border-white/15 text-[#F3DF9A] transition-colors"
                >
                  {hud.cameraMode === 'rotate' ? 'Rotate (Heading-Up)' : 'Fixed (North-Up)'}
                </button>
              </div>
              <div className="flex justify-between items-center pt-1">
                <span>Guard Mode (10m)</span>
                <button
                  type="button"
                  onClick={onToggleGuardMode}
                  disabled={!hud.guardActive && hud.guardCooldownSec > 0}
                  className={`font-mono-num text-xs px-2.5 py-1 rounded border transition-colors ${
                    hud.guardActive
                      ? 'bg-[#0EA5E9]/25 hover:bg-[#0EA5E9]/35 border-[#38BDF8] text-[#E0F2FE]'
                      : hud.guardCooldownSec > 0
                      ? 'bg-white/5 border-white/10 text-[#64748B] cursor-not-allowed'
                      : 'bg-[#18212D] hover:bg-[#243245] border-[#38BDF8]/45 text-[#BAE6FD]'
                  }`}
                >
                  {hud.guardActive
                    ? `ON · ${formatFreePlayClock(hud.guardRemainingSec)} (Turn OFF)`
                    : hud.guardCooldownSec > 0
                    ? `Cooldown · ${formatFreePlayClock(hud.guardCooldownSec)}`
                    : 'Turn ON (10 min)'}
                </button>
              </div>
              <div className="flex justify-between items-center pt-1">
                <span>Fixed ID</span>
                <span className="font-mono-num text-xs text-[#F1F5F9]">
                  {hud.playerTag} {hud.gender === 'female' ? '♀' : '♂'}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={onResume}
                className="w-full py-2.5 bg-[#E85D2A] hover:bg-[#F26E3C] text-white text-sm font-semibold rounded-md flex items-center justify-center gap-2 transition-colors"
              >
                <Play className="w-4 h-4" />
                Resume Game
              </button>
              <button
                type="button"
                onClick={onRespawn}
                className="w-full py-2.5 bg-[#18212D] hover:bg-[#222E3D] text-[#F1F5F9] text-sm font-medium rounded-md flex items-center justify-center gap-2 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                Restart Run
              </button>
              <button
                type="button"
                onClick={onExitToSite}
                className="w-full py-2.5 bg-transparent border border-white/15 hover:bg-white/5 text-[#E2E8F0] text-sm font-medium rounded-md flex items-center justify-center gap-2 transition-colors"
              >
                <Home className="w-4 h-4" />
                Return to Website
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Busted / Taken Down Overlay */}
      {hud.phase === 'BUSTED' && (
        <div className="pointer-events-auto fixed inset-0 z-40 bg-[#0B0F14]/82 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#121821] border border-white/12 rounded-lg p-6 space-y-5">
            <div>
              <h2 className="font-display text-5xl font-bold tracking-tight text-[#E85D2A]">
                {hud.bustedByPlayer ? 'Taken Down' : 'Busted'}
              </h2>
              <p className="text-sm text-[#9AA7B8] mt-1">{hud.bustedReason || 'Your run ended on the coast.'}</p>
            </div>

            <div className="grid grid-cols-3 gap-3 border-y border-white/10 py-4 text-sm">
              <div>
                <div className="text-xs text-[#9AA7B8]">Run Cash</div>
                <div className="font-mono-num text-base font-semibold text-[#34D399]">
                  ${hud.sessionCash.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#9AA7B8]">Score</div>
                <div className="font-mono-num text-base font-semibold text-[#F1F5F9]">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#9AA7B8]">Lives Today</div>
                <div
                  className={`font-mono-num text-base font-semibold ${
                    dailyLivesLeft <= 0
                      ? 'text-[#FCA5A5]'
                      : dailyLivesLeft === 1
                      ? 'text-[#E5A93B]'
                      : 'text-[#34D399]'
                  }`}
                >
                  {dailyLivesLeft}/{dailyLimit}
                </div>
              </div>
            </div>

            {dailyLivesLeft <= 0 && (
              <div className="text-xs text-[#FCA5A5] bg-[#7F1D1D]/40 border border-[#EF4444]/40 rounded-md px-3.5 py-2.5 leading-relaxed">
                All {dailyLimit} player takedowns used today. Come back tomorrow to play again — unlocks in <strong className="text-white">{resetInText}</strong>.
              </div>
            )}

            <div className="flex flex-col gap-2">
              {dailyLivesLeft > 0 ? (
                <button
                  type="button"
                  onClick={onRespawn}
                  className="w-full py-2.5 bg-[#E85D2A] hover:bg-[#F26E3C] text-white text-sm font-semibold rounded-md flex items-center justify-center gap-2 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  Play Again
                </button>
              ) : (
                <div className="w-full py-2.5 bg-white/8 border border-white/12 text-[#CBD5E1] text-sm font-semibold rounded-md text-center">
                  Play Again Tomorrow ({resetInText})
                </div>
              )}
              <button
                type="button"
                onClick={onExitToSite}
                className="w-full py-2.5 bg-[#18212D] hover:bg-[#222E3D] text-[#E2E8F0] text-sm font-medium rounded-md flex items-center justify-center gap-2 transition-colors"
              >
                <Home className="w-4 h-4" />
                Return to Website
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
