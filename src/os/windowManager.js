// Window_Manager (DOM shell). All geometry, z-order and focus rules live in windowModel.js.
//
// createWindowManager({ layer, taskbar, screen, announce, doc, inertRoot, focusFallback })
//   layer:         element that receives the window elements
//   taskbar:       optional callbacks supplied by the Desktop:
//                    addButton({ id, title }), removeButton(id), update(state)
//   screen:        () => ({ width, height })
//   announce:      (text) => void   (live region)
//   inertRoot:     element made inert by setInert (default: layer.parentElement)
//   focusFallback: () => void, called when no window is left to focus (icon grid)
import {
  createState,
  openWindow,
  focusWindow,
  closeWindow,
  minimizeWindow,
  toggleMaximize as modelToggleMaximize,
  moveWindow,
  resizeWindow,
  setRect,
  reclampAll,
  taskbarClick as modelTaskbarClick,
  STEP,
} from "./windowModel.js";

export const MOVE_MODE_TEXT =
  "Move mode. Use arrow keys to move, Shift plus arrow keys to resize, Enter to finish.";

const EDGES = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];
const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const ARROWS = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

export function createWindowManager({
  layer,
  taskbar,
  screen,
  announce,
  doc,
  inertRoot,
  focusFallback,
} = {}) {
  const d = doc || layer.ownerDocument || globalThis.document;
  const say = (text) => {
    if (typeof announce === "function") announce(text);
  };
  const getScreen = () => screen();

  let state = createState();
  const ctrls = new Map(); // id -> controller
  let destroyed = false;

  function titleOf(id) {
    const w = state.windows[id];
    return w ? w.title : "";
  }

  function firstFocusable(c) {
    const inContent = c.content.querySelector(FOCUSABLE);
    return inContent || c.titlebar;
  }

  function focusDom(id) {
    const c = ctrls.get(id);
    if (!c) return;
    const target = firstFocusable(c);
    if (target && typeof target.focus === "function") target.focus();
  }

  function focusNextOrFallback() {
    if (state.focusedId) focusDom(state.focusedId);
    else if (typeof focusFallback === "function") focusFallback();
  }

  function render() {
    state.order.forEach((id, index) => {
      const c = ctrls.get(id);
      const w = state.windows[id];
      if (!c || !w) return;
      const s = c.el.style;
      s.left = w.x + "px";
      s.top = w.y + "px";
      s.width = w.w + "px";
      s.height = w.h + "px";
      s.zIndex = String(index + 1);
      c.el.hidden = !!w.minimized;
      if (w.minimized) c.el.setAttribute("hidden", "");
      else c.el.removeAttribute("hidden");
      c.el.classList.toggle("is-focused", state.focusedId === id);
      c.el.classList.toggle("is-maximized", !!w.maximized);
      c.el.classList.toggle("is-moving", c.moving);
      c.maxBtn.setAttribute("aria-label", w.maximized ? "Restore" : "Maximize");
    });
    if (taskbar && typeof taskbar.update === "function") taskbar.update(state);
  }

  function setState(next) {
    state = next;
    render();
  }

  // ---- operations --------------------------------------------------------

  function open({ id, title, render: renderContent, w, h }) {
    if (destroyed) return;
    if (ctrls.has(id)) {
      focus(id);
      return;
    }
    state = openWindow(state, { id, title, w, h }, getScreen());
    const c = buildWindow(id, title, renderContent);
    ctrls.set(id, c);
    layer.appendChild(c.el);
    if (taskbar && typeof taskbar.addButton === "function") {
      taskbar.addButton({ id, title });
    }
    render();
    focusDom(id);
    say(`${title} opened`);
  }

  function focus(id) {
    if (!ctrls.has(id)) return;
    setState(focusWindow(state, id));
    focusDom(id);
  }

  function close(id) {
    const c = ctrls.get(id);
    if (!c) return;
    const title = titleOf(id);
    const hadFocusInside = c.el.contains(d.activeElement);
    state = closeWindow(state, id);
    removeController(id, c);
    if (taskbar && typeof taskbar.removeButton === "function") {
      taskbar.removeButton(id);
    }
    render();
    if (hadFocusInside || !d.activeElement || d.activeElement === d.body) {
      focusNextOrFallback();
    }
    say(`${title} closed`);
  }

  function minimize(id) {
    if (!ctrls.has(id)) return;
    const title = titleOf(id);
    const c = ctrls.get(id);
    const hadFocusInside = c.el.contains(d.activeElement);
    c.moving = false;
    setState(minimizeWindow(state, id));
    if (hadFocusInside || state.focusedId) focusNextOrFallback();
    say(`${title} minimized`);
  }

  function toggleMaximize(id) {
    if (!ctrls.has(id)) return;
    const next = modelToggleMaximize(state, id, getScreen());
    const nowMax = next.windows[id].maximized;
    setState(next);
    say(`${titleOf(id)} ${nowMax ? "maximized" : "restored"}`);
  }

  function taskbarClick(id) {
    if (!ctrls.has(id)) return;
    const wasFocused = state.focusedId === id && !state.windows[id].minimized;
    setState(modelTaskbarClick(state, id));
    if (wasFocused) {
      say(`${titleOf(id)} minimized`);
      focusNextOrFallback();
    } else {
      focusDom(id);
    }
  }

  function setInert(on) {
    const root = inertRoot || layer.parentElement;
    if (!root) return;
    if (on) {
      root.setAttribute("inert", "");
      root.setAttribute("aria-hidden", "true");
      try {
        root.inert = true;
      } catch {
        /* attribute is enough */
      }
    } else {
      root.removeAttribute("inert");
      root.removeAttribute("aria-hidden");
      try {
        root.inert = false;
      } catch {
        /* ignore */
      }
    }
  }

  // ---- DOM construction --------------------------------------------------

  function removeController(id, c) {
    if (typeof c.cleanup === "function") {
      try {
        c.cleanup();
      } catch {
        /* a bad app cleanup must not break the manager */
      }
    }
    if (c.el.parentNode) c.el.parentNode.removeChild(c.el);
    ctrls.delete(id);
  }

  function mkButton(cls, label, glyph, onClick) {
    const b = d.createElement("button");
    b.type = "button";
    b.className = `window__btn window__btn--${cls}`;
    b.setAttribute("aria-label", label);
    b.textContent = glyph;
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      onClick();
    });
    // Buttons never start a drag.
    b.addEventListener("pointerdown", (e) => e.stopPropagation());
    b.addEventListener("dblclick", (e) => e.stopPropagation());
    return b;
  }

  function buildWindow(id, title, renderContent) {
    const el = d.createElement("div");
    el.className = "window";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", title);
    el.dataset.windowId = id;

    const titlebar = d.createElement("div");
    titlebar.className = "window__titlebar";
    titlebar.setAttribute("tabindex", "0");
    titlebar.setAttribute("role", "group");
    titlebar.setAttribute("aria-label", title);

    const titleEl = d.createElement("span");
    titleEl.className = "window__title";
    titleEl.textContent = title;

    const controls = d.createElement("div");
    controls.className = "window__controls";
    const minBtn = mkButton("minimize", "Minimize", "\u2013", () => minimize(id));
    const maxBtn = mkButton("maximize", "Maximize", "\u25A1", () =>
      toggleMaximize(id)
    );
    const closeBtn = mkButton("close", "Close", "\u00D7", () => close(id));
    controls.append(minBtn, maxBtn, closeBtn);
    titlebar.append(titleEl, controls);

    const content = d.createElement("div");
    content.className = "window__content";

    el.append(titlebar, content);

    const c = {
      id,
      el,
      titlebar,
      content,
      maxBtn,
      moving: false,
      cleanup: null,
    };

    for (const edge of EDGES) {
      const handle = d.createElement("div");
      handle.className = `window__handle window__handle--${edge}`;
      handle.setAttribute("aria-hidden", "true");
      attachPointerGesture(handle, id, (base, dx, dy) =>
        resizeWindow(base, id, edge, dx, dy, getScreen())
      );
      el.appendChild(handle);
    }

    attachPointerGesture(titlebar, id, (base, dx, dy) =>
      moveWindow(base, id, dx, dy, getScreen())
    );
    titlebar.addEventListener("dblclick", () => toggleMaximize(id));
    titlebar.addEventListener("keydown", (e) => onTitleKey(e, c));
    titlebar.addEventListener("blur", () => {
      if (c.moving) {
        c.moving = false;
        render();
      }
    });

    // Any pointer press inside the window raises and focuses it.
    el.addEventListener("pointerdown", () => {
      if (state.focusedId !== id) setState(focusWindow(state, id));
    });

    if (typeof renderContent === "function") {
      const result = renderContent(content, {
        id,
        title,
        close: () => close(id),
        minimize: () => minimize(id),
        announce: say,
      });
      if (typeof result === "function") c.cleanup = result;
    }
    return c;
  }

  // Pointer capture gesture. `apply(baseState, dx, dy)` returns a state whose
  // window rect is copied into the live state, so deltas are always total.
  function attachPointerGesture(target, id, apply) {
    let active = null;
    target.addEventListener("pointerdown", (e) => {
      if (e.button != null && e.button !== 0) return;
      if (state.windows[id] && state.windows[id].maximized) return;
      setState(focusWindow(state, id));
      active = { pid: e.pointerId, x: e.clientX, y: e.clientY, base: state };
      if (typeof target.setPointerCapture === "function") {
        try {
          target.setPointerCapture(e.pointerId);
        } catch {
          /* synthetic pointer; ignore */
        }
      }
      if (typeof e.preventDefault === "function") e.preventDefault();
    });
    target.addEventListener("pointermove", (e) => {
      if (!active || e.pointerId !== active.pid || !state.windows[id]) return;
      const next = apply(active.base, e.clientX - active.x, e.clientY - active.y);
      const r = next.windows[id];
      if (!r) return;
      setState(setRect(state, id, { x: r.x, y: r.y, w: r.w, h: r.h }, getScreen()));
    });
    const end = (e) => {
      if (!active || e.pointerId !== active.pid) return;
      active = null;
      if (typeof target.releasePointerCapture === "function") {
        try {
          target.releasePointerCapture(e.pointerId);
        } catch {
          /* already released */
        }
      }
    };
    target.addEventListener("pointerup", end);
    target.addEventListener("pointercancel", end);
  }

  function onTitleKey(e, c) {
    // Only react to keys aimed at the title bar itself, not its buttons.
    if (e.target !== c.titlebar) return;
    const id = c.id;
    if (!c.moving) {
      if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
        e.preventDefault();
        c.moving = true;
        render();
        say(MOVE_MODE_TEXT);
      }
      return; // Escape outside move mode does nothing
    }
    // Move mode: keep keys away from the Start_Menu and desktop handlers.
    e.stopPropagation();
    if (e.key === "Enter" || e.key === "Escape") {
      e.preventDefault();
      c.moving = false;
      render();
      say("Move mode ended.");
      return;
    }
    const dir = ARROWS[e.key];
    if (!dir) return;
    e.preventDefault();
    const [sx, sy] = dir;
    if (e.shiftKey) {
      // Shift+arrows resize from the bottom-right corner.
      state = resizeWindow(state, id, "se", sx * STEP, sy * STEP, getScreen());
    } else {
      state = moveWindow(state, id, sx * STEP, sy * STEP, getScreen());
    }
    render();
  }

  // ---- viewport ----------------------------------------------------------

  const view = d.defaultView || null;
  const onResize = () => setState(reclampAll(state, getScreen()));
  if (view && typeof view.addEventListener === "function") {
    view.addEventListener("resize", onResize);
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    if (view && typeof view.removeEventListener === "function") {
      view.removeEventListener("resize", onResize);
    }
    for (const [id, c] of [...ctrls]) {
      removeController(id, c);
      if (taskbar && typeof taskbar.removeButton === "function") {
        taskbar.removeButton(id);
      }
    }
    setInert(false);
    state = createState();
  }

  return {
    open,
    focus,
    close,
    minimize,
    toggleMaximize,
    taskbarClick,
    getState: () => state,
    setInert,
    destroy,
  };
}
