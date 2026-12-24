import type { ControlUsed } from './types';

export interface VirtualJoystickState {
  active: boolean;
  moveX: number; // -1..1
  moveY: number; // -1..1
  throttle: boolean;
  brake: boolean;
  drift: boolean;
  boost: boolean;
  fire: boolean;
  punch: boolean;
  aimActive: boolean;
  aimX: number; // -1..1 rotatable touch aim stick
  aimY: number; // -1..1
  enterPressed: boolean;
}

export interface UnifiedInput {
  moveX: number; // steering / horizontal movement (-1..1)
  moveY: number; // throttle/walk (-1 is up/forward, +1 is down/reverse)
  throttleAxis: number; // 0..1 (for analog triggers)
  brakeAxis: number; // 0..1 (for analog triggers)
  drift: boolean;
  boost: boolean;
  fire: boolean;
  punch: boolean;
  enterJustPressed: boolean;
  pauseJustPressed: boolean;
  repairJustPressed: boolean;
  aimX: number; // -1..1 optional right stick aim
  aimY: number; // -1..1
  hasStickAim: boolean;
  mouseScreenX: number;
  mouseScreenY: number;
  mouseMovedRecently: boolean;
  activeControl: ControlUsed;
  gamepadConnected: boolean;
  gamepadName: string;
}

export interface GamepadDiagnostics {
  connected: boolean;
  name: string;
  axes: number[];
  pressedButtons: number[];
}

export class InputManager {
  private keys = new Set<string>();
  private mouseDown = false;
  private mouseX = 0;
  private mouseY = 0;
  private lastMouseMoveTime = 0;
  private enterQueued = false;
  private pauseQueued = false;
  private repairQueued = false;
  private prevGpEnter = false;
  private prevGpPause = false;
  private prevGpRepair = false;
  private activeControl: ControlUsed = 'keyboard';
  private deadzone = 0.16;

  public virtual: VirtualJoystickState = {
    active: false,
    moveX: 0,
    moveY: 0,
    throttle: false,
    brake: false,
    drift: false,
    boost: false,
    fire: false,
    punch: false,
    aimActive: false,
    aimX: 0,
    aimY: 0,
    enterPressed: false,
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }

    if (!this.keys.has(code)) {
      if (code === 'KeyE' || code === 'KeyF') this.enterQueued = true;
      if (code === 'Escape' || code === 'KeyP') this.pauseQueued = true;
      if (code === 'KeyR') this.repairQueued = true;
    }

    this.keys.add(code);
    this.activeControl = 'keyboard';
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent) => {
    this.mouseX = e.clientX;
    this.mouseY = e.clientY;
    this.lastMouseMoveTime = performance.now();
  };

  private onMouseDown = (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-ui-control="true"]')) return;
    if (e.button === 0) {
      this.mouseDown = true;
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.mouseDown = false;
  };

  private onBlur = () => {
    this.keys.clear();
    this.mouseDown = false;
  };

  public attach() {
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('blur', this.onBlur);
  }

  public detach() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('blur', this.onBlur);
  }

  public setDeadzone(dz: number) {
    this.deadzone = Math.max(0.05, Math.min(0.4, dz));
  }

  public triggerVirtualEnter() {
    this.enterQueued = true;
    this.activeControl = 'touch';
  }

  public getDiagnostics(): GamepadDiagnostics {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = Array.from(pads).find((p): p is Gamepad => p !== null);
    if (!gp) {
      return { connected: false, name: '', axes: [0, 0, 0, 0], pressedButtons: [] };
    }
    const pressedButtons: number[] = [];
    gp.buttons.forEach((b, idx) => {
      if (b.pressed || b.value > 0.3) pressedButtons.push(idx);
    });
    return {
      connected: true,
      name: gp.id.slice(0, 48),
      axes: Array.from(gp.axes).slice(0, 4).map((v) => Math.round(v * 100) / 100),
      pressedButtons,
    };
  }

  private applyDeadzone(val: number): number {
    if (Math.abs(val) < this.deadzone) return 0;
    const sign = Math.sign(val);
    return sign * ((Math.abs(val) - this.deadzone) / (1 - this.deadzone));
  }

  public poll(): UnifiedInput {
    let moveX = 0;
    let moveY = 0;
    let throttleAxis = 0;
    let brakeAxis = 0;
    let drift = false;
    let boost = false;
    let fire = this.mouseDown;
    let punch = false;
    let aimX = 0;
    let aimY = 0;
    let hasStickAim = false;

    // 1. Keyboard
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveY -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveY += 1;
    if (this.keys.has('Space')) drift = true;
    if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) boost = true;
    if (this.keys.has('KeyJ') || this.keys.has('KeyK')) fire = true;
    if (this.keys.has('KeyQ') || this.keys.has('KeyH')) punch = true;

    // 2. Virtual On-Screen Joystick
    if (this.virtual.active || Math.abs(this.virtual.moveX) > 0.05 || Math.abs(this.virtual.moveY) > 0.05) {
      moveX = this.virtual.moveX;
      moveY = this.virtual.moveY;
      this.activeControl = 'touch';
    }
    if (this.virtual.throttle) {
      throttleAxis = 1;
      if (moveY === 0) moveY = -1;
      this.activeControl = 'touch';
    }
    if (this.virtual.brake) {
      brakeAxis = 1;
      if (moveY === 0) moveY = 1;
      this.activeControl = 'touch';
    }
    if (this.virtual.drift) {
      drift = true;
      this.activeControl = 'touch';
    }
    if (this.virtual.boost) {
      boost = true;
      this.activeControl = 'touch';
    }
    if (this.virtual.fire) {
      fire = true;
      this.activeControl = 'touch';
    }
    if (this.virtual.punch) {
      punch = true;
      this.activeControl = 'touch';
    }
    if (this.virtual.aimActive && Math.hypot(this.virtual.aimX, this.virtual.aimY) > 0.12) {
      aimX = this.virtual.aimX;
      aimY = this.virtual.aimY;
      hasStickAim = true;
      this.activeControl = 'touch';
    }
    if (this.virtual.enterPressed) {
      this.enterQueued = true;
      this.virtual.enterPressed = false;
      this.activeControl = 'touch';
    }

    // 3. Hardware USB / Bluetooth Gamepad API
    let gamepadConnected = false;
    let gamepadName = '';
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = Array.from(pads).find((p): p is Gamepad => p !== null);

    if (gp) {
      gamepadConnected = true;
      gamepadName = gp.id;
      const lx = this.applyDeadzone(gp.axes[0] ?? 0);
      const ly = this.applyDeadzone(gp.axes[1] ?? 0);
      const rx = this.applyDeadzone(gp.axes[2] ?? 0);
      const ry = this.applyDeadzone(gp.axes[3] ?? 0);

      // D-pad support (standard mapping buttons 12..15)
      const dUp = gp.buttons[12]?.pressed ? -1 : 0;
      const dDown = gp.buttons[13]?.pressed ? 1 : 0;
      const dLeft = gp.buttons[14]?.pressed ? -1 : 0;
      const dRight = gp.buttons[15]?.pressed ? 1 : 0;

      const gx = lx !== 0 ? lx : dLeft + dRight;
      const gy = ly !== 0 ? ly : dUp + dDown;

      const rt = gp.buttons[7]?.value ?? 0; // R2 / RT throttle
      const lt = gp.buttons[6]?.value ?? 0; // L2 / LT brake/reverse
      const btnA = Boolean(gp.buttons[0]?.pressed); // Cross / A -> Drift
      const btnB = Boolean(gp.buttons[1]?.pressed); // Circle / B -> Enter/Exit vehicle
      const btnX = Boolean(gp.buttons[2]?.pressed); // Square / X -> Fire
      const btnY = Boolean(gp.buttons[3]?.pressed); // Triangle / Y -> Boost
      const btnLB = Boolean(gp.buttons[4]?.pressed); // L1 -> Repair nearest
      const btnRB = Boolean(gp.buttons[5]?.pressed); // R1 -> Fire alt
      const btnStart = Boolean(gp.buttons[9]?.pressed); // Start -> Pause
      const btnR3 = Boolean(gp.buttons[11]?.pressed); // Right stick click -> Punch

      if (
        Math.abs(gx) > 0.01 ||
        Math.abs(gy) > 0.01 ||
        rt > 0.1 ||
        lt > 0.1 ||
        btnA ||
        btnB ||
        btnX ||
        btnY ||
        btnLB ||
        btnRB ||
        btnR3 ||
        btnStart
      ) {
        this.activeControl = 'joystick';
      }

      if (Math.abs(gx) > 0.01) moveX = gx;
      if (Math.abs(gy) > 0.01) moveY = gy;
      if (rt > 0.08) throttleAxis = Math.max(throttleAxis, rt);
      if (lt > 0.08) brakeAxis = Math.max(brakeAxis, lt);
      if (btnA) drift = true;
      if (btnY) boost = true;
      if (btnX || btnRB) fire = true;
      if (btnR3) punch = true;

      if (Math.hypot(rx, ry) > 0.15) {
        aimX = rx;
        aimY = ry;
        hasStickAim = true;
        this.activeControl = 'joystick';
      }

      if (btnB && !this.prevGpEnter) this.enterQueued = true;
      if (btnStart && !this.prevGpPause) this.pauseQueued = true;
      if (btnLB && !this.prevGpRepair) this.repairQueued = true;

      this.prevGpEnter = btnB;
      this.prevGpPause = btnStart;
      this.prevGpRepair = btnLB;
    } else {
      this.prevGpEnter = false;
      this.prevGpPause = false;
      this.prevGpRepair = false;
    }

    const enterJustPressed = this.enterQueued;
    const pauseJustPressed = this.pauseQueued;
    const repairJustPressed = this.repairQueued;
    this.enterQueued = false;
    this.pauseQueued = false;
    this.repairQueued = false;

    return {
      moveX: Math.max(-1, Math.min(1, moveX)),
      moveY: Math.max(-1, Math.min(1, moveY)),
      throttleAxis,
      brakeAxis,
      drift,
      boost,
      fire,
      punch,
      enterJustPressed,
      pauseJustPressed,
      repairJustPressed,
      aimX,
      aimY,
      hasStickAim,
      mouseScreenX: this.mouseX,
      mouseScreenY: this.mouseY,
      mouseMovedRecently: performance.now() - this.lastMouseMoveTime < 2500,
      activeControl: this.activeControl,
      gamepadConnected,
      gamepadName,
    };
  }
}
