// Finds the cloth of a cut-out table without its colour: a grey cloth on a grey table. It goes by the table's shape:
// the bed is the topmost wide even patch; each of its sides gives a straight line. On the sides away from the camera
// the cushion follows, up to the edge where its lit top falls to the rail; on the near sides the rail comes first.
import sharp from 'sharp';

const WIDE = 2000; // the photo is studied at this width: the distances below are pixels of it
const THIN = 16; // a cushion seen narrower than this cannot be told from the bed's own blurred edge

// A clean photo first, then what suits a grainy or a much compressed one.
const TRIES = [{ smooth: 1, slack: 1 }, { smooth: 2, slack: 1 }, { smooth: 1, slack: 1.7 }, { smooth: 2, slack: .7 }];

/** Two box passes. */
function blur(from, W, H, r) {
  let list = from;
  for (let k = 0; k < 2; k++) for (const [lines, size, step, next] of [[H, W, 1, W], [W, H, W, 1]]) {
    const out = new Float32Array(W * H);
    for (let j = 0; j < lines; j++) {
      const b = j * next; let sum = 0, n = 0;
      for (let i = 0; i < r; i++) { sum += list[b + i * step]; n++; }
      for (let i = 0; i < size; i++) {
        if (i + r < size) { sum += list[b + (i + r) * step]; n++; }
        if (i - r - 1 >= 0) { sum -= list[b + (i - r - 1) * step]; n--; }
        out[b + i * step] = sum / n;
      }
    }
    list = out;
  }
  return list;
}

const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const span = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const median = (list) => list.sort((a, b) => a - b)[list.length >> 1];

function hull(points) {
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => { const h = []; for (const p of list) { while (h.length > 1 && cross(h.at(-2), h.at(-1), p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  return [...half(points), ...half([...points].reverse())];
}

/** The corners that matter of a path (Douglas-Peucker). */
function corners(p, a, b, slack) {
  let most = 0, at = -1; const len = span(p[a], p[b]) || 1;
  for (let i = a + 1; i < b; i++) { const d = Math.abs(cross(p[a], p[b], p[i])) / len; if (d > most) { most = d; at = i; } }
  return most > slack ? [...corners(p, a, at, slack), ...corners(p, at, b, slack).slice(1)] : [p[a], p[b]];
}

/** The straight line that most of the points are on. */
function mainLine(points, tries, slack) {
  let best = { n: 0 };
  const pick = (k) => points[Math.floor(k * (points.length - 1) / (tries - 1))];
  for (let a = 0; a < tries; a++) for (let b = a + Math.ceil(tries / 5); b < tries; b++) {
    const A = pick(a), B = pick(b), len = span(A, B);
    if (len < 10) continue;
    let n = 0; for (let i = 0; i < points.length; i += 2) { const d = Math.abs(cross(A, B, points[i])) / len; if (d < slack) n += 1 - d / slack; }
    if (n > best.n) best = { n, A, B };
  }
  return best.n ? best : undefined;
}

/** From P to Q, with u along it and n across it, away from the bed. */
function line(P, Q, away) {
  const len = span(P, Q), u = [(Q[0] - P[0]) / len, (Q[1] - P[1]) / len], turn = u[1] * away[0] - u[0] * away[1] < 0 ? -1 : 1;
  return { P, Q, len, u, n: [u[1] * turn, -u[0] * turn] };
}
/** How far a point lies beyond a line. */
const beyond = (l, x, y) => (x - l.P[0]) * l.n[0] + (y - l.P[1]) * l.n[1];
/** The same line between the points across from P and Q. */
function between(l, P, Q, away) {
  const foot = (p) => { const t = (p[0] - l.A[0]) * u[0] + (p[1] - l.A[1]) * u[1]; return [l.A[0] + u[0] * t, l.A[1] + u[1] * t]; };
  const len = span(l.A, l.B), u = [(l.B[0] - l.A[0]) / len, (l.B[1] - l.A[1]) / len];
  return line(foot(P), foot(Q), away);
}

/** The cloth, as 1 in a list of the photo's pixels, or undefined when it is not certain. */
function find(light, alpha, W, H, { smooth, slack }) {
  const N = W * H, L = blur(light, W, H, smooth), stack = new Int32Array(N);
  let x0 = W, x1 = 0, y0 = H;
  for (let i = 0; i < N; i++) if (alpha[i] > 200) { const x = i % W, y = (i - x) / W; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; }
  const wide = x1 - x0;

  // Even patches, and the bed among them.
  const patch = new Int32Array(N), even = new Uint8Array(N), patches = [];
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    const i = y * W + x;
    if (alpha[i] < 250 || alpha[i - 2] < 250 || alpha[i + 2] < 250 || alpha[i - 2 * W] < 250 || alpha[i + 2 * W] < 250) continue;
    if (Math.hypot(L[i + 1] - L[i - 1], L[i + W] - L[i - W]) < (1.2 + L[i] * .025) * slack) even[i] = 1;
  }
  for (let s = 0; s < N; s++) {
    if (!even[s] || patch[s]) continue;
    const p = { id: patches.length + 1, size: 0, l: W, r: 0, t: H, b: 0, light: 0 }; let top = 0;
    stack[top++] = s; patch[s] = p.id;
    while (top) {
      const i = stack[--top], x = i % W, y = (i - x) / W;
      p.size++; p.light += L[i]; if (x < p.l) p.l = x; if (x > p.r) p.r = x; if (y < p.t) p.t = y; if (y > p.b) p.b = y;
      for (const j of [i - 1, i + 1, i - W, i + W]) if (even[j] && !patch[j]) { patch[j] = p.id; stack[top++] = j; }
    }
    p.light /= p.size; patches.push(p);
  }
  const bed = patches.filter((p) => p.r - p.l > wide * .45 && p.size > wide * wide * .008).sort((a, b) => a.t - b.t)[0];
  if (!bed) return undefined;
  const inBed = (x, y) => patch[y * W + x] === bed.id;

  // The bed's sides, out of the outline around it.
  const rim = [];
  for (let y = bed.t; y <= bed.b; y++) { let a = -1, b = -1; for (let x = bed.l; x <= bed.r; x++) if (inBed(x, y)) { if (a < 0) a = x; b = x; } if (a >= 0) rim.push([a, y], [b, y]); }
  for (let x = bed.l; x <= bed.r; x++) { let a = -1, b = -1; for (let y = bed.t; y <= bed.b; y++) if (inBed(x, y)) { if (a < 0) a = y; b = y; } if (a >= 0) rim.push([x, a], [x, b]); }
  const h = hull(rim), right = h.reduce((m, p, i) => p[0] > h[m][0] ? i : m, 0), path = [...h, h[0]]; // starts at the leftmost point
  const outline = [...corners(path, 0, right, 5), ...corners(path, right, path.length - 1, 5).slice(1)].slice(0, -1);
  const turn = Math.sign(outline.reduce((s, p, i) => { const q = outline[(i + 1) % outline.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0));
  const parts = outline.map((A, i) => { const B = outline[(i + 1) % outline.length], len = span(A, B); return { A, B, len, n: [(B[1] - A[1]) / len * turn, -(B[0] - A[0]) / len * turn] }; }).filter((s) => s.len > wide * .025);
  const angle = (s) => Math.atan2(s.n[1], s.n[0]), groups = [];
  for (const s of parts.sort((a, b) => b.len - a.len)) {
    const g = groups.find(([m]) => Math.abs(Math.atan2(Math.sin(angle(m) - angle(s)), Math.cos(angle(m) - angle(s)))) < .09);
    if (g) g.push(s); else groups.push([s]);
  }

  const light2 = (x, y) => { // the light between four pixels, NaN outside the table
    const xi = Math.floor(x), yi = Math.floor(y), i = yi * W + xi, fx = x - xi, fy = y - yi;
    if (xi < 0 || yi < 0 || xi >= W - 1 || yi >= H - 1 || alpha[i] < 250 || alpha[i + 1] < 250 || alpha[i + W] < 250 || alpha[i + W + 1] < 250) return NaN;
    return (L[i] * (1 - fx) + L[i + 1] * fx) * (1 - fy) + (L[i + W] * (1 - fx) + L[i + W + 1] * fx) * fy;
  };
  /** How much the light falls, going away from the bed, d pixels across a line at a point of it. */
  const fall = (l, x, y, d) => light2(x + l.n[0] * (d - 1), y + l.n[1] * (d - 1)) - light2(x + l.n[0] * (d + 1), y + l.n[1] * (d + 1));

  const sides = [];
  for (const g of groups) {
    const [m] = g, far = m.n[1] < 0, along = (p) => p[1] * m.n[0] - p[0] * m.n[1], ends = g.flatMap((s) => [s.A, s.B]).sort((a, b) => along(a) - along(b));
    if (!far && m.len < wide * .05) continue; // the front of a corner pocket
    const P = ends[0], Q = ends.at(-1), points = [];
    if (Math.abs(m.n[0]) > .75) for (let y = Math.min(P[1], Q[1]); y <= Math.max(P[1], Q[1]); y++) { const d = m.n[0] < 0 ? 1 : -1; for (let x = d > 0 ? bed.l : bed.r; x >= bed.l && x <= bed.r; x += d) if (inBed(x, y)) { points.push([x, y]); break; } }
    else for (let x = Math.min(P[0], Q[0]); x <= Math.max(P[0], Q[0]); x++) { const d = far ? 1 : -1; for (let y = far ? bed.t : bed.b; y >= bed.t && y <= bed.b; y += d) if (inBed(x, y)) { points.push([x, y]); break; } }
    const main = mainLine(points, 40, 1.6);
    if (!main) return undefined;
    const foot = between(main, P, Q, m.n);

    // The line across which the light falls the most: past the cushion on a far side; the first one on a near side, also
    // a little inside the bed's patch, which may run onto a rail of the same grey.
    const lo = far ? THIN : -26, hi = far ? Math.round(wide * .06) : 12, R = hi - lo, T = 120, falls = new Float32Array(T * R).fill(NaN);
    for (let t = 0; t < T; t++) {
      const k = (.03 + .94 * t / (T - 1)) * foot.len, x = foot.P[0] + foot.u[0] * k, y = foot.P[1] + foot.u[1] * k;
      for (let d = lo; d < hi; d++) { const f = fall(foot, x, y, d); if (Number.isNaN(f) && d > 2) break; falls[t * R + d - lo] = Math.max(-20, Math.min(20, f)); }
    }
    let list = [];
    for (let a = lo; a < hi; a++) for (let b = lo; b < hi; b++) {
      if (Math.abs(a - b) > (far ? Math.max(a, b) * .75 : 12)) continue;
      let sum = 0, n = 0;
      for (let t = 0; t < T; t++) { const f = falls[t * R + Math.round(a + (b - a) * t / (T - 1)) - lo]; if (!Number.isNaN(f)) { sum += f; n++; } }
      if (n > T / 2) list.push({ f: sum / n, a, b });
    }
    let sign = 1;
    if (!far && !list.some((c) => c.f >= 5)) { sign = -1; for (const c of list) c.f = -c.f; } // a rail lighter than the cloth
    list.sort((p, q) => q.f - p.f);
    if (!far) { list = list.filter((c) => c.f >= 5); const first = Math.min(...list.map((c) => c.a + c.b)); list = list.filter((c) => c.a + c.b <= first + 8); }
    const best = list[0];
    if (!best || best.f < (far ? 7 : 5)) return undefined;

    // Finer: the edge's exact place at many points, also a little past both ends.
    const off = (p, d) => [p[0] + foot.n[0] * d, p[1] + foot.n[1] * d];
    let l = line(off(foot.P, best.a), off(foot.Q, best.b), foot.n);
    for (const [reach, over] of [[5, .1], [4, .3], [2.5, .4]]) {
      const edge = [];
      for (let t = 0; t <= 300; t++) {
        const k = (-over + (1 + 2 * over) * t / 300) * l.len, x = l.P[0] + l.u[0] * k, y = l.P[1] + l.u[1] * k; let most = 4, at;
        for (let d = -reach; d <= reach; d += .5) { const f = fall(l, x, y, d) * sign; if (f > most) { most = f; at = d; } }
        if (at !== undefined) edge.push([x + l.n[0] * at, y + l.n[1] * at]);
      }
      const finer = edge.length > 30 && mainLine(edge, 36, 1.2);
      if (finer) l = between(finer, l.P, l.Q, l.n);
    }
    // A line that cuts through the bed is none of its sides, only a corner its patch did not reach.
    let all = 0, cut = 0;
    for (let i = 0; i < N; i += 5) if (patch[i] === bed.id) { all++; const x = i % W; if (beyond(l, x, (i - x) / W) > (far ? 1 : 30)) cut++; }
    if (cut <= all * .004) sides.push({ ...l, far, foot });
    else if (far && foot.len > wide * .1) return undefined;
  }
  // The lines have to close around the bed.
  const angles = sides.map(angle).sort((a, b) => a - b);
  if (sides.length < 3 || angles.some((a, i) => (i ? a - angles[i - 1] : a - angles.at(-1) + 2 * Math.PI) > 3.05)) return undefined;

  // Where the cloth may be: 1 the bed, 2 a cushion, 3 the bed past a near line, by the middle pocket.
  const zone = new Uint8Array(N), nears = sides.filter((s) => !s.far), fars = sides.filter((s) => s.far), bottom = Math.min(H - 1, bed.b + 20);
  const past = (s, x, y) => { const d = beyond(s, x, y); if (d <= .5) return d; const k = ((x - s.P[0]) * s.u[0] + (y - s.P[1]) * s.u[1]) / s.len; return k > .3 && k < .7 ? d : Infinity; };
  const cushion = [], cloth = [];
  for (let y = y0; y <= bottom; y++) for (let x = x0; x <= x1; x++) {
    const i = y * W + x;
    if (alpha[i] < 200 || fars.some((s) => beyond(s, x, y) > .5)) continue;
    const d = Math.max(...nears.map((s) => past(s, x, y)));
    if (d > 16) continue;
    zone[i] = d > .5 ? 3 : fars.some((s) => beyond(s.foot, x, y) > 14) ? 2 : 1;
    if (zone[i] === 2) cushion.push(L[i]); else if (zone[i] === 1 && patch[i] === bed.id) cloth.push(L[i]);
  }
  if (!cushion.length || !cloth.length) return undefined;
  const side = median(cushion), flat = median(cloth), like = (i) => Math.abs(L[i] - flat) < flat * .07;

  // Each patch is cloth or not (a pocket is darker, a metal corner lighter); a pixel in between goes with the nearest.
  const mark = new Uint8Array(N); let queue = [];
  for (let i = y0 * W; i < (bottom + 1) * W; i++) {
    const p = zone[i] && patch[i] && patches[patch[i] - 1];
    if (!p || p.size < 6) continue;
    const yes = zone[i] === 3 ? p === bed && like(i) : p === bed || (zone[i] === 1 ? p.light > side * .5 : p.light > side * .72 && p.light < Math.max(side, flat) * 1.35);
    mark[i] = yes ? 1 : 2; queue.push(i);
  }
  while (queue.length) {
    const next = [];
    for (const i of queue) for (const j of [i - 1, i + 1, i - W, i + W]) if (zone[j] && !mark[j]) {
      const lit = zone[j] === 3 ? like(j) : light[j] > side * (zone[j] === 1 ? .5 : .68);
      mark[j] = mark[i] === 1 && lit ? 1 : 2; next.push(j);
    }
    queue = next;
  }
  // In one piece with the bed.
  const mask = new Uint8Array(N); let top = 0, size = 0;
  for (let i = 0; i < N; i++) if (mark[i] === 1 && patch[i] === bed.id) { mask[i] = 1; stack[top++] = i; }
  while (top) { const i = stack[--top]; size++; for (const j of [i - 1, i + 1, i - W, i + W]) if (mark[j] === 1 && !mask[j]) { mask[j] = 1; stack[top++] = j; } }
  if (size < bed.size * .9) return undefined;
  // The deep shadow at a cushion's foot is cloth too: small gaps with cloth on both sides, but not a pocket's opening.
  const gap = Math.round(wide * .008);
  for (const step of [W, 1]) for (let i = y0 * W; i < (bottom + 1) * W; i++) if (zone[i] === 1 && !mask[i] && mask[i - step]) {
    let n = 1; while (n <= gap && zone[i + n * step] && !mask[i + n * step]) n++;
    if (n <= gap && mask[i + n * step]) for (let k = 0; k < n; k++) mask[i + k * step] = 1;
  }
  // Each cushion has to be there, but for its pockets.
  for (const s of fars) {
    let n = 0; const T = 200;
    for (let t = 0; t < T; t++) { const k = (.03 + .94 * t / T), at = (c) => Math.round((s.P[c] + s.foot.P[c]) / 2 * (1 - k) + (s.Q[c] + s.foot.Q[c]) / 2 * k); n += mask[at(1) * W + at(0)] ?? 0; }
    if (n < T * .75) return undefined;
  }
  return mask;
}

/** How much of each pixel is cloth, from 0 to 1, in a raw RGBA photo; undefined when the cloth is not found for certain. */
export async function greyCloth(px, W, H) {
  const w = WIDE, h = Math.round(H * WIDE / W);
  const at = W === w ? px : await sharp(px, { raw: { width: W, height: H, channels: 4 } }).resize(w, h, { fit: 'fill' }).raw().toBuffer();
  const light = new Float32Array(w * h), alpha = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) { light[i] = .2126 * at[i * 4] + .7152 * at[i * 4 + 1] + .0722 * at[i * 4 + 2]; alpha[i] = at[i * 4 + 3]; }
  let mask; for (const how of TRIES) if ((mask = find(light, alpha, w, h, how))) break;
  if (!mask) return undefined;
  for (let i = 0; i < mask.length; i++) mask[i] *= 255;
  const soft = await sharp(mask, { raw: { width: w, height: h, channels: 1 } }).blur(.7).resize(W, H, { fit: 'fill' }).extractChannel(0).raw().toBuffer();
  return Float32Array.from(soft, (v) => v / 255);
}
