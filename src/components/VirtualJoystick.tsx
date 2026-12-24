import { useEffect, useRef, useState } from 'react';
import { CarFront, Crosshair, Flame, Gauge, Hand, Octagon } from 'lucide-react';
import type { VirtualJoystickState } from '../game/inputManager';

interface VirtualJoystickProps {
  virtualRef: VirtualJoystickState;
  inVehicle: boolean;
  canEnterVehicle: boolean;
  onEnterExit: () => void;
}

export function VirtualJoystick({
  virtualRef,
  inVehicle,
  canEnterVehicle,
  onEnterExit,
}: VirtualJoystickProps) {
  // Left Movement Stick
  const moveBaseRef = useRef<HTMLDivElement | null>(null);
  const moveKnobRef = useRef<HTMLDivElement | null>(null);
  const movePointerIdRef = useRef<number | null>(null);
  const [moveEngaged, setMoveEngaged] = useState(false);

  // Right Rotatable Aim & Shoot Stick
  const aimBaseRef = useRef<HTMLDivElement | null>(null);
  const aimKnobRef = useRef<HTMLDivElement | null>(null);
  const aimArrowRef = useRef<HTMLDivElement | null>(null);
  const aimPointerIdRef = useRef<number | null>(null);
  const lastAimVecRef = useRef<{ x: number; y: number } | null>(null);
  const [aimEngaged, setAimEngaged] = useState(false);

  const maxMoveRadius = 42;
  const maxAimRadius = 42;

  useEffect(() => {
    return () => {
      virtualRef.active = false;
      virtualRef.moveX = 0;
      virtualRef.moveY = 0;
      virtualRef.aimActive = false;
      virtualRef.aimX = 0;
      virtualRef.aimY = 0;
      virtualRef.fire = false;
      virtualRef.punch = false;
      virtualRef.throttle = false;
      virtualRef.brake = false;
      virtualRef.drift = false;
      virtualRef.boost = false;
    };
  }, [virtualRef]);

  const updateMoveStick = (clientX: number, clientY: number) => {
    const base = moveBaseRef.current;
    const knob = moveKnobRef.current;
    if (!base || !knob) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const radius = Math.max(maxMoveRadius, Math.round(rect.width * 0.34));
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > radius) {
      dx = (dx / dist) * radius;
      dy = (dy / dist) * radius;
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    virtualRef.active = true;
    virtualRef.moveX = dx / radius;
    virtualRef.moveY = dy / radius;
  };

  const resetMoveStick = () => {
    if (moveKnobRef.current) {
      moveKnobRef.current.style.transform = 'translate(0px, 0px)';
    }
    virtualRef.active = false;
    virtualRef.moveX = 0;
    virtualRef.moveY = 0;
    movePointerIdRef.current = null;
    setMoveEngaged(false);
  };

  const updateAimStick = (clientX: number, clientY: number) => {
    const base = aimBaseRef.current;
    const knob = aimKnobRef.current;
    if (!base || !knob) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxAimRadius) {
      dx = (dx / dist) * maxAimRadius;
      dy = (dy / dist) * maxAimRadius;
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;

    const nx = dx / maxAimRadius;
    const ny = dy / maxAimRadius;
    const mag = Math.hypot(nx, ny);

    // Fire continuously while holding/dragging the aim stick
    virtualRef.fire = true;

    if (mag > 0.14) {
      virtualRef.aimActive = true;
      virtualRef.aimX = nx / mag;
      virtualRef.aimY = ny / mag;
      lastAimVecRef.current = { x: nx / mag, y: ny / mag };
      if (aimArrowRef.current) {
        const deg = (Math.atan2(ny, nx) * 180) / Math.PI;
        aimArrowRef.current.style.transform = `rotate(${deg}deg)`;
        aimArrowRef.current.style.opacity = '1';
      }
    } else if (lastAimVecRef.current) {
      virtualRef.aimActive = true;
      virtualRef.aimX = lastAimVecRef.current.x;
      virtualRef.aimY = lastAimVecRef.current.y;
    } else {
      virtualRef.aimActive = false;
      virtualRef.aimX = 0;
      virtualRef.aimY = 0;
    }
  };

  const resetAimStick = () => {
    if (aimKnobRef.current) {
      aimKnobRef.current.style.transform = 'translate(0px, 0px)';
    }
    if (aimArrowRef.current) {
      aimArrowRef.current.style.opacity = '0';
    }
    virtualRef.fire = false;
    virtualRef.aimActive = false;
    virtualRef.aimX = 0;
    virtualRef.aimY = 0;
    aimPointerIdRef.current = null;
    setAimEngaged(false);
  };

  const bindHoldButton = (field: 'throttle' | 'brake' | 'drift' | 'boost' | 'punch') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      virtualRef[field] = true;
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      virtualRef[field] = false;
    },
    onPointerCancel: () => {
      virtualRef[field] = false;
    },
  });

  return (
    <div
      data-ui-control="true"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-end justify-between gap-2 px-3 pb-5 sm:gap-3 sm:px-6 sm:pb-6 select-none touch-none"
    >
      {/* Left Side: Larger Separate Car / Player Move Joystick */}
      <div className="pointer-events-auto flex flex-col items-center gap-1.5">
        <span className="text-[10px] font-mono-num font-semibold uppercase tracking-[0.18em] text-white/80 drop-shadow">
          {inVehicle ? 'Steer / Move' : 'Move'}
        </span>
        <div
          ref={moveBaseRef}
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            movePointerIdRef.current = e.pointerId;
            setMoveEngaged(true);
            updateMoveStick(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (movePointerIdRef.current !== e.pointerId) return;
            e.stopPropagation();
            updateMoveStick(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (movePointerIdRef.current === e.pointerId) {
              e.stopPropagation();
              resetMoveStick();
            }
          }}
          onPointerCancel={resetMoveStick}
          className={`relative h-36 w-36 sm:h-40 sm:w-40 rounded-full border-2 transition-colors ${
            moveEngaged
              ? 'border-[#34D399] bg-[#0B0F14]/75 shadow-[0_0_24px_rgba(52,211,153,0.28)]'
              : 'border-white/30 bg-[#0B0F14]/55'
          } flex items-center justify-center backdrop-blur-sm`}
          aria-label="Enlarged player and car movement joystick"
        >
          {/* Subtle cardinal steering ticks */}
          <span className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 h-2 w-0.5 rounded-full bg-white/30" />
          <span className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 h-2 w-0.5 rounded-full bg-white/30" />
          <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 w-2 h-0.5 rounded-full bg-white/30" />
          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 w-2 h-0.5 rounded-full bg-white/30" />

          <div className="h-24 w-24 sm:h-28 sm:w-28 rounded-full border border-white/12" />
          <div
            ref={moveKnobRef}
            className="absolute h-14 w-14 sm:h-16 sm:w-16 rounded-full bg-[#F1F5F9]/92 border-[3px] border-[#34D399] shadow-xl transition-transform duration-75"
            style={{ transform: 'translate(0px, 0px)' }}
          />
        </div>
      </div>

      {/* Right Side: Separate Vehicle/Action Buttons + Rotatable Aim & Shoot Joystick */}
      <div className="pointer-events-auto flex flex-col items-end gap-2 sm:flex-row sm:items-end sm:gap-3.5">
        {/* Separate Action Buttons Cluster */}
        <div className="flex flex-col items-end gap-1.5 sm:gap-2 sm:pb-1">
          <div className="flex items-center gap-2">
            {(inVehicle || canEnterVehicle) && (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onEnterExit();
                }}
                className="h-11 px-3 rounded-lg bg-[#121821]/88 border border-white/25 text-[#F1F5F9] text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-transform whitespace-nowrap"
              >
                <CarFront className="w-4 h-4 text-[#E5A93B]" />
                {inVehicle ? 'Exit' : 'Enter'}
              </button>
            )}
            <button
              type="button"
              {...bindHoldButton('punch')}
              className="h-11 px-3 rounded-lg bg-[#121821]/88 border border-[#F59E0B]/70 text-[#FDE047] text-xs font-semibold flex items-center gap-1.5 active:bg-[#D97706] active:text-white transition-colors whitespace-nowrap"
              aria-label="Hand fight punch"
            >
              <Hand className="w-4 h-4" />
              <span>Punch</span>
            </button>
            <button
              type="button"
              {...bindHoldButton('boost')}
              className="h-11 w-11 rounded-lg bg-[#121821]/88 border border-[#E5A93B]/60 text-[#E5A93B] flex items-center justify-center active:bg-[#E5A93B] active:text-[#0B0F14] transition-colors"
              aria-label="Nitro boost or sprint"
            >
              <Flame className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              {...bindHoldButton('drift')}
              className="h-12 px-2.5 sm:px-3 rounded-lg bg-[#121821]/88 border border-white/25 text-[#F1F5F9] text-[11px] font-semibold active:bg-white/20 whitespace-nowrap"
            >
              Drift
            </button>
            <button
              type="button"
              {...bindHoldButton('brake')}
              className="h-12 w-12 rounded-lg bg-[#121821]/88 border border-white/25 text-[#F1F5F9] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold active:bg-red-600/80 transition-colors"
              aria-label="Brake or reverse"
            >
              <Octagon className="w-3.5 h-3.5" />
              <span>Rev</span>
            </button>
            <button
              type="button"
              {...bindHoldButton('throttle')}
              className="h-12 w-[54px] sm:w-14 rounded-lg bg-[#E85D2A]/90 border border-[#F26E3C] text-white flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold active:bg-[#F26E3C] transition-colors"
              aria-label="Accelerate"
            >
              <Gauge className="w-3.5 h-3.5" />
              <span>Gas</span>
            </button>
          </div>
        </div>

        {/* Dedicated Rotatable Aim & Shoot Joystick */}
        <div className="flex flex-col items-center gap-1.5">
          <span className="text-[10px] font-mono-num font-semibold uppercase tracking-[0.18em] text-[#FF8A5B] drop-shadow">
            Aim &amp; Fire
          </span>
          <div
            ref={aimBaseRef}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              aimPointerIdRef.current = e.pointerId;
              setAimEngaged(true);
              updateAimStick(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (aimPointerIdRef.current !== e.pointerId) return;
              e.stopPropagation();
              updateAimStick(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              if (aimPointerIdRef.current === e.pointerId) {
                e.stopPropagation();
                resetAimStick();
              }
            }}
            onPointerCancel={resetAimStick}
            className={`relative h-28 w-28 sm:h-32 sm:w-32 rounded-full border-2 transition-colors ${
              aimEngaged
                ? 'border-[#FF6B35] bg-[#3B1207]/75 shadow-[0_0_24px_rgba(232,93,42,0.5)]'
                : 'border-[#E85D2A]/60 bg-[#0B0F14]/55'
            } flex items-center justify-center backdrop-blur-sm`}
            aria-label="Rotatable aim and shoot joystick"
          >
            {/* Outer aim ring ticks */}
            <div className="h-[72px] w-[72px] sm:h-20 sm:w-20 rounded-full border border-dashed border-[#FF8A5B]/35" />

            {/* Live rotating direction arrow on the ring */}
            <div
              ref={aimArrowRef}
              className="pointer-events-none absolute inset-0 flex items-center justify-end pr-0.5 transition-opacity duration-75"
              style={{ opacity: 0, transform: 'rotate(0deg)' }}
            >
              <span className="h-0 w-0 border-y-[5px] border-y-transparent border-l-[9px] border-l-[#FDE047] drop-shadow" />
            </div>

            {/* Aim & Fire Knob */}
            <div
              ref={aimKnobRef}
              className={`absolute h-11 w-11 sm:h-12 sm:w-12 rounded-full border-2 shadow-lg flex items-center justify-center transition-colors ${
                aimEngaged
                  ? 'bg-[#E85D2A] border-[#FDE047] text-white'
                  : 'bg-[#1C1412]/90 border-[#E85D2A] text-[#FF8A5B]'
              }`}
              style={{ transform: 'translate(0px, 0px)' }}
            >
              <Crosshair className="w-5 h-5" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
