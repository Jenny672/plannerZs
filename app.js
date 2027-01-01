var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/store.js
var store_exports = {};
__export(store_exports, {
  DEL: () => DEL,
  docs: () => docs,
  emit: () => emit,
  exportAll: () => exportAll,
  flush: () => flush,
  get: () => get,
  getText: () => getText,
  importAll: () => importAll,
  merge3: () => merge3,
  patch: () => patch,
  readLocal: () => readLocal,
  remove: () => remove,
  setText: () => setText,
  startCloud: () => startCloud,
  startLocal: () => startLocal,
  status: () => status,
  sub: () => sub,
  textDirty: () => textDirty,
  uid: () => uid
});
var DEL = /* @__PURE__ */ Symbol("delete");
var docs = /* @__PURE__ */ new Map();
var subs = /* @__PURE__ */ new Set();
var sub = (f) => {
  subs.add(f);
  return () => subs.delete(f);
};
var queued = false;
function emit() {
  if (queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    subs.forEach((f) => f());
  });
}
var get = (id) => docs.get(id) || {};
var uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
var status = { mode: "local", pending: false, fromCache: false, error: "" };
var isMap = (v) => v && typeof v === "object" && !Array.isArray(v);
function merge(t, p) {
  const o = { ...t };
  for (const k in p) {
    if (p[k] === DEL) delete o[k];
    else if (isMap(p[k])) o[k] = merge(isMap(o[k]) ? o[k] : {}, p[k]);
    else o[k] = p[k];
  }
  return o;
}
var backend = null;
function patch(id, p) {
  docs.set(id, merge(docs.get(id) || {}, p));
  backend?.patch(id, p);
  emit();
}
function remove(id) {
  docs.delete(id);
  T.delete(id);
  persistText();
  backend?.remove(id);
  emit();
}
var T = /* @__PURE__ */ new Map();
var textKey = "planner-text-local";
var mark = (n) => String.fromCharCode(57344 + n);
var marks = (l) => l.charCodeAt(0) - 57344;
var pack = (d) => {
  const x = new Set(d.x || []), h2 = new Set(d.h || []);
  return (d.text || "").split("\n").map((l, i) => mark((x.has(i) ? 1 : 0) + (h2.has(i) ? 2 : 0)) + l);
};
var unpack = (a) => ({ text: a.map((l) => l.slice(1)).join("\n"), x: a.flatMap((l, i) => marks(l) & 1 ? [i] : []), h: a.flatMap((l, i) => marks(l) & 2 ? [i] : []) });
var same = (a, b) => (a.text || "") === (b.text || "") && (a.x || []).join() === (b.x || []).join() && (a.h || []).join() === (b.h || []).join();
function matches(a, b) {
  let s = 0;
  while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let e = 0;
  while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++;
  const A = a.slice(s, a.length - e), B = b.slice(s, b.length - e), m = /* @__PURE__ */ new Map();
  for (let i = 0; i < s; i++) m.set(i, i);
  const w = B.length + 1, t = new Uint16Array((A.length + 1) * w);
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--)
    t[i * w + j] = A[i] === B[j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
  for (let i = 0, j = 0; i < A.length && j < B.length; ) {
    if (A[i] === B[j]) m.set(s + i++, s + j++);
    else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) i++;
    else j++;
  }
  for (let i = e; i > 0; i--) m.set(a.length - i, b.length - i);
  return m;
}
function merge3(base, a, b) {
  const O = pack(base), A = pack(a), B = pack(b), ma = matches(O, A), mb = matches(O, B), out = [];
  let o = 0, i = 0, j = 0;
  const eq = (p, q) => p.length === q.length && p.every((l, k) => l === q[k]);
  for (; ; ) {
    let k = o;
    while (k < O.length && !(ma.has(k) && mb.has(k))) k++;
    const end = k >= O.length, ai = end ? A.length : ma.get(k), bj = end ? B.length : mb.get(k);
    const co = O.slice(o, k), ca = A.slice(i, ai), cb = B.slice(j, bj);
    if (eq(ca, cb) || eq(cb, co)) out.push(...ca);
    else if (eq(ca, co)) out.push(...cb);
    else if (ca.length === cb.length && ca.every((l, q) => {
      const u = l.slice(1), v = cb[q].slice(1);
      return u.startsWith(v) || v.startsWith(u);
    }))
      out.push(...ca.map((l, q) => mark(marks(l) | marks(cb[q])) + (l.length >= cb[q].length ? l : cb[q]).slice(1)));
    else {
      const only = (l) => l.slice(1) !== "";
      out.push(...ca, ...cb.filter((l) => only(l) && !ca.includes(l) && !co.includes(l)));
    }
    if (end) break;
    out.push(O[k]);
    o = k + 1;
    i = ai + 1;
    j = bj + 1;
  }
  return unpack(out);
}
var snap = (d) => ({ text: d.text || "", x: d.x || [], h: d.h || [], n: d.n || 0 });
function entry(id) {
  let e = T.get(id);
  if (!e) {
    const b = snap(get(id));
    e = { base: b, cur: { text: b.text, x: b.x, h: b.h }, dirty: false, busy: false };
    T.set(id, e);
  }
  return e;
}
var getText = (id) => entry(id).cur;
function persistText() {
  const o = {};
  T.forEach((e, id) => {
    if (e.dirty) o[id] = { base: e.base, cur: e.cur };
  });
  try {
    Object.keys(o).length ? localStorage.setItem(textKey, JSON.stringify(o)) : localStorage.removeItem(textKey);
  } catch {
  }
}
var timers = /* @__PURE__ */ new Map();
function setText(id, text, x = [], h2 = []) {
  const e = entry(id);
  if (same(e.cur, { text, x, h: h2 })) return;
  e.cur = { text, x, h: h2 };
  e.dirty = true;
  persistText();
  clearTimeout(timers.get(id));
  timers.set(id, setTimeout(() => push(id), 700));
  emit();
}
async function push(id) {
  const e = T.get(id);
  if (!e || !e.dirty || e.busy || !backend) return;
  if (!backend.tx) {
    patch(id, { text: e.cur.text, x: e.cur.x, h: e.cur.h || [], n: e.base.n + 1 });
    e.base = snap(get(id));
    e.dirty = false;
    persistText();
    return;
  }
  if (!navigator.onLine) return;
  e.busy = true;
  try {
    let sent;
    await backend.tx(id, (r) => {
      const rem = snap(r);
      let cur = e.cur;
      if (rem.n !== e.base.n) cur = merge3(e.base, cur, rem);
      sent = { from: e.cur, text: cur.text, x: cur.x, h: cur.h || [], n: rem.n + 1 };
      return { text: sent.text, x: sent.x, h: sent.h, n: sent.n };
    });
    const w = { text: sent.text, x: sent.x, h: sent.h, n: sent.n };
    e.cur = same(e.cur, sent.from) ? { text: w.text, x: w.x, h: w.h } : same(sent.from, w) ? e.cur : merge3(sent.from, e.cur, w);
    e.base = w;
    e.dirty = !same(e.cur, w);
  } catch (err) {
    status.error = err.code || String(err);
  }
  e.busy = false;
  persistText();
  remoteText(id);
  emit();
  if (e.dirty) {
    clearTimeout(timers.get(id));
    timers.set(id, setTimeout(() => push(id), 1200));
  }
}
var flush = () => T.forEach((e, id) => e.dirty && push(id));
var textDirty = () => [...T.values()].some((e) => e.dirty);
function remoteText(id) {
  const e = T.get(id), d = docs.get(id);
  if (!e || e.busy || !d) return;
  const r = snap(d);
  if (r.n <= e.base.n) return;
  e.cur = e.dirty ? merge3(e.base, e.cur, r) : { text: r.text, x: r.x, h: r.h };
  e.base = r;
  e.dirty = !same(e.cur, r);
  persistText();
}
function restoreText() {
  try {
    const o = JSON.parse(localStorage.getItem(textKey) || "{}");
    for (const id in o) T.set(id, { ...o[id], dirty: true, busy: false });
  } catch {
  }
}
if (typeof addEventListener === "function") {
  addEventListener("online", () => {
    flush();
    emit();
  });
  addEventListener("offline", emit);
  addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => document.hidden && flush());
  setInterval(() => textDirty() && flush(), 15e3);
}
var openDB = () => new Promise((ok, no) => {
  const r = indexedDB.open("planner", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("docs");
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function readLocal() {
  const db = await openDB();
  return new Promise((ok, no) => {
    const m = {}, r = db.transaction("docs").objectStore("docs").openCursor();
    r.onsuccess = () => {
      const c = r.result;
      if (c) {
        m[c.key] = c.value;
        c.continue();
      } else ok(m);
    };
    r.onerror = () => no(r.error);
  });
}
async function startLocal() {
  let db = null;
  try {
    const m = await readLocal();
    for (const k in m) docs.set(k, m[k]);
    db = await openDB();
    navigator.storage?.persist?.();
  } catch {
    status.mode = "memory";
  }
  const os = () => db.transaction("docs", "readwrite").objectStore("docs");
  backend = { patch: (id) => db && os().put(docs.get(id), id), remove: (id) => db && os().delete(id) };
  restoreText();
  flush();
  emit();
}
function startCloud(fb, user) {
  status.mode = "cloud";
  textKey = "planner-text-" + user.uid;
  restoreText();
  const conv = (p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v === DEL ? fb.deleteField() : isMap(v) ? conv(v) : v]));
  const col = fb.collection(fb.db, "users", user.uid, "data"), ref = (id) => fb.doc(col, id);
  const fail = (e) => {
    status.error = e.code || String(e);
    emit();
  };
  backend = {
    patch: (id, p) => fb.setDoc(ref(id), conv(p), { merge: true }).catch(fail),
    remove: (id) => fb.deleteDoc(ref(id)).catch(fail),
    tx: (id, f) => fb.runTransaction(fb.db, async (t) => {
      const s = await t.get(ref(id));
      t.set(ref(id), f(s.exists() ? s.data() : {}), { merge: true });
    })
  };
  return new Promise((ok, no) => {
    let ready = false;
    fb.onSnapshot(col, { includeMetadataChanges: true }, (s) => {
      s.docChanges().forEach((c) => {
        if (c.type === "removed") docs.delete(c.doc.id);
        else docs.set(c.doc.id, c.doc.data());
      });
      s.docChanges().forEach((c) => remoteText(c.doc.id));
      status.pending = s.metadata.hasPendingWrites;
      status.fromCache = s.metadata.fromCache;
      if (!s.metadata.fromCache) status.error = "";
      if (!ready && (!s.metadata.fromCache || s.size || !navigator.onLine)) {
        ready = true;
        ok(s);
        setTimeout(flush, 300);
      }
      emit();
    }, (e) => {
      fail(e);
      no(e);
    });
  });
}
function exportAll() {
  const o = {};
  docs.forEach((d, id) => o[id] = d);
  T.forEach((e, id) => {
    if (e.dirty) o[id] = { ...o[id], ...e.cur };
  });
  return o;
}
function importAll(o) {
  for (const id in o) {
    const { text, x, h: h2, n, ...rest } = o[id];
    patch(id, rest);
    if (text !== void 0) {
      setText(id, text, x || [], h2 || []);
    }
  }
}

// src/dom.js
function h(sel, props = {}, ...kids) {
  const [tag, ...cls] = sel.split("."), e = document.createElement(tag || "div");
  if (cls.length) e.className = cls.join(" ");
  for (const k in props) {
    const v = props[k];
    if (v === void 0 || v === null) continue;
    if (k === "style" || k === "dataset") Object.assign(e[k], v);
    else if (k === "vars") for (const q in v) e.style.setProperty(q, v[q]);
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== "role" && k !== "list") e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids.flat(9).filter((k) => k !== null && k !== void 0 && k !== false));
  return e;
}
function icon(d, fill) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("class", "ic");
  s.setAttribute("aria-hidden", "true");
  s.innerHTML = `<path d="${d}"/>` + (fill ? `<path class="f" d="${fill}"/>` : "");
  return s;
}

// src/pad.js
var LH = 32;
var TOP = 8;
var tool = { mode: "type", ink: "ink", size: 1, hl: "hl1", hex: "#8a5cc2" };
var SIZES = { pen: [1.6, 3, 6.5], hl: [10, 18, 30], eraser: [7, 14, 28] };
var desktop = () => matchMedia("(hover:hover) and (pointer:fine)").matches;
var NS = "http://www.w3.org/2000/svg";
var css = (c) => c[0] === "#" ? c : `var(--${c})`;
var enc = (s) => `${s.k}|${s.c}|${s.w}|${s.p.map((v) => Math.round(v * 10) / 10).join(" ")}`;
var dec = (t) => {
  const [k, c, w, p] = t.split("|");
  return { k, c, w: +w, p: p.split(" ").map(Number) };
};
var path = (p) => {
  if (p.length < 4) return `M${p[0]} ${p[1]}h.01`;
  let d = `M${p[0]} ${p[1]}`;
  for (let i = 2; i < p.length - 2; i += 2) d += `Q${p[i]} ${p[i + 1]} ${(p[i] + p[i + 2]) / 2} ${(p[i + 1] + p[i + 3]) / 2}`;
  return d + `L${p[p.length - 2]} ${p[p.length - 1]}`;
};
var box = (p) => {
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
  for (let i = 0; i < p.length; i += 2) {
    a = Math.min(a, p[i]);
    c = Math.max(c, p[i]);
    b = Math.min(b, p[i + 1]);
    d = Math.max(d, p[i + 1]);
  }
  return [a, b, c, d];
};
function strokesOf(page) {
  const m = /* @__PURE__ */ new Map();
  docs.forEach((d, id) => {
    if (id.startsWith("ink_") && d.page === page) for (const s in d.s || {}) m.set(s, [d.s[s], id]);
  });
  return m;
}
function writeInk(page, add2, del) {
  const cur = strokesOf(page), by = {};
  const put = (id, s, v) => (by[id] ||= { page, s: {} }).s[s] = v;
  for (const s of del) {
    const c = cur.get(s);
    if (c && !(s in add2)) put(c[1], s, DEL);
  }
  let chunk = null;
  for (const s in add2) {
    if (cur.has(s)) {
      put(cur.get(s)[1], s, add2[s]);
      continue;
    }
    if (!chunk) {
      docs.forEach((d, id) => {
        if (!chunk && id.startsWith("ink_") && d.page === page && JSON.stringify(d.s || {}).length < 25e4) chunk = id;
      });
      chunk ||= "ink_" + uid();
    }
    put(chunk, s, add2[s]);
  }
  for (const id in by) patch(id, by[id]);
}
var undos = [];
var redos = [];
var canUndo = () => undos.length > 0;
var resetUndo = () => {
  undos = [];
  redos = [];
};
function commit(page, add2, del, rec = true) {
  const cur = strokesOf(page), before = {};
  for (const s of del) if (cur.has(s)) before[s] = cur.get(s)[0];
  for (const s in add2) if (cur.has(s)) before[s] = cur.get(s)[0];
  writeInk(page, add2, del);
  const op = { page, add: before, del: Object.keys(add2).filter((s) => !(s in before)) };
  if (rec) {
    undos.push(op);
    redos = [];
  }
  return op;
}
function recordText(page, before, after, ink, join) {
  const top = undos[undos.length - 1], now = Date.now();
  if (top?.text && top.page === page && !redos.length && (join || top.open || now - top.at < 1e3 && !(after.text.split("\n").length > before.text.split("\n").length) && after.text.length > before.text.length === top.grow)) {
    top.text.after = after;
    top.add = { ...ink, ...top.add };
    top.at = now;
    top.open = false;
  } else undos.push({ page, text: { before, after }, add: ink, del: [], at: now, grow: after.text.length > before.text.length });
  redos = [];
}
function reverse(o) {
  const r = commit(o.page, o.add, o.del, false);
  if (o.text) {
    const cur = getText(o.page), { before, after } = o.text, same2 = cur.text === after.text && cur.x.join() === after.x.join() && (cur.h || []).join() === (after.h || []).join();
    const res = same2 ? before : merge3(after, cur, before);
    setText(o.page, res.text, res.x, res.h);
    r.text = { before: cur, after: getText(o.page) };
  }
  return r;
}
function undo() {
  const o = undos.pop();
  if (o) redos.push(reverse(o));
}
function redo() {
  const o = redos.pop();
  if (o) undos.push(reverse(o));
}
var Pad = class {
  constructor({ id, width, cross = false, full = false, label = "notepad", scroller, onHeight }) {
    Object.assign(this, { id, width, cross, full, scroller, onHeight });
    this.left = cross ? 42 : full ? 20 : 12;
    const svg = (c) => {
      const s = document.createElementNS(NS, "svg");
      s.setAttribute("class", c);
      s.setAttribute("aria-hidden", "true");
      return s;
    };
    this.hl = svg("lay");
    this.ink = svg("lay");
    this.mirror = h("div.mirror", { ariaHidden: "true" });
    this.boxes = h("div.boxes");
    this.ta = h("textarea", { spellcheck: false, ariaLabel: label, autocapitalize: "sentences" });
    this.draw = h("div.draw");
    this.el = h("div.pad" + (full ? ".full" : ""), {}, this.hl, this.mirror, this.ink, this.ta, this.draw, this.boxes);
    this.el.style.width = width + "px";
    for (const e of [this.mirror, this.ta]) e.style.padding = `${TOP}px 12px 0 ${this.left}px`;
    this.tops = [];
    this.lines = [""];
    this.x = /* @__PURE__ */ new Set();
    this.heads = /* @__PURE__ */ new Set();
    this.paths = /* @__PURE__ */ new Map();
    this.ta.addEventListener("input", (e) => {
      if (e.inputType === "insertLineBreak") this.keepIndent();
      this.typed();
    });
    if (full) this.ta.addEventListener("keydown", (e) => {
      if (e.key === "Tab" && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        this.indent(e.shiftKey ? -1 : 1);
      }
    });
    this.ta.addEventListener("blur", () => {
      const t = this.ta.value.replace(/\n+$/, "");
      if (t !== this.ta.value) {
        const top = undos[undos.length - 1], was = this.ta.value;
        this.ta.value = t;
        this.typed(false);
        if (top?.text && top.page === this.id && top.text.after.text === was) top.text.after = getText(this.id);
      }
    });
    this.ta.addEventListener("beforeinput", (e) => {
      if (e.inputType === "historyUndo" || e.inputType === "historyRedo") {
        e.preventDefault();
        e.inputType === "historyUndo" ? undo() : redo();
      }
    });
    this.ta.addEventListener("click", (e) => this.clickBelow(e));
    this.bindDraw();
  }
  scale() {
    return this.el.getBoundingClientRect().width / this.width || 1;
  }
  /* ---- text ---- */
  indent(dir) {
    const t = this.ta, v = t.value;
    let a = t.selectionStart, z = t.selectionEnd;
    const from = v.lastIndexOf("\n", a - 1) + 1, end = v.indexOf("\n", z) < 0 ? v.length : v.indexOf("\n", z);
    const old = v.slice(from, end).split("\n"), neu = old.map((l) => dir > 0 ? l.match(/^\t*/)[0].length < 5 ? "	" + l : l : l.replace(/^(\t| {1,8})/, ""));
    const first = neu[0].length - old[0].length, all = neu.join("\n").length - (end - from);
    if (!first && !all) return;
    t.value = v.slice(0, from) + neu.join("\n") + v.slice(end);
    t.setSelectionRange(Math.max(from, a + first), Math.max(from, z + all));
    this.typed();
  }
  keepIndent() {
    const t = this.ta, p = t.selectionStart, s = t.value.lastIndexOf("\n", p - 2) + 1, prev = t.value.slice(s, p - 1), ws = prev.match(/^[\t ]*/)[0];
    if (!ws) return;
    if (prev.trim()) t.setRangeText(ws, p, p, "end");
    else t.setRangeText("", s, p, "end");
  }
  typed(rec = true, join = false) {
    const before = getText(this.id);
    let moved = {};
    const old = this.lines, neu = this.ta.value.split("\n"), oldTops = this.tops;
    let p = 0;
    while (p < old.length && p < neu.length && old[p] === neu[p]) p++;
    let s = 0;
    while (s < old.length - p && s < neu.length - p && old[old.length - 1 - s] === neu[neu.length - 1 - s]) s++;
    const carry = (o) => {
      const x2 = /* @__PURE__ */ new Set();
      o.forEach((i) => {
        if (i < p) x2.add(i);
        else if (i >= old.length - s) x2.add(i + neu.length - old.length);
        else if (i < neu.length - s && neu[i].trim()) x2.add(i);
      });
      return x2;
    };
    const x = carry(this.x), heads = carry(this.heads);
    const split = old.length - s - p === 1 && neu.length - s - p === 2 && [neu[p + 1], neu[p + 1].trimStart()].some((l) => old[p] === neu[p] + l) && neu[p + 1].length > neu[p].length;
    if (split) {
      for (const q of [x, heads]) if (q.delete(p)) q.add(p + 1);
    }
    this.x = x;
    this.heads = heads;
    this.lines = neu;
    this.layout();
    if (split) {
      const dy = this.tops[p + 1] - oldTops[p];
      if (dy) moved = this.shift(oldTops[p] - 4, dy);
    } else if (s && neu.slice(-s).some((l) => l.trim())) {
      const from = oldTops[old.length - s], dy = this.tops[neu.length - s] - from;
      if (dy) moved = this.shift(from - 4, dy);
    }
    const after = this.now();
    if (rec) recordText(this.id, before, after, moved, join);
    setText(this.id, after.text, after.x, after.h);
    this.showCaret();
  }
  now() {
    const up = (s) => [...s].sort((a, b) => a - b);
    return { text: this.ta.value, x: up(this.x), h: up(this.heads) };
  }
  shift(from, dy) {
    const add2 = {};
    this.paths.forEach((o, sid) => {
      const b = box(o.s.p);
      if ((b[1] + b[3]) / 2 >= from) add2[sid] = enc({ ...o.s, p: o.s.p.map((v, i) => i % 2 ? v + dy : v) });
    });
    return Object.keys(add2).length ? commit(this.id, add2, [], false).add : {};
  }
  layout() {
    const m = this.mirror;
    while (m.children.length > this.lines.length) m.lastChild.remove();
    while (m.children.length < this.lines.length) m.append(h("div"));
    this.lines.forEach((l, i) => {
      const d = m.children[i];
      const t = l || "\u200B";
      if (d.textContent !== t) {
        const w = t.match(/^[\t ]*/)[0].length;
        d.replaceChildren(t.slice(0, w), h("span", {}, t.slice(w)));
      }
      d.classList.toggle("x", this.x.has(i));
      d.classList.toggle("hd", this.heads.has(i));
    });
    this.tops = [...m.children].map((d) => d.offsetTop);
    this.textBottom = m.lastChild.offsetTop + m.lastChild.offsetHeight;
    if (this.cross) {
      const want = this.lines.flatMap((l, i) => l.trim() && !this.heads.has(i) ? [i] : []), b = this.boxes;
      while (b.children.length > want.length) b.lastChild.remove();
      while (b.children.length < want.length) b.append(h("button.cross", { type: "button", role: "checkbox", onpointerdown: (e) => e.preventDefault(), onclick: (e) => this.toggle(+e.currentTarget.dataset.i) }, h("i")));
      want.forEach((i, k) => {
        const q = b.children[k];
        q.dataset.i = i;
        q.style.top = this.tops[i] + "px";
        q.setAttribute("aria-checked", this.x.has(i));
        q.setAttribute("aria-label", "cross out: " + this.lines[i]);
      });
    }
    this.size();
  }
  toggle(i) {
    this.marked(() => this.x.has(i) ? this.x.delete(i) : this.x.add(i));
  }
  highlight() {
    const t = this.ta, at = (p) => t.value.slice(0, p).split("\n").length - 1, rows = [];
    for (let i = at(t.selectionStart); i <= at(t.selectionEnd); i++) if (this.lines[i]?.trim()) rows.push(i);
    if (!rows.length) return false;
    const off = rows.every((i) => this.heads.has(i));
    this.marked(() => rows.forEach((i) => {
      if (off) this.heads.delete(i);
      else {
        this.heads.add(i);
        this.x.delete(i);
      }
    }));
    return true;
  }
  marked(change, add2 = {}) {
    const before = getText(this.id);
    change();
    this.layout();
    const after = this.now();
    undos.push({ page: this.id, text: { before, after }, add: add2, del: [] });
    redos = [];
    setText(this.id, after.text, after.x, after.h);
  }
  /* highlighter drawn on this page before it became text only: turn it into highlighted lines */
  adoptInk() {
    const rows = [], gone = [];
    this.paths.forEach((o, sid) => {
      if (o.s.k !== "h") return;
      const b = box(o.s.p), y = (b[1] + b[3]) / 2;
      const i = this.lines.findIndex((l, k) => l.trim() && y >= this.tops[k] && y < (this.tops[k + 1] ?? this.textBottom));
      if (i >= 0) {
        rows.push(i);
        gone.push(sid);
      }
    });
    if (!gone.length) return;
    const ink = commit(this.id, {}, gone, false).add;
    this.marked(() => rows.forEach((i) => {
      this.heads.add(i);
      this.x.delete(i);
    }), ink);
  }
  clearInk() {
    commit(this.id, {}, [...this.paths.keys()]);
  }
  inkBottom() {
    let b = 0;
    this.paths.forEach((o) => b = Math.max(b, box(o.s.p)[3] + o.s.w / 2));
    return b;
  }
  size() {
    const c = Math.max(this.textBottom || 0, this.inkBottom()), view2 = this.scroller ? this.scroller.clientHeight / this.scale() : 600;
    const H = this.full ? Math.max(view2 - 2, c + view2 * 0.6) : Math.max(LH * 2 + TOP * 2, c + TOP + (tool.mode === "type" ? 0 : LH * 2));
    if (Math.abs(H - this.H) < 0.5) return;
    this.H = H;
    this.el.style.height = H + "px";
    this.onHeight?.();
  }
  clickBelow(e) {
    const y = (e.clientY - this.el.getBoundingClientRect().top) / this.scale();
    if (y <= this.textBottom || !this.full) return;
    const add2 = Math.floor((y - this.textBottom) / LH) + (this.ta.value ? 1 : 0);
    if (add2 < 1) return;
    this.ta.value += "\n".repeat(add2);
    this.ta.setSelectionRange(this.ta.value.length, this.ta.value.length);
    this.typed();
    undos[undos.length - 1].open = true;
  }
  showCaret() {
    if (document.activeElement !== this.ta || !this.scroller) return;
    const pos = this.ta.selectionEnd, i = this.ta.value.slice(0, pos).split("\n").length - 1, off = pos - (this.ta.value.lastIndexOf("\n", pos - 1) + 1);
    const [w, q] = this.mirror.children[i]?.childNodes || [];
    if (!q) return;
    const n = off < w.length || !q.firstChild ? w : q.firstChild, r = document.createRange();
    r.setStart(n, Math.min(n === w ? off : off - w.length, n.length));
    r.collapse(true);
    let b = r.getBoundingClientRect();
    if (!b.height) b = this.mirror.children[i].getBoundingClientRect();
    const v = this.scroller.getBoundingClientRect();
    if (b.bottom > v.bottom - 24) this.scroller.scrollTop += b.bottom - v.bottom + 48;
    else if (b.top < v.top + 4) this.scroller.scrollTop -= v.top + 24 - b.top;
  }
  /* ---- pull in whatever the store holds ---- */
  sync() {
    const t = getText(this.id);
    if (t.text !== this.ta.value || t.x.join() !== this.now().x.join() || (t.h || []).join() !== this.now().h.join() || !this.tops.length) {
      const o = this.ta.value, n = t.text;
      if (o !== n) {
        const foc = document.activeElement === this.ta;
        let a = this.ta.selectionStart, z = this.ta.selectionEnd;
        let p = 0;
        while (p < o.length && o[p] === n[p]) p++;
        const mv = (v) => v <= p ? v : Math.max(p, v + n.length - o.length);
        this.ta.value = n;
        if (foc) this.ta.setSelectionRange(mv(a), mv(z));
      }
      this.lines = n.split("\n");
      this.x = new Set(t.x);
      this.heads = new Set(t.h || []);
      this.layout();
    }
    const cur = strokesOf(this.id);
    this.paths.forEach((o, sid) => {
      if (!cur.has(sid)) {
        o.el.remove();
        this.paths.delete(sid);
      }
    });
    cur.forEach(([v], sid) => {
      const o = this.paths.get(sid);
      if (o?.v === v) return;
      const s = dec(v), el = o?.el || this.mk(s);
      el.setAttribute("d", path(s.p));
      this.paths.set(sid, { v, s, el });
    });
    this.size();
  }
  mk(s) {
    const e = document.createElementNS(NS, "path");
    e.style.stroke = css(s.c);
    e.setAttribute("stroke-width", s.w);
    (s.k === "h" ? this.hl : this.ink).append(e);
    return e;
  }
  /* ---- drawing ---- */
  bindDraw() {
    const d = this.draw, ptr = /* @__PURE__ */ new Map();
    let live = null, pan = null;
    const pt = (e) => {
      const r = this.el.getBoundingClientRect(), k = this.width / r.width;
      return [(e.clientX - r.left) * k, (e.clientY - r.top) * k];
    };
    const cancel = () => {
      if (live?.el) live.el.remove();
      if (live?.er) {
        live.er.forEach((x) => x.el.remove());
        live = null;
        this.paths.forEach((o) => o.el.style.display = "");
      }
      live = null;
    };
    d.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button) return;
      e.preventDefault();
      ptr.set(e.pointerId, e.clientY);
      try {
        d.setPointerCapture(e.pointerId);
      } catch {
      }
      if (e.pointerType === "touch" && ptr.size > 1) {
        cancel();
        pan = true;
        return;
      }
      if (pan) return;
      if (desktop() && document.activeElement !== this.ta) this.ta.focus({ preventScroll: true });
      const [x, y] = pt(e);
      if (tool.mode === "eraser") {
        live = { id: e.pointerId, er: /* @__PURE__ */ new Map(), gone: /* @__PURE__ */ new Set(), last: [x, y] };
        this.erase(live, x, y);
      } else {
        const hl = tool.mode === "hl", s = { k: hl ? "h" : "p", c: hl ? tool.hl : tool.ink === "custom" ? tool.hex : tool.ink, w: SIZES[hl ? "hl" : "pen"][tool.size], p: [x, y] };
        live = { id: e.pointerId, s, el: this.mk(s) };
        live.el.setAttribute("d", path(s.p));
      }
    });
    d.addEventListener("pointermove", (e) => {
      if (!ptr.has(e.pointerId)) return;
      if (pan) {
        const dy = (e.clientY - ptr.get(e.pointerId)) / ptr.size;
        ptr.set(e.pointerId, e.clientY);
        this.scroller.scrollTop -= dy;
        return;
      }
      if (live?.id !== e.pointerId) return;
      const ev = e.getCoalescedEvents?.() || [];
      for (const c of ev.length ? ev : [e]) {
        const [x, y] = pt(c);
        if (live.er) {
          this.erase(live, x, y);
          continue;
        }
        const p = live.s.p;
        if (Math.hypot(x - p[p.length - 2], y - p[p.length - 1]) > 1.3) p.push(x, y);
      }
      if (live.s) live.el.setAttribute("d", path(live.s.p));
    });
    const up = (e) => {
      if (!ptr.delete(e.pointerId)) return;
      if (pan) {
        if (!ptr.size) pan = null;
        return;
      }
      if (live?.id !== e.pointerId) return;
      const l = live;
      if (e.type === "pointercancel") return cancel();
      live = null;
      if (l.er) {
        const add2 = {};
        l.er.forEach((o, sid) => {
          add2[sid] = enc(o.s);
          o.el.remove();
        });
        if (l.gone.size) commit(this.id, add2, [...l.gone].filter((s) => this.paths.has(s)));
      } else {
        const sid = uid(), v = enc(l.s);
        this.paths.set(sid, { v, s: l.s, el: l.el });
        commit(this.id, { [sid]: v }, []);
        this.size();
      }
    };
    d.addEventListener("pointerup", up);
    d.addEventListener("pointercancel", up);
  }
  erase(l, x1, y1) {
    const [x0, y0] = l.last;
    l.last = [x1, y1];
    const R = SIZES.eraser[tool.size], L = Math.hypot(x1 - x0, y1 - y0) ** 2;
    const hit = (x, y, r) => {
      const t = L ? Math.max(0, Math.min(1, ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / L)) : 0;
      return Math.hypot(x - x0 - t * (x1 - x0), y - y0 - t * (y1 - y0)) < r;
    };
    const work = (o, sid, own) => {
      const r = R + o.s.w / 2, b = box(o.s.p);
      if (Math.max(x0, x1) + r < b[0] || Math.min(x0, x1) - r > b[2] || Math.max(y0, y1) + r < b[1] || Math.min(y0, y1) - r > b[3]) return;
      const p = o.s.p, runs = [];
      let run = [], any = false;
      const feed = (x, y) => {
        if (hit(x, y, r)) {
          any = true;
          if (run.length) runs.push(run);
          run = [];
        } else run.push(x, y);
      };
      feed(p[0], p[1]);
      for (let i = 2; i < p.length; i += 2) {
        const n = Math.ceil(Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]) / 2.5) || 1;
        for (let k = 1; k <= n; k++) feed(p[i - 2] + (p[i] - p[i - 2]) * k / n, p[i - 1] + (p[i + 1] - p[i - 1]) * k / n);
      }
      if (!any) return;
      if (run.length) runs.push(run);
      if (own) {
        o.el.remove();
        l.er.delete(sid);
      } else {
        o.el.style.display = "none";
        l.gone.add(sid);
      }
      for (const q of runs) if (q.length > 2) {
        const s = { ...o.s, p: q }, el = this.mk(s);
        el.setAttribute("d", path(q));
        l.er.set(uid(), { s, el });
      }
    };
    [...l.er].forEach(([sid, o]) => work(o, sid, true));
    this.paths.forEach((o, sid) => {
      if (!l.gone.has(sid)) work(o, sid, false);
    });
  }
  /* ---- whole-page operations ---- */
  empty() {
    return !this.ta.value.trim() && !this.paths.size;
  }
  clearCrossed() {
    const idx = [...this.x].sort((a, b) => b - a);
    idx.forEach((i, k) => {
      const l = [...this.lines];
      l.splice(i, 1);
      this.ta.value = l.join("\n");
      this.typed(true, k > 0);
    });
  }
  append(text, x, strokes, heads = []) {
    let start = 0, dy = 0;
    if (!this.empty()) {
      const bottom = Math.max(this.textBottom, this.inkBottom()), t = this.ta.value.replace(/\n+$/, "");
      this.ta.value = t;
      this.lines = t.split("\n");
      this.layout();
      const gap = Math.max(1, Math.ceil((bottom - this.textBottom) / LH) + 1);
      start = this.lines.length + gap;
      dy = this.textBottom + gap * LH - TOP;
      text = t + "\n".repeat(gap + 1) + text;
    }
    const nx = [...this.x, ...x.map((i) => i + start)];
    setText(this.id, text, nx, [...this.heads, ...heads.map((i) => i + start)]);
    const add2 = {};
    strokes.forEach(([v], sid) => {
      const s = dec(v);
      add2[sid] = enc({ ...s, p: s.p.map((q, i) => i % 2 ? q + dy : q) });
    });
    if (strokes.size) writeInk(this.id, add2, []);
  }
};

// src/app.js
var $ = (s) => document.querySelector(s);
var W = 440;
var DATEW = 92;
var MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
var MONL = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
var WD = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
var iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
var toD = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
};
var add = (s, n) => {
  const d = toD(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};
var diff = (a, b) => Math.round((toD(b) - toD(a)) / 864e5);
var nice = (s) => {
  const d = toD(s);
  return `${MON[d.getMonth()]} ${d.getDate()}`;
};
var today = () => {
  const d = /* @__PURE__ */ new Date();
  d.setHours(d.getHours() - (set().start ?? 4));
  return iso(d);
};
var set = () => get("settings");
var THEMES = {
  spring: { name: "spring revival", c: ["#939c81", "#b8bd9f", "#b3b8bc", "#baaf9d", "#ebebe1"] },
  valentine: { name: "lovely valentine", c: ["#cc8bae", "#f6bdd6", "#dccbed", "#e9d3c6", "#fee5eb"] }
};
var themes = () => ({ ...THEMES, ...Object.fromEntries(Object.entries(set().themes || {}).filter(([, t]) => t?.c)) });
var lum = (c) => {
  const v = [1, 3, 5].map((i) => parseInt(c.substr(i, 2), 16) / 255).map((u) => u <= 0.03928 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4);
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
};
var on = (c) => lum(c) > 0.2 ? "#262622" : "#ffffff";
function applyTheme() {
  const t = themes()[set().theme] || THEMES.spring, dark = !!set().dark, r = document.documentElement;
  r.dataset.dark = dark ? "1" : "";
  ["a", "b", "c", "d", "e"].forEach((k, i) => {
    r.style.setProperty("--" + k, t.c[i]);
    r.style.setProperty("--on-" + k, on(t.c[i]));
  });
  $("meta[name=theme-color]").content = dark ? "#2a2a2a" : "#ffffff";
  try {
    localStorage.setItem("planner-look", JSON.stringify({ c: t.c, dark }));
  } catch {
  }
}
var wallId = () => "wall_" + (themes()[set().theme] ? set().theme : "spring");
var wallNow = "";
function applyWall() {
  const w = get(wallId()), e = $("#wall"), key = w.img ? wallId() + w.at : "";
  if (key !== wallNow) {
    wallNow = key;
    e.style.backgroundImage = w.img ? `url("${w.img}")` : "";
  }
  e.hidden = !w.img;
  e.style.opacity = w.o ?? 0.6;
  e.classList.toggle("repeat", !!w.rep);
}
function chooseWall() {
  const id = wallId(), i = h("input", { type: "file", accept: "image/*", onchange: async () => {
    const url = URL.createObjectURL(i.files[0]), im = new Image();
    im.src = url;
    try {
      await im.decode();
      let img = "", side = 2200, q = 0.86;
      do {
        const k = Math.min(1, side / Math.max(im.naturalWidth, im.naturalHeight)), c = h("canvas", { width: Math.max(1, Math.round(im.naturalWidth * k)), height: Math.max(1, Math.round(im.naturalHeight * k)) }), g = c.getContext("2d");
        g.fillStyle = "#fff";
        g.fillRect(0, 0, c.width, c.height);
        g.drawImage(im, 0, 0, c.width, c.height);
        img = c.toDataURL("image/jpeg", q);
        side *= 0.85;
        q = Math.max(0.7, q - 0.04);
      } while (img.length > 85e4);
      patch(id, { img, at: Date.now() });
    } catch {
      toast("that image could not be opened. try a jpg or png.");
    }
    URL.revokeObjectURL(url);
  } });
  i.click();
}
function wallSettings() {
  const id = wallId(), w = get(id), pc = (v) => Math.round(v * 100) + "%", out = h("b", {}, pc(w.o ?? 0.6));
  return h(
    "section.desk",
    {},
    h("h2", {}, "wallpaper"),
    h("p.hint", {}, "sits behind the planner on your laptop. each theme has its own."),
    h("div.row", {}, btn(w.img ? "change image" : "choose an image", chooseWall), w.img && btn("remove", () => {
      const old = { ...w };
      remove(id);
      toast("wallpaper removed", "undo", () => patch(id, old));
    })),
    w.img && h("label.opac", {}, "opacity", h("input", { type: "range", min: 5, max: 100, value: Math.round((w.o ?? 0.6) * 100), oninput: (e) => {
      $("#wall").style.opacity = e.target.value / 100;
      out.textContent = e.target.value + "%";
    }, onchange: (e) => {
      patch(id, { o: e.target.value / 100 });
      e.target.blur();
    } }), out),
    w.img && h("label.check", {}, h("input", { type: "checkbox", checked: !!w.rep, dataset: { k: "rep" }, onchange: (e) => patch(id, { rep: e.target.checked }) }), "repeat it as a pattern")
  );
}
var btn = (label, onclick, o = {}) => h("button.btn" + (o.cls || ""), { type: "button", onclick, ...o.p }, o.icon && icon(o.icon), label);
var toastT;
function toast(msg, act, fn) {
  const t = $("#toast");
  t.replaceChildren(h("span", {}, msg), act ? btn(act, () => {
    t.hidden = true;
    fn();
  }) : "");
  t.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => t.hidden = true, 7e3);
}
function ask(title, body, actions) {
  const d = h(
    "dialog",
    { ariaLabel: title, onclose: () => d.remove(), onclick: (e) => e.target === d && d.close() },
    h(
      "form",
      { method: "dialog", onsubmit: (e) => {
        e.preventDefault();
        d.querySelector(".go")?.click();
      } },
      h("h2", {}, title),
      body,
      h("div.row.end", {}, btn("cancel", () => d.close()), actions.map(([l, f, c]) => btn(l, () => {
        if (f() !== false) d.close();
      }, { cls: c || "" })))
    )
  );
  document.body.append(d);
  d.showModal();
  return d;
}
var I = {
  tracker: "M3 4h18v16H3zM3 9.3h18M3 14.6h18M9 4v16M15 4v16",
  todo: "M4 3h16v18H4zM8 9h8M8 14h5",
  dates: "M3 6h18v15H3zM3 11h18M7.5 3v5M12 3v5M16.5 3v5",
  projects: "M4 4h16v16H4z",
  settings: "M10.11 4.95L10.44 2.12L13.56 2.12L13.89 4.95L15.65 5.68L17.88 3.91L20.09 6.12L18.32 8.35L19.05 10.11L21.88 10.44L21.88 13.56L19.05 13.89L18.32 15.65L20.09 17.88L17.88 20.09L15.65 18.32L13.89 19.05L13.56 21.88L10.44 21.88L10.11 19.05L8.35 18.32L6.12 20.09L3.91 17.88L5.68 15.65L4.95 13.89L2.12 13.56L2.12 10.44L4.95 10.11L5.68 8.35L3.91 6.12L6.12 3.91L8.35 5.68zM15.2 12a3.2 3.2 0 1 1-6.4 0a3.2 3.2 0 1 1 6.4 0z",
  pencil: "M4 20l1-5L16 4l4 4L9 19zM13.500 6.500l4 4",
  stats: "M4 20V11M10 20V4M16 20v-6M21 20H3",
  plus: "M12 5v14M5 12h14",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  up: "M12 20V5M6 11l6-6 6 6",
  down: "M12 4v15M6 13l6 6 6-6",
  x: "M5 5l14 14M19 5L5 19",
  type: "M5 5h14M12 5v14M5 5v3M19 5v3M9 19h6",
  hl: "M8 13l7-9 5 4-7 9zM8 13l-1 5 6-1M4 21h9",
  eraser: "M9 19l-5-5L14 4l6 6-9 9zM8.500 9.500l6 6M9 19h11",
  undo: "M9 4L3 10l6 6M3 10h17v9h-9",
  trash: "M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7"
};
I.drop = "M12 3C9 8 6 11.500 6 15a6 6 0 0 0 12 0c0-3.500-3-7-6-12z";
I.moon = "M16 3.500A9 9 0 1 0 20.500 16 8 8 0 0 1 16 3.500z";
I.indent = "M3 5h18M11 12h10M3 19h18M3 9l4 3-4 3";
I.outdent = "M3 5h18M11 12h10M3 19h18M7 9l-4 3 4 3";
I.sun = "M16 12a4 4 0 1 1-8 0a4 4 0 1 1 8 0zM12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300l1.800 1.800M16.900 16.900l1.800 1.800M5.300 18.700l1.800-1.800M16.900 7.100l1.800-1.800";
I.sleep = "M3 11h8L3 20h8M13 4h7l-7 8h7";
var INSIDE = ["period", "sleep", "dreams", "diary"];
var TABS = [["tracker", "tracker"], ["todo", "to-dos"], ["dates", "dates"], ["projects", "projects"], ["settings", "settings"]];
var view = "tracker";
var pads = /* @__PURE__ */ new Map();
var rendered = "";
var main = $("#main");
function go(v) {
  document.activeElement?.blur?.();
  view = v;
  pads = /* @__PURE__ */ new Map();
  if (v === "todo") tool.mode = document.body.dataset.mode = "type";
  resetUndo();
  rendered = "";
  stats = false;
  edit = false;
  theming = null;
  firstScroll = true;
  try {
    sessionStorage.setItem("planner-view", v);
  } catch {
  }
  main.scrollTop = 0;
  $("#toast").hidden = true;
  render();
}
function nav() {
  $("#nav").replaceChildren(...TABS.map(([k, l]) => h("button", { type: "button", ariaCurrent: view === k || k === "settings" && INSIDE.includes(view) ? "page" : null, onclick: () => go(k) }, icon(I[k]), h("span", {}, l))));
}
function render() {
  applyTheme();
  applyWall();
  if (rendered !== view) {
    nav();
    main.className = view;
  }
  ({ tracker: drawTracker, todo: () => drawPage("page_todo", true), projects: () => drawPage("page_projects", false), dates: () => drawList(LISTS.dates), dreams: () => drawList(LISTS.dreams), diary: () => drawList(LISTS.diary), period: drawPeriod, sleep: drawSleep, settings: drawSettings })[view]();
  rendered = view;
}
function swap(...kids) {
  const a = document.activeElement;
  if (rendered === view && (down || main.contains(a) && /INPUT|SELECT/.test(a.tagName) && a.type !== "checkbox")) {
    stale = true;
    return false;
  }
  stale = false;
  const k = a?.dataset?.k;
  $("#tools").replaceChildren();
  main.replaceChildren(...kids.flat().filter(Boolean));
  if (k) main.querySelector(`[data-k="${CSS.escape(k)}"]`)?.focus({ preventScroll: true });
  return true;
}
var stale = false;
var down = false;
var laterT;
var later = () => {
  clearTimeout(laterT);
  laterT = setTimeout(() => {
    if (stale && !down) render();
  }, 120);
};
main.addEventListener("focusout", later);
document.addEventListener("pointerdown", () => down = true, true);
document.addEventListener("click", () => {
  down = false;
  later();
}, true);
for (const t of ["pointerup", "pointercancel"]) document.addEventListener(t, () => setTimeout(() => {
  down = false;
  later();
}, 60), true);
var force = () => {
  rendered = "";
  render();
};
function toolbar(onTrash) {
  const m = tool.mode, setM = (k) => () => {
    tool.mode = k;
    modeChanged(onTrash);
  };
  const t = (k, l, ic) => h("button.tool", { type: "button", ariaPressed: String(m === k), onpointerdown: (e) => desktop() && e.preventDefault(), onclick: setM(k) }, icon(I[ic]), h("span", {}, l));
  const small = (l, ic, f, dis) => h("button.tool.sq", { type: "button", ariaLabel: l, title: l, disabled: !!dis, onpointerdown: (e) => e.preventDefault(), onclick: f }, icon(I[ic]));
  const pick = (cur, v, l, col, f) => h("button.sw", { type: "button", ariaLabel: l, title: l, ariaPressed: String(cur === v), vars: { "--sw": col }, onpointerdown: (e) => desktop() && e.preventDefault(), onclick: () => {
    f(v);
    toolbar(onTrash);
  } });
  let extra = null;
  if (m !== "type") {
    const key = m === "pen" ? "pen" : m;
    extra = h(
      "div.row.sub",
      {},
      m === "pen" && [
        pick(tool.ink, "ink", "black", "var(--ink)", (v) => tool.ink = v),
        pick(tool.ink, "navy", "dark blue", "var(--navy)", (v) => tool.ink = v),
        pick(tool.ink, "red", "red", "var(--red)", (v) => tool.ink = v),
        pick(tool.ink, "custom", "any colour", tool.hex, (v) => {
          sliders = tool.ink !== "custom" || !sliders;
          tool.ink = v;
        })
      ],
      m === "hl" && [["hl1", "yellow"], ["hl2", "pink"], ["hl3", "green"], ["hl4", "blue"]].map(([v, l]) => pick(tool.hl, v, l + " highlighter", `var(--${v})`, (x) => tool.hl = x)),
      h("span.gap"),
      [0, 1, 2].map((i) => h("button.dot", { type: "button", ariaLabel: ["small", "medium", "large"][i], ariaPressed: String(tool.size === i), onpointerdown: (e) => desktop() && e.preventDefault(), onclick: () => {
        tool.size = i;
        toolbar(onTrash);
      } }, h("i", { style: { width: [5, 9, 15][i] + "px", height: [5, 9, 15][i] + "px" } })))
    );
  }
  let edits = null;
  if (m === "type" && (view === "todo" || view === "projects")) {
    const go2 = (d) => () => {
      const p = pads.values().next().value;
      if (document.activeElement !== p.ta) p.ta.focus({ preventScroll: true });
      p.indent(d);
    };
    const b = (l, ic, d) => h("button.tool.in", { type: "button", onpointerdown: (e) => e.preventDefault(), onclick: go2(d) }, icon(I[ic]), h("span", {}, l));
    edits = [b("indent", "indent", 1), b("move back", "outdent", -1)];
    if (view === "projects") extra = h("div.row.sub", {}, edits);
    else edits.push(h("button.tool.in", { type: "button", onpointerdown: (e) => e.preventDefault(), onclick: () => {
      const p = pads.values().next().value;
      if (document.activeElement !== p.ta) p.ta.focus({ preventScroll: true });
      if (!p.highlight()) toast("put the cursor on a line first");
    } }, icon(I.hl), h("span", {}, "highlight")));
  }
  $("#tools").replaceChildren(
    h(
      "div.row",
      {},
      view === "todo" ? edits : [t("type", "type", "type"), t("pen", "brush", "pencil"), t("hl", "highlight", "hl"), t("eraser", "eraser", "eraser")],
      h("span.gap"),
      small("undo", "undo", undo, !canUndo()),
      onTrash && small("throw this page away", "trash", onTrash)
    ),
    extra || "",
    m === "pen" && tool.ink === "custom" && sliders ? colorSliders(onTrash) : ""
  );
  document.body.dataset.mode = m;
}
var sliders = false;
var curTrash = null;
function colorSliders() {
  let [H, s, l] = toHsl(tool.hex);
  const bars = ["colour", "strength", "brightness"].map((n, i) => h("input", { type: "range", ariaLabel: n, min: 0, max: [360, 100, 95][i], value: [H, s, l][i], className: "cs" + i, oninput: (e) => {
    const v = +e.target.value;
    if (i === 0) H = v;
    if (i === 1) s = v;
    if (i === 2) l = v;
    paint();
  } }));
  const wrap = h("div.sliders", {}, bars);
  const paint = () => {
    tool.hex = toHex(H, s, l);
    wrap.style.setProperty("--h", H);
    wrap.style.setProperty("--s", s + "%");
    wrap.style.setProperty("--l", l + "%");
    document.querySelector('#tools .sw[aria-label="any colour"]')?.style.setProperty("--sw", tool.hex);
    try {
      localStorage.setItem("planner-hex", tool.hex);
    } catch {
    }
  };
  paint();
  return wrap;
}
var toHex = (H, s, l) => {
  s /= 100;
  l /= 100;
  const a = s * Math.min(l, 1 - l), f = (n) => {
    const k = (n + H / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0");
  };
  return "#" + f(0) + f(8) + f(4);
};
var toHsl = (x) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(x.substr(i, 2), 16) / 255), M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2, d = M - m;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  const H = !d ? 0 : M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [Math.round(H * 60), Math.round(s * 100), Math.round(l * 100)];
};
var lastPad = null;
function modeChanged() {
  toolbar(curTrash);
  pads.forEach((p) => p.size());
  if (!desktop() && tool.mode !== "type") document.activeElement?.blur?.();
}
document.addEventListener("focusin", (e) => {
  pads.forEach((p) => {
    if (p.ta === e.target) lastPad = p;
  });
});
document.addEventListener("keydown", (e) => {
  if (!pads.size || document.querySelector("dialog[open]")) return;
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (mod && !e.altKey && (k === "z" || k === "y")) {
    e.preventDefault();
    k === "y" || e.shiftKey ? redo() : undo();
    return;
  }
  const a = document.activeElement;
  if (desktop() && !mod && !e.altKey && e.key.length === 1 && (a === document.body || a === main || a.closest("#tools") && e.key !== " ")) {
    const p = pads.has(lastPad?.id) ? lastPad : pads.values().next().value;
    if (!p) return;
    const fresh = document.activeElement !== p.ta && !p.touched;
    p.ta.focus({ preventScroll: true });
    if (fresh) {
      p.touched = true;
      p.ta.setSelectionRange(p.ta.value.length, p.ta.value.length);
    }
  }
});
var sheet;
var holder;
var SMALL = 0.9;
function fit() {
  if (!sheet?.isConnected) return;
  const cw = holder.clientWidth, s = Math.min(cw / W, SMALL), list = view in LISTS, w = list ? cw / s : W, left = list ? 0 : (cw - W * s) / 2;
  sheet.style.width = w + "px";
  sheet.style.left = left + "px";
  sheet.classList.toggle("wide", w > 500);
  holder.classList.toggle("framed", left > 1);
  sheet.style.transform = `scale(${s})`;
  holder.style.height = sheet.offsetHeight * s + "px";
}
function mkSheet(...kids) {
  sheet = h("div.sheet", { style: { width: W + "px" } }, kids);
  holder = h("div.holder", {}, sheet);
  return holder;
}
new ResizeObserver(() => {
  fit();
  pads.forEach((p) => p.size());
}).observe(main);
function drawPage(id, cross) {
  if (rendered !== view) {
    const p = new Pad({ id, width: W, cross, full: true, scroller: main, onHeight: fit, label: cross ? "to-dos" : "projects" });
    pads.set(id, p);
    main.replaceChildren(mkSheet(p.el), h("div.float", {}, cross && btn("remove old drawings", () => {
      p.clearInk();
      toast("drawings removed", "undo", undo);
    }), cross ? btn("remove crossed out", () => {
      const t = getText(id), ink = strokesOf(id), n = t.x.length;
      p.clearCrossed();
      toast(n === 1 ? "1 line removed" : n + " lines removed", "undo", () => {
        setText(id, t.text, t.x, t.h);
        const now = strokesOf(id);
        ink.forEach(([v, c], s) => {
          if (now.get(s)?.[0] !== v) patch(c, { s: { [s]: v } });
        });
      });
    }) : null));
    curTrash = () => throwPage(p);
    toolbar(curTrash);
    fit();
    p.sync();
    fit();
    document.fonts?.ready.then(() => {
      if (pads.get(id) === p) {
        p.layout();
        fit();
      }
    });
  } else {
    pads.get(id).sync();
    refreshUndo();
  }
  if (cross) {
    const p = pads.get(id);
    if (status.mode !== "cloud" || !status.fromCache) p.adoptInk();
    const [a, b] = main.querySelectorAll(".float .btn");
    a.hidden = !p.paths.size;
    b.hidden = !getText(id).x.length;
  }
}
var refreshUndo = () => {
  const u = $("#tools [aria-label=undo]");
  if (u) u.disabled = !canUndo();
};
function throwPage(p) {
  if (p.empty()) return toast("this page is already empty");
  const t = getText(p.id), id = "trash_" + uid(), kind = p.id;
  const done = () => {
    patch(id, { kind, at: Date.now(), text: t.text, x: t.x, h: t.h || [] });
    docs.forEach((d, k) => {
      if (k.startsWith("ink_") && d.page === kind) patch(k, { page: id });
    });
    setText(kind, "", []);
    resetUndo();
    toast("page thrown away", "undo", () => restorePage(id));
    sheet?.classList.remove("toss");
  };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return done();
  sheet.classList.add("toss");
  setTimeout(done, 260);
}
function restorePage(id) {
  const t = get(id), target = t.kind === "page_todo" ? "todo" : "projects";
  if (!t.kind) return;
  if (view !== target) go(target);
  const p = pads.get(t.kind), ink = strokesOf(id);
  p.sync();
  p.append(t.text || "", t.x || [], ink, t.h || []);
  purge(id);
}
function purge(id) {
  [...docs.keys()].forEach((k) => {
    if (k.startsWith("ink_") && docs.get(k).page === id) remove(k);
  });
  remove(id);
}
var showPast = false;
var LISTS = {
  dates: { pre: "date_", add: "add a date", none: "nothing coming up. use the plus to add a day." },
  dreams: { pre: "dream_", title: "dream journal", add: "add a dream", none: "no dreams yet. the plus adds today, and tapping the day changes it.", newest: true },
  diary: { pre: "diary_", title: "diary", add: "add a day", none: "nothing here yet. the plus adds today, and tapping the day changes it.", newest: true }
};
var subhead = (title) => h("div.subhead", {}, h("button.sqb", { type: "button", ariaLabel: "back to settings", onclick: () => go("settings") }, icon(I.left)), h("h2", {}, title));
function drawList(L) {
  const dir = L.newest ? -1 : 1, all = [...docs].filter(([k, d]) => k.startsWith(L.pre) && d.date && !d.gone).map(([id, d]) => ({ id, ...d })).sort((a, b) => dir * (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.made || 0) - (b.made || 0)));
  const T2 = today(), next = L.newest ? all : all.filter((d) => d.date >= T2), past = L.newest ? [] : all.filter((d) => d.date < T2).reverse();
  if (rendered !== view) {
    const plus = h("div.addrow", {}, h("button.plus", { type: "button", ariaLabel: L.add, onclick: (e) => newDay(e.currentTarget, L) }, icon(I.plus)));
    main.replaceChildren(...[L.newest && subhead(L.title), mkSheet(L.newest && plus, h("div.list" + (L.newest ? ".top" : "")), !L.newest && plus, h("div.pastbox"))].filter(Boolean));
    curTrash = null;
    toolbar(null);
  }
  const fill = (host, items) => {
    const want = items.map((d) => {
      let p = pads.get(d.id);
      if (!p) {
        p = new Pad({ id: d.id, width: W - DATEW, scroller: main, onHeight: fit, label: "notes for this date" });
        pads.set(d.id, p);
        p.row = h("div.date", { onclick: (e) => {
          if (e.target === p.row) p.ta.focus();
        } }, h("button.when", { type: "button", onclick: () => editDate(d.id) }, h("b"), h("small")), p.el);
      }
      const b = p.row.firstChild;
      b.firstChild.textContent = nice(d.date);
      b.lastChild.textContent = WD[toD(d.date).getDay()] + (d.date === T2 ? " \xB7 today" : d.date.slice(0, 4) !== T2.slice(0, 4) && Math.abs(diff(T2, d.date)) > 300 ? " " + d.date.slice(0, 4) : "");
      b.ariaLabel = `${nice(d.date)}, change or throw away`;
      return p.row;
    });
    [...host.children].forEach((c) => {
      if (!want.includes(c)) c.remove();
    });
    want.forEach((r, i) => {
      if (host.children[i] !== r) host.insertBefore(r, host.children[i] || null);
    });
  };
  const list = main.querySelector(".list"), pb = main.querySelector(".pastbox");
  list.querySelector(".none")?.remove();
  fill(list, next);
  if (!next.length) list.append(h("p.none", {}, L.none));
  if (!pb.firstChild) pb.append(h("button.fold", { type: "button", onclick: () => {
    showPast = !showPast;
    render();
  } }), h("div.pastlist"));
  pb.hidden = !past.length;
  pb.firstChild.textContent = `past (${past.length})`;
  pb.firstChild.ariaExpanded = String(showPast);
  fill(pb.lastChild, showPast ? past : []);
  pads.forEach((p, id) => {
    if (p.row.isConnected) p.sync();
    else pads.delete(id);
  });
  fit();
  refreshUndo();
}
function addDay(L, v) {
  const id = L.pre + uid();
  patch(id, { date: v, made: Date.now() });
  if (!L.newest && v < today()) showPast = true;
  render();
  setTimeout(() => {
    const p = pads.get(id);
    p?.el.scrollIntoView({ block: "center" });
    if (tool.mode === "type") p?.ta.focus({ preventScroll: true });
  }, 50);
}
function newDay(plus, L) {
  if (L.newest) {
    const T2 = today(), blank = [...docs].find(([id, d]) => id.startsWith(L.pre) && !d.gone && d.date === T2 && pads.get(id)?.empty());
    if (!blank) return addDay(L, T2);
    if (tool.mode === "type") pads.get(blank[0]).ta.focus();
    return toast("there is already an empty page for today");
  }
  const stuck = plus.parentNode.querySelector("input");
  const ask1 = () => {
    const d = pickDate(L.add, today(), "add", (v) => addDay(L, v));
    try {
      d.querySelector("input").showPicker();
    } catch {
    }
  };
  if (/iP(hone|ad|od)/.test(navigator.userAgent) || navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) return ask1();
  if (stuck) {
    stuck.remove();
    return ask1();
  }
  const i = h("input.ghost", { type: "date", tabIndex: -1, ariaHidden: "true", onchange: () => got(), oninput: () => got() });
  const got = () => {
    const v = i.value;
    if (v && i.isConnected) {
      i.remove();
      addDay(L, v);
    }
  };
  plus.after(i);
  try {
    i.showPicker();
  } catch {
    i.remove();
    ask1();
  }
}
function pickDate(title, val, ok, f, more = []) {
  const i = h("input", { type: "date", value: val, ariaLabel: "day", required: true });
  const d = ask(title, h("div.field", {}, i), [...more, [ok, () => i.value ? f(i.value) : false, ".go"]]);
  i.focus();
  return d;
}
function editDate(id) {
  pickDate("change this date", get(id).date, "save", (v) => {
    patch(id, { date: v });
  }, [["throw away", () => {
    patch(id, { gone: Date.now() });
    toast("thrown away", "undo", () => patch(id, { gone: DEL }));
  }]]);
}
var edit = false;
var stats = false;
var statM = null;
var firstScroll = true;
var habits = (all) => Object.entries(get("habits").h || {}).filter(([, v]) => v?.name !== void 0 && (all || !v.gone)).map(([id, v]) => ({ id, ...v })).sort((a, b) => (a.o || 0) - (b.o || 0));
var cat = (c) => habits().filter((v) => v.cat === c);
var ticked = (day, id) => !!get("m_" + day.slice(0, 7)).t?.[day.slice(8)]?.[id];
var removed = (day) => !!get("m_" + day.slice(0, 7)).r?.[day.slice(8)];
var tick = (day, id) => patch("m_" + day.slice(0, 7), { t: { [day.slice(8)]: { [id]: ticked(day, id) ? DEL : 1 } } });
var setRemoved = (day, v) => patch("m_" + day.slice(0, 7), { r: { [day.slice(8)]: v ? Date.now() : DEL } });
var startDay = () => habits().reduce((m, v) => v.from < m ? v.from : m, today());
function days(from, to) {
  const o = [];
  for (let d = from; d <= to; d = add(d, 1)) o.push(d);
  return o;
}
var CATS = [["main", "main"], ["extra", "extra"]];
function drawTracker() {
  if (stats) return drawStats();
  const T2 = today(), hs = habits(), sc0 = main.querySelector(".grid"), keep = sc0 ? sc0.scrollLeft : 0;
  let from = startDay();
  if (diff(from, T2) > 89) from = add(T2, -89);
  const D = days(from, T2).filter((d) => !removed(d));
  const cell = (d, v) => {
    const on2 = ticked(d, v.id), can = d === T2 || edit, exists = d >= v.from || on2;
    if (!exists && !edit) return h("td");
    return h("td" + (d === T2 ? ".today" : ""), {}, h("button.tick", { type: "button", role: "checkbox", disabled: !can, ariaChecked: String(on2), ariaLabel: `${v.name}, ${nice(d)}`, dataset: { k: d + v.id }, onclick: () => tick(d, v.id) }, h("i")));
  };
  const table = hs.length ? h("div.grid", { tabIndex: 0, ariaLabel: "habit tracker" }, h(
    "table",
    {},
    h("thead", {}, h("tr", {}, h("th"), D.map((d) => h(
      "th" + (d === T2 ? ".today" : ""),
      { scope: "col" },
      h("b", {}, nice(d)),
      h("small", {}, d === T2 ? "today" : WD[toD(d).getDay()]),
      edit && h("button.rm", { type: "button", ariaLabel: "remove " + nice(d), title: "remove this day", onclick: () => {
        setRemoved(d, 1);
        toast(nice(d) + " removed", "undo", () => setRemoved(d, 0));
      } }, icon(I.x))
    )))),
    CATS.map(([c, l]) => cat(c).length ? h("tbody", {}, h("tr.cat", {}, h("th", { scope: "rowgroup" }, l), h("td", { colSpan: Math.max(1, D.length) })), cat(c).map((v) => h("tr", {}, h("th", { scope: "row" }, v.name), D.map((d) => cell(d, v))))) : null)
  )) : !edit && h("div.empty", {}, h("p", {}, "no habits yet. add the ones you want to keep an eye on: main for the musts, extra for the nice-to-haves."), btn("add habits", () => {
    edit = true;
    force();
  }, { cls: ".solid" }));
  const ok = swap(table, edit && habitEditor(), hs.length || edit ? h("div.foot", {}, edit ? btn("done", () => {
    edit = false;
    firstScroll = true;
    force();
  }, { cls: ".solid" }) : [btn("edit", () => {
    edit = true;
    firstScroll = true;
    force();
  }, { icon: I.pencil }), btn("statistics", () => {
    stats = true;
    statM = T2.slice(0, 7);
    main.scrollTop = 0;
    force();
  }, { icon: I.stats })]) : null);
  const sc = main.querySelector(".grid");
  if (ok && sc) {
    sc.scrollLeft = firstScroll ? 1e6 : keep;
    firstScroll = false;
  }
}
var drafts = {};
function habitEditor() {
  const P = (id, p) => patch("habits", { h: { [id]: p } });
  const move = (list, i, d) => {
    const o = list.map((v) => v.id);
    [o[i], o[i + d]] = [o[i + d], o[i]];
    const p = {};
    o.forEach((id, k) => p[id] = { o: k });
    patch("habits", { h: p });
  };
  const b = (l, ic, f, dis) => h("button.sqb", { type: "button", ariaLabel: l, title: l, disabled: !!dis, onclick: f }, icon(I[ic]));
  return h("div.editor", {}, h("p.hint", {}, "past days are unlocked while you are editing. the x above a day removes it completely."), CATS.map(([c, l]) => {
    const list = cat(c);
    const inp = h("input", { type: "text", placeholder: c === "main" ? "e.g. take my meds" : "e.g. exercise", ariaLabel: `new ${l} habit`, maxLength: 60, value: drafts[c] || "", oninput: (e) => drafts[c] = e.target.value, dataset: { k: "new" + c } });
    const addH = (e) => {
      e.preventDefault();
      const n = inp.value.trim();
      if (!n) return;
      P(uid(), { name: n, cat: c, o: list.length ? list[list.length - 1].o + 1 : 0, from: today() });
      drafts[c] = "";
      force();
      main.querySelector(`[data-k=new${c}]`)?.focus();
    };
    return h(
      "section",
      {},
      h("h2", {}, l + " habits"),
      list.map((v, i) => h(
        "div.hrow",
        {},
        h("input", { type: "text", value: v.name, ariaLabel: "habit name", maxLength: 60, onkeydown: (e) => e.key === "Enter" && e.target.blur(), onchange: (e) => {
          const n = e.target.value.trim();
          if (n) P(v.id, { name: n });
          else e.target.value = v.name;
        } }),
        b("move up", "up", () => move(list, i, -1), !i),
        b("move down", "down", () => move(list, i, 1), i === list.length - 1),
        h("button.sqb.txt", { type: "button", onclick: () => P(v.id, { cat: c === "main" ? "extra" : "main", o: 999 }) }, c === "main" ? "to extra" : "to main"),
        b("remove habit", "x", () => {
          P(v.id, { gone: Date.now() });
          toast(`"${v.name}" removed`, "undo", () => P(v.id, { gone: DEL }));
        })
      )),
      h("form.hrow", { onsubmit: addH }, inp, h("button.btn", { type: "submit" }, "add"))
    );
  }));
}
function habitStat(v, D, T2) {
  const c = D.filter((d) => !removed(d) && (d >= v.from || ticked(d, v.id)) && (d < T2 || ticked(d, v.id)));
  return [c.filter((d) => ticked(d, v.id)).length, c.length];
}
function streak(v, T2) {
  let n = 0;
  for (let d = T2; d >= v.from || ticked(d, v.id); d = add(d, -1)) {
    if (removed(d)) continue;
    if (ticked(d, v.id)) n++;
    else if (d !== T2) break;
  }
  return n;
}
function drawStats() {
  const T2 = today(), [y, m] = statM.split("-").map(Number), last = new Date(y, m, 0).getDate(), D = days(statM + "-01", `${statM}-${last}`);
  const mv = (n) => {
    const d = new Date(y, m - 1 + n, 1);
    statM = iso(d).slice(0, 7);
    force();
  }, mains = cat("main").length ? cat("main") : habits(), s0 = startDay();
  const seen = D.filter((d) => d >= s0 && d <= T2 && !removed(d));
  swap(h(
    "div.wrap",
    {},
    h("div.month", {}, h("button.sqb", { type: "button", ariaLabel: "month before", disabled: statM <= s0.slice(0, 7), onclick: () => mv(-1) }, icon(I.left)), h("h2", {}, `${MONL[m - 1]} ${y}`), h("button.sqb", { type: "button", ariaLabel: "month after", disabled: statM >= T2.slice(0, 7), onclick: () => mv(1) }, icon(I.right))),
    CATS.map(([c, l]) => cat(c).length ? h("section", {}, h("h3", {}, l), cat(c).map((v) => {
      const [a, n] = habitStat(v, D, T2), p = n ? Math.round(a / n * 100) : 0;
      return h("div.stat", {}, h("div", {}, h("span", {}, v.name), h("b", {}, n ? p + "%" : "no days yet")), h("div.bar", {}, h("i", { style: { width: p + "%" } })), h("small", {}, n ? `${a} of ${n} days` : "", set().streak && streak(v, T2) ? ` \xB7 ${streak(v, T2)} in a row` : ""));
    })) : null),
    h(
      "section",
      {},
      h("h3", {}, "the month"),
      h("p.hint", {}, `the fuller the square, the more ${cat("main").length ? "main " : ""}habits you ticked that day.`),
      h("div.month-grid", {}, seen.map((d) => {
        const n = mains.filter((v) => ticked(d, v.id)).length, f = mains.length ? n / mains.length : 0;
        return h("div", { title: `${nice(d)}: ${n} of ${mains.length}` }, h("span", {}, h("i", { style: { height: f * 100 + "%" } })), String(+d.slice(8)));
      }))
    ),
    h("div.foot", {}, btn("back to tracker", () => {
      stats = false;
      firstScroll = true;
      force();
    }, { icon: I.left }))
  ));
}
var theming = null;
var perM = null;
var perSel = null;
function drawSettings() {
  const s = set(), T2 = today(), th = themes(), cur = th[s.theme] ? s.theme : "spring";
  const sec = (t, ...k) => h("section", {}, h("h2", {}, t), ...k);
  const check = (l, key, hint) => h("label.check", {}, h("input", { type: "checkbox", checked: !!s[key], dataset: { k: key }, onchange: (e) => patch("settings", { [key]: e.target.checked }) }), h("span", {}, l, hint && h("small", {}, hint)));
  const trash = [...docs].flatMap(([id, d]) => id.startsWith("trash_") ? [{ id, at: d.at, l: d.kind === "page_todo" ? "to-do page" : "project page", t: d.text, back: () => restorePage(id), kill: () => purge(id) }] : /^(date|dream|diary)_/.test(id) && d.gone ? [{ id, at: d.gone, l: (id.startsWith("dream_") ? "dream, " : id.startsWith("diary_") ? "diary, " : "") + nice(d.date), t: getText(id).text, back: () => patch(id, { gone: DEL }), kill: () => purge(id) }] : []).concat([...docs].flatMap(([id, d]) => id.startsWith("m_") ? Object.entries(d.r || {}).filter(([, v]) => v > 0).map(([k, v]) => {
    const day = id.slice(2) + "-" + k;
    return { id: day, at: v, l: "tracker day", t: nice(day), back: () => setRemoved(day, 0), kill: () => patch(id, { r: { [k]: -1 }, t: { [k]: DEL } }) };
  }) : [])).concat(habits(true).filter((v) => v.gone).map((v) => ({ id: v.id, at: v.gone, l: "habit", t: v.name, back: () => patch("habits", { h: { [v.id]: { gone: DEL } } }), kill: () => patch("habits", { h: { [v.id]: DEL } }) }))).sort((a, b) => b.at - a.at);
  swap(h(
    "div.wrap",
    {},
    sec(
      "theme",
      h("div.themes", {}, Object.entries(th).map(([id, t]) => h("button.theme", { type: "button", ariaPressed: String(cur === id), onclick: () => patch("settings", { theme: id }) }, h("span.pal", {}, t.c.slice(0, 5).map((c) => h("i", { style: { background: c } }))), t.name)), btn("add your own", () => {
        theming = { id: "t" + uid(), name: "my theme", c: [...th[cur].c].slice(0, 5) };
        force();
      }, { icon: I.plus })),
      !THEMES[cur] && !theming && btn("edit this theme", () => {
        theming = { id: cur, name: th[cur].name, c: [...th[cur].c] };
        force();
      }),
      theming && themeForm(THEMES[cur] ? null : cur),
      check("dark mode", "dark")
    ),
    wallSettings(),
    h("section.apps", {}, [["period", "drop", "period tracker"], ["sleep", "sleep", "sleep tracker"], ["dreams", "moon", "dream journal"], ["diary", "sun", "diary"]].map(([v, ic, l]) => h("button.app", { type: "button", onclick: () => go(v) }, h("span", {}, icon(I[ic])), l))),
    sec("tracker", h("label.check", {}, h("select", { dataset: { k: "start" }, onchange: (e) => {
      patch("settings", { start: +e.target.value });
      e.target.blur();
    } }, [0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => h("option", { value: n, selected: (s.start ?? 4) === n }, n ? n + " am" : "midnight"))), "is when a new day starts"), check("show streaks in statistics", "streak")),
    sec("trash", trash.length ? [
      trash.map((t) => h("div.line", {}, h("span", {}, h("b", {}, t.l), h("small", {}, (t.t || "").trim().split("\n").filter(Boolean).slice(0, 2).join(", ").slice(0, 80) || "drawing only")), btn("bring back", t.back))),
      btn("empty the trash", () => ask("empty the trash?", h("p", {}, `this deletes ${trash.length} thing${trash.length > 1 ? "s" : ""} for good.`), [["empty it", () => trash.forEach((t) => t.kill()), ".go"]]))
    ] : h("p.hint", {}, "nothing in here.")),
    sec("saving", h("p.hint", { id: "sync" }, syncText()), h("div.row", {}, btn("download a backup", backup), btn("load a backup", loadBackup), cloud && btn("sign out", async () => {
      if (textDirty() || status.pending) return toast("still saving. try again in a moment, online.");
      await cloud.signOut();
      location.reload();
    })))
  ));
}
function syncText() {
  const q = status;
  if (q.mode === "memory") return "this is a preview: nothing you do here is kept.";
  if (q.mode === "local") return "saved on this device only. it starts syncing once config.js is filled in.";
  if (!navigator.onLine || q.fromCache && !q.error) return "offline. everything is kept on this device and syncs when you are back online.";
  if (q.error) return `could not save online (${q.error}). it will try again.`;
  return q.pending || textDirty() ? "saving\u2026" : "everything is synced.";
}
function themeForm(existing) {
  const N = ["main colour", "soft colour", "second colour", "detail colour", "background"], name = h("input", { type: "text", value: theming.name, maxLength: 30, ariaLabel: "theme name", oninput: (e) => theming.name = e.target.value });
  const isNew = !(set().themes || {})[theming.id];
  return h(
    "div.tform",
    {},
    name,
    N.map((n, i) => h("label", {}, h("input", { type: "color", value: theming.c[i], oninput: (e) => theming.c[i] = e.target.value }), n)),
    h(
      "div.row",
      {},
      btn("save theme", () => {
        patch("settings", { theme: theming.id, themes: { [theming.id]: { name: theming.name.trim() || "my theme", c: theming.c.slice(0, 5) } } });
        theming = null;
        force();
      }, { cls: ".solid" }),
      btn("cancel", () => {
        theming = null;
        force();
      }),
      !isNew && btn("delete theme", () => {
        patch("settings", { theme: "spring", themes: { [theming.id]: DEL } });
        remove("wall_" + theming.id);
        theming = null;
        force();
      })
    )
  );
}
function cycle(starts, T2) {
  const gaps = starts.slice(1).map((s, i) => diff(starts[i], s)).filter((g) => g >= 15 && g <= 60).slice(-6);
  const len = gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : 0, last = starts[starts.length - 1];
  const next = len && last ? add(last, len) : null;
  const phase = (d) => {
    let i = starts.length - 1;
    while (i >= 0 && starts[i] > d) i--;
    if (i < 0) return null;
    const s = starts[i], gap = starts[i + 1] ? diff(s, starts[i + 1]) : len, n = diff(s, d) + 1;
    if (!len || gap > 60) return n <= 5 ? "period" : null;
    if (n > gap) return null;
    const ov = Math.max(7, gap - 14);
    return n <= 5 ? "period" : n < ov - 1 ? "follicular" : n <= ov + 1 ? "ovulation" : "luteal";
  };
  return { gaps: gaps.length, len, next, phase, day: last && last <= T2 ? diff(last, T2) + 1 : 0 };
}
var slDay = null;
var hourAt = (day, i) => i < 0 ? [add(day, -1), i + 24] : i > 23 ? [add(day, 1), i - 24] : [day, i];
var slept = (day, i) => {
  const [d, k] = hourAt(day, i);
  return !!get("sleep_" + d.slice(0, 7)).h?.[d.slice(8)]?.[k];
};
function sleepOf(day) {
  const own = /* @__PURE__ */ new Set();
  let i = 23;
  if (slept(day, 23) && slept(day, 24)) while (i >= 0 && slept(day, i)) i--;
  for (; i >= 0; i--) if (slept(day, i)) own.add(i);
  if (own.has(0)) for (let k = -1; k >= -24 && slept(day, k); k--) own.add(k);
  return own;
}
function drawSleep() {
  const now = /* @__PURE__ */ new Date(), last = iso(now), hr = now.getHours();
  slDay ||= today();
  const D = slDay;
  const future = (i) => {
    const [d, k] = hourAt(D, i);
    return d > last || d === last && k > hr;
  };
  const mv = (n) => {
    slDay = add(D, n);
    force();
  }, own = sleepOf(D), cells = [];
  const clock = (i) => String((i + 24) % 24).padStart(2, "0");
  const cell = (i) => cells[i + 6] = h("button.hour" + (slept(D, i) ? ".on" : ""), { type: "button", disabled: future(i), ariaPressed: String(slept(D, i)), ariaLabel: `${i < 0 ? "evening before, " : ""}${clock(i)} to ${clock(i + 1)}`, dataset: { i, k: "hr" + i }, onclick: (e) => {
    if (!e.detail) save({ [i]: !slept(D, i) });
  } }, clock(i));
  const save = (ch) => {
    const p = {};
    for (const i in ch) {
      const [d, k] = hourAt(D, +i);
      ((p["sleep_" + d.slice(0, 7)] ||= { h: {} }).h[d.slice(8)] ||= {})[k] = ch[i] ? 1 : DEL;
    }
    for (const id in p) patch(id, p[id]);
  };
  let from = null, val, to;
  const show = () => cells.forEach((c, n) => {
    const i = n - 6, inside = i >= Math.min(from, to) && i <= Math.max(from, to) && !future(i);
    c.classList.toggle("on", inside ? val : slept(D, i));
  });
  const at = (e) => {
    const c = document.elementFromPoint(e.clientX, e.clientY)?.closest?.(".hour");
    return c && !c.disabled ? +c.dataset.i : null;
  };
  const grid = h("div.hours", {
    onpointerdown: (e) => {
      const i = at(e);
      if (i === null || e.button) return;
      from = to = i;
      val = !slept(D, i);
      try {
        grid.setPointerCapture(e.pointerId);
      } catch {
      }
      show();
    },
    onpointermove: (e) => {
      if (from === null) return;
      const i = at(e);
      if (i !== null && i !== to) {
        to = i;
        show();
      }
    },
    onpointerup: () => {
      if (from === null) return;
      const ch = {};
      for (let i = Math.min(from, to); i <= Math.max(from, to); i++) if (!future(i) && slept(D, i) !== val) ch[i] = val;
      from = null;
      save(ch);
    },
    onpointercancel: () => {
      if (from !== null) {
        to = from = 99;
        show();
        from = null;
      }
    }
  }, h("small", {}, "the evening before"), Array.from({ length: 6 }, (_, n) => cell(n - 6)), h("small", {}, nice(D)), Array.from({ length: 24 }, (_, n) => cell(n)));
  const cand = /* @__PURE__ */ new Set();
  docs.forEach((d, id) => {
    if (id.startsWith("sleep_")) {
      for (const k in d.h || {}) if (Object.keys(d.h[k]).length) cand.add(id.slice(6) + "-" + k);
    }
  });
  const log = [...cand].map((d) => [d, sleepOf(d)]).filter(([, s]) => s.size).sort((a, b) => a[0] < b[0] ? 1 : -1), avg = log.length ? log.reduce((n, [, s]) => n + s.size, 0) / log.length : 0;
  swap(subhead("sleep tracker"), h(
    "div.wrap",
    {},
    h("div.month", {}, h("button.sqb", { type: "button", ariaLabel: "day before", onclick: () => mv(-1) }, icon(I.left)), h("h3", {}, `${WD[toD(D).getDay()]}, ${nice(D)}`), h("button.sqb", { type: "button", ariaLabel: "day after", disabled: D >= last, onclick: () => mv(1) }, icon(I.right))),
    grid,
    h("p.total", {}, own.size ? h("b", {}, `${own.size} hour${own.size > 1 ? "s" : ""}`) : "", own.size ? "" : "tap the hours you slept, or slide from the first to the last. naps are just extra squares."),
    log.length ? h(
      "section.log",
      {},
      h("h3", {}, "days you logged"),
      log.length > 2 && h("p.hint", {}, `about ${Math.round(avg * 2) / 2} hours on average. days you skipped are not counted.`),
      h("div.lrow.axis", { ariaHidden: "true" }, h("span"), h("div.strip", {}, ["18", "0", "6", "12", "18"].map((n) => h("small", {}, n))), h("span")),
      log.slice(0, 60).map(([d, s]) => h("button.lrow", { type: "button", ariaLabel: `${nice(d)}, ${s.size} hours`, dataset: { k: "lg" + d }, onclick: () => {
        slDay = d;
        main.scrollTop = 0;
        force();
      } }, h("span", {}, nice(d)), h("div.strip", {}, Array.from({ length: 30 }, (_, n) => h("i" + (s.has(n - 6) ? ".on" : "") + (n === 6 ? ".mid" : "")))), h("b", {}, s.size + " h")))
    ) : null
  ));
}
function drawPeriod() {
  swap(subhead("period tracker"), h("div.wrap", {}, period(today())));
}
function period(T2) {
  const spot = get("period").p || {}, mark2 = (k, v) => {
    patch("period", { [k]: { [perSel]: v ? DEL : 1 } });
    perSel = null;
    force();
  };
  perM ||= T2.slice(0, 7);
  const st = Object.keys(get("period").s || {}).sort(), C = cycle(st, T2), [y, m] = perM.split("-").map(Number), first = (new Date(y, m - 1, 1).getDay() + 6) % 7, n = new Date(y, m, 0).getDate();
  const mv = (k) => {
    perM = iso(new Date(y, m - 1 + k, 1)).slice(0, 7);
    perSel = null;
    force();
  }, ph = C.phase(T2);
  let line = "choose the day your last period started.";
  if (st.length && !C.len) line = `day ${C.day}. log one more start and it can begin to guess the next one.`;
  else if (C.next) {
    const k = diff(T2, C.next);
    line = (ph ? `day ${C.day}, ${ph === "period" ? "period" : ph === "ovulation" ? "around ovulation" : ph + " phase"}. ` : `day ${C.day}. `) + (k >= 0 ? `next one around ${nice(C.next)}` : `it was expected around ${nice(C.next)}`) + (C.gaps < 3 ? " (early guess)." : ".");
  }
  return h(
    "div.period",
    {},
    h("p", {}, line),
    h("div.month", {}, h("button.sqb", { type: "button", ariaLabel: "month before", onclick: () => mv(-1) }, icon(I.left)), h("h3", {}, `${MONL[m - 1]} ${y}`), h("button.sqb", { type: "button", ariaLabel: "month after", onclick: () => mv(1) }, icon(I.right))),
    h("div.cal", {}, ["m", "t", "w", "t", "f", "s", "s"].map((d) => h("small", {}, d)), Array.from({ length: first }, () => h("span")), Array.from({ length: n }, (_, i) => {
      const d = `${perM}-${String(i + 1).padStart(2, "0")}`, p = spot[d] ? "spotting" : C.phase(d);
      return h("button" + (p ? "." + p : "") + (d === C.next ? ".next" : "") + (st.includes(d) ? ".startd" : "") + (d === T2 ? ".now" : ""), { type: "button", dataset: { k: d }, ariaPressed: String(perSel === d), ariaLabel: nice(d) + (p ? ", " + p : "") + (d === C.next ? ", next one expected" : ""), disabled: d > T2 && d !== C.next, onclick: () => {
        perSel = perSel === d ? null : d;
        force();
        main.querySelector(`[data-k="${d}"]`)?.focus({ preventScroll: true });
      } }, String(i + 1));
    })),
    h("div.mark", {}, perSel && perSel <= T2 ? [btn(st.includes(perSel) ? `remove start on ${nice(perSel)}` : `period started ${nice(perSel)}`, () => mark2("s", st.includes(perSel)), { cls: ".pstart" }), btn(spot[perSel] ? "remove light spotting" : "light spotting", () => mark2("p", spot[perSel]), { cls: ".pspot" })] : h("p.hint", {}, "tap a day to mark a period start or light spotting.")),
    st.length || Object.keys(spot).length ? h("div.legend", {}, ["period", "spotting", ...C.len ? ["follicular", "ovulation", "luteal"] : []].map((p) => h("span", {}, h("i." + p), p === "spotting" ? "light spotting" : p))) : null,
    C.len ? h("p.hint", {}, "phases and dates are estimates from your averages.") : null
  );
}
function backup() {
  const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(exportAll())], { type: "application/json" })), download: `planner-backup-${today()}.json` });
  a.click();
}
function loadBackup() {
  const i = h("input", { type: "file", accept: ".json,application/json", onchange: async () => {
    try {
      const o = JSON.parse(await i.files[0].text());
      if (!o || typeof o !== "object" || Array.isArray(o)) throw 0;
      ask("load this backup?", h("p", {}, "typed pages go back to how they were in the backup. everything else is added to what you have."), [["load it", () => {
        importAll(o);
        toast("backup loaded");
      }, ".go"]]);
    } catch {
      toast("that file is not a planner backup");
    }
  } });
  i.click();
}
var cloud = null;
function signIn() {
  $("#nav").replaceChildren();
  $("#tools").replaceChildren();
  main.className = "login";
  const e = h("input", { type: "email", autocomplete: "username", required: true, id: "em" }), p = h("input", { type: "password", autocomplete: "current-password", required: true, id: "pw" }), msg = h("p.hint", { role: "status" });
  main.replaceChildren(h(
    "form.wrap",
    { onsubmit: async (ev) => {
      ev.preventDefault();
      msg.textContent = "signing in\u2026";
      try {
        await cloud.signIn(e.value.trim(), p.value);
      } catch (x) {
        msg.textContent = x.code === "auth/network-request-failed" ? "no connection. try again when you are online." : /credential|password|user/.test(x.code) ? "that email and password do not match." : `could not sign in (${x.code}).`;
      }
    } },
    h("h1", {}, "planner"),
    h("label", { htmlFor: "em" }, "email"),
    e,
    h("label", { htmlFor: "pw" }, "password"),
    p,
    h("button.btn.solid", { type: "submit" }, "sign in"),
    msg,
    btn("forgot password", async () => {
      if (!e.value) return msg.textContent = "type your email first.";
      try {
        await cloud.reset(e.value.trim());
      } catch {
      }
      msg.textContent = "if that account exists, a reset email is on its way.";
    })
  ));
}
async function begin() {
  try {
    tool.hex = localStorage.getItem("planner-hex") || tool.hex;
    view = sessionStorage.getItem("planner-view") || view;
  } catch {
  }
  let told = "";
  sub(() => {
    const e = status.error;
    if (e && e !== told && e !== "unavailable") toast(`could not save online (${e})`);
    told = e;
  });
  sub(render);
  render();
  let T0 = today();
  const roll = () => {
    if (today() !== T0) {
      T0 = today();
      firstScroll = true;
      render();
    }
  };
  setInterval(roll, 6e4);
  document.addEventListener("visibilitychange", roll);
}
async function boot() {
  try {
    const l = JSON.parse(localStorage.getItem("planner-look"));
    if (l) {
      document.documentElement.dataset.dark = l.dark ? "1" : "";
    }
  } catch {
  }
  if ("serviceWorker" in navigator && location.protocol.startsWith("http") && !window.PLANNER_PREVIEW) navigator.serviceWorker.register("sw.js").catch(() => {
  });
  const cfg = window.PLANNER_CONFIG;
  if (!cfg?.apiKey) {
    await startLocal();
    return begin();
  }
  cloud = (await import("./firebase.js")).init(cfg);
  let on2 = false;
  cloud.onUser(async (u) => {
    if (!u) return on2 ? location.reload() : signIn();
    if (on2) return;
    on2 = true;
    main.className = "login";
    main.replaceChildren(h("p.none", {}, "opening your planner\u2026"));
    try {
      const s = await startCloud(cloud, u);
      await begin();
      if (!s.size && !s.metadata.fromCache) {
        const old = await readLocal().catch(() => ({}));
        if (Object.keys(old).length) ask("bring your planner over?", h("p", {}, "this device has things you saved before syncing was set up. add them to your synced planner?"), [["bring over", () => importAll(old), ".go"]]);
      }
    } catch (e) {
      main.replaceChildren(h("p.none", {}, `could not open your planner (${e.code || e}). if this is the first time, check the database rules step in the setup guide.`));
    }
  });
}
var vv = window.visualViewport;
var onV = () => {
  document.documentElement.style.setProperty("--vh", vv.height + "px");
  if (document.activeElement?.tagName === "TEXTAREA") {
    scrollTo(0, 0);
    pads.forEach((p) => p.showCaret());
  }
};
vv?.addEventListener("resize", onV);
boot();
if (location.hostname === "127.0.0.1") window.__t = { S: store_exports, cycle, sleepOf, tool, pads: () => pads };
export {
  cycle,
  sleepOf
};
