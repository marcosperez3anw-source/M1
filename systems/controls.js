export class Controls {
  constructor(options = {}) {
    this.container = options.container ?? document.body;
    this.deadZone = options.deadZone ?? 0.14;
    this.maxRadius = options.maxRadius ?? 48;

    this.state = {
      moveX: 0,
      moveZ: 0,
      jumpPressed: false,
      attackPressed: false,
      sprintHeld: false,
    };

    this._stickTouchId = null;
    this._stickOrigin = { x: 0, y: 0 };
    this._pointerSprint = false;
    this._touchSprint = false;
    this._keys = new Set();
    this._disposers = [];

    this._buildUI();
    this._bindEvents();
  }

  _buildUI() {
    this.root = document.createElement('div');
    this.root.dataset.m1Controls = 'true';
    this.root.style.cssText = [
      'position:fixed',
      'inset:0',
      'pointer-events:none',
      'z-index:30',
      'user-select:none',
      '-webkit-user-select:none',
      '-webkit-touch-callout:none',
      'touch-action:none',
    ].join(';');

    // Joystick izquierdo
    this.stickBase = document.createElement('div');
    this.stickBase.style.cssText = [
      'position:absolute',
      'left:24px',
      'bottom:28px',
      'width:118px',
      'height:118px',
      'border-radius:999px',
      'background:rgba(15,23,42,0.45)',
      'border:2px solid rgba(148,163,184,0.45)',
      'pointer-events:auto',
      'touch-action:none',
    ].join(';');

    this.stickKnob = document.createElement('div');
    this.stickKnob.style.cssText = [
      'position:absolute',
      'left:50%',
      'top:50%',
      'width:48px',
      'height:48px',
      'margin-left:-24px',
      'margin-top:-24px',
      'border-radius:999px',
      'background:rgba(56,189,248,0.75)',
      'border:2px solid rgba(224,242,254,0.85)',
      'transform:translate(0px,0px)',
      'pointer-events:none',
    ].join(';');
    this.stickBase.appendChild(this.stickKnob);

    // Contenedor botones derechos
    const actions = document.createElement('div');
    actions.style.cssText = [
      'position:absolute',
      'right:22px',
      'bottom:28px',
      'display:flex',
      'flex-direction:column',
      'gap:12px',
      'align-items:flex-end',
      'pointer-events:auto',
      'touch-action:none',
    ].join(';');

    const topRow = document.createElement('div');
    topRow.style.cssText = 'display:flex;gap:12px;';

    this.sprintBtn = this._createButton('CORRER', 60, 'rgba(245,158,11,0.72)');
    this.jumpBtn = this._createButton('SALTAR', 68, 'rgba(34,197,94,0.75)');
    this.attackBtn = this._createButton('ATACAR', 84, 'rgba(239,68,68,0.82)');

    topRow.appendChild(this.sprintBtn);
    topRow.appendChild(this.jumpBtn);
    actions.appendChild(topRow);
    actions.appendChild(this.attackBtn);

    this.root.appendChild(this.stickBase);
    this.root.appendChild(actions);
    this.container.appendChild(this.root);
  }

  _createButton(label, size, bg) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    btn.style.cssText = [
      `width:${size}px`,
      `height:${size}px`,
      'border-radius:999px',
      `background:${bg}`,
      'color:#fff',
      'font-weight:700',
      'font-size:11px',
      'letter-spacing:0.5px',
      'border:2px solid rgba(255,255,255,0.45)',
      'touch-action:none',
      '-webkit-tap-highlight-color:transparent',
    ].join(';');
    return btn;
  }

  _setKnobOffset(dx, dy) {
    this.stickKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
  }

  _resetStick() {
    this._stickTouchId = null;
    this.state.moveX = 0;
    this.state.moveZ = 0;
    this._setKnobOffset(0, 0);
  }

  _syncSprintState() {
    this.state.sprintHeld = this._touchSprint || this._pointerSprint;
  }

  _updateStickFromPoint(clientX, clientY) {
    let dx = clientX - this._stickOrigin.x;
    let dy = clientY - this._stickOrigin.y;
    const dist = Math.hypot(dx, dy);

    if (dist > this.maxRadius) {
      const scale = this.maxRadius / dist;
      dx *= scale;
      dy *= scale;
    }

    this._setKnobOffset(dx, dy);

    const normX = dx / this.maxRadius;
    const normY = dy / this.maxRadius;
    const normDist = Math.hypot(normX, normY);

    if (normDist < this.deadZone) {
      this.state.moveX = 0;
      this.state.moveZ = 0;
      return;
    }

    const clamped = Math.min(1, (normDist - this.deadZone) / (1 - this.deadZone));
    const angle = Math.atan2(normY, normX);
    this.state.moveX = Math.cos(angle) * clamped;
    this.state.moveZ = Math.sin(angle) * clamped;
  }

  _bindEvents() {
    const onTouchStart = (e) => {
      for (const touch of e.changedTouches) {
        if (this._stickTouchId === null && this.stickBase.contains(touch.target)) {
          e.preventDefault();
          e.stopPropagation();
          this._stickTouchId = touch.identifier;
          const rect = this.stickBase.getBoundingClientRect();
          this._stickOrigin = {
            x: rect.left + rect.width * 0.5,
            y: rect.top + rect.height * 0.5,
          };
          this._updateStickFromPoint(touch.clientX, touch.clientY);
        }
      }
    };

    const onTouchMove = (e) => {
      if (this._stickTouchId === null) return;
      for (const touch of e.changedTouches) {
        if (touch.identifier === this._stickTouchId) {
          e.preventDefault();
          this._updateStickFromPoint(touch.clientX, touch.clientY);
          break;
        }
      }
    };

    const onTouchEnd = (e) => {
      if (this._stickTouchId === null) return;
      for (const touch of e.changedTouches) {
        if (touch.identifier === this._stickTouchId) {
          this._resetStick();
          break;
        }
      }
    };

    const onJumpTouch = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.state.jumpPressed = true;
    };
    const onJumpMouse = (e) => {
      e.stopPropagation();
      this.state.jumpPressed = true;
    };

    const onAttackTouch = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.state.attackPressed = true;
    };
    const onAttackMouse = (e) => {
      e.stopPropagation();
      this.state.attackPressed = true;
    };

    const onSprintTouchStart = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this._touchSprint = true;
      this._syncSprintState();
    };
    const onSprintTouchEnd = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this._touchSprint = false;
      this._syncSprintState();
    };
    const onSprintMouseDown = (e) => {
      e.stopPropagation();
      this._pointerSprint = true;
      this._syncSprintState();
    };
    const onSprintMouseUp = () => {
      this._pointerSprint = false;
      this._syncSprintState();
    };

    const onKeyDown = (e) => {
      const code = e.code;
      if (code === 'Space' && !this._keys.has(code)) {
        this.state.jumpPressed = true;
      }
      if ((code === 'KeyJ' || code === 'Enter') && !this._keys.has(code)) {
        this.state.attackPressed = true;
      }
      this._keys.add(code);
    };

    const onKeyUp = (e) => {
      this._keys.delete(e.code);
    };

    const onResetContext = () => {
      this.reset();
    };

    this.stickBase.addEventListener('touchstart', onTouchStart, { passive: false });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: false });
    window.addEventListener('touchcancel', onTouchEnd, { passive: false });

    this.jumpBtn.addEventListener('touchstart', onJumpTouch, { passive: false });
    this.jumpBtn.addEventListener('click', onJumpMouse);

    this.attackBtn.addEventListener('touchstart', onAttackTouch, { passive: false });
    this.attackBtn.addEventListener('click', onAttackMouse);

    this.sprintBtn.addEventListener('touchstart', onSprintTouchStart, { passive: false });
    this.sprintBtn.addEventListener('touchend', onSprintTouchEnd, { passive: false });
    this.sprintBtn.addEventListener('touchcancel', onSprintTouchEnd, { passive: false });
    this.sprintBtn.addEventListener('mousedown', onSprintMouseDown);
    window.addEventListener('mouseup', onSprintMouseUp);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onResetContext);
    document.addEventListener('visibilitychange', onResetContext);

    this._disposers.push(() => {
      this.stickBase.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);

      this.jumpBtn.removeEventListener('touchstart', onJumpTouch);
      this.jumpBtn.removeEventListener('click', onJumpMouse);

      this.attackBtn.removeEventListener('touchstart', onAttackTouch);
      this.attackBtn.removeEventListener('click', onAttackMouse);

      this.sprintBtn.removeEventListener('touchstart', onSprintTouchStart);
      this.sprintBtn.removeEventListener('touchend', onSprintTouchEnd);
      this.sprintBtn.removeEventListener('touchcancel', onSprintTouchEnd);
      this.sprintBtn.removeEventListener('mousedown', onSprintMouseDown);
      window.removeEventListener('mouseup', onSprintMouseUp);

      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onResetContext);
      document.removeEventListener('visibilitychange', onResetContext);
    });
  }

  reset() {
    this._resetStick();
    this._touchSprint = false;
    this._pointerSprint = false;
    this.state.jumpPressed = false;
    this.state.attackPressed = false;
    this.state.sprintHeld = false;
    this._keys.clear();
  }

  poll() {
    let kx = 0;
    let kz = 0;
    if (this._keys.has('KeyA') || this._keys.has('ArrowLeft')) kx -= 1;
    if (this._keys.has('KeyD') || this._keys.has('ArrowRight')) kx += 1;
    if (this._keys.has('KeyW') || this._keys.has('ArrowUp')) kz -= 1;
    if (this._keys.has('KeyS') || this._keys.has('ArrowDown')) kz += 1;

    if (kx !== 0 || kz !== 0) {
      const len = Math.hypot(kx, kz);
      kx /= len;
      kz /= len;
    }

    const moveX = this._stickTouchId !== null ? this.state.moveX : kx;
    const moveZ = this._stickTouchId !== null ? this.state.moveZ : kz;
    const sprintHeld =
      this.state.sprintHeld || this._keys.has('ShiftLeft') || this._keys.has('ShiftRight');

    const snapshot = {
      moveX,
      moveZ,
      jump: this.state.jumpPressed,
      attack: this.state.attackPressed,
      sprint: sprintHeld,
    };

    this.state.jumpPressed = false;
    this.state.attackPressed = false;

    return snapshot;
  }

  dispose() {
    for (const fn of this._disposers) fn();
    this._disposers = [];
    this.reset();
    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }
  }
}
