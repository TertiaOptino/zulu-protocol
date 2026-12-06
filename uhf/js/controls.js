export function createControls(canvas) {
  const keys = new Set();
  const axes = { x: 0, y: 0 };
  let lookX = 0;
  let lookY = 0;
  let firePointer = false;
  let sprintToggle = false;
  let zoomHold = 0;
  let wheel = 0;
  let interactEdge = false;
  let reloadEdge = false;
  let menuEdge = false;
  let interactDown = false;
  let reloadDown = false;

  const joy = document.getElementById("joy");
  const knob = document.getElementById("knob");
  let joyId = null;
  let lookId = null;
  let lastX = 0;
  let lastY = 0;
  const pointers = new Map();

  function uiTarget(t) {
    return !!(t && t.closest && t.closest("button, a, input, label, .panel, .joy, .menu, #title-screen"));
  }

  window.addEventListener("keydown", (e) => {
    keys.add(e.code);
    if (e.code === "KeyE" && !e.repeat) interactEdge = true;
    if (e.code === "KeyR" && !e.repeat) reloadEdge = true;
    if (e.code === "Escape") menuEdge = true;
    if (["Space", "ArrowUp", "ArrowDown"].includes(e.code)) e.preventDefault();
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));

  window.addEventListener("wheel", (e) => {
    if (uiTarget(e.target)) return;
    wheel += Math.sign(e.deltaY);
    e.preventDefault();
  }, { passive: false });

  window.addEventListener("contextmenu", (e) => e.preventDefault());

  function pointerDown(e) {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (e.target === joy || (joy && joy.contains(e.target))) {
      joyId = e.pointerId;
      joy.setPointerCapture(e.pointerId);
      moveJoy(e);
      return;
    }
    if (uiTarget(e.target)) return;
    if (lookId === null) {
      lookId = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
      if (e.pointerType === "mouse" && e.button === 0) firePointer = true;
    }
  }
  function pointerMove(e) {
    const prev = pointers.get(e.pointerId);
    if (prev) {
      prev.x = e.clientX;
      prev.y = e.clientY;
    }
    if (e.pointerId === joyId) {
      moveJoy(e);
      return;
    }
    if (e.pointerId === lookId && document.pointerLockElement !== canvas) {
      lookX += e.clientX - lastX;
      lookY += e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
    }
    if (pointers.size === 2 && joyId === null) {
      const pts = [...pointers.values()];
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (pointerMove.lastPinch) {
        const delta = d - pointerMove.lastPinch;
        if (Math.abs(delta) > 2) wheel += delta > 0 ? -1 : 1;
      }
      pointerMove.lastPinch = d;
    }
  }
  function pointerUp(e) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pointerMove.lastPinch = 0;
    if (e.pointerId === joyId) {
      joyId = null;
      axes.x = 0;
      axes.y = 0;
      if (knob) knob.style.transform = "translate(-50%, -50%)";
    }
    if (e.pointerId === lookId) {
      lookId = null;
      firePointer = false;
    }
  }

  window.addEventListener("pointerdown", pointerDown);
  window.addEventListener("pointermove", pointerMove);
  window.addEventListener("pointerup", pointerUp);
  window.addEventListener("pointercancel", pointerUp);

  document.addEventListener("mousemove", (e) => {
    if (document.pointerLockElement === canvas) {
      lookX += e.movementX;
      lookY += e.movementY;
    }
  });

  function moveJoy(e) {
    const rect = joy.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const max = rect.width * 0.34;
    const len = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(len, max);
    dx = (dx / len) * clamped;
    dy = (dy / len) * clamped;
    axes.x = dx / max;
    axes.y = -dy / max;
    if (knob) knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  }

  function bindHold(id, onDown, onUp) {
    const el = document.getElementById(id);
    if (!el) return;
    const down = (e) => {
      e.preventDefault();
      e.stopPropagation();
      onDown();
    };
    const up = (e) => {
      e.preventDefault();
      onUp();
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointerleave", up);
    el.addEventListener("pointercancel", up);
  }

  bindHold("btn-fire", () => { firePointer = true; }, () => { firePointer = false; });
  bindHold("btn-sprint", () => { sprintToggle = !sprintToggle; document.getElementById("btn-sprint")?.classList.toggle("on", sprintToggle); }, () => {});
  bindHold("btn-zoom-in", () => { zoomHold = -1; }, () => { zoomHold = 0; });
  bindHold("btn-zoom-out", () => { zoomHold = 1; }, () => { zoomHold = 0; });

  const reloadBtn = document.getElementById("btn-reload");
  reloadBtn?.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    reloadEdge = true;
  });
  document.getElementById("btn-menu")?.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    menuEdge = true;
  });

  function forward() {
    return (keys.has("KeyW") ? 1 : 0) - (keys.has("KeyS") ? 1 : 0) + axes.y;
  }
  function strafe() {
    return (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0) + axes.x;
  }

  return {
    requestLock() {
      if (matchMedia("(pointer: fine)").matches && canvas.requestPointerLock) {
        canvas.requestPointerLock();
      }
    },
    unlock() {
      if (document.pointerLockElement) document.exitPointerLock();
    },
    move() {
      let x = strafe();
      let y = forward();
      const m = Math.hypot(x, y);
      if (m > 1) {
        x /= m;
        y /= m;
      }
      return { x, y };
    },
    consumeLook() {
      const v = [lookX, lookY];
      lookX = 0;
      lookY = 0;
      return v;
    },
    consumeWheel() {
      const w = wheel;
      wheel = 0;
      return w;
    },
    get zoomHold() { return zoomHold; },
    get fire() { return firePointer || keys.has("KeyF"); },
    get sprint() { return sprintToggle || keys.has("ShiftLeft") || keys.has("ShiftRight"); },
    consumeInteract() {
      const v = interactEdge || interactDown;
      interactEdge = false;
      return v;
    },
    consumeReload() {
      const v = reloadEdge;
      reloadEdge = false;
      return v;
    },
    consumeMenu() {
      const v = menuEdge;
      menuEdge = false;
      return v;
    },
  };
}
