import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { makeDoc } from "./fakeDom.js";
import { hasFullscreenSupport, createFullscreenToggle } from "../src/os/fullscreen.js";

// Feature: hallowin-fullscreen-toggle, Property 4: Fullscreen_Support detection is total
// **Validates: Requirements 4.1, 4.6**

// A request function the generated documents may expose.
const requestFn = () => Promise.resolve();

// How one member is defined: left out, a throwing getter, a plain value, or a getter.
function memberSpec(valueArb) {
  return fc.oneof(
    fc.constant({ kind: "missing" }),
    fc.constant({ kind: "throws" }),
    fc.record({ kind: fc.constant("value"), value: valueArb }),
    fc.record({ kind: fc.constant("getter"), value: valueArb })
  );
}

// Enabled flags: true, near-misses of true, and anything else.
const flagValue = fc.oneof(
  fc.constant(true),
  fc.constant(false),
  fc.constantFrom(1, "true", null, undefined, {}),
  fc.anything()
);

// Request/exit members: a real function or wrong types.
const fnValue = fc.oneof(
  fc.constant(requestFn),
  fc.constantFrom(1, "requestFullscreen", null, undefined, true, {}),
  fc.anything()
);

// Target (documentElement) members.
const targetSpec = fc.record({
  requestFullscreen: memberSpec(fnValue),
  webkitRequestFullscreen: memberSpec(fnValue),
});

// documentElement itself: an object with request members, or a wrong type.
const documentElementValue = fc.oneof(
  fc.record({ kind: fc.constant("target"), spec: targetSpec }),
  fc.record({ kind: fc.constant("raw"), value: fc.anything() })
);

// A document-like object described member by member.
const docSpec = fc.record({
  fullscreenEnabled: memberSpec(flagValue),
  webkitFullscreenEnabled: memberSpec(flagValue),
  documentElement: memberSpec(documentElementValue),
  // Request functions on the document itself must not count as support.
  requestFullscreen: memberSpec(fnValue),
  webkitRequestFullscreen: memberSpec(fnValue),
  exitFullscreen: memberSpec(fnValue),
});

// Defines obj[key] following a member spec; `make` turns a spec value into the real value.
function defineMember(obj, key, spec, make = (v) => v) {
  if (spec.kind === "missing") return;
  if (spec.kind === "throws") {
    Object.defineProperty(obj, key, {
      get() {
        throw new Error(`throwing getter: ${key}`);
      },
      enumerable: true,
    });
    return;
  }
  const value = make(spec.value);
  if (spec.kind === "getter") {
    Object.defineProperty(obj, key, { get: () => value, enumerable: true });
  } else {
    obj[key] = value;
  }
}

function buildTarget(spec) {
  const el = {};
  defineMember(el, "requestFullscreen", spec.requestFullscreen);
  defineMember(el, "webkitRequestFullscreen", spec.webkitRequestFullscreen);
  return el;
}

function buildDoc(spec) {
  const doc = {};
  for (const key of ["fullscreenEnabled", "webkitFullscreenEnabled", "requestFullscreen", "webkitRequestFullscreen", "exitFullscreen"]) {
    defineMember(doc, key, spec[key]);
  }
  defineMember(doc, "documentElement", spec.documentElement, (v) =>
    v.kind === "target" ? buildTarget(v.spec) : v.value
  );
  return doc;
}

// The value a readable member spec yields, or undefined when it cannot be read.
function readable(spec) {
  return spec.kind === "value" || spec.kind === "getter" ? { value: spec.value } : null;
}

// Reference predicate computed from the description, not from the built object.
function expectedFromSpec(spec) {
  const enabled = [spec.fullscreenEnabled, spec.webkitFullscreenEnabled].some(
    (m) => readable(m) && readable(m).value === true
  );
  if (!enabled) return false;
  const de = readable(spec.documentElement);
  if (!de) return false;
  if (de.value.kind !== "target") return hasRequestFn(de.value.value);
  return [de.value.spec.requestFullscreen, de.value.spec.webkitRequestFullscreen].some(
    (m) => readable(m) && typeof readable(m).value === "function"
  );
}

// Generic safe reference for arbitrary inputs.
function safeGet(obj, key) {
  if (obj == null) return undefined;
  try {
    return obj[key];
  } catch {
    return undefined;
  }
}
function hasRequestFn(target) {
  return (
    typeof safeGet(target, "requestFullscreen") === "function" ||
    typeof safeGet(target, "webkitRequestFullscreen") === "function"
  );
}
function referenceSupport(doc) {
  const enabled =
    safeGet(doc, "fullscreenEnabled") === true || safeGet(doc, "webkitFullscreenEnabled") === true;
  return enabled && hasRequestFn(safeGet(doc, "documentElement"));
}

// A proxy whose every property read throws.
function throwingProxy() {
  return new Proxy(
    {},
    {
      get() {
        throw new Error("throwing proxy");
      },
    }
  );
}

// Creates a button on `doc` (the toggle's document) with a fake DOM to build the element.
function buttonHiddenFor(doc) {
  const toggle = createFullscreenToggle({ doc, announce: () => {} });
  const button = toggle.createButton({ className: "fullscreen-toggle", doc: makeDoc() });
  const hidden = button.hidden === true;
  toggle.destroy();
  return hidden;
}

test("Property 4: Fullscreen_Support detection is total, and the button is hidden exactly when unsupported", () => {
  // Described documents: compare with a reference computed from the description.
  fc.assert(
    fc.property(docSpec, (spec) => {
      const doc = buildDoc(spec);
      const result = hasFullscreenSupport(doc);
      assert.equal(typeof result, "boolean");
      assert.equal(result, expectedFromSpec(spec));
      assert.equal(buttonHiddenFor(doc), !result);
    }),
    { numRuns: 300 }
  );

  // Any input (null, undefined, throwing proxy, fc.anything, described docs):
  // a boolean, no throw, equal to the generic reference predicate.
  const anyDoc = fc.oneof(
    fc.constant(null),
    fc.constant(undefined),
    fc.constant("proxy"),
    fc.anything(),
    docSpec.map(buildDoc)
  );
  fc.assert(
    fc.property(anyDoc, (input) => {
      const doc = input === "proxy" ? throwingProxy() : input;
      const result = hasFullscreenSupport(doc);
      assert.equal(typeof result, "boolean");
      assert.equal(result, referenceSupport(doc));
      if ((typeof doc === "object" && doc !== null) || typeof doc === "function") {
        assert.equal(buttonHiddenFor(doc), !result);
      }
    }),
    { numRuns: 300 }
  );
});
