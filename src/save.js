// Full mid-level saves: the whole game state (map, monsters, loot, timers,
// random number generators) turned into JSON and back.
//
// Objects referenced from more than one place (an actor that another actor is
// hunting, a loot entry that a prompt points at) keep their identity. Rows of
// the data tables and tilesets are stored by reference, not copied.
import { R } from './rng.js';

const SKIP = new Set(['db', 'events', '_astar', 'state', 'panView', 'meta']);

export function installSave(Game, classes, tilesets) {
  const P = Game.prototype;

  P.dbTokens = function () {
    if (this._tokens) return this._tokens;
    const byObj = new Map();
    const db = this.db;
    for (const [key, v] of Object.entries(db)) {
      if (Array.isArray(v)) v.forEach((row, i) => row && typeof row === 'object' && !byObj.has(row) && byObj.set(row, ['a', key, i]));
      else if (v instanceof Map) {
        for (const [mk, mv] of v) {
          if (Array.isArray(mv)) mv.forEach((row, i) => row && typeof row === 'object' && !byObj.has(row) && byObj.set(row, ['m', key, mk, i]));
          else if (mv && typeof mv === 'object' && !byObj.has(mv)) byObj.set(mv, ['m', key, mk]);
        }
      }
    }
    for (const [name, ts] of Object.entries(tilesets)) if (!byObj.has(ts)) byObj.set(ts, ['t', name]);
    for (const [name, d] of Object.entries(this.diffTable || {})) if (!byObj.has(d)) byObj.set(d, ['d', name]);
    Object.defineProperty(this, '_tokens', { value: byObj, enumerable: false, writable: true });
    return byObj;
  };

  P.fromToken = function (t) {
    const db = this.db;
    if (t[0] === 'a') return db[t[1]][t[2]];
    if (t[0] === 'm') {
      const v = db[t[1]].get(t[2]);
      return t.length > 3 ? v[t[3]] : v;
    }
    if (t[0] === 't') return tilesets[t[1]];
    if (t[0] === 'd') return this.diffTable[t[1]];
    return null;
  };

  P.saveState = function () {
    const tokens = this.dbTokens();
    const classOf = (v) => {
      for (const [name, C] of Object.entries(classes)) if (v instanceof C) return name;
      return null;
    };
    // first pass: count references so shared objects keep their identity
    const count = new Map();
    const scan = (v) => {
      if (!v || typeof v !== 'object' || tokens.has(v)) return;
      const n = (count.get(v) || 0) + 1;
      count.set(v, n);
      if (n > 1 || ArrayBuffer.isView(v)) return;
      if (v instanceof Map) for (const [k, x] of v) scan(k), scan(x);
      else if (v instanceof Set) for (const x of v) scan(x);
      else for (const k of Object.keys(v)) scan(v[k]);
    };
    const root = {};
    for (const k of Object.keys(this)) if (!SKIP.has(k)) root[k] = this[k];
    scan(root);
    const ids = new Map();
    let next = 1;
    const enc = (v) => {
      if (v === undefined || typeof v === 'function') return undefined;
      if (typeof v === 'number') return Number.isFinite(v) ? v : { $n: String(v) };
      if (v === null || typeof v !== 'object') return v;
      const tok = tokens.get(v);
      if (tok) return { $t: tok };
      if (ids.has(v)) return { $r: ids.get(v) };
      if (typeof HTMLElement !== 'undefined' && v instanceof HTMLElement) return undefined;
      if (typeof ImageBitmap !== 'undefined' && v instanceof ImageBitmap) return undefined;
      let id;
      if (count.get(v) > 1) {
        id = next++;
        ids.set(v, id);
      }
      let out;
      if (ArrayBuffer.isView(v)) out = { $ta: v.constructor.name, d: Array.from(v) };
      else if (Array.isArray(v)) out = { $arr: v.map((x) => { const e = enc(x); return e === undefined ? null : e; }) };
      else if (v instanceof Map) out = { $map: [...v].map(([k, x]) => [enc(k), enc(x)]) };
      else if (v instanceof Set) out = { $set: [...v].map(enc) };
      else {
        const fields = {};
        for (const k of Object.keys(v)) {
          const e = enc(v[k]);
          if (e !== undefined) fields[k] = e;
        }
        const c = classOf(v);
        out = c ? { $c: c, f: fields } : { $o: fields };
      }
      if (id) out.$id = id;
      return out;
    };
    return { v: 2, root: enc(root), R: R.s };
  };

  P.loadState = function (data) {
    const objs = new Map();
    const pending = [];
    const dec = (v) => {
      if (v === null || typeof v !== 'object') return v;
      if (Array.isArray(v)) return v.map(dec);
      if ('$n' in v) return Number(v.$n);
      if ('$t' in v) return this.fromToken(v.$t);
      if ('$r' in v) {
        if (objs.has(v.$r)) return objs.get(v.$r);
        // a back-reference to something still being built
        const holder = {};
        pending.push([holder, v.$r]);
        return holder;
      }
      let out;
      if ('$ta' in v) out = new globalThis[v.$ta](v.d);
      else if ('$arr' in v) {
        out = [];
        if (v.$id) objs.set(v.$id, out);
        for (const x of v.$arr) out.push(dec(x));
        return out;
      } else if ('$map' in v) {
        out = new Map();
        if (v.$id) objs.set(v.$id, out);
        for (const [k, x] of v.$map) out.set(dec(k), dec(x));
        return out;
      } else if ('$set' in v) {
        out = new Set();
        if (v.$id) objs.set(v.$id, out);
        for (const x of v.$set) out.add(dec(x));
        return out;
      } else {
        const C = v.$c ? classes[v.$c] : null;
        out = C ? Object.create(C.prototype) : {};
        if (v.$id) objs.set(v.$id, out);
        const f = v.$c ? v.f : v.$o;
        for (const k of Object.keys(f)) out[k] = dec(f[k]);
        return out;
      }
      if (v.$id) objs.set(v.$id, out);
      return out;
    };
    const root = dec(data.root);
    // patch any forward references
    if (pending.length) {
      const fix = (o, seen = new Set()) => {
        if (!o || typeof o !== 'object' || seen.has(o) || ArrayBuffer.isView(o)) return;
        seen.add(o);
        for (const k of Object.keys(o)) {
          const x = o[k];
          const p = pending.find(([h]) => h === x);
          if (p) o[k] = objs.get(p[1]);
          else fix(x, seen);
        }
      };
      fix(root);
    }
    Object.assign(this, root);
    if (data.R) R.s = data.R;
    this.events = [];
    this.state = 'ready';
    // a boss's entrance doesn't survive a reload
    this.inCutscene = false;
    this.panView = null;
    // saved before Shiurath was put where the original puts it: its hiding
    // place over the pit at the top of the arena (createAndAddMob(12, 2))
    const hb = this.hiddenBoss;
    if (hb && hb.alive && hb.hiddenBoss && (hb.x !== 12 || hb.y !== 2)) {
      hb.x = 12;
      hb.y = 2;
    }
  };
}
