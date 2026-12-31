// Canvas renderer for the map, loot, actors and floating combat text.
import { TileCache, charMask } from './tilecache.js';
import { PROPSETS } from './levelgen/props.js';
import { playerFrame, weaponKindFor, standIn } from './sprites.js';

// CqDragon.updateAnimation: the dragon's frame for the way it faces
function dragonFrame(a) {
  const [fx, fy] = a.faceDir || [0, 1];
  return Math.abs(fy) > Math.abs(fx) ? (fy < 0 ? 'dragon_u' : 'dragon_d') : fx > 0 ? 'dragon_r' : fx < 0 ? 'dragon_l' : 'dragon_d';
}

export class Renderer {
  constructor(canvas, atlas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.atlas = atlas;
    this.tileCache = new TileCache();
    this.zoom = 2;
    this.cam = { x: 0, y: 0 };
    this.floats = [];
    // popups waiting for the one over their spot to finish (GameUI.effectQueue)
    this.floatQueue = [];
    this.flashes = new Map();
    this.blocks = new Map();
    this.bobs = new Map(); // each actor's last tile and when it last stepped
    this.disp = new WeakMap();
    this.shades = new Map();
    this.bumps = new Map();
    this.fx = []; // spell burst specks
    this.shots = []; // projectiles in flight
    this.hops = new Map(); // startle hops and dodges
    this.pickups = []; // things you took, rising and fading
    this.dying = new Map(); // actors spinning away, as the original's doDeathEffect
    this.lingering = new Map(); // actors killed by something still in flight, until it lands
    this.lootAnim = new Map(); // loot flying from where it fell to where it lands
    this.fade = new Map(); // each actor's shown alpha, easing toward in sight or not
    this.colorCache = new Map();
    this.shakes = 0;
    this.target = null;
    this.resize();
  }

  resize() {
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    // Size the canvas to a whole number of device pixels so the browser never
    // rescales it (a tiny rescale shows up as seams between tiles).
    const box = (this.canvas.parentElement || this.canvas).getBoundingClientRect();
    const W = Math.max(1, Math.floor(box.width * dpr)), H = Math.max(1, Math.floor(box.height * dpr));
    this.canvas.width = W;
    this.canvas.height = H;
    this.canvas.style.width = W / dpr + 'px';
    this.canvas.style.height = H / dpr + 'px';
    this.cssW = W / dpr;
    this.cssH = H / dpr;
    this.dpr = dpr;
  }

  // A copy of a sheet darkened to brightness b (0..255), like the original's
  // per-tile colour tint. Cached in steps of 8.
  // Ours: a pixel '?' in the style of the original's unaware dots (grey,
  // outlined in near black, on the same 32 pixel square)
  suspectIcon() {
    if (this._suspect) return this._suspect;
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const x = c.getContext('2d');
    const glyph = ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'];
    const ox = 14, oy = 5;
    const on = (gx, gy) => gy >= 0 && gy < glyph.length && gx >= 0 && gx < 5 && glyph[gy][gx] === '#';
    x.fillStyle = '#121212';
    for (let gy = -1; gy <= glyph.length; gy++)
      for (let gx = -1; gx <= 5; gx++) {
        let near = false;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (on(gx + dx, gy + dy)) near = true;
        if (near && !on(gx, gy)) x.fillRect(ox + gx, oy + gy, 1, 1);
      }
    for (let gy = 0; gy < glyph.length; gy++)
      for (let gx = 0; gx < 5; gx++)
        if (on(gx, gy)) {
          x.fillStyle = gy === 0 || (gx === 0 && gy === 1) ? '#eeeeee' : '#adadad';
          x.fillRect(ox + gx, oy + gy, 1, 1);
        }
    this._suspect = c;
    return c;
  }

  shade(img, b) {
    const q = Math.min(256, Math.max(0, Math.round(b / 8) * 8));
    if (q >= 256 || !img) return img;
    let cache = this.shades.get(img);
    if (!cache) this.shades.set(img, (cache = []));
    let c = cache[q];
    if (!c) {
      c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const x = c.getContext('2d');
      x.drawImage(img, 0, 0);
      x.globalCompositeOperation = 'source-atop';
      x.fillStyle = `rgba(0,0,0,${1 - q / 255})`;
      x.fillRect(0, 0, c.width, c.height);
      cache[q] = c;
    }
    return c;
  }

  // Draws a sprite at art size into a scratch canvas and applies the
  // original's character depth test against the composited tiles.
  maskedSprite(paint, box, tileArtX, tileArtY) {
    if (!this.tileCache || !this.tileCache.depth) return null;
    const [bx, by, w, h] = box;
    this.sprPool = this.sprPool || new Map();
    let c = this.sprPool.get(w + 'x' + h);
    if (!c) {
      c = Object.assign(document.createElement('canvas'), { width: w, height: h });
      c.cx = c.getContext('2d', { willReadFrequently: true });
      this.sprPool.set(w + 'x' + h, c);
    }
    const x = c.cx;
    x.clearRect(0, 0, w, h);
    x.imageSmoothingEnabled = false;
    paint(x, bx, by, 16);
    const d = x.getImageData(0, 0, w, h);
    const off = h <= 32 ? 0.5 * (h - 16) : h - 16;
    charMask(this.tileCache, d.data, w, h, tileArtX - bx, tileArtY - by, off);
    x.putImageData(d, 0, 0);
    return c;
  }

  // Where a big sprite's art is within its box, in art pixels: its top row
  // and its left and right edges. Worked out once for each frame (only from
  // a mostly opaque drawing, so a fading actor doesn't fix a wrong answer).
  artBounds(key, paint, box, alpha) {
    this.boundsCache = this.boundsCache || new Map();
    if (this.boundsCache.has(key)) return this.boundsCache.get(key);
    if (alpha < 0.5) return null;
    const [bx, by, w, h] = box;
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingEnabled = false;
    paint(x, bx, by, 16);
    const d = x.getImageData(0, 0, w, h).data;
    let top = h, left = w, right = -1;
    for (let yy = 0; yy < h; yy++)
      for (let xx = 0; xx < w; xx++)
        if (d[(yy * w + xx) * 4 + 3] > 24) {
          if (yy < top) top = yy;
          if (xx < left) left = xx;
          if (xx > right) right = xx;
        }
    if (right < 0) return null;
    const b = { top, left, right: right + 1 };
    this.boundsCache.set(key, b);
    return b;
  }

  // Multiplies the map by a smooth light map (one pixel per tile, stretched
  // with smoothing so light blends between tile centres), then lays the
  // original's remembered-ground fog: 0x404040 at 0.664 * (1 - brightness).
  drawLighting(ctx, m, lv, ox, oy, T) {
    const W = m.w + 2, H = m.h + 2;
    if (!this.lightC || this.lightC.width !== W || this.lightC.height !== H) {
      this.lightC = Object.assign(document.createElement('canvas'), { width: W, height: H });
      this.fogC = Object.assign(document.createElement('canvas'), { width: W, height: H });
      this.lightD = new ImageData(W, H);
      this.fogD = new ImageData(W, H);
    }
    const L = this.lightD.data, F = this.fogD.data;
    let seenCount = 0;
    for (let py = 0; py < H; py++)
      for (let px = 0; px < W; px++) {
        const x = Math.min(m.w - 1, Math.max(0, px - 1)), y = Math.min(m.h - 1, Math.max(0, py - 1));
        const i = m.i(x, y);
        const c = m.seen[i] ? Math.max(0, Math.min(255, lv(i))) : 0;
        if (m.seen[i] && px > 0 && py > 0 && px <= m.w && py <= m.h) seenCount++;
        const o = (py * W + px) * 4;
        L[o] = L[o + 1] = L[o + 2] = c;
        L[o + 3] = 255;
        F[o] = F[o + 1] = F[o + 2] = 64;
        F[o + 3] = m.seen[i] && !m.vis[i] ? Math.floor(0.6640625 * (255 - c)) : 0;
      }
    this.lightC.getContext('2d').putImageData(this.lightD, 0, 0);
    this.fogC.getContext('2d').putImageData(this.fogD, 0, 0);
    const dark = this.darkMask(m, W, H, seenCount);
    ctx.save();
    // the original's light buffer covers the map only: the paths in and out,
    // drawn past its top and bottom edges, are never darkened by it
    ctx.beginPath();
    ctx.rect(ox, oy, m.w * T, m.h * T);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'low';
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(this.lightC, ox - T, oy - T, W * T, H * T);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.fogC, ox - T, oy - T, W * T, H * T);
    ctx.drawImage(dark, ox - T, oy - T, W * T, H * T);
    ctx.restore();
  }

  // FlxCqTilemap.redoLightingFast's black: a tile you have never seen (its
  // light is 0) is covered in solid black, reaching one lighting pixel (an
  // eighth of a tile) into each neighbour, so nothing of it shows through the
  // light spilling from the tiles beside it. Past the map's left and right
  // edges is always black; above and below it too, unless the edge tile is
  // seen and not in a run of three view blockers. Drawn at the original's
  // eight lighting pixels per tile and rebuilt only when what you've seen
  // changes.
  darkMask(m, W, H, seenCount) {
    const P = 8;
    if (!this.darkC || this.darkC.width !== W * P || this.darkC.height !== H * P) {
      this.darkC = Object.assign(document.createElement('canvas'), { width: W * P, height: H * P });
      this.darkKey = null;
    }
    if (this.darkKey && this.darkKey.m === m && this.darkKey.n === seenCount) return this.darkC;
    this.darkKey = { m, n: seenCount };
    const x2 = this.darkC.getContext('2d');
    x2.clearRect(0, 0, W * P, H * P);
    x2.fillStyle = '#000';
    const blocks = (x, y) => x < 0 || x >= m.w || m.viewFlag(x, y, false) === 2;
    const edgeDark = (x, y) => !m.seen[m.i(x, y)] || (blocks(x - 1, y) && blocks(x, y) && blocks(x + 1, y));
    for (let py = 0; py < H; py++)
      for (let px = 0; px < W; px++) {
        const x = px - 1, y = py - 1;
        let black;
        if (x < 0 || x >= m.w) black = true;
        else if (y < 0) black = edgeDark(x, 0);
        else if (y >= m.h) black = edgeDark(x, m.h - 1);
        else black = !m.seen[m.i(x, y)];
        if (black) x2.fillRect(px * P - 1, py * P - 1, P + 2, P + 2);
      }
    return this.darkC;
  }

  // Tile brightness eases toward its target over a step, as the original tweens it.
  stepLight(m, dt, snap) {
    const target = m.light;
    if (!target) return null;
    if (snap || this.litMap !== m || !this.lit || this.lit.length !== target.length) {
      this.litMap = m;
      this.lit = Float32Array.from(target);
      return this.lit;
    }
    const step = (dt * (255 - 64)) / 0.2;
    const cur = this.lit;
    for (let k = 0; k < cur.length; k++) {
      const d = target[k] - cur[k];
      if (d) cur[k] = Math.abs(d) <= step ? target[k] : cur[k] + Math.sign(d) * step;
    }
    return cur;
  }

  get T() {
    return 16 * this.zoom;
  }

  autoZoom(saved) {
    const z = saved || Math.round(Math.min(this.cssW, this.cssH * 1.2) / (16 * 11));
    this.zoom = Math.max(1, Math.min(5, z));
  }

  screenToTile(sx, sy) {
    const T = this.T;
    return [Math.floor((sx - this.cssW / 2) / T + this.cam.x + 0.5), Math.floor((sy - this.cssH / 2) / T + this.cam.y + 0.5)];
  }

  addFloat(x, y, text, color, dmg, now) {
    if (dmg) {
      // as CqFloatText.InitDamageTween, in tiles of 16 original pixels
      const big = dmg === 'big';
      if (this.floats.length > 40) this.floats.shift();
      this.floats.push({ x, y, text, color, t: 0, dmg, dur: big ? 2 : 1.5, size: (big ? 18 : 10) / 16,
        y0: 0.25 - 3 / 16 - (big ? 7 : 5) / 16, rise: (big ? 18 : 10) / 16, drift: big ? 0 : (4 / 16) * (2 * Math.random() - 1) });
      return;
    }
    // (ours: held at the top for as long as it takes to read, at 13
    // characters a second, as the log's notes are; the original's 0.6 s for
    // short ones)
    const hold = Math.max(0.6, String(text).length / 13);
    // showEffectText's 'now': straight up, alongside whatever is there, and
    // holding up nothing behind it (the original's Skip Turn; our melee misses)
    if (now) {
      if (this.floats.length > 40) this.floats.shift();
      this.floats.push({ x, y, text, color, t: 0, now: true, hold, dur: hold + 0.5 });
      return;
    }
    // GameUI.showEffectText: one popup at a time over a spot; the next waits
    // until the one there has risen and faded (startAvailableEffects)
    if (this.floatQueue.length > 40) this.floatQueue.shift();
    this.floatQueue.push({ x, y, text, color, t: 0, hold, dur: hold + 0.5 });
    this.startFloats();
  }

  startFloats() {
    for (let i = 0; i < this.floatQueue.length; i++) {
      const f = this.floatQueue[i];
      if (this.floats.some((o) => !o.dmg && !o.now && o.x === f.x && o.y === f.y)) continue;
      this.floats.push(f);
      this.floatQueue.splice(i--, 1);
    }
  }

  // GameUI.clearEffectText: gone, waiting ones too (leaving a level)
  clearFloats() {
    this.floats = [];
    this.floatQueue = [];
  }

  // CqActor.applyMeleeEffect: a blow that lands tints the victim 0xFF8080,
  // and its green and blue creep back 8 a frame (30 a second) to white
  flash(actor) {
    this.flashes.set(actor, performance.now());
  }

  // a blow that misses or is blocked: the shield mark on the side it came
  // from, solid for a moment, then gone at 0.45 s (dmgSpriteL/R/U/D)
  blockMark(a, side) {
    this.blocks.set(a, { side, t0: performance.now() });
  }

  bump(a, d) {
    if (!a || !d) return;
    this.bumps.set(a, { dx: Math.sign(d.x - a.x), dy: Math.sign(d.y - a.y), t0: performance.now() });
  }

  // Smoothly interpolated draw position for an actor.
  // A decoration masked to its tile's art, cached per tile picture.
  decoFor(img, g, dc) {
    const sheet = this.atlas.images.tilesets_props_decorations_png;
    if (!sheet) return null;
    this.decoCache = this.decoCache || new Map();
    const key = img.width + ':' + g[0] + ',' + g[1] + ':' + dc + ':' + (this.decoSheetOf || '');
    let c = this.decoCache.get(key);
    if (c && c.srcImg === img) return c;
    c = document.createElement('canvas');
    c.width = c.height = 32;
    const x = c.getContext('2d');
    x.drawImage(sheet, (dc % 22) * 32, Math.floor(dc / 22) * 32, 32, 32, 0, 0, 32, 32);
    x.globalCompositeOperation = 'destination-in';
    x.drawImage(img, g[0] * 64, g[1] * 32, 32, 32, 0, 0, 32, 32);
    c.srcImg = img;
    this.decoCache.set(key, c);
    return c;
  }

  // Ours (Shawn prefers it to the original's even 0.2 s slide): each step
  // eases toward its tile. A jump of more than 3 tiles (a teleport) is shown
  // at once, unless a slide was set up on purpose (slideFrom).
  posOf(a, dt, snap) {
    let d = this.disp.get(a);
    if (!d || snap || Math.abs(d.tx - a.x) + Math.abs(d.ty - a.y) > 3) {
      d = { x: a.x, y: a.y, tx: a.x, ty: a.y };
      this.disp.set(a, d);
      return d;
    }
    d.tx = a.x;
    d.ty = a.y;
    // advanced once a frame even when asked twice (the camera's focus)
    if (d.frame === this.frameNo) return d;
    d.frame = this.frameNo;
    const k = Math.min(1, dt * 16);
    d.x += (a.x - d.x) * k;
    d.y += (a.y - d.y) * k;
    if (Math.abs(d.x - a.x) < 0.01) d.x = a.x;
    if (Math.abs(d.y - a.y) < 0.01) d.y = a.y;
    return d;
  }

  draw(game, dt, opts = {}) {
    this.game = game;
    this.frameNo = (this.frameNo || 0) + 1;
    const ctx = this.ctx;
    const dpr = this.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, this.cssW, this.cssH);
    if (!game || !game.map) return;
    const m = game.map;
    const p = game.player;
    // a boss's entrance pans the camera to it, more slowly
    const focus = this.camFocus || p;
    const k = Math.min(1, dt * (this.camFocus ? 5 : 12));
    const pd = this.posOf(p, dt, opts.snap);
    // (while an Ankh brings you back, the view stays where you fell)
    const fd = this.revive ? { x: this.revive.x, y: this.revive.y } : focus === p ? pd : this.posOf(focus, dt, opts.snap);
    if (opts.snap) {
      this.cam.x = focus.x;
      this.cam.y = focus.y;
    } else {
      this.cam.x += (fd.x - this.cam.x) * k;
      this.cam.y += (fd.y - this.cam.y) * k;
    }
    const T = this.T;
    // snap the scroll to whole device pixels so tile edges never fall between pixels
    const ox = Math.round((this.cssW / 2 - this.cam.x * T - T / 2) * dpr) / dpr;
    const oy = Math.round((this.cssH / 2 - this.cam.y * T - T / 2) * dpr) / dpr;
    const x0 = Math.max(0, Math.floor(this.cam.x - this.cssW / 2 / T) - 2);
    const x1 = Math.min(m.w - 1, Math.ceil(this.cam.x + this.cssW / 2 / T) + 2);
    const y0 = Math.max(0, Math.floor(this.cam.y - this.cssH / 2 / T) - 2);
    const y1 = Math.min(m.h - 1, Math.ceil(this.cam.y + this.cssH / 2 / T) + 2);
    const img = this.atlas.images[m.ts.img];
    const lit = this.stepLight(m, dt, opts.snap);
    const lv = (i) => (lit ? lit[i] : m.vis[i] ? 255 : 64);
    // the paths in and out, drawn past the map's bottom and top edges
    // (CqLevel.postInit7); the way out shows faintly until the stairs are found
    const path = (kind, n) => this.atlas.images[`path_${kind}${n > 1 ? n : ''}_png`] || this.atlas.images[`path_${kind}_png`];
    if (m.entranceX >= 0) {
      const pi = path('entrance', m.entranceSprite);
      if (pi) ctx.drawImage(pi, ox + (m.entranceX - 2) * T, oy + m.h * T, (pi.width / 32) * T, (pi.height / 32) * T);
    }
    if (m.exitX >= 0) {
      const pi = path('exit', m.exitSprite);
      if (pi && game.stairsFound) {
        // as bright as the exit tiles along the top row
        let a = 1;
        for (let x = 0; x < m.w; x++) if (m.type[m.i(x, 0)] === 'stairs') a = Math.min(a, lv(m.i(x, 0)) / 255);
        ctx.globalAlpha = a;
        ctx.drawImage(pi, ox + (m.exitX - 2) * T, oy - (pi.height / 32) * T, (pi.width / 32) * T, (pi.height / 32) * T);
        ctx.globalAlpha = 1;
      }
    }
    // the tiles, props and decorations, composited with the original's depth
    // test once per level and redrawn where tiles change
    const ps = m.propset && PROPSETS[m.propset];
    const pimg = ps && this.atlas.images[ps.img];
    if (img) {
      this.tileCache.ensure(m, img, pimg, this.atlas.images.tilesets_props_decorations_png);
      const sx = Math.max(0, x0), sy = Math.max(0, y0);
      const ex = Math.min(m.w, x1 + 1), ey = Math.min(m.h, y1 + 1);
      if (ex > sx && ey > sy) ctx.drawImage(this.tileCache.canvas, sx * 16, sy * 16, (ex - sx) * 16, (ey - sy) * 16, ox + sx * T, oy + sy * T, (ex - sx) * T, (ey - sy) * T);
    } else {
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const i = m.i(x, y);
          if (!m.seen[i]) continue;
          const t = m.type[i];
          const dx = ox + x * T, dy = oy + y * T;
          ctx.fillStyle = '#2a2a2a';
          ctx.fillRect(dx, dy, T, T);
          if (t !== 'floor' && t !== 'dirt') standIn(ctx, t === 'stairs' ? '>' : t === 'doorClosed' ? '+' : '#', t === 'stairs' ? '#ff0' : '#777', dx, dy, T);
        }
    }
    // the light over the whole map, as the original's FlxCqTilemap: each tile's
    // brightness at its centre, blended smoothly between neighbours, with a grey
    // fog over what you remember but can't see
    this.drawLighting(ctx, m, lv, ox, oy, T);
    // loot
    const nowL = performance.now();
    for (const l of game.loot) {
      const i = m.i(l.x, l.y);
      let px = l.x + (l.jx || 0), py = l.y + (l.jy || 0);
      let a = m.vis[i] ? 1 : 0.5;
      const an = this.lootAnim.get(l);
      if (an) {
        const t = (nowL - an.t0) / (an.dur * 1000);
        // not fallen yet: the blow that drops it is still on its way
        if (t < 0) continue;
        if (t >= 1 || opts.snap) this.lootAnim.delete(l);
        else {
          // Actuate's cubic ease out, as CqMob.tweenDroppedLoot
          const e = 1 - Math.pow(1 - t, 3);
          px = an.fx + (px - an.fx) * e;
          py = an.fy + (py - an.fy) * e;
          // seen fall from a monster in sight, it shows faintly even into the dark
          if (!m.vis[i] && !(an.orb || an.srcSeen)) continue;
        }
      }
      if (!m.seen[i] && !(an && this.lootAnim.has(l) && (an.orb || an.srcSeen))) continue;
      const dx = ox + px * T, dy = oy + py * T;
      // (Act 4 (beta)'s mimics hop every few seconds: up a quarter tile and
      // down in a third of a second, each on its own beat)
      if (l.kind === 'chest') {
        let hop = 0;
        if (l.mimic) {
          const ph = (performance.now() / 1000 + 0.37 * l.x + 0.53 * l.y) % 2.4;
          if (ph < 0.32) hop = Math.sin((ph / 0.32) * Math.PI) * T * 0.25;
        }
        this.atlas.drawNamed(ctx, 'items', l.sprite, dx, dy - hop, T, { alpha: a, glyph: '=', color: '#c90' });
      }
      else if (l.kind === 'gold') this.atlas.drawNamed(ctx, 'items', 'gold', dx, dy, T, { alpha: a, glyph: '$', color: '#fd4' });
      else if (l.kind === 'health') {
        // CqHealthPickup.draw: steady, then 0.3 s on and 0.1 s off, then a 0.1 s flicker
        const t = performance.now() / 1000;
        const blink = l.age < 500 ? 1 : l.age < 800 ? (t % 0.4 < 0.3 ? 1 : 0) : (t % 0.2 < 0.1 ? 1 : 0);
        if (blink) this.atlas.drawNamed(ctx, 'items', l.large ? 'health_large' : 'health_small', dx, dy, T, { alpha: a, glyph: '♥', color: '#f44' });
      } else if (l.kind === 'item') {
        const it = l.item;
        const sheet = it.kind === 'spell' ? 'spells' : 'items';
        if (it.kind === 'spell') {
          ctx.fillStyle = `rgba(120,80,200,${0.35 * a})`;
          ctx.fillRect(dx + T * 0.1, dy + T * 0.1, T * 0.8, T * 0.8);
        }
        const drawIt = () => this.atlas.drawNamed(ctx, sheet, it.sprite, dx + T * 0.1, dy + T * 0.1, T * 0.8, { alpha: a, glyph: it.kind === 'potion' ? '!' : it.kind === 'spell' ? '?' : '[', color: '#9cf' });
        const gc = it.kind === 'equip' ? this.itemGlowColor(it) : null;
        if (gc) this.glow(drawIt, gc, T, it.legendary ? 4 : 8);
        drawIt();
      }
    }
    // Act 4 (beta): tiles about to be hit (her breath, falling embers, where
    // she lands, the rising lava), pulsing; and her ward's threads from each
    // altar priest
    if (game.danger && game.danger.length) {
      const pulse = 0.28 + 0.14 * Math.sin(performance.now() / 120);
      const col = { breath: '255,110,30', ember: '255,170,40', land: '120,40,160', lava: '255,60,20' };
      // Act 5 (experimental): a purple move's mark follows whoever it's aimed at
      const seeks = (game.mobs || []).filter((o) => o.alive && o.windup && o.windup.kind === 'seek' && o.windup.target && o.windup.target.alive).map((o) => ({ x: o.windup.target.x, y: o.windup.target.y, kind: 'seek', step: o.windup.stepNo || 0 }));
      // (and a flourish's purple move still to come, numbered)
      for (const o of game.mobs || []) {
        const ch = o.alive && o.windup && o.windup.chain;
        if (ch) ch.forEach((st, i) => st.kind === 'seek' && st.target && st.target.alive && seeks.push({ x: st.target.x, y: st.target.y, kind: 'seek', step: (o.windup.stepNo || 1) + i + 1, later: true }));
      }
      for (const dz of [...game.danger.filter((d) => d.kind !== 'seek'), ...seeks]) {
        if (!m.seen[m.i(dz.x, dz.y)]) continue;
        const c = col[dz.src] || (dz.kind ? { blow: '240,190,40', spell: '50,125,245', heavy: '235,45,35', mixed: '240,190,40', seek: '165,75,235' }[dz.kind] : '255,80,30');
        // (a flourish's later moves, fainter)
        ctx.fillStyle = `rgba(${c},${dz.later ? pulse * 0.55 : pulse})`;
        ctx.fillRect(ox + dz.x * T, oy + dz.y * T, T, T);
        // Act 5 (experimental): a flourish's step, numbered
        if (dz.step) {
          const nx = ox + (dz.x + 0.22 + (dz.step - 1) * 0.28) * T;
          ctx.save();
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = 'rgba(0,0,0,0.85)';
          ctx.lineWidth = Math.max(2, T / 14);
          ctx.font = `bold ${Math.round(T * 0.34)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.strokeText(String(dz.step), nx, oy + (dz.y + 0.24) * T);
          ctx.fillText(String(dz.step), nx, oy + (dz.y + 0.24) * T);
          ctx.restore();
        }
        // Act 5 (experimental): a blow and a spell at once, yellow over blue
        if (dz.kind === 'mixed') {
          ctx.fillStyle = `rgba(50,125,245,${pulse + 0.1})`;
          ctx.beginPath();
          ctx.moveTo(ox + (dz.x + 1) * T, oy + dz.y * T);
          ctx.lineTo(ox + (dz.x + 1) * T, oy + (dz.y + 1) * T);
          ctx.lineTo(ox + dz.x * T, oy + (dz.y + 1) * T);
          ctx.closePath();
          ctx.fill();
        }
        ctx.strokeStyle = `rgba(${c},0.8)`;
        ctx.lineWidth = 1;
        ctx.strokeRect(ox + dz.x * T + 1.5, oy + dz.y * T + 1.5, T - 3, T - 3);
      }
    }
    if (game.boons && game.boons.length) {
      const glow = 0.3 + 0.2 * Math.sin(performance.now() / 180);
      for (const b of game.boons) {
        if (!m.seen[m.i(b.x, b.y)]) continue;
        ctx.fillStyle = `rgba(255,210,80,${glow})`;
        ctx.fillRect(ox + b.x * T, oy + b.y * T, T, T);
        ctx.strokeStyle = 'rgba(255,230,140,0.9)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(ox + b.x * T + 2, oy + b.y * T + 2, T - 4, T - 4);
      }
    }
    const boss = game.boss;
    if (boss && boss.ashmother && boss.alive && boss.awake && boss.x >= 0 && game.channelers) {
      const bd = this.disp.get(boss) || boss;
      ctx.save();
      ctx.lineWidth = Math.max(1.5, T / 14);
      ctx.setLineDash([T / 4, T / 6]);
      ctx.lineDashOffset = -performance.now() / 40;
      for (const c of game.channelers()) {
        if (!m.vis[m.i(c.x, c.y)]) continue;
        ctx.strokeStyle = `rgba(200,120,255,${0.45 + 0.2 * Math.sin(performance.now() / 200 + c.x)})`;
        ctx.beginPath();
        ctx.moveTo(ox + (c.x + 0.5) * T, oy + (c.y + 0.3) * T);
        ctx.lineTo(ox + (bd.x + 0.5) * T, oy + (bd.y + 0.2) * T);
        ctx.stroke();
      }
      ctx.restore();
    }
    // a targeted spell's reach, tinted green
    if (opts.range) {
      ctx.fillStyle = 'rgba(70,230,110,0.3)';
      for (const [x, y] of opts.range) ctx.fillRect(ox + x * T, oy + y * T, T, T);
    }
    // targeting highlights
    if (opts.targets) {
      for (const [x, y] of opts.targets) {
        ctx.strokeStyle = 'rgba(255,230,80,0.9)';
        ctx.lineWidth = 2;
        ctx.strokeRect(ox + x * T + 2, oy + y * T + 2, T - 4, T - 4);
      }
    }
    if (opts.pathGoal) {
      const [gx, gy] = opts.pathGoal;
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.strokeRect(ox + gx * T + 4, oy + gy * T + 4, T - 8, T - 8);
    }
    // actors, sorted by row so lower ones overlap upper ones
    // every actor keeps gliding while out of sight, so one that steps into
    // view slides in from the tile it left instead of popping up
    const all = game.allActors();
    for (const [a, st] of this.dying) {
      if (performance.now() >= st.t0 + st.dur * 1000) this.dying.delete(a);
      else if (!all.includes(a) && performance.now() >= st.t0) all.push(a);
    }
    for (const [a, until] of this.lingering) {
      if (performance.now() >= until) this.lingering.delete(a);
      else if (!all.includes(a)) all.push(a);
    }
    for (const a of all) if (!a.isPlayer) this.posOf(a, dt, opts.snap);
    // CqActor.updateVisibilityTween and draw: a creature's alpha steps 0.15 a
    // frame (30 a second) toward 1 while its tile is in sight and 0 when not,
    // so one that walks out of view fades as it goes and one that steps in
    // fades up; Sense Danger swaps a hidden monster for its dark shape at once
    // (the hidden final boss stands on no tile, so it is never in sight:
    // CqActor.isTileVisible wants a tile holding it)
    const inSight = (a) => !a.hiddenBoss && !!(m.vis[m.i(a.x, a.y)] || (a.big && game.actorInSight(a)));
    const sensing = p && p.buff('detectDanger') > 0;
    const sensed = (a) => sensing && a.alive && a.faction === 'monster' && !a.isMerchant && !inSight(a) && !(a.isFinal && !a.revealed) && Math.hypot(a.x - p.x, a.y - p.y) < (game.sightRadius || game.vision) * 1.2;
    const step = 4.5 * Math.min(dt, 0.1);
    for (const a of all) {
      if (a.isPlayer) continue;
      const tgt = inSight(a) ? 1 : 0;
      let f = this.fade.get(a);
      if (f === undefined || opts.snap) f = opts.snap ? tgt : 0;
      f = f < tgt ? Math.min(tgt, f + step) : Math.max(tgt, f - step);
      // (off the map: the Ashmother up in the smoke)
      if (sensed(a) || a.x < 0) f = 0;
      this.fade.set(a, f);
    }
    for (const a of this.fade.keys()) if (!all.includes(a)) this.fade.delete(a);
    for (const a of this.bobs.keys()) if (!all.includes(a)) this.bobs.delete(a);
    const actors = all.filter((a) => a.isPlayer || this.fade.get(a) > 0);
    actors.sort((a, b) => a.y - b.y);
    const now = performance.now();
    for (const a of actors) {
      const d = a.isPlayer ? pd : this.disp.get(a);
      let bx = 0, by = 0;
      const b = this.bumps.get(a);
      if (b) {
        const t = (now - b.t0) / 160;
        if (t >= 1) this.bumps.delete(a);
        else {
          const s = Math.sin(t * Math.PI) * 0.3;
          bx = b.dx * s;
          by = b.dy * s;
        }
      }
      const [hx, hy0] = this.hopOffset(a, dt);
      // CqActor.update: while a step's 0.2 s tween runs the sprite bobs up,
      // sin(c) x 1.2 art pixels with c rising 0.5 a frame (30 a second)
      let st = this.bobs.get(a);
      if (!st || st.x !== a.x || st.y !== a.y) {
        const moved = !!st && !opts.snap;
        st = { x: a.x, y: a.y, t0: moved ? now : -1e9 };
        this.bobs.set(a, st);
      }
      const bt = (now - st.t0) / 1000;
      const hy = hy0 - (a.alive && bt < 0.2 ? (Math.sin(15 * bt) * 1.2) / 16 : 0);
      if (!a.alive && this.dying.has(a) && now >= this.dying.get(a).t0) this.drawDying(game, a, this.dying.get(a).at || d, ox, oy, T, now);
      else if (a.isPlayer && this.revive) {
        // an Ankh: your death spin where you fell, then nothing until you rise
        const rv = this.revive;
        if (now < rv.t0 + 1000 && this.dying.has(a)) this.drawDying(game, a, { x: rv.x, y: rv.y }, ox, oy, T, now);
      }
      else {
        this.curFade = a.isPlayer ? 1 : this.fade.get(a);
        // CqDragon.draw while it flies in (hoverProgress 0 to 1 over a second,
        // evenly): unseen before, then dropping from up to 100 px (at 2x zoom)
        // above and from behind its facing, fading in as the square root
        let fx = 0, fy = 0;
        const flyT0 = this.flyIn && this.flyIn.get(a);
        if (flyT0 !== undefined) {
          const pr = Math.min(1, Math.max(0, (now - flyT0) / 1000));
          if (pr >= 0.999) this.flyIn.delete(a);
          if (pr <= 0.005) continue;
          const q2 = (1 - pr) ** 2, q4 = (1 - pr) ** 4;
          const f = a.faceDir || [a.facing || 1, 0];
          const [sx, sy] = f[0] > 0 ? [-30, -10] : f[0] < 0 ? [30, -10] : f[1] < 0 ? [5, 20] : [-5, -20];
          fx = (sx * q2) / 32;
          fy = (sy * q2 - 100 * q4) / 32;
          this.curFade *= Math.sqrt(pr);
        }
        this.drawActor(game, a, ox + (d.x + bx + hx + fx) * T, oy + (d.y + by + hy + fy) * T, T, [(d.x + bx + hx + fx) * 16, (d.y + by + hy + fy) * 16]);
        this.curFade = 1;
      }
    }
    // Act 5 (experimental), Facing: which way you face, what your guard
    // covers, where each attack on you comes from, and which way a
    // committed monster faces
    if (game.a5Facing && game.a5Facing() && p && p.alive) this.drawFacing(game, ox, oy, T, m);
    // the Ashmother climbing away into the smoke (ours): up and fading over a second
    if (this.flyOuts && this.flyOuts.length) {
      this.flyOuts = this.flyOuts.filter((f) => now - f.t0 < 1000);
      for (const f of this.flyOuts) {
        if (!m.vis[m.i(f.at[0], f.at[1])]) continue;
        const pr = (now - f.t0) / 1000;
        const keep = f.a.x, keepY = f.a.y;
        this.curFade = 1 - pr;
        this.drawActor(game, f.a, ox + f.at[0] * T, oy + (f.at[1] - 3.2 * pr * pr) * T, T, null);
        this.curFade = 1;
        f.a.x = keep;
        f.a.y = keepY;
      }
    }
    // CqActor.updateVisibilityTween: Sense Danger shows monsters you can't see
    // (out of sight or invisible) within 1.2x your sight, as a dark shape
    if (p && p.buff('detectDanger') > 0) {
      ctx.save();
      ctx.globalAlpha = 0.85;
      for (const a of game.mobs) {
        if (!a.alive || a.faction !== 'monster' || a.isMerchant) continue;
        const seen = inSight(a) && !(a.has('invisible') && !game.hasSpy('', 'seeInvisible'));
        if (seen || Math.hypot(a.x - p.x, a.y - p.y) >= (game.sightRadius || game.vision) * 1.2) continue;
        if (a.isFinal && !a.revealed) continue;
        const d = this.disp.get(a) || { x: a.x, y: a.y };
        const X = ox + d.x * T, Y = oy + d.y * T;
        if (a.sprite === 'dragon_boss') this.atlas.drawNamed(ctx, 'dragon', 'dragon_hidden', X - T * 1.5, Y - T * 2.5, T * 4, {});
        else if (a.sprite === 'final_boss') this.atlas.drawNamed(ctx, 'finalboss', 'finalboss_hidden', X - T * 2.5, Y - T * 4.5, T * 6, {});
        else if (a.sprite && a.sprite.startsWith('large_')) this.atlas.drawNamed(ctx, 'large', 'hidden_1', X - T / 2, Y - T, T * 2, {});
        else this.atlas.drawNamed(ctx, 'monsters', 'hidden_1', X, Y, T, {});
      }
      ctx.restore();
    }
    // CqActor.showRecruitmentCost: while you aim Recruit, every monster in
    // sight shows its price under it (yellow if you can pay, red if not), or
    // a red x if it can't be hired
    if (opts.recruit && p) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = `bold ${Math.max(10, Math.round(0.4 * T))}px system-ui, sans-serif`;
      ctx.lineWidth = Math.max(2, T / 12);
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      for (const a of game.mobs) {
        if (!a.alive || !inSight(a) || (a.has('invisible') && !game.hasSpy('', 'seeInvisible'))) continue;
        const cost = game.recruitmentCost(a);
        const text = cost > 0 ? `${cost}g` : 'x';
        ctx.fillStyle = cost > 0 && cost <= p.gold ? '#f9dd43' : '#e34e4e';
        const d = this.disp.get(a) || { x: a.x, y: a.y };
        const X = ox + (d.x + 0.5) * T, Y = oy + (d.y + 0.45) * T;
        ctx.strokeText(text, X, Y);
        ctx.fillText(text, X, Y);
      }
      ctx.restore();
    }
    this.drawFx(ctx, ox, oy, T, dt);
    // pickups: rise 48 px at 2x zoom and fade over a second, easing out
    this.pickups = this.pickups.filter((q) => (q.t += dt) < 1);
    for (const q of this.pickups) {
      const e = 1 - Math.pow(1 - q.t, 3);
      ctx.globalAlpha = 1 - e;
      this.atlas.drawNamed(ctx, q.sheet, q.sprite, ox + q.x * T, oy + (q.y - 1.5 * e) * T, T);
    }
    ctx.globalAlpha = 1;
    // floating text
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fs = Math.max(11, Math.round(T * 0.42));
    ctx.font = `bold ${fs}px system-ui, sans-serif`;
    const before = this.floats.length;
    this.floats = this.floats.filter((f) => (f.t += dt) < (f.dur || 1.1));
    if (this.floats.length < before && this.floatQueue.length) this.startFloats();
    const cubicOut = (k) => 1 - Math.pow(1 - k, 3);
    for (const f of this.floats) {
      if (f.dmg) {
        const e = cubicOut(Math.min(1, f.t / f.dur));
        const px = Math.max(8, Math.round(f.size * T * 0.8));
        ctx.font = `bold ${px}px system-ui, sans-serif`;
        const fx = ox + (f.x + 0.5 + f.drift * e) * T;
        const fy = oy + (f.y + f.y0 - f.rise * e) * T;
        ctx.globalAlpha = Math.max(0, 1 - e);
        ctx.lineWidth = Math.max(3, px / 4);
        ctx.strokeStyle = '#000';
        ctx.strokeText(f.text, fx, fy);
        ctx.fillStyle = f.color === '#ff2222' ? '#ff6b6b' : f.color;
        ctx.fillText(f.text, fx, fy);
        ctx.font = `bold ${fs}px system-ui, sans-serif`;
        continue;
      }
      // CqFloatText: up 10 original pixels over 0.6 s (cubic out), then a
      // half-second fade where it stopped (ours: held there first while a
      // long one is read)
      const fx = ox + f.x * T + T / 2;
      const fy = oy + f.y * T - T * 1.15 - (10 / 16) * T * cubicOut(Math.min(1, f.t / 0.6)); // above the damage numbers
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, f.t - (f.hold || 0.6)) / 0.5);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#000';
      ctx.strokeText(f.text, fx, fy);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, fx, fy);
    }
    ctx.globalAlpha = 1;
    // standing on the way out: the original's prompt above the hero
    if (p.alive && !game.inCutscene && game.atExit && game.atExit() && game.state !== 'over') {
      const key = game.isTower ? 'NOTIFY_UPSTAIRS_M' : game.map.outdoors ? 'NOTIFY_OUTEXIT_M' : 'NOTIFY_DOWNSTAIRS_M';
      const def = game.isTower ? 'Tap to head\nupstairs' : game.map.outdoors ? 'Tap to travel\nonwards' : 'Tap to head\ndownstairs';
      const lines = game.db.str(key, def).split(/\\n|\n/);
      const fx = ox + pd.x * T + T / 2;
      let fy = oy + pd.y * T - T * 0.35 - (lines.length - 1) * fs * 1.15;
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#000';
      ctx.fillStyle = '#ffffff';
      for (const ln of lines) {
        ctx.strokeText(ln, fx, fy);
        ctx.fillText(ln, fx, fy);
        fy += fs * 1.15;
      }
    }
    if (this.title) {
      this.title.t += dt;
      const t = this.title.t;
      this.titleBox = null;
      if (t > 3) this.title = null;
      else if (t >= 0) {
        ctx.globalAlpha = Math.min(1, t * 3, (3 - t) * 2);
        const ts = this.fitFont(ctx, this.title.text, Math.round(Math.min(30, this.cssW / 14)), (n) => `bold ${n}px Georgia, serif`);
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#000';
        // below the notice column when that reaches this far down
        const ty = Math.max(this.cssH * 0.3, this.noticeBottom ? this.noticeBottom + 34 : 0);
        ctx.strokeText(this.title.text, this.cssW / 2, ty);
        // where it sits, so the message log can keep clear of it
        const tw = ctx.measureText(this.title.text).width;
        this.titleBox = { left: this.cssW / 2 - tw / 2, right: this.cssW / 2 + tw / 2, top: ty - ts, bottom: ty + (this.title.sub ? 36 : 8) };
        ctx.fillStyle = '#f2d28a';
        ctx.fillText(this.title.text, this.cssW / 2, ty);
        if (this.title.sub) {
          this.fitFont(ctx, this.title.sub, Math.round(Math.min(18, this.cssW / 24)), (n) => `${n}px system-ui, sans-serif`);
          ctx.lineWidth = 4;
          ctx.strokeText(this.title.sub, this.cssW / 2, ty + 30);
          ctx.fillStyle = '#ddd';
          ctx.fillText(this.title.sub, this.cssW / 2, ty + 30);
        }
        ctx.globalAlpha = 1;
      }
    }
    // a boss's name as it makes its entrance (GameUI.showBossName): shown,
    // held, then faded over half a second
    if (this.bossName) {
      const b = this.bossName;
      b.t += dt;
      const a = b.t < b.hold ? 1 : 1 - (b.t - b.hold) / 0.5;
      this.bossBox = null;
      if (a <= 0) this.bossName = null;
      else {
        ctx.globalAlpha = a;
        const bs = this.fitFont(ctx, b.text, Math.round(Math.min(40, this.cssW / 10)), (n) => `bold ${n}px Georgia, serif`);
        ctx.textAlign = 'center';
        ctx.lineWidth = 6;
        ctx.strokeStyle = '#000';
        const ty = Math.max(this.cssH * 0.28, this.noticeBottom ? this.noticeBottom + 42 : 0);
        ctx.strokeText(b.text, this.cssW / 2, ty);
        const bw = ctx.measureText(b.text).width;
        this.bossBox = { left: this.cssW / 2 - bw / 2, right: this.cssW / 2 + bw / 2, top: ty - bs, bottom: ty + 10 };
        ctx.fillStyle = '#fff';
        ctx.fillText(b.text, this.cssW / 2, ty);
        ctx.globalAlpha = 1;
      }
    }
    // full-screen flash (the original's camera flash), fading out linearly
    const f = this.screenFlash;
    if (f) {
      f.t += dt;
      const al = 1 - f.t / f.dur;
      if (al <= 0) this.screenFlash = null;
      else {
        ctx.fillStyle = `rgba(${f.color},${al * (f.base ?? 1)})`;
        ctx.fillRect(0, 0, this.cssW, this.cssH);
      }
    }
  }


  // Sets a font no larger than size at which text fits across the screen
  // (12px to spare each side, outline included); a long boss name or level
  // title shrinks rather than running off both edges. Returns the size used.
  fitFont(ctx, text, size, font) {
    ctx.font = font(size);
    const room = this.cssW - 24, w = ctx.measureText(text).width;
    if (w > room) {
      size = Math.max(10, Math.floor((size * room) / w));
      ctx.font = font(size);
    }
    return size;
  }

  // ---------- the original's small animations ----------
  // Pixel colours of a sprite (16x16), for colouring spell balls and bursts.
  spriteColors(sheet, name) {
    const key = sheet + ':' + name;
    if (this.colorCache.has(key)) return this.colorCache.get(key);
    let data = null;
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 16;
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = false;
      this.atlas.drawNamed(g, sheet, name, 0, 0, 16);
      data = g.getImageData(0, 0, 16, 16).data;
    } catch (e) {
      data = null;
    }
    this.colorCache.set(key, data);
    return data;
  }
  // as the original's randomColorBiased: the pixel near (u, v), jittered
  pickColor(data, u, v, jitter) {
    if (!data) return '#fff';
    u = Math.max(0, Math.min(1, u + jitter * (Math.random() - 0.5)));
    v = Math.max(0, Math.min(1, v + jitter * (Math.random() - 0.5)));
    const x = Math.min(15, Math.floor(u * 16)), y = Math.min(15, Math.floor(v * 16));
    const k = (y * 16 + x) * 4;
    return `rgb(${data[k]},${data[k + 1]},${data[k + 2]})`;
  }
  // A burst of ten specks that fly out and fade over a quarter second.
  burst(x, y, colors) {
    for (let k = 0; k < 10; k++) {
      this.fx.push({ x, y, vx: (Math.random() * 2 - 1) * 50 / 16, vy: (Math.random() * 2 - 1) * 50 / 16, age: 0, life: 0.25,
        s0: 1 + 0.5 * Math.random(), color: this.pickColor(colors, Math.random(), Math.random(), 0) });
    }
  }
  // A spinning ball of dots coloured like the source sprite.
  shootBall(from, to, colors, onHit) {
    const dots = [];
    const n = Math.floor(71);
    for (let k = 1; k < n; k++) {
      let u, v;
      do {
        u = 1 / 14 + Math.random() * (12 / 14);
        v = 1 / 14 + Math.random() * (12 / 14);
      } while (Math.hypot(u - 0.5, v - 0.5) / 0.7071 > Math.random());
      dots.push({ u, v, r: (1 + 0.5 * Math.floor(Math.random() * 6)) / 2, color: this.pickColor(colors, u, v, 0.1) });
    }
    this.addShot({ kind: 'ball', from, to, dots, angle: 0, onHit });
  }
  shootItem(from, to, sprite, onHit) {
    // the original starts the arrow 8 px along its path (a quarter tile at 32 px tiles)
    this.addShot({ kind: 'item', from, to, sprite, onHit, t0: 0.25 / Math.max(0.5, Math.hypot(to.x - from.x, to.y - from.y)) });
  }
  // Pixels of a spell's or item's icon, as the original colours balls and bursts.
  iconColors(S) {
    return this.spriteColors(S.isSpell ? 'spells' : 'items', S.sprite);
  }
  // A burst coloured by the actor's own sprite, as the original does when a
  // polymorph starts or ends and when a mirror image vanishes.
  actorBurst(game, a) {
    let data = null;
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 16;
      const keep = this.ctx;
      this.ctx = c.getContext('2d');
      this.spriteOnly = true;
      try {
        this.drawActor(game, a, 0, 0, 16);
      } finally {
        this.ctx = keep;
        this.spriteOnly = false;
      }
      data = c.getContext('2d').getImageData(0, 0, 16, 16).data;
    } catch (e) {
      data = null;
    }
    this.burst(a.x, a.y, data);
  }
  flyOut(a, at, face) {
    (this.flyOuts || (this.flyOuts = [])).push({ a, at, face, t0: performance.now() });
  }
  spellBurst(x, y, S) {
    this.burst(x, y, this.iconColors(S));
  }
  // Starts what the original shows for a spell aimed at another actor, after
  // `wait` seconds; returns how long until it lands.
  launch(a, v, S, wait) {
    const from = { x: a.x, y: a.y }, to = { x: v.x, y: v.y };
    const flight = Math.min(0.25, (Math.hypot(to.x - from.x, to.y - from.y) * 32) / 320);
    const go = () => {
      if (S.isSpell && !S.magical) {
        if (['VENOM', 'ACID', 'FIREBREATH', 'FROSTBREATH'].includes(S.id)) this.shootBall(from, to, this.iconColors(S), null);
        else if (S.id === 'BOW' || S.id === 'BOW_POISON') this.shootItem(from, to, 'arrow', null);
      } else if (S.id === 'CHAKRAM') this.shootItem(from, to, S.sprite, null);
      else if (S.id !== 'SPYGLASS') this.shootBall(from, to, this.iconColors(S), null);
    };
    if (wait > 0) setTimeout(go, wait * 1000);
    else go();
    // other physical skills land after a fixed pause: a tenth of a second for the pistol
    if (S.isSpell && !S.magical && !['VENOM', 'ACID', 'FIREBREATH', 'FROSTBREATH', 'BOW', 'BOW_POISON'].includes(S.id)) return S.id === 'PISTOL' ? 0.1 : 0.25;
    if (S.id === 'SPYGLASS') return 0;
    return flight;
  }
  addShot(s) {
    // 320 px a second at the original's 2x zoom, never longer than a quarter second
    const d = Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y);
    s.dur = Math.min(0.25, (d * 32) / 320);
    s.t = s.t0 || 0;
    s.x0 = s.from.x;
    s.y0 = s.from.y;
    this.shots.push(s);
  }

  // As the original's doDeathEffect: tinted 0xFF8080, spinning at 200 to 300
  // degrees a second either way (faster for a monster that carried loot, which
  // also gives off a grey sparkle) and shrinking to nothing over half a second.
  // opts.dur and opts.mult: the act bosses' death and your last one take 2.22 s
  // at 0.45 of the spin (CqMob and CqPlayer doDeathEffect); opts.fade is
  // CqActor.fadeOut (the final boss's tentacles and eyes): no tint and no
  // spin, the alpha stepping 0.15 a frame to nothing while it shrinks at 0.3
  // of its size a second, gone at opts.dur.
  die(a, loot, delay = 0, opts = {}) {
    const mult = (loot ? 1.6 : 1) * (opts.mult || 1);
    const speed = (200 + 100 * Math.random()) * mult * (Math.random() < 0.5 ? -1 : 1);
    this.dying.set(a, { t0: performance.now() + delay * 1000, dur: opts.dur || (a.isPlayer ? 1 : 0.5), speed, fade: !!opts.fade, at: opts.at || null });
    if (loot) setTimeout(() => this.particles(a.x, a.y, 20, 0.2, 'chest'), delay * 1000);
  }
  // As the original's injure effect: ten red droplets from whoever is hurt.
  injure(a) {
    this.particles(a.x, a.y, 10, 0.2, 'injure');
  }
  // CqEffectSmoke: puffs from anywhere in a box 24 px (at 2x zoom) across,
  // drifting up 3 to 12 px a second and sideways up to 5, each a 9 px ball
  // shading top to bottom between two smoke colours, turning at up to 360
  // degrees a second and fading out over 0.8 to 2 seconds.
  smoke(x, y, n) {
    const col = () => {
      if (Math.random() < 0.17) return '#fd5a41';
      if (Math.random() < 0.2) return '#ae2f1f';
      const g = Math.floor(32 + 64 * Math.random());
      return `rgb(${g},${g},${g})`;
    };
    for (let k = 0; k < n; k++)
      this.fx.push({ kind: 'smoke', x: x + (24 * Math.random() - 11.5) / 32, y: y + (24 * Math.random() - 11.5) / 32,
        vx: (-5 + 10 * Math.random()) / 32, vy: (-12 + 9 * Math.random()) / 32, age: 0, life: 0.8 + 1.2 * Math.random(),
        ang: ((360 * Math.random() - 180) * Math.PI) / 180, spin: ((720 * Math.random() - 360) * Math.PI) / 180, c1: col(), c2: col() });
  }
  particles(x, y, n, life, kind, speed = 100 / 32) {
    for (let k = 0; k < n; k++)
      this.fx.push({ x, y, vx: (Math.random() * 2 - 1) * speed, vy: (Math.random() * 2 - 1) * speed, age: 0, life, kind,
        s0: 1, color: kind === 'injure' ? '#dd1111' : '#e1e1e1' });
  }
  drawDying(game, a, d, ox, oy, T, now) {
    const st = this.dying.get(a);
    const t = Math.max(0, (now - st.t0) / 1000);
    const k = Math.min(1, t / st.dur);
    const size = T * 3;
    if (!this._dieCanvas) {
      this._dieCanvas = document.createElement('canvas');
      this._dieMask = document.createElement('canvas');
    }
    const c = this._dieCanvas, m = this._dieMask;
    if (c.width !== size) c.width = c.height = m.width = m.height = size;
    const cx = c.getContext('2d'), mx = m.getContext('2d');
    cx.imageSmoothingEnabled = false;
    mx.imageSmoothingEnabled = false;
    cx.clearRect(0, 0, size, size);
    mx.clearRect(0, 0, size, size);
    // the sprite alone, then its colour multiplied by 0xFF8080
    const keep = this.ctx;
    this.ctx = cx;
    this.spriteOnly = true;
    try {
      this.drawActor(game, a, T, T, T);
    } finally {
      this.ctx = keep;
      this.spriteOnly = false;
    }
    mx.drawImage(c, 0, 0);
    cx.globalCompositeOperation = 'multiply';
    cx.fillStyle = '#ff8080';
    cx.fillRect(0, 0, size, size);
    cx.globalCompositeOperation = 'destination-in';
    cx.drawImage(m, 0, 0);
    cx.globalCompositeOperation = 'source-over';
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(ox + (d.x + 0.5) * T, oy + (d.y + 0.5) * T);
    if (st.fade) {
      // CqActor.fadeOut: the sprite as it is, fading and slowly shrinking
      ctx.globalAlpha = Math.max(0, 1 - 0.15 * 30 * t);
      const s = Math.max(0, 1 - 0.3 * 0.5 * t);
      ctx.scale(s, s);
      ctx.drawImage(m, -size / 2, -size / 2);
    } else {
      ctx.rotate((st.speed * t * Math.PI) / 180);
      ctx.scale(1 - k, 1 - k);
      ctx.drawImage(c, -size / 2, -size / 2);
    }
    ctx.restore();
  }


  addPickup(x, y, sheet, sprite) {
    this.pickups.push({ x, y, sheet, sprite, t: 0 });
  }
  // As the original's GlowFilter (blur 8 px at 2x zoom, strength 1.6): an
  // outline of colour around a sprite, drawn behind it.
  glow(draw, color, T, blur = 8) {
    const ctx = this.ctx;
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = Math.max(3, (blur / 64) * T);
    for (let k = 0; k < 5; k++) draw(); // stacked for a bright, solid edge
    ctx.restore();
  }
  // As the original's CqItem.computeGlowColor.
  itemGlowColor(it) {
    const hex = (n) => '#' + n.toString(16).padStart(6, '0');
    if (it.buffs && it.buffs.consecrate > 0) return hex(it.legendary ? 16762052 : 16777215);
    if (it.legendary) return hex(16711680);
    if ((it.magicBuff || 0) >= 2 || (it.mainBuff || 0) >= 2) return hex(15182104);
    if (it.mainBuff === 1 && it.magicBuff === 1) return hex(2089175);
    if (it.magicBuff === 1) return hex(3988005);
    if (it.mainBuff === 1) return hex(2125023);
    return null;
  }
  // As the original's CqActor.getGlowColor: grey for statuses, blue when
  // timed buffs outweigh debuffs, red when debuffs win, yellow when even.
  actorGlowColor(a) {
    // CqDragon.getGlowColor: orange while it draws breath for fire
    if (a.sprite === 'dragon_boss' && a.fireCharge > 0) return '#ff8040';
    // Act 4 (beta): her breath held, a champion's gold, your Shadow's violet
    if (a.ashmother && a.ash && a.ash.breath) return '#ff8040';
    if (a.champion && a.alive) return '#ffcc33';
    if ((a.trait === 'shadow' || a.shadowEcho) && a.alive) return '#9050ff';
    if (!a.timers || !a.timers.length) return null;
    let up = 0, down = 0, status = false;
    for (const t of a.timers)
      for (const [k, v] of Object.entries(t.buffs || {})) {
        if (['sleep', 'charm', 'fear', 'paralysis', 'blind', 'freeze_time', 'calm_enemy', 'daze', 'taunt'].includes(k)) status = true;
        else if (k === 'invisible' || k === 'antivenom' || k === 'magicMirror') continue;
        else if (v > 0) up += v;
        else if (v < 0) down -= v;
      }
    if (status) return '#a0a0a0';
    if (up > down) return '#5396ea';
    if (down > up) return '#e34e4e';
    if (up > 0 && down > 0) return '#eae653';
    return null;
  }

  // a one-colour copy of a sprite canvas
  // the sprite with its green and blue scaled to g (0..255)
  tinted(src, g) {
    const c = this.tintCanvas || (this.tintCanvas = document.createElement('canvas'));
    if (c.width !== src.width || c.height !== src.height) {
      c.width = src.width;
      c.height = src.height;
    }
    const x = c.getContext('2d');
    x.globalCompositeOperation = 'copy';
    x.drawImage(src, 0, 0);
    x.globalCompositeOperation = 'multiply';
    x.fillStyle = `rgb(255,${g},${g})`;
    x.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = 'destination-in';
    x.drawImage(src, 0, 0);
    x.globalCompositeOperation = 'source-over';
    return c;
  }

  silhouette(src, color) {
    const c = this.silCanvas || (this.silCanvas = document.createElement('canvas'));
    if (c.width !== src.width || c.height !== src.height) {
      c.width = src.width;
      c.height = src.height;
    }
    const x = c.getContext('2d');
    x.globalCompositeOperation = 'copy';
    x.drawImage(src, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color;
    x.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = 'source-over';
    return c;
  }

  // CqMob.tweenDroppedLoot / dropHealthNearby / CqLevel.moveItemUnderXY: a
  // drop slides from where it came from to its tile, easing out
  flyLoot(l, from, dur, delay = 0, orb = false) {
    const g = this.game;
    const m = g && g.map;
    const srcSeen = !!(m && m.inb(from[0], from[1]) && m.vis[m.i(from[0], from[1])]);
    this.lootAnim.set(l, { fx: from[0], fy: from[1], dur, t0: performance.now() + delay * 1000, orb, srcSeen });
  }

  // CqPlayer.respawn: moveToPixel from where you fell to where you rise,
  // sliding the usual way however far that is
  slideFrom(a, x, y) {
    this.disp.set(a, { x, y, tx: a.x, ty: a.y });
  }

  linger(a, seconds) {
    this.lingering.set(a, performance.now() + seconds * 1000);
  }
  // The startle hop (dir 2: up) and dodges (0 down, 1 left, 2 up, 3 right).
  hop(a, dir) {
    this.hops.set(a, { dir, c: 0 });
  }
  hopOffset(a, dt) {
    const h = this.hops.get(a);
    if (!h) return [0, 0];
    h.c += 2 * (dt / 0.033);
    if (h.c >= 50) {
      this.hops.delete(a);
      return [0, 0];
    }
    let o = h.c <= 4 ? 2 * h.c : 8 - 0.25 * (h.c - 4);
    if (o < 0) o = 0;
    o /= 32; // original pixels at 2x zoom, in tiles
    return h.dir === 0 ? [0, o] : h.dir === 1 ? [-o, 0] : h.dir === 2 ? [0, -o] : [o, 0];
  }
  // CqActor.dropCloneItem over a drop: the copy flies out (0.3 s, easing
  // out), and from 0.2 s spins at 100 degrees a second and shrinks away
  // over 0.45 s
  itemFall(from, to, sheet, sprite) {
    (this.falls || (this.falls = [])).push({ from, to, sheet, sprite, t: 0 });
  }

  drawFx(ctx, ox, oy, T, dt) {
    this.falls = (this.falls || []).filter((f) => (f.t += dt) < 0.65);
    for (const f of this.falls) {
      const e = 1 - Math.pow(1 - Math.min(1, f.t / 0.3), 3);
      const x = f.from[0] + (f.to[0] - f.from[0]) * e, y = f.from[1] + (f.to[1] - f.from[1]) * e;
      const s = f.t < 0.2 ? 1 : Math.max(0, 1 - (f.t - 0.2) / 0.45);
      ctx.save();
      ctx.translate(ox + (x + 0.5) * T, oy + (y + 0.5) * T);
      if (f.t > 0.2) ctx.rotate((-100 * (f.t - 0.2) * Math.PI) / 180);
      ctx.scale(s, s);
      this.atlas.drawNamed(ctx, f.sheet, f.sprite, -0.4 * T, -0.4 * T, T * 0.8);
      ctx.restore();
    }
    for (const s of this.shots) {
      s.t += (dt * (1 - (s.t0 || 0))) / Math.max(0.001, s.dur);
      const tx = s.to.x, ty = s.to.y;
      const t = Math.min(1, s.t);
      const x = s.x0 * (1 - t) + tx * t, y = s.y0 * (1 - t) + ty * t;
      const cx = ox + (x + 0.5) * T, cy = oy + (y + 0.5) * T;
      ctx.save();
      ctx.translate(cx, cy);
      if (s.kind === 'ball') {
        s.angle += ((20 + 15 * Math.random()) * Math.PI) / 180;
        ctx.rotate(s.angle);
        const size = (27 / 32) * T; // 13 px at 2x zoom, plus one
        for (const d of s.dots) {
          ctx.fillStyle = d.color;
          ctx.beginPath();
          ctx.arc((d.u - 0.5) * size, (d.v - 0.5) * size, (d.r * T) / 16, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.rotate(Math.atan2(ty - s.y0, tx - s.x0));
        this.atlas.drawNamed(ctx, 'items', s.sprite, -T / 2, -T / 2, T);
      }
      ctx.restore();
      if (s.t >= 1 && !s.done) {
        s.done = true;
        if (s.onHit) s.onHit();
      }
    }
    this.shots = this.shots.filter((s) => !s.done);
    for (const p of this.fx) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const k = p.age / p.life;
      if (k >= 1) continue;
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = p.color;
      if (p.kind === 'chest') {
        const s = (6 / 32) * T;
        ctx.globalAlpha = (1 - k) * 0.7;
        ctx.fillRect(ox + (p.x + 0.5) * T - s / 2, oy + (p.y + 0.5) * T - s / 2, s, s);
        continue;
      }
      if (p.kind === 'smoke') {
        p.ang += p.spin * dt;
        const r = (4.5 / 32) * T;
        ctx.save();
        ctx.translate(ox + (p.x + 0.5) * T, oy + (p.y + 0.5) * T);
        ctx.rotate(p.ang);
        const gr = ctx.createLinearGradient(0, -r, 0, r);
        gr.addColorStop(0, p.c1);
        gr.addColorStop(1, p.c2);
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }
      if (p.kind === 'injure') {
        ctx.beginPath();
        ctx.arc(ox + (p.x + 0.5) * T, oy + (p.y + 0.5) * T, (2.5 / 32) * T, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      const r = (p.s0 * (1 - k) * T) / 16;
      ctx.beginPath();
      ctx.arc(ox + (p.x + 0.5) * T, oy + (p.y + 0.5) * T, Math.max(0.5, r), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    this.fx = this.fx.filter((p) => p.age < p.life);
  }

  drawActor(game, a, dx, dy, T, art = null) {
    const ctx = this.ctx;
    const flashAt = this.flashes.get(a);
    const tintG = flashAt ? Math.min(255, 128 + Math.floor(((performance.now() - flashAt) / 1000) * 30) * 8) : 255;
    if (flashAt && tintG >= 255) this.flashes.delete(a);
    // as the original: friends and merchants show faintly when invisible;
    // invisible enemies stay hidden unless a spyglass insight lets you see them
    const invis = a.has('invisible');
    const fade = this.curFade == null ? 1 : this.curFade;
    let alpha = 1;
    if (invis && !a.isPlayer) {
      if (a.faction !== 'monster') alpha = 0.67;
      else if (game.hasSpy('', 'seeInvisible')) alpha = 0.4;
      else return;
    } else if (invis) alpha = 0.67;
    alpha *= fade;
    // shadow
    if (!this.spriteOnly) {
      ctx.fillStyle = `rgba(0,0,0,${0.3 * fade})`;
      ctx.beginPath();
      ctx.ellipse(dx + T / 2, dy + T * 0.88, T * 0.32, T * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const flip = a.facing < 0;
    const gcol = this.spriteOnly ? null : this.actorGlowColor(a);
    if (gcol) {
      ctx.save();
      ctx.shadowColor = gcol;
      ctx.shadowBlur = Math.max(3, T / 8);
    }
    // the sprite, drawn at art size and cut away where scenery stands in
    // front of it (the original's drawCharacter), then scaled onto the screen
    const paint = (c, X, Y, S) => {
      if (a.polySprite && a.has('polymorph')) {
        this.atlas.drawNamed(c, 'monsters', a.polySprite, X, Y, S, { flip, alpha, color: '#f8f' });
      } else if (a.playerLook) {
        const f = playerFrame(a.playerLook.sprite, a.playerLook.female, a.playerLook.skin, a.playerLook.weapon || '');
        const sheet = a.playerLook.shade === 'shadow' && this.atlas.has('player_png__shadow') ? 'player_shadow' : 'player';
        this.atlas.drawFrame(c, sheet, f, X, Y, S, { flip, alpha: alpha * 0.7, glyph: '@', color: '#9cf' });
      } else if (a.isPlayer) {
        const w = a.equip && a.equip.WEAPON;
        const f = playerFrame(a.sprite, a.female, a.skin, w && !(a.buff('refuse_weapon') > 0) ? weaponKindFor(w.sprite) : '');
        this.atlas.drawFrame(c, 'player', f, X, Y, S, { flip, alpha, glyph: '@', color: '#fff' });
      } else if (a.sprite === 'dragon_boss') {
        // CqDragon.updateAnimation: one sprite for each way it faces
        const which = dragonFrame(a);
        // (the Ashmother, Act 4 (beta)'s boss, in her own violet)
        const sheet = a.ashmother && this.atlas.has('dragon_png__ash') ? 'dragon_ash' : 'dragon';
        this.atlas.drawNamed(c, sheet, which, X - S * 1.5, Y - S * 2.5, S * 4, { alpha, glyph: 'D', color: '#f60' });
      } else if (a.sprite === 'final_boss') {
        this.atlas.drawNamed(c, 'finalboss', 'finalboss', X - S * 2.5, Y - S * 4.5, S * 6, { alpha, glyph: 'X', color: '#a0f' });
      } else if (a.sprite && a.sprite.startsWith('large_')) {
        this.atlas.drawNamed(c, 'large', a.sprite, X - S / 2, Y - S, S * 2, { flip, alpha, glyph: 'T', color: '#a0f' });
      } else {
        this.atlas.drawNamed(c, 'monsters', a.sprite, X, Y, S, { flip, alpha, color: a.kind === 'dog' ? '#c96' : a.faction === 'player' ? '#8f8' : '#f88' });
      }
    };
    // the sprite's box in art pixels, relative to its tile
    const box = a.sprite === 'dragon_boss' ? [24, 40, 64, 64] : a.sprite === 'final_boss' ? [40, 72, 96, 96] : a.sprite && a.sprite.startsWith('large_') && !(a.polySprite && a.has('polymorph')) ? [8, 16, 32, 32] : [0, 0, 16, 16];
    let spr = art && !this.spriteOnly ? this.maskedSprite(paint, box, art[0], art[1]) : null;
    const sx0 = dx - (box[0] * T) / 16, sy0 = dy - (box[1] * T) / 16, sw = (box[2] * T) / 16, sh = (box[3] * T) / 16;
    // CqMob.remakeTierSprite: a champion wears a thin outline of its tier's
    // colour (purple, then orange, then red and pink by turns)
    if (spr && a.kind === 'mob' && (a.tier || 0) > 0 && !(a.polySprite && a.has('polymorph'))) {
      const tc = a.tier === 1 ? '#ae00ff' : a.tier === 2 ? '#df8d1a' : a.tier % 2 === 1 ? '#ff0000' : '#ff0072';
      const sil = this.silhouette(spr, tc);
      const o = T / 16;
      for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) ctx.drawImage(sil, sx0 + ox * o, sy0 + oy * o, sw, sh);
    }
    // a few stacked shadow passes give a bright, solid outline
    for (let pass = gcol ? 0 : 5; pass < 6; pass++) {
      if (pass === 5 && gcol) ctx.restore();
      if (spr) ctx.drawImage(pass === 5 && tintG < 255 ? this.tinted(spr, tintG) : spr, sx0, sy0, sw, sh);
      else paint(ctx, dx, dy, T);
    }
    if (this.spriteOnly) return;
    // Act 4 (beta): a shield-bearer's guarded side, a steel bar on that edge
    if (a.trait === 'shield' && a.alive && a.faceDir && fade > 0 && !(a.has('sleep') || a.has('paralysis'))) {
      const [fx, fy] = a.faceDir;
      ctx.save();
      ctx.globalAlpha = 0.85 * fade;
      ctx.fillStyle = '#c8d8ff';
      const t = Math.max(2, T / 12), L = T * 0.7, o = (T - L) / 2;
      if (fx > 0) ctx.fillRect(dx + T - t, dy + o, t, L);
      else if (fx < 0) ctx.fillRect(dx, dy + o, t, L);
      else if (fy > 0) ctx.fillRect(dx + o, dy + T - t, L, t);
      else ctx.fillRect(dx + o, dy, L, t);
      ctx.restore();
    }
    const bm = this.blocks.get(a);
    if (bm) {
      const t = (performance.now() - bm.t0) / 1000;
      if (t >= 0.45) this.blocks.delete(a);
      else {
        const img = this.atlas.images['combat_block_' + bm.side + '_png'];
        if (img) {
          ctx.save();
          ctx.globalAlpha = Math.min(1, 4.444 * (0.45 - t)) * fade;
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(img, dx, dy, T, T);
          ctx.restore();
        }
      }
    }
    // A big sprite's status icon sits above the art itself (ours): the
    // original put it at the top of the sprite's box, which for the dragons
    // is well inside them, since their frames have empty space above.
    const bigKey = box[2] > 16 && !(a.polySprite && a.has('polymorph'))
      ? (a.sprite === 'dragon_boss' ? (a.ashmother ? 'ash:' : 'dragon:') + dragonFrame(a) : a.sprite + (flip ? ':f' : ''))
      : null;
    // status icons from the original: dots while unaware (centred above; ours
    // adds a '?' once it half-suspects you),
    // '!' flashing for a moment when it notices you, and charm, fear and
    // sleep markers at the top right.
    // (ours: a merchant shows its status marks too, but none of the alert ones)
    if ((a.kind === 'mob' || a.kind === 'dog' || a.isPlayer) && a.alive) {
      let icon = null, centred = false, ia = alpha;
      // CqDog.draw: the charm mark while charmed or turned into something;
      // CqPlayer.draw: the fear mark while dazed
      if (a.kind === 'dog') icon = a.has('polymorph') || a.has('charm') ? 'status_charm_png' : null;
      else if (a.isPlayer) icon = a.has('daze') ? 'status_fear_png' : null;
      else if (a.has('charm')) icon = 'status_charm_png';
      else if (a.has('fear') || a.has('paralysis') || a.has('blind') || a.has('daze')) icon = 'status_fear_png';
      else if (a.has('sleep')) icon = 'status_sleep_png';
      else if (a.isMerchant) icon = null;
      else {
        const since = a.alertedAt ? (Date.now() - a.alertedAt) / 1000 : 99;
        const flash = Math.max(0, Math.min(1, 2 - 2 * since));
        if (flash > 0 && a.aware > 0) {
          icon = 'alert_alerted_png';
          ia = alpha * flash;
        } else if (a.aware <= 0 && a.behaviour !== 'Tentacle') {
          // ours: a '?' once it half-suspects you (awareness 0, where one
          // more sighting alerts it), the original's dots before that (-1)
          icon = a.aware === 0 ? 'suspect' : 'alert_unaware_png';
          centred = true;
        }
      }
      if (icon) {
        const img = icon === 'suspect' ? this.suspectIcon() : this.atlas.images[icon];
        let ix = centred ? dx : dx + T / 2, iy = dy - T / 2;
        const bb = bigKey && this.artBounds(bigKey, paint, box, alpha);
        if (bb) {
          const l = sx0 + (bb.left * T) / 16, r = sx0 + (bb.right * T) / 16;
          ix = centred ? (l + r) / 2 - T / 2 : r - T / 2;
          iy = sy0 + (bb.top * T) / 16 - 0.6 * T;
        }
        if (img) {
          ctx.save();
          ctx.globalAlpha = ia;
          ctx.drawImage(img, ix, iy, T, T);
          ctx.restore();
        } else {
          ctx.fillStyle = 'rgba(160,200,255,0.9)';
          ctx.font = `bold ${Math.round(T * 0.4)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText({ alert_unaware_png: '?', alert_alerted_png: '!', status_sleep_png: 'z', status_charm_png: '♥', status_fear_png: '!' }[icon], ix + T / 2, iy + T * 0.7);
        }
      }
    }
    // Act 5 (experimental): a wound-up move's badge over its head (yellow: a
    // blow, Parry it; blue: a spell, Absorb it; red: nothing stops it, get
    // clear; purple: it follows you, guard), with how many moves you have before it lands; a raised guard
    // shows as a silver shield
    if (a.alive && (a.windup || a.guardUp || a.stance) && game.a5Eta) this.drawA5Badge(game, a, dx, dy, T, alpha * fade);
    const hpFrac = a.totalHp / a.totalMaxHp;
    // CqActor.updateHealthBar: an invisible enemy's bar would give it away
    const hidden = a.faction !== 'player' && !a.isPlayer && a.buff('invisible') > 0;
    if ((hpFrac < 0.999 || a.isBoss) && !hidden && fade > 0) {
      ctx.save();
      ctx.globalAlpha = fade;
      // GameUI.addHealthBar: a tile wide (40 art pixels for big sprites), 2 + zoom high
      const big = a.big || a.sprite === 'dragon_boss' || (a.sprite && a.sprite.startsWith('large_'));
      const bw = big ? T * 2.5 : T;
      const bh = Math.max(3, Math.round(T / 8));
      const bx = dx + T / 2 - bw / 2, by = dy + T + 1;
      ctx.fillStyle = '#444444';
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = '#000000';
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = a.faction === 'player' || a.isPlayer ? '#4cd964' : '#ff0000';
      ctx.fillRect(bx, by, bw * Math.max(0, hpFrac), bh);
      ctx.restore();
    }
  }

  drawFacing(game, ox, oy, T, m) {
    const ctx = this.ctx, p = game.player;
    const at = (a) => {
      const d = this.disp.get(a) || a;
      return [ox + d.x * T, oy + d.y * T];
    };
    // a big arrow coming in to your tile from (dx, dy): its tail on that side,
    // its head at your tile's edge
    const arrow = (x0, y0, dx, dy, col, scale, alpha) => {
      const len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
      const cx = x0 + T / 2, cy = y0 + T / 2;
      const tail = T * (0.5 + 0.55 * scale), head = T * 0.3;
      const tx = cx + ux * tail, ty = cy + uy * tail, hx = cx + ux * head, hy = cy + uy * head;
      const w = T * 0.2 * scale, hl = T * 0.24 * scale;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const path = () => {
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(hx + ux * hl, hy + uy * hl);
        ctx.moveTo(hx, hy);
        ctx.lineTo(hx + ux * hl - uy * w, hy + uy * hl + ux * w);
        ctx.lineTo(hx + ux * hl + uy * w, hy + uy * hl - ux * w);
        ctx.closePath();
      };
      ctx.strokeStyle = 'rgba(0,0,0,0.9)';
      ctx.lineWidth = Math.max(4, T / 6) * scale;
      path();
      ctx.stroke();
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
      ctx.lineWidth = Math.max(2, T / 11) * scale;
      path();
      ctx.stroke();
      ctx.fill();
      ctx.restore();
    };
    // a wedge on a tile's edge, pointing out along (fx, fy) (or in, if inward)
    const wedge = (x0, y0, fx, fy, col, size, inward) => {
      const cx = x0 + T / 2 + fx * T * 0.42, cy = y0 + T / 2 + fy * T * 0.42;
      const len = Math.hypot(fx, fy) || 1, ux = fx / len, uy = fy / len;
      const tip = inward ? -1 : 1, s = T * size;
      ctx.beginPath();
      ctx.moveTo(cx + ux * s * tip, cy + uy * s * tip);
      ctx.lineTo(cx - uy * s * 0.8, cy + ux * s * 0.8);
      ctx.lineTo(cx + uy * s * 0.8, cy - ux * s * 0.8);
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.fill();
      ctx.lineWidth = Math.max(1, T / 24);
      ctx.strokeStyle = 'rgba(0,0,0,0.8)';
      ctx.stroke();
    };
    ctx.save();
    const [px, py] = at(p);
    const face = p.a5Face || [0, -1];
    // your guard: the three tiles in front of you
    if (p.guard) {
      const g = p.guardFace || face;
      const [gx, gy] = p.guardAt || [p.x, p.y];
      const col = p.guard === 'spell' ? '120,180,255' : '235,240,250';
      for (const k of [-1, 0, 1]) {
        const tx = gx + g[0] + k * g[1], ty = gy + g[1] + k * g[0];
        ctx.fillStyle = `rgba(${col},0.22)`;
        ctx.fillRect(ox + tx * T, oy + ty * T, T, T);
        ctx.strokeStyle = `rgba(${col},0.95)`;
        ctx.lineWidth = Math.max(1.5, T / 16);
        ctx.strokeRect(ox + tx * T + 2, oy + ty * T + 2, T - 4, T - 4);
      }
    }
    wedge(px, py, face[0], face[1], '#f4f4f4', 0.16, false);
    // each wound-up attack on you, from the side it comes
    const kcol = { blow: '#f0c020', spell: '#4f9dff', mixed: '#f0c020', seek: '#c070ff', heavy: '#ff4a3a' };
    for (const o of game.mobs) {
      const w = o.alive && o.windup;
      if (!w) continue;
      // where a side step ends up after its blow, outlined
      if (w.to && m.seen[m.i(w.to[0], w.to[1])]) {
        ctx.setLineDash([T / 6, T / 8]);
        ctx.strokeStyle = 'rgba(240,192,32,0.95)';
        ctx.lineWidth = Math.max(1.5, T / 14);
        ctx.strokeRect(ox + w.to[0] * T + 3, oy + w.to[1] * T + 3, T - 6, T - 6);
        ctx.setLineDash([]);
      }
      // an arrow for each blow aimed at you, coming in from the side it
      // comes from (guard toward where the arrow starts); a pattern's later
      // blows smaller and faint
      const steps = [{ st: w, now: true }].concat((w.chain || []).map((st) => ({ st, now: false })));
      for (const { st, now } of steps) {
        const onYou = st.kind === 'seek' ? st.target === p : st.tiles.some(([x, y]) => x === p.x && y === p.y);
        if (!onYou || st.kind === 'heavy') continue;
        const [sx, sy] = st.src || [o.x, o.y];
        const dx = Math.sign(sx - p.x), dy = Math.sign(sy - p.y);
        if (!dx && !dy) continue;
        const next = now && game.a5Eta(o) <= 1;
        arrow(px, py, dx, dy, kcol[st.kind] || '#fff', now ? 1 : 0.7, next ? 1 : now ? 0.75 : 0.4);
      }
    }
    // a committed monster can't turn: its front, marked
    for (const o of game.mobs) {
      if (!o.alive || !o.a5Face || !game.a5Committed(o) || !m.vis[m.i(o.x, o.y)]) continue;
      const [qx, qy] = at(o);
      wedge(qx, qy, o.a5Face[0], o.a5Face[1], '#ffb040', 0.13, false);
    }
    ctx.restore();
  }

  drawA5Badge(game, a, dx, dy, T, alpha) {
    const ctx = this.ctx;
    const cx = dx + T / 2, cy = dy - T * 0.2, r = T * 0.27;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (a.windup) {
      const col = { blow: '#f0c020', spell: '#2f7cf0', heavy: '#e8352a', mixed: '#f0c020', seek: '#a050e0' }[a.windup.kind] || '#f0c020';
      const n = game.a5Eta(a);
      const now = n === 1;
      const rr = r * (now ? 1.08 + 0.1 * Math.sin(performance.now() / 90) : 1);
      ctx.beginPath();
      ctx.arc(cx, cy, rr, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      if (a.windup.kind === 'mixed') {
        // half red, half blue
        ctx.beginPath();
        ctx.arc(cx, cy, rr, -Math.PI / 4, (3 * Math.PI) / 4);
        ctx.closePath();
        ctx.fillStyle = '#2f7cf0';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, Math.PI * 2);
      }
      ctx.lineWidth = Math.max(1.5, T / 16);
      ctx.strokeStyle = now ? '#ffffff' : 'rgba(0,0,0,0.75)';
      ctx.stroke();
      // the count: moves you have before it lands (1: just this one)
      ctx.font = `bold ${Math.round(T * 0.38)}px sans-serif`;
      ctx.lineWidth = Math.max(2, T / 12);
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.strokeText(n == null ? '…' : String(n), cx, cy + T * 0.02);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(n == null ? '…' : String(n), cx, cy + T * 0.02);
    } else if (a.stance && game.a5Open(a)) {
      // the Champion, open
      ctx.font = `bold ${Math.round(T * 0.3)}px sans-serif`;
      ctx.lineWidth = Math.max(2, T / 12);
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.strokeText('OPEN', cx, cy);
      ctx.fillStyle = '#8cf08c';
      ctx.fillText('OPEN', cx, cy);
    } else if (a.guardUp || a.stance) {
      const w = r * 1.6, h = r * 1.9, x0 = cx - w / 2, y0 = cy - h / 2;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + w, y0);
      ctx.lineTo(x0 + w, y0 + h * 0.45);
      ctx.quadraticCurveTo(x0 + w, y0 + h * 0.85, cx, y0 + h);
      ctx.quadraticCurveTo(x0, y0 + h * 0.85, x0, y0 + h * 0.45);
      ctx.closePath();
      ctx.fillStyle = a.guardUp ? '#c9d6e3' : '#e8c040';
      ctx.fill();
      ctx.lineWidth = Math.max(1.5, T / 16);
      ctx.strokeStyle = '#3a4656';
      ctx.stroke();
      ctx.fillStyle = '#3a4656';
      ctx.fillRect(cx - T * 0.03, y0 + h * 0.15, T * 0.06, h * 0.6);
    }
    ctx.restore();
  }
}
