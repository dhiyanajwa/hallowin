// Minimal fake DOM shared by the desktop, taskbar and start menu tests.
// Not a test file (no .test.js suffix), so `node --test` does not run it.

function matches(el, selector) {
  const classes = (el.className || "").split(/\s+/).filter(Boolean);
  const m = /^([a-zA-Z]+)?(?:\.([\w-]+))?(?:\[([\w-]+)="([^"]*)"\])?$/.exec(selector);
  if (!m) return false;
  const [, tag, cls, attr, val] = m;
  if (tag && el.tagName !== tag.toUpperCase()) return false;
  if (cls && !classes.includes(cls)) return false;
  if (attr) {
    const key = attr.replace(/^data-/, "").replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    const actual = attr.startsWith("data-") ? el.dataset[key] : el.getAttribute(attr);
    if (actual !== val) return false;
  }
  return true;
}

export class FakeElement {
  constructor(tag, doc) {
    this.tagName = tag.toUpperCase();
    this.ownerDocument = doc;
    this.children = [];
    this.parentNode = null;
    this.listeners = {};
    this.attributes = {};
    this.dataset = {};
    this.textContent = "";
    this.className = "";
    this.hidden = false;
    this.tabIndex = -1;
    const props = {};
    this.style = {
      setProperty: (k, v) => {
        props[k] = v;
      },
      getPropertyValue: (k) => props[k],
    };
    this.classList = {
      toggle: (c, on) => {
        const set = new Set(this.className.split(/\s+/).filter(Boolean));
        const want = on === undefined ? !set.has(c) : !!on;
        if (want) set.add(c);
        else set.delete(c);
        this.className = [...set].join(" ");
        return want;
      },
      add: (c) => this.classList.toggle(c, true),
      remove: (c) => this.classList.toggle(c, false),
      contains: (c) => this.className.split(/\s+/).includes(c),
    };
  }
  appendChild(child) {
    if (child.parentNode) child.remove();
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  append(...nodes) {
    nodes.forEach((n) => this.appendChild(n));
  }
  replaceChildren(...nodes) {
    this.children.forEach((c) => (c.parentNode = null));
    this.children = [];
    this.append(...nodes);
  }
  remove() {
    if (!this.parentNode) return;
    this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
    this.parentNode = null;
  }
  removeChild(child) {
    child.remove();
    return child;
  }
  contains(node) {
    return node === this || this.children.some((c) => c.contains(node));
  }
  setAttribute(k, v) {
    this.attributes[k] = String(v);
  }
  removeAttribute(k) {
    delete this.attributes[k];
  }
  getAttribute(k) {
    return k in this.attributes ? this.attributes[k] : null;
  }
  descendants() {
    return this.children.flatMap((c) => [c, ...c.descendants()]);
  }
  querySelectorAll(sel) {
    // Comma lists are matched as a union; only simple compound selectors are supported.
    const parts = sel.split(",").map((s) => s.trim());
    return this.descendants().filter((e) => parts.some((p) => matches(e, p)));
  }
  querySelector(sel) {
    return this.querySelectorAll(sel)[0] || null;
  }
  addEventListener(type, fn) {
    (this.listeners[type] ||= []).push(fn);
  }
  removeEventListener(type, fn) {
    this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn);
  }
  // Dispatch with bubbling through parentNode.
  dispatch(type, event = {}) {
    const e = {
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
      ...event,
    };
    let stopped = false;
    const origStop = e.stopPropagation;
    e.stopPropagation = () => {
      stopped = true;
      if (origStop) origStop.call(e);
    };
    e.target = event.target || this;
    for (let n = this; n && !stopped; n = n.parentNode) {
      (n.listeners[type] || []).slice().forEach((fn) => fn(e));
    }
    return e;
  }
  focus() {
    this.ownerDocument.activeElement = this;
  }
  find(pred) {
    return this.descendants().find(pred);
  }
}

export function makeDoc() {
  const doc = {
    activeElement: null,
    listeners: {},
    createElement: (tag) => new FakeElement(tag, doc),
    addEventListener(type, fn) {
      (this.listeners[type] ||= []).push(fn);
    },
    removeEventListener(type, fn) {
      this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn);
    },
    dispatch(type, event = {}) {
      const e = {
        defaultPrevented: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
        ...event,
      };
      (this.listeners[type] || []).slice().forEach((fn) => fn(e));
      return e;
    },
    listenerCount(type) {
      return (this.listeners[type] || []).length;
    },
  };
  doc.documentElement = doc.createElement("html");
  doc.body = doc.createElement("body");
  return doc;
}

export function keyEvent(key, props = {}) {
  return { key, shiftKey: false, ctrlKey: false, ...props };
}
