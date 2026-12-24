// Room planner geometry, shared by the server render and the browser script.
// Formats: the sizes the catalogue sells (pool 7FT) and snooker. Rule used: the playing surface plus one cue length on every side, so a player can draw the cue back from any
// cushion. Between two tables the space is shared (one cue length between them). All lengths in centimetres.

export const FORMATS = {
  // The playing surface of every 7FT table in the catalogue (6 × 3 ft), not the American 7-foot table's 198 × 99.
  '7': { label: '7FT', l: 183, w: 91 },
  snooker: { label: 'Snooker 12FT', l: 357, w: 178 },
} as const;
export const CUES = {
  standard: { label: 'Standard (1,47 m)', len: 147 },
  courte: { label: 'Courte (1,32 m)', len: 132 },
} as const;
export const MAX_TABLES = 6;

export type FormatId = keyof typeof FORMATS;
export type CueId = keyof typeof CUES;
export interface PlanInput { format: FormatId; count: number; cue: CueId }
interface Rect { x: number; y: number; w: number; h: number }
export interface Plan {
  /** Room size, the longer side first. */
  length: number; width: number; area: number;
  /** Drawing size: the room is always drawn landscape. */
  X: number; Y: number;
  cue: number;
  tables: (Rect & { horizontal: boolean })[];
}

export const DEFAULT_PLAN: PlanInput = { format: '7', count: 1, cue: 'standard' };

export function computePlan(input: PlanInput): Plan {
  const f = FORMATS[input.format] ?? FORMATS['7'];
  const c = (CUES[input.cue] ?? CUES.standard).len;
  const n = Math.min(Math.max(Math.round(input.count) || 1, 1), MAX_TABLES);
  // Tables stand side by side, long sides parallel: up to three in a row, then a second row.
  const perRow = n <= 3 ? n : Math.ceil(n / 2);
  const rows = Math.ceil(n / perRow);
  const along = rows * f.l + (rows + 1) * c; // in the direction of the tables' length
  const across = perRow * f.w + (perRow + 1) * c;
  const horizontal = along >= across;
  const tables = Array.from({ length: n }, (_, i) => {
    const a = c + Math.floor(i / perRow) * (f.l + c);
    const b = c + (i % perRow) * (f.w + c);
    return horizontal ? { x: a, y: b, w: f.l, h: f.w, horizontal } : { x: b, y: a, w: f.w, h: f.l, horizontal };
  });
  return {
    length: Math.max(along, across), width: Math.min(along, across), area: (along * across) / 10000,
    X: horizontal ? along : across, Y: horizontal ? across : along, cue: c, tables,
  };
}

/** 548 → "5,48 m" with a no-break space. */
export const metres = (cm: number) => (cm / 100).toFixed(2).replace('.', ',') + ' m';
/** Room size in French format, unit once: "5,48 × 4,21 m". */
export const roomSize = (p: Plan) => `${(p.length / 100).toFixed(2).replace('.', ',')} × ${metres(p.width)}`;
export const squareMetres = (m2: number) => `${Math.round(m2)} m²`;

/** Margin around the room in the drawing, in cm; dimension lines sit in it. */
export const PAD = 70;
const DIM = 35; // distance from the room edge to a dimension line
const RAIL = 15;
const tick = 9;

export function planLabel(input: PlanInput, p: Plan) {
  const n = p.tables.length;
  return `Plan : ${n} ${n > 1 ? 'tables' : 'table'} ${FORMATS[input.format].label}, salle de ${roomSize(p)}.`;
}

/** Positions of the two dimension labels, as percentages of the drawing box. */
export function labelPositions(p: Plan) {
  const W = p.X + 2 * PAD, H = p.Y + 2 * PAD;
  return {
    x: { left: ((PAD + p.X / 2) / W) * 100, top: ((PAD + p.Y + DIM) / H) * 100, text: metres(p.X) },
    y: { left: ((PAD + p.X + DIM) / W) * 100, top: ((PAD + p.Y / 2) / H) * 100, text: metres(p.Y) },
    ratio: `${W} / ${H}`,
  };
}

const r = (n: number) => Math.round(n * 10) / 10;

function table(t: Plan['tables'][number]) {
  const { x, y, w, h } = t;
  const out: string[] = [];
  out.push(`<rect class="plan__rail" x="${r(x - RAIL)}" y="${r(y - RAIL)}" width="${r(w + 2 * RAIL)}" height="${r(h + 2 * RAIL)}" rx="6"/>`);
  out.push(`<rect class="plan__bed" x="${x}" y="${y}" width="${w}" height="${h}"/>`);
  const long = t.horizontal ? w : h;
  const mids = t.horizontal ? [[x + w / 2, y], [x + w / 2, y + h]] : [[x, y + h / 2], [x + w, y + h / 2]];
  for (const [px, py] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h], ...mids]) out.push(`<circle class="plan__pocket" cx="${r(px)}" cy="${r(py)}" r="6"/>`);
  // Diamond sights on the rails, an eighth of the length apart (a quarter of the width on the short rails).
  const s = 3, off = RAIL / 2;
  const diamond = (cx: number, cy: number) => `<path class="plan__sight" d="M${r(cx)} ${r(cy - s)}l${s} ${s}-${s} ${s}-${s}-${s}z"/>`;
  for (const k of [1, 2, 3, 5, 6, 7]) {
    const d = (long * k) / 8;
    if (t.horizontal) out.push(diamond(x + d, y - off), diamond(x + d, y + h + off));
    else out.push(diamond(x - off, y + d), diamond(x + w + off, y + d));
  }
  const short = t.horizontal ? h : w;
  for (const k of [1, 2, 3]) {
    const d = (short * k) / 4;
    if (t.horizontal) out.push(diamond(x - off, y + d), diamond(x + w + off, y + d));
    else out.push(diamond(x + d, y - off), diamond(x + d, y + h + off));
  }
  return out.join('');
}

/** The plan as SVG markup (no outer <svg>): room, cue reach around each table, the tables, dimension lines. */
export function planSvg(p: Plan) {
  const parts: string[] = [];
  parts.push(`<rect class="plan__room" x="0" y="0" width="${p.X}" height="${p.Y}"/>`);
  for (const t of p.tables) parts.push(`<rect class="plan__reach" x="${t.x - p.cue}" y="${t.y - p.cue}" width="${t.w + 2 * p.cue}" height="${t.h + 2 * p.cue}"/>`);
  for (const t of p.tables) parts.push(table(t));
  const yb = p.Y + DIM, xr = p.X + DIM;
  parts.push(`<path class="plan__dim" d="M0 ${yb}H${p.X}M0 ${yb - tick}v${2 * tick}M${p.X} ${yb - tick}v${2 * tick}M${xr} 0V${p.Y}M${xr - tick} 0h${2 * tick}M${xr - tick} ${p.Y}h${2 * tick}"/>`);
  return parts.join('');
}

export function viewBox(p: Plan) {
  return `${-PAD} ${-PAD} ${p.X + 2 * PAD} ${p.Y + 2 * PAD}`;
}
