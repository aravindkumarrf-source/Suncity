import { useRef, useState } from 'react';
import { CarFront, Crosshair, Flame, Gauge, Octagon } from 'lucide-react';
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
  const baseRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [engaged, setEngaged] = useState(false);

  const maxRadius = 46;

  const updateStick = (clientX: number, clientY: number) => {
    const base = baseRef.current;
    const knob = knobRef.current;
    if (!base || !knob) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    virtualRef.active = true;
    virtualRef.moveX = dx / maxRadius;
    virtualRef.moveY = dy / maxRadius;
  };

  const resetStick = () => {
    const knob = knobRef.current;
    if (knob) {
      knob.style.transform = 'translate(0px, 0px)';
    }
    virtualRef.active = false;
    virtualRef.moveX = 0;
    virtualRef.moveY = 0;
    pointerIdRef.current = null;
    setEngaged(false);
  };

  const bindHoldButton = (field: 'throttle' | 'brake' | 'drift' | 'boost' | 'fire') => ({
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
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-end justify-between px-4 pb-5 sm:px-6 sm:pb-6 select-none touch-none"
    >
      {/* Left Analog Thumbstick */}
      <div
        ref={baseRef}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          pointerIdRef.current = e.pointerId;
          setEngaged(true);
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          updateStick(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current === e.pointerId) {
            e.stopPropagation();
            resetStick();
          }
        }}
        onPointerCancel={resetStick}
        className={`pointer-events-auto relative h-32 w-32 rounded-full border transition-colors ${
          engaged
            ? 'border-[#E85D2A] bg-[#0B0F14]/70'
            : 'border-white/25 bg-[#0B0F14]/50'
        } flex items-center justify-center backdrop-blur-sm`}
        aria-label="Virtual movement joystick"
      >
        <div className="h-20 w-20 rounded-full border border-white/10" />
        <div
          ref={knobRef}
          className="absolute h-12 w-12 rounded-full bg-[#F1F5F9]/90 border-2 border-[#E85D2A] shadow-lg transition-transform duration-75"
          style={{ transform: 'translate(0px, 0px)' }}
        />
      </div>

      {/* Right Action Pad */}
      <div className="pointer-events-auto flex flex-col items-end gap-2.5">
        <div className="flex items-center gap-2.5">
          {(inVehicle || canEnterVehicle) && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onEnterExit();
              }}
              className="h-12 px-4 rounded-lg bg-[#121821]/85 border border-white/25 text-[#F1F5F9] text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-transform whitespace-nowrap"
            >
              <CarFront className="w-4 h-4 text-[#E5A93B]" />
              {inVehicle ? 'Exit' : 'Enter'}
            </button>
          )}
          <button
            type="button"
            {...bindHoldButton('fire')}
            className="h-12 w-12 rounded-lg bg-[#121821]/85 border border-white/25 text-[#F1F5F9] flex items-center justify-center active:bg-[#E85D2A] active:border-[#E85D2A] transition-colors"
            aria-label="Fire weapon"
          >
            <Crosshair className="w-5 h-5" />
          </button>
          <button
            type="button"
            {...bindHoldButton('boost')}
            className="h-12 w-12 rounded-lg bg-[#121821]/85 border border-[#E5A93B]/60 text-[#E5A93B] flex items-center justify-center active:bg-[#E5A93B] active:text-[#0B0F14] transition-colors"
            aria-label="Nitro boost"
          >
            <Flame className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            {...bindHoldButton('drift')}
            className="h-12 px-3.5 rounded-lg bg-[#121821]/85 border border-white/25 text-[#F1F5F9] text-xs font-semibold active:bg-white/20 whitespace-nowrap"
          >
            Drift
          </button>
          <button
            type="button"
            {...bindHoldButton('brake')}
            className="h-14 w-14 rounded-lg bg-[#121821]/85 border border-white/25 text-[#F1F5F9] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold active:bg-red-600/80 transition-colors"
            aria-label="Brake or reverse"
          >
            <Octagon className="w-4 h-4" />
            <span>Rev</span>
          </button>
          <button
            type="button"
            {...bindHoldButton('throttle')}
            className="h-14 w-16 rounded-lg bg-[#E85D2A]/90 border border-[#F26E3C] text-white flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold active:bg-[#F26E3C] transition-colors"
            aria-label="Accelerate"
          >
            <Gauge className="w-4 h-4" />
            <span>Gas</span>
          </button>
        </div>
      </div>
    </div>
  );
}
