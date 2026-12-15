// The sheet everything is drawn on. The screen is taken as a golden rectangle
// (1 : φ lying down, or standing up), or on a phone as one golden rectangle
// standing on another laid down, which together make 1 : √5. Each is cut into
// squares turning inward, clockwise; the quarter arcs through them make its
// spiral, and every square holds a circle. Pure, so golden.test.ts runs it
// under plain Node.

export const PHI = (1 + Math.sqrt(5)) / 2
const HALF = Math.PI / 2

export type Rect = { x: number; y: number; w: number; h: number; cycle: string; mirror?: boolean }
export type Arc = { cx: number; cy: number; r: number; a0: number; sweep: number }
export type Circle = { x: number; y: number; r: number; s: number; at: number }
export type Tile = {
  ri: number; k: number; s: number; x: number; y: number
  arc: Arc
  /** The ruled edge between this square and what is left of the rectangle. */
  edge: [number, number, number, number]
  /** When the spiral's pen enters the square, and how long it takes to cross it. */
  at: number; dur: number
  /** Place by size, the largest first; the drawings hand out circles in this order. */
  rank: number
  c: Circle
}
export type Spiral = { pts: number[]; L: number[]; end: number; pole: [number, number] }
export type Sheet = { rects: Rect[]; tiles: Tile[]; rank: Tile[]; spirals: Spiral[]; fs: number }

// for each side a square is cut from: the corner its quarter arc turns about, and where the arc starts
const ARC: Record<string, [number, number, number]> = { L: [1, 1, Math.PI], T: [0, 1, -HALF], R: [0, 0, 0], B: [1, 0, HALF] }

/** Squares cut from a rectangle in turn, each from the side its cycle names, down to a few pixels. */
export function cut(rect: Rect, ri = 0): Omit<Tile, "at" | "dur" | "rank" | "c">[] {
  const out: Omit<Tile, "at" | "dur" | "rank" | "c">[] = []
  let { x, y, w, h } = rect
  const mx = (v: number) => (rect.mirror ? 2 * rect.x + rect.w - v : v)
  for (let k = 0; k < 11; k++) {
    const side = rect.cycle[k % 4], s = Math.min(w, h)
    if (s < 3) break
    let tx = x, ty = y
    if (side === "L") { x += s; w -= s }
    else if (side === "T") { y += s; h -= s }
    else if (side === "R") { tx = x + w - s; w -= s }
    else { ty = y + h - s; h -= s }
    const [fx, fy, a0] = ARC[side]
    const e: [number, number, number, number] = side === "L" ? [tx + s, ty, tx + s, ty + s] : side === "T" ? [tx, ty + s, tx + s, ty + s] : side === "R" ? [tx, ty, tx, ty + s] : [tx, ty, tx + s, ty]
    out.push({
      ri, k, s, x: rect.mirror ? mx(tx + s) : tx, y: ty,
      arc: { cx: mx(tx + fx * s), cy: ty + fy * s, r: s, a0: rect.mirror ? Math.PI - a0 : a0, sweep: rect.mirror ? -HALF : HALF },
      edge: [mx(e[0]), e[1], mx(e[2]), e[3]],
    })
  }
  return out
}

/** The rectangles for a screen: which shape fits it best, as large as fits inside the margin. */
export function rectsFor(W: number, H: number): Rect[] {
  const asp = W / H, pad = Math.round(Math.max(8, Math.min(W, H) * 0.022))
  const aw = W - 2 * pad, ah = H - 2 * pad
  if (asp >= 1.12) {
    const h = Math.min(ah, aw / PHI), w = h * PHI
    return [{ x: (W - w) / 2, y: (H - h) / 2, w, h, cycle: "LTRB" }]
  }
  if (asp >= 0.53) {
    const w = Math.min(aw, ah / PHI), h = w * PHI
    return [{ x: (W - w) / 2, y: (H - h) / 2, w, h, cycle: "TRBL" }]
  }
  const r5 = Math.sqrt(5), w = Math.min(aw, ah / r5), x = (W - w) / 2, y = (H - w * r5) / 2
  return [{ x, y, w, h: w * PHI, cycle: "TRBL" }, { x, y: y + w * PHI, w, h: w / PHI, cycle: "LTRB", mirror: true }]
}

/**
 * The whole sheet. The spiral is drawn at an even pace starting at `start`
 * and taking `span` seconds; each square's circle is due when the pen enters
 * it. `circles` squares get a circle a little inside them, the rest a smaller one.
 */
export function sheet(W: number, H: number, circles = 6, start = 0.45, span = 2.5): Sheet {
  const rects = rectsFor(W, H)
  const raw = rects.flatMap((r, ri) => cut(r, ri))
  const tiles = raw.map((t) => ({ ...t, at: 0, dur: 0, rank: 0, c: { x: 0, y: 0, r: 0, s: 0, at: 0 } })) as Tile[]
  const spirals: Spiral[] = rects.map((_, ri) => {
    const ts = tiles.filter((t) => t.ri === ri), total = ts.reduce((a, t) => a + t.s, 0)
    let at = start
    const pts: number[] = [], L: number[] = []
    for (const t of ts) {
      t.at = at
      t.dur = Math.max(0.04, (span * t.s) / total)
      at += t.dur
      const a = t.arc, n = Math.max(6, Math.ceil(a.r / 6))
      for (let j = 0; j <= n; j++) {
        const th = a.a0 + (a.sweep * j) / n, x = a.cx + Math.cos(th) * a.r, y = a.cy + Math.sin(th) * a.r
        L.push(pts.length ? L[L.length - 1] + Math.hypot(x - pts[pts.length - 2], y - pts[pts.length - 1]) : 0)
        pts.push(x, y)
      }
    }
    return { pts, L, end: at, pole: [pts[pts.length - 2], pts[pts.length - 1]] }
  })
  // ties in size (a phone's two golden rectangles) go to the upper one
  const rank = [...tiles].sort((a, b) => Math.round(b.s) - Math.round(a.s) || a.ri - b.ri)
  rank.forEach((t, i) => {
    t.rank = i
    const inset = i === 0 ? 0.86 : i < circles ? 0.8 : 0.78
    t.c = { x: t.x + t.s / 2, y: t.y + t.s / 2, r: (t.s / 2) * inset, s: t.s, at: t.at }
  })
  const fs = Math.min(1.12, Math.max(0.7, (rank[0]?.c.r ?? 340) / 340))
  return { rects, tiles, rank, spirals, fs }
}
