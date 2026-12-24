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

/** The photo that draws each format, seen from above (src/assets/photos/plan/), in the file's own pixels: its size, and
 *  the playing surface inside it (the cushions' edges), which is laid exactly on the plan's playing surface. The 12FT
 *  photo's frame was narrowed to the catalogue's 384 × 205 cm. */
export const TABLE_PHOTOS = {
  '7': { src: 'photos/plan/table-7ft.webp', w: 934, h: 523, bed: { x: 55.5, y: 58, w: 823, h: 408 } },
  snooker: { src: 'photos/plan/table-12ft.webp', w: 887, h: 471, bed: { x: 32, y: 31, w: 823.5, h: 408 } },
} as const;

export type FormatId = keyof typeof FORMATS;
export type CueId = keyof typeof CUES;
export interface PlanInput { format: FormatId; count: number; cue: CueId }
interface Rect { x: number; y: number; w: number; h: number }
export interface Plan {
  format: FormatId;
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
    format: input.format in FORMATS ? input.format : '7',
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

/** One table: its cloth as a plain rectangle (seen while the photo loads), then the photo over it. */
function table(t: Plan['tables'][number], format: FormatId, href: string) {
  const { x, y, w, h } = t;
  const { w: pw, h: ph, bed } = TABLE_PHOTOS[format];
  const long = Math.max(w, h), short = Math.min(w, h);
  const sx = long / bed.w, sy = short / bed.h;
  // Drawn lying down from the corner of its playing surface, then turned a quarter when the table stands upright.
  const place = t.horizontal ? `translate(${x} ${y})` : `translate(${x + w} ${y}) rotate(90)`;
  return `<g transform="${place}"><rect class="plan__bed plan__bed--${format}" width="${long}" height="${short}"/>`
    + `<image href="${href}" x="${r(-bed.x * sx)}" y="${r(-bed.y * sy)}" width="${r(pw * sx)}" height="${r(ph * sy)}" preserveAspectRatio="none"/></g>`;
}

/** The address of each format's photo in the built site. */
export type PhotoUrls = Record<FormatId, string>;

/** The plan as SVG markup (no outer <svg>): room, cue reach around each table, the tables, dimension lines. */
export function planSvg(p: Plan, photos: PhotoUrls) {
  const parts: string[] = [];
  parts.push(`<rect class="plan__room" x="0" y="0" width="${p.X}" height="${p.Y}"/>`);
  for (const t of p.tables) parts.push(`<rect class="plan__reach" x="${t.x - p.cue}" y="${t.y - p.cue}" width="${t.w + 2 * p.cue}" height="${t.h + 2 * p.cue}"/>`);
  for (const t of p.tables) parts.push(table(t, p.format, photos[p.format]));
  const yb = p.Y + DIM, xr = p.X + DIM;
  parts.push(`<path class="plan__dim" d="M0 ${yb}H${p.X}M0 ${yb - tick}v${2 * tick}M${p.X} ${yb - tick}v${2 * tick}M${xr} 0V${p.Y}M${xr - tick} 0h${2 * tick}M${xr - tick} ${p.Y}h${2 * tick}"/>`);
  return parts.join('');
}

export function viewBox(p: Plan) {
  return `${-PAD} ${-PAD} ${p.X + 2 * PAD} ${p.Y + 2 * PAD}`;
}
