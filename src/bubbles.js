// Act 5 (experimental), Bubbles rules: guarding takes a quick pattern of taps
// and slides, osu-style. Each fighter's attack has its own beat: an
// Initiate's cut is two steady taps, a Duelist's lunge a quick triplet down
// the line of the thrust, a Warden's cleave one long sweep, a Bowman's arrow
// a tap and a short slide after it, an Adept's bolt a winding slide, a
// Battlemage's bolt a ring traced round, a Spellblade's hex cut taps left and
// right in turn (one for each thumb), and the Champion has longer versions of
// all of them. Several attacks at once play one after another.
//
// The patterns are plain data (no page needed), so tools can play them with
// simulated thumbs; BubbleRunner below shows them and judges your touches.

// Per difficulty (Normal, Hard, Suicide): ms per beat, how long a circle shows
// before its moment, how far off that moment a tap may land and still count,
// a circle's radius (CSS px), and how far a slide's ball may get from your
// finger (in radii).
export const BUBBLE_DIFF = [
  { beat: 540, approach: 1000, window: 300, r: 44, follow: 2.8 },
  { beat: 420, approach: 650, window: 140, r: 28, follow: 2.1 },
  { beat: 330, approach: 500, window: 120, r: 26, follow: 2.2 },
];
// a moment after you guard before the first circle's moment, to get your
// thumbs up from the buttons
const LEAD_IN = 400;

// a: along the attack (from the attacker toward you), p: across it; both in
// units of the pattern's size. Times in beats.
const tap = (t, a, p) => ({ type: 'tap', t, pts: [[a, p]] });
const slide = (t, dur, pts) => ({ type: 'slide', t, dur, pts });
const arc = (a0, a1, p0, p1, n = 12) => Array.from({ length: n + 1 }, (_, k) => {
  const u = k / n;
  return [a0 + (a1 - a0) * Math.sin(Math.PI * u), p0 + (p1 - p0) * u];
});
const sCurve = (a0, a1, amp, n = 14) => Array.from({ length: n + 1 }, (_, k) => {
  const u = k / n;
  return [a0 + (a1 - a0) * u, amp * Math.sin(2 * Math.PI * u)];
});
const ring = (rad, turns = 1, n = 24) => Array.from({ length: n + 1 }, (_, k) => {
  const th = -Math.PI / 2 + 2 * Math.PI * turns * (k / n);
  return [rad * Math.sin(th), rad * Math.cos(th)];
});
const zigzag = (a0, a1, amp, legs = 3) => Array.from({ length: legs + 1 }, (_, k) => [a0 + ((a1 - a0) * k) / legs, k % 2 ? amp : -amp]);
const alternate = (n, gap, side = 0.6) => Array.from({ length: n }, (_, k) => tap(k * gap, 0, k % 2 ? side : -side));

export const PATTERNS = {
  A5Initiate: { cut: [tap(0, -0.4, 0), tap(1, 0.4, 0)] },
  A5Duelist: { lunge: [tap(0, -0.7, 0), tap(0.5, -0.15, 0), tap(1, 0.4, 0)] },
  A5Warden: { cleave: [slide(0, 1.5, arc(0.1, 0.6, -0.75, 0.75))] },
  A5Bowman: { shot: [tap(0, -0.7, 0), slide(0.75, 0.75, [[-0.25, 0], [0.6, 0]])] },
  A5Adept: { bolt: [slide(0, 1.5, sCurve(-0.7, 0.6, 0.35))] },
  A5Battlemage: { bolt: [slide(0, 2, ring(0.5)), tap(2.75, 0, 0)] },
  A5Spellblade: { hexcut: alternate(4, 0.5), bolt: [slide(0, 1.25, zigzag(-0.7, 0.6, 0.35))] },
  A5Champion: {
    cut: [tap(0, -0.5, -0.3), tap(0.5, 0, 0), tap(1, 0.5, 0.3)],
    lunge: [tap(0, -0.7, 0), tap(0.5, -0.2, 0), tap(1, 0.3, 0), slide(1.75, 0.75, [[0.45, 0], [-0.4, 0]])],
    cleave: [slide(0, 1.25, arc(0.1, 0.6, -0.75, 0.75)), slide(1.75, 1.25, arc(0.1, 0.6, 0.75, -0.75))],
    bolt: [slide(0, 1.75, ring(0.55))],
    hexcut: alternate(6, 0.5),
  },
};
// anyone else's move, by the move alone
const BY_MOVE = { cut: PATTERNS.A5Initiate.cut, lunge: PATTERNS.A5Duelist.lunge, cleave: PATTERNS.A5Warden.cleave, shot: PATTERNS.A5Bowman.shot, bolt: PATTERNS.A5Adept.bolt, hexcut: PATTERNS.A5Spellblade.hexcut };

// The objects to play for these incoming attacks ([{ mobId, move, dir }],
// dir the attack's way across the screen, [x, y]), on difficulty d, in a box
// centred at (cx, cy) with half-size unit (px). Times in ms from the start.
export function buildBubbles(incoming, d, { cx, cy, unit }) {
  const P = BUBBLE_DIFF[Math.max(0, Math.min(2, d))];
  const out = [];
  let t0 = P.approach + LEAD_IN;
  let n = 0;
  for (const { mobId, move, dir, kind } of incoming) {
    const pat = (PATTERNS[mobId] && PATTERNS[mobId][move]) || BY_MOVE[move] || BY_MOVE.cut;
    const len = Math.hypot(dir[0], dir[1]) || 1;
    const u = [dir[0] / len, dir[1] / len], v = [-u[1], u[0]];
    const at = ([a, p]) => [cx + unit * (a * u[0] + p * v[0]), cy + unit * (a * u[1] + p * v[1])];
    let end = 0;
    for (const o of pat) {
      const t = t0 + o.t * P.beat;
      const pts = o.pts.map(at);
      const dur = o.type === 'slide' ? o.dur * P.beat : 0;
      out.push({ type: o.type, t, dur, pts, n: ++n, kind: kind || 'blow' });
      end = Math.max(end, o.t + (o.dur || 0));
    }
    t0 += (end + 0.9) * P.beat;
  }
  return out;
}

// A slide counts once you've traced it to its end, at your own pace: a press
// on its head (allowed a little later than a tap), then any speed along it,
// so long as you finish within half again its time and a bit, and stay near
// the path. Lifting the finger before the end misses it.
export const SLIDE = { lateHead: 1.6, grace: 1.5, extra: 450, done: 0.92, near: 1.25, skip: 0.35 };
export const slideDeadline = (o) => o.t + o.dur * SLIDE.grace + SLIDE.extra;

// The closest point of a slide's path to (x, y): how far along it (0 to 1)
// and how far from it.
export function slideProject(o, x, y) {
  const pts = o.pts;
  let total = 0;
  const seg = [];
  for (let k = 1; k < pts.length; k++) {
    const l = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
    seg.push(l);
    total += l;
  }
  let best = { u: 0, d: Math.hypot(x - pts[0][0], y - pts[0][1]) }, run = 0;
  for (let k = 0; k < seg.length; k++) {
    const [ax, ay] = pts[k], [bx, by] = pts[k + 1];
    const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy || 1;
    const f = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / l2));
    const d = Math.hypot(x - (ax + f * vx), y - (ay + f * vy));
    if (d < best.d) best = { u: total ? (run + f * seg[k]) / total : 1, d };
    run += seg[k];
  }
  return best;
}

// Where a slide's ball is at time t (ms) into it.
export function slidePoint(o, t) {
  const pts = o.pts;
  if (pts.length < 2) return pts[0];
  const seg = [];
  let total = 0;
  for (let k = 1; k < pts.length; k++) {
    const l = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
    seg.push(l);
    total += l;
  }
  let want = Math.max(0, Math.min(1, t / (o.dur || 1))) * total;
  for (let k = 0; k < seg.length; k++) {
    if (want <= seg[k] || k === seg.length - 1) {
      const f = seg[k] ? Math.min(1, want / seg[k]) : 0;
      return [pts[k][0] + (pts[k + 1][0] - pts[k][0]) * f, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * f];
    }
    want -= seg[k];
  }
  return pts[pts.length - 1];
}

// ---------- on the page ----------
// Plays the objects over the screen and judges touches (any number of
// fingers). Resolves with { hits, total }.
export class BubbleRunner {
  constructor(parent) {
    this.parent = parent;
  }

  run(objs, d) {
    const P = BUBBLE_DIFF[Math.max(0, Math.min(2, d))];
    const R = P.r, dpr = window.devicePixelRatio || 1;
    const cv = document.createElement('canvas');
    cv.className = 'bubbles';
    const W = window.innerWidth, H = window.innerHeight;
    cv.width = W * dpr;
    cv.height = H * dpr;
    cv.style.width = W + 'px';
    cv.style.height = H + 'px';
    this.parent.append(cv);
    const ctx = cv.getContext('2d');
    ctx.scale(dpr, dpr);
    const state = objs.map(() => ({ done: false, hit: false, held: null, prog: 0, flash: 0 }));
    const fingers = new Map();
    const start = performance.now();
    const end = Math.max(...objs.map((o) => (o.type === 'slide' ? slideDeadline(o) : o.t + P.window))) + 250;
    const now = () => performance.now() - start;
    const near = (x, y, pt, r) => Math.hypot(x - pt[0], y - pt[1]) <= r;
    const down = (e) => {
      e.preventDefault();
      const x = e.clientX, y = e.clientY, t = now();
      fingers.set(e.pointerId, [x, y]);
      // the earliest open circle (or slide head) under the finger, in its window
      for (let k = 0; k < objs.length; k++) {
        const o = objs[k], s = state[k];
        if (s.done || s.held != null) continue;
        if (t < o.t - P.approach) break;
        if (!near(x, y, o.pts[0], R * 1.2)) continue;
        const late = o.type === 'slide' ? P.window * SLIDE.lateHead : P.window;
        if (t < o.t - P.window || t > o.t + late) {
          // too early: a miss, as osu counts a tap well before the moment
          if (t < o.t - P.window) {
            s.done = true;
            s.flash = t;
          }
          break;
        }
        if (o.type === 'tap') {
          s.done = true;
          s.hit = true;
          s.flash = t;
        } else {
          s.held = e.pointerId;
          s.prog = 0;
        }
        break;
      }
    };
    const move = (e) => {
      if (!fingers.has(e.pointerId)) return;
      const x = e.clientX, y = e.clientY;
      fingers.set(e.pointerId, [x, y]);
      // a held slide: as far along it as the finger has got, staying near it
      objs.forEach((o, k) => {
        const s = state[k];
        if (o.type !== 'slide' || s.done || s.held !== e.pointerId) return;
        const { u, d } = slideProject(o, x, y);
        if (d <= R * P.follow * SLIDE.near && u <= s.prog + SLIDE.skip) s.prog = Math.max(s.prog, u);
        if (s.prog >= SLIDE.done) {
          s.done = true;
          s.hit = true;
          s.flash = now();
        }
      });
    };
    const up = (e) => {
      fingers.delete(e.pointerId);
      const t = now();
      objs.forEach((o, k) => {
        const s = state[k];
        // let go of a slide before its end: missed
        if (s.held === e.pointerId && !s.done) {
          s.held = -1;
          s.done = true;
          s.flash = t;
        }
      });
    };
    cv.addEventListener('pointerdown', down);
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    return new Promise((resolve) => {
      const frame = () => {
        const t = now();
        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(8,6,14,0.35)';
        ctx.fillRect(0, 0, W, H);
        for (let k = objs.length - 1; k >= 0; k--) {
          const o = objs[k], s = state[k];
          const col = o.kind === 'spell' ? '79,157,255' : '232,178,30';
          if (!s.done) {
            if (o.type === 'tap' && t > o.t + P.window) {
              s.done = true;
              s.flash = t;
            }
            if (o.type === 'slide' && t > slideDeadline(o)) {
              s.done = true;
              s.hit = s.prog >= SLIDE.done;
              s.flash = t;
            }
            if (o.type === 'slide' && s.held == null && t > o.t + P.window * SLIDE.lateHead) {
              s.done = true;
              s.flash = t;
            }
          }
          const vis = t >= o.t - P.approach && (!s.done || t - s.flash < 300);
          if (!vis) continue;
          const fade = s.done ? Math.max(0, 1 - (t - s.flash) / 300) : Math.min(1, (t - (o.t - P.approach)) / 150);
          ctx.save();
          ctx.globalAlpha = fade;
          if (o.type === 'slide') {
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.strokeStyle = `rgba(${col},0.35)`;
            ctx.lineWidth = R * 2;
            ctx.beginPath();
            o.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
            ctx.stroke();
            ctx.strokeStyle = 'rgba(255,255,255,0.7)';
            ctx.lineWidth = 2;
            ctx.stroke();
            // the end to reach, and as much of the path as you've traced
            const last = o.pts[o.pts.length - 1];
            ctx.beginPath();
            ctx.arc(last[0], last[1], R * 0.9, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(255,255,255,0.8)';
            ctx.lineWidth = 2.5;
            ctx.stroke();
            if (s.held != null && s.prog > 0) {
              const tip = slidePoint(o, s.prog * o.dur);
              ctx.strokeStyle = 'rgba(140,240,140,0.85)';
              ctx.lineWidth = R * 1.1;
              ctx.beginPath();
              ctx.moveTo(o.pts[0][0], o.pts[0][1]);
              let run = 0;
              const want = s.prog;
              const total = o.pts.reduce((a, q, i) => (i ? a + Math.hypot(q[0] - o.pts[i - 1][0], q[1] - o.pts[i - 1][1]) : 0), 0) || 1;
              for (let i = 1; i < o.pts.length; i++) {
                const l = Math.hypot(o.pts[i][0] - o.pts[i - 1][0], o.pts[i][1] - o.pts[i - 1][1]);
                if ((run + l) / total > want) break;
                ctx.lineTo(o.pts[i][0], o.pts[i][1]);
                run += l;
              }
              ctx.lineTo(tip[0], tip[1]);
              ctx.stroke();
            }
          }
          const [x, y] = o.pts[0];
          if (!s.done || o.type === 'tap') {
            ctx.beginPath();
            ctx.arc(x, y, R, 0, Math.PI * 2);
            ctx.fillStyle = s.done ? (s.hit ? 'rgba(120,230,120,0.9)' : 'rgba(90,90,90,0.8)') : `rgba(${col},0.9)`;
            ctx.fill();
            ctx.lineWidth = 3;
            ctx.strokeStyle = '#ffffff';
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.font = `bold ${Math.round(R * 0.8)}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(o.n), x, y + 1);
            // the approach ring closing in on the moment
            if (!s.done && t < o.t) {
              const f = (o.t - t) / P.approach;
              ctx.beginPath();
              ctx.arc(x, y, R * (1 + 1.6 * f), 0, Math.PI * 2);
              ctx.strokeStyle = 'rgba(255,255,255,0.85)';
              ctx.lineWidth = 2.5;
              ctx.stroke();
            }
          }
          if (s.done && o.type === 'slide') {
            ctx.fillStyle = s.hit ? '#78e678' : '#a0a0a0';
            ctx.font = `bold ${Math.round(R * 0.7)}px sans-serif`;
            ctx.textAlign = 'center';
            const last = o.pts[o.pts.length - 1];
            ctx.fillText(s.hit ? 'OK' : 'miss', last[0], last[1]);
          }
          ctx.restore();
        }
        // over once everything is judged (and its flash has faded), or at the end
        const settled = state.every((s) => s.done) && t - Math.max(...state.map((s) => s.flash)) > 300;
        if (!settled && t < end) requestAnimationFrame(frame);
        else {
          cv.remove();
          resolve({ hits: state.filter((s) => s.hit).length, total: objs.length });
        }
      };
      requestAnimationFrame(frame);
    });
  }
}
