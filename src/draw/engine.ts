// The drawing machine. The page is a set of strokes derived from the state:
// a stroke that appears is drawn (a compass sweeps a circle, a ruled line runs
// from its start, words are written letter by letter), one that disappears is
// undrawn in reverse, and one that stays is left alone. Once drawn, some keep
// the motion of the hand that drew them: a pen that coasts on round its curve,
// a ring that slowly turns, a mark that breathes. Nothing starts or stops at
// once; speeds ease from one to the next.
import { dprOf } from "../lib/dom.ts"
import { midnightOf } from "../lib/dial.ts"
import { pen, type Sigil } from "../lib/sigil.ts"

export const TAU = Math.PI * 2, HALF = Math.PI / 2
export const MONO = '"JetBrains Mono", ui-monospace, "SFMono-Regular", Consolas, "Liberation Mono", monospace'
export const CJK = '"PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif'

export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const easeIO = (t: number) => (t = clamp(t), t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const easeOut = (t: number) => 1 - (1 - clamp(t)) ** 3
/** Distance covered after a drawing hand lets go: its speed eases from v0 to v1 with time constant tau. */
const coast = (d: number, v0: number, v1: number, tau: number) => v1 * d + (v0 - v1) * tau * (1 - Math.exp(-d / tau))
export const polar = (c: { x: number; y: number }, r: number, a: number): [number, number] => [c.x + Math.cos(a) * r, c.y + Math.sin(a) * r]
const nowS = () => performance.now() / 1000

export type Kind = "dot" | "ring" | "circle" | "arc" | "line" | "path" | "poly" | "ticks" | "seg" | "hand" | "band" | "rcircle"
  | "gauge" | "sigil" | "starpen" | "spiralpen" | "beat" | "text" | "arctext"
export type Geo = Record<string, any>
/** A stroke as a drawing asks for it. */
export type Want = { id: string; kind: Kind; g: Geo; at: number; dur: number; a: number; w: number; dash?: number[]; aid?: boolean; lin?: boolean }
type Stroke = Want & {
  /** Progress when it last changed direction, the direction, and when that took effect. */
  p0: number; dir: 1 | -1; t0: number
  /** When it was finished drawing; what keeps moving afterwards counts from here. */
  doneT: number | null
  /** A gauge's reading slides from one value to the next. */
  vFrom: number; vTo: number; vt0: number
}

// ---------------------------------------------------------------- canvas, ink and the room to draw in

const cv = document.querySelector("canvas") as HTMLCanvasElement
const ctx = cv.getContext("2d") as CanvasRenderingContext2D
let ink: [number, number, number] = [236, 235, 230], paper = "#080808"
export const env = { W: 0, H: 0, dpr: 1, fs: 1, moving: true }
const inkA = (a: number) => `rgba(${ink[0]},${ink[1]},${ink[2]},${a < 0 ? 0 : a})`

export function setInk(rgb: [number, number, number], ground: string) {
  ink = rgb
  paper = ground
  wake()
}
export function resize() {
  env.W = innerWidth
  env.H = innerHeight
  env.dpr = dprOf()
  cv.width = Math.round(env.W * env.dpr)
  cv.height = Math.round(env.H * env.dpr)
  wake()
}

// ---------------------------------------------------------------- strokes in and out

const scene = new Map<string, Stroke>()
const TWEEN = new Set<Kind>(["gauge", "band", "rcircle"]) // kinds whose reading slides to each new value
const prog = (s: Stroke, t: number) => clamp(s.p0 + (s.dir * Math.max(0, t - s.t0)) / s.dur)
const doneAt = (s: Stroke) => s.t0 + (1 - s.p0) * s.dur
const tweened = (s: Stroke, t: number) => lerp(s.vFrom, s.vTo, easeIO((t - s.vt0) / 0.9))

export type Mode = "open" | "update" | "switch"
/** The drawing under way: when its `at` 0 falls, at what pace, and until when. */
let timeline = { base: 0, scale: 1, until: 0 }
/** The opening's pace: 1 as drawn, less to hurry it, 0 to show it finished. */
export const opening = { pace: 1 }

/**
 * Brings the scene to what is wanted. Gone strokes are undrawn, the last drawn
 * first; new ones are drawn in the order of their `at`. Opening, `at` is the
 * time from the start; otherwise it only orders them, hurried, and on a switch
 * of drawing they wait for the old one to be undrawn.
 */
export function reconcile(wanted: Want[], mode: Mode) {
  const t = nowS(), ids = new Set<string>(), fresh: Want[] = []
  for (const d of wanted) {
    ids.add(d.id)
    const s = scene.get(d.id)
    if (!s) { fresh.push(d); continue }
    s.g = d.g; s.a = d.a; s.w = d.w; s.dash = d.dash; s.at = d.at
    if (TWEEN.has(s.kind) && Math.abs(d.g.val - s.vTo) > 0.004) { s.vFrom = tweened(s, t); s.vTo = d.g.val; s.vt0 = t }
    if (s.dir < 0) { s.p0 = prog(s, t); s.t0 = t; s.dir = 1; s.dur = d.dur * 0.8 }
  }
  const leaving = [...scene.values()].filter((s) => !ids.has(s.id) && s.dir > 0)
  let span = 0
  if (leaving.length) {
    const hi = Math.max(...leaving.map((s) => s.at)), lo = Math.min(...leaving.map((s) => s.at))
    const k = Math.min(0.14, 0.6 / Math.max(0.001, hi - lo))
    for (const s of leaving) {
      s.p0 = prog(s, t)
      s.dir = -1
      s.t0 = t + (hi - s.at) * k
      s.dur = Math.min(s.dur, 0.35)
    }
    span = (hi - lo) * k + 0.3
  }
  if (fresh.length) {
    const open = mode === "open", instant = open && opening.pace === 0
    const lo = open ? 0 : Math.min(...fresh.map((d) => d.at))
    const scale = open ? opening.pace : 0.45, wait = mode === "switch" ? Math.min(span, 0.75) : 0
    if (mode !== "update") {
      const base = t + wait - lo * scale
      timeline = { base, scale, until: base + Math.max(...fresh.map((d) => d.at)) * scale + 1 }
    }
    // what arrives while a drawing is under way takes its place in that drawing, not before it
    const late = mode === "update" && t < timeline.until
    for (const d of fresh) {
      const t0 = late ? Math.max(t + (d.at - lo) * scale, timeline.base + d.at * timeline.scale) : t + wait + (d.at - lo) * scale
      const s: Stroke = {
        ...d, p0: instant ? 1 : 0, dir: 1, doneT: instant ? t : null,
        t0, dur: d.dur * (open ? Math.max(0.35, opening.pace) : 0.8),
        vFrom: d.g.val ?? 0, vTo: d.g.val ?? 0, vt0: -9,
      }
      scene.set(d.id, s)
    }
  }
  wake(0.6)
}

/** Everything undrawn at once, for a fresh opening. */
export const clear = () => scene.clear()

// ---------------------------------------------------------------- words

const widths = new Map<string, number>()
function measure(font: string, ch: string) {
  const k = font + ch
  let w = widths.get(k)
  if (w === undefined) {
    ctx.font = font
    w = ctx.measureText(ch).width
    widths.set(k, w)
  }
  return w
}
export const fontsChanged = () => { widths.clear(); wake() }
/** How wide a line of words will be, for placing it before it is drawn. */
export const textWidth = (str: string, size: number, sp = 0.16, font = MONO, weight = 300) =>
  [...str].reduce((a, ch) => a + measure(`${weight} ${size * env.fs}px ${font}`, ch) + sp * size * env.fs, 0)

/** Words set along a circle, centred on angle `mid`; upright in the lower half. Only the first `count` letters. */
function arcText(g: Geo, a: number, count: number) {
  const size = (g.size || 11) * env.fs, sp = (g.sp ?? 0.16) * size
  const font = `${g.weight || 300} ${size}px ${g.font || MONO}`
  const ch = [...(g.str as string)], ws = ch.map((c) => measure(font, c) + sp)
  const tot = ws.reduce((p, q) => p + q, 0) - sp, r = g.r as number, c = g.c
  const bottom = Math.sin(g.mid) > 0.1
  ctx.font = font
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.fillStyle = inkA(a)
  let t = bottom ? g.mid + tot / 2 / r : g.mid - tot / 2 / r
  for (let i = 0; i < Math.min(count, ch.length); i++) {
    const w = ws[i] - sp, tc = bottom ? t - w / 2 / r : t + w / 2 / r
    ctx.save()
    ctx.translate(c.x + r * Math.cos(tc), c.y + r * Math.sin(tc))
    ctx.rotate(bottom ? tc - HALF : tc + HALF)
    ctx.fillText(ch[i], 0, 0)
    ctx.restore()
    t += bottom ? -ws[i] / r : ws[i] / r
  }
}

// ---------------------------------------------------------------- drawing one stroke

function penDot(x: number, y: number, a: number, r = 1.6) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.fillStyle = inkA(a)
  ctx.fill()
}
function glow(x: number, y: number, r: number, a: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, inkA(a))
  g.addColorStop(1, inkA(0))
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.fill()
}
/** A point at distance d along a polyline with cumulative lengths L, and the index before it. */
function along(P: number[], L: number[], d: number): [number, number, number] {
  let lo = 0, hi = L.length - 1
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1
    if (L[m] <= d) lo = m
    else hi = m
  }
  const f = clamp((d - L[lo]) / (L[hi] - L[lo] || 1))
  return [lerp(P[2 * lo], P[2 * hi], f), lerp(P[2 * lo + 1], P[2 * hi + 1], f), lo]
}
/** The polyline drawn so far, to distance `want`, and the point the pen has reached. */
function partial(P: number[], L: number[], want: number): [number, number] {
  ctx.beginPath()
  ctx.moveTo(P[0], P[1])
  let i = 1
  for (; i < L.length && L[i] <= want; i++) ctx.lineTo(P[2 * i], P[2 * i + 1])
  let hx = P[2 * i - 2], hy = P[2 * i - 1]
  if (i < L.length) {
    const f = (want - L[i - 1]) / (L[i] - L[i - 1] || 1)
    hx = lerp(P[2 * i - 2], P[2 * i], f)
    hy = lerp(P[2 * i - 1], P[2 * i + 1], f)
    ctx.lineTo(hx, hy)
  }
  ctx.stroke()
  return [hx, hy]
}

function draw(s: Stroke, p: number, t: number) {
  const g = s.g, a = s.a, drawing = s.dir > 0 && p < 1, moving = env.moving
  const e = s.lin ? p : easeIO(p)
  const since = s.doneT != null ? t - s.doneT : 0
  const turn = g.spin && moving ? coast(since, 0, g.spin, 3) : 0 // rings begin to turn from rest
  const breath = g.breath && moving && s.doneT != null ? 0.62 + 0.38 * Math.cos((since * TAU) / g.breath) : 1
  ctx.lineWidth = s.w
  ctx.strokeStyle = inkA(a * breath)
  ctx.setLineDash(s.dash || [])
  switch (s.kind) {
    case "dot": {
      ctx.beginPath()
      ctx.arc(g.x, g.y, g.r * easeOut(p), 0, TAU)
      ctx.fillStyle = inkA(a * breath)
      ctx.fill()
      break
    }
    case "ring": {
      ctx.beginPath()
      ctx.arc(g.x, g.y, g.r, -HALF, -HALF + TAU * e)
      ctx.stroke()
      break
    }
    case "circle":
    case "arc": {
      const c = s.kind === "arc" ? { x: g.cx, y: g.cy } : g.c
      const a0 = s.kind === "arc" ? g.a0 : g.start + turn, sweep = s.kind === "arc" ? g.sweep : TAU
      const end = a0 + sweep * e
      ctx.beginPath()
      ctx.arc(c.x, c.y, g.r, a0, end, sweep < 0)
      ctx.stroke()
      if (s.aid && drawing) { // the compass: its arm, its pivot and its pen
        const [x, y] = polar(c, g.r, end)
        ctx.setLineDash([])
        ctx.beginPath()
        ctx.moveTo(c.x, c.y)
        ctx.lineTo(x, y)
        ctx.lineWidth = 0.6
        ctx.strokeStyle = inkA(0.3)
        ctx.stroke()
        penDot(c.x, c.y, 0.5, 1.2)
        penDot(x, y, 0.95)
      }
      break
    }
    case "line": {
      const x = lerp(g.x0, g.x1, e), y = lerp(g.y0, g.y1, e)
      ctx.beginPath()
      ctx.moveTo(g.x0, g.y0)
      ctx.lineTo(x, y)
      ctx.stroke()
      if (g.pen && drawing) penDot(x, y, 0.95)
      break
    }
    case "path": {
      const [hx, hy] = partial(g.pts, g.L, e * g.L[g.L.length - 1])
      if (drawing) penDot(hx, hy, 0.9)
      break
    }
    case "poly": {
      const P = g.pts as [number, number][], n = P.length, m = e * n, i = Math.floor(m)
      if (n < 2) break
      ctx.beginPath()
      ctx.moveTo(P[0][0], P[0][1])
      for (let j = 1; j <= i; j++) ctx.lineTo(P[j % n][0], P[j % n][1])
      if (i < n) ctx.lineTo(lerp(P[i][0], P[(i + 1) % n][0], m - i), lerp(P[i][1], P[(i + 1) % n][1], m - i))
      ctx.stroke()
      break
    }
    case "ticks": {
      const n = Math.floor(g.count * e)
      ctx.beginPath()
      for (let i = 0; i < n; i++) {
        const th = g.from + turn + (i / g.count) * TAU, c = Math.cos(th), sn = Math.sin(th)
        const r0 = g.major && i % g.major === 0 ? g.r2 : g.r0
        ctx.moveTo(g.c.x + c * r0, g.c.y + sn * r0)
        ctx.lineTo(g.c.x + c * g.r1, g.c.y + sn * g.r1)
      }
      ctx.stroke()
      break
    }
    case "seg": { // one step of a day on a dial: in outward, out inward, an hour's hairline
      const th = lerp(g.a0, g.a1, e)
      for (const [r0, r1] of [[g.d0, g.d1], [g.u0, g.u1]]) {
        const [x0, y0] = polar(g.c, r0, g.a0), [x1, y1] = polar(g.c, lerp(r0, r1, e), th)
        ctx.beginPath()
        ctx.moveTo(x0, y0)
        ctx.lineTo(x1, y1)
        ctx.stroke()
      }
      if (g.hair && e > 0.5) {
        ctx.beginPath()
        for (const r of [g.d1, g.u1]) {
          const [x0, y0] = polar(g.c, g.b, g.a1), [x1, y1] = polar(g.c, r, g.a1)
          ctx.moveTo(x0, y0)
          ctx.lineTo(x1, y1)
        }
        ctx.lineWidth = 0.5
        ctx.strokeStyle = inkA(a * 0.45 * (e - 0.5) * 2)
        ctx.stroke()
      }
      break
    }
    case "hand": { // a dial's hand keeps the real time
      const now = Date.now() / 1000, th = -HALF + ((now - midnightOf(now)) / 86400) * TAU
      const [x0, y0] = polar(g.c, g.r0, th), [x1, y1] = polar(g.c, lerp(g.r0, g.r1, e), th)
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(x1, y1)
      ctx.stroke()
      penDot(x1, y1, a * (drawing || !moving ? 1 : 0.55 + 0.3 * Math.cos((since * TAU) / 4)), 1.5)
      break
    }
    case "band": { // a gauge of ticks: those up to the reading inked, the rest faint
      const v = tweened(s, t), n = Math.floor(g.count * e), lit = Math.round(clamp(v) * g.count), span = TAU - 2 * g.gap
      for (const [from, to, al] of [[lit, n, a * 0.2], [0, Math.min(lit, n), a]]) {
        ctx.beginPath()
        for (let i = from; i < to; i++) {
          const th = -HALF + g.gap + ((i + 0.5) / g.count) * span, c = Math.cos(th), sn = Math.sin(th)
          ctx.moveTo(g.c.x + c * g.r0, g.c.y + sn * g.r0)
          ctx.lineTo(g.c.x + c * g.r1, g.c.y + sn * g.r1)
        }
        ctx.strokeStyle = inkA(al)
        ctx.stroke()
      }
      break
    }
    case "rcircle": { // drawn by compass, then its radius follows the reading
      const v = tweened(s, t), R = Math.max(1, g.rmax * Math.sqrt(clamp(v))), end = -HALF + TAU * e
      ctx.beginPath()
      ctx.arc(g.cx, g.cy, R, -HALF, end)
      ctx.stroke()
      if (drawing) {
        const [x, y] = polar({ x: g.cx, y: g.cy }, R, end)
        ctx.setLineDash([])
        ctx.beginPath()
        ctx.moveTo(g.cx, g.cy)
        ctx.lineTo(x, y)
        ctx.lineWidth = 0.6
        ctx.strokeStyle = inkA(0.3)
        ctx.stroke()
        penDot(x, y, 0.95)
      }
      break
    }
    case "gauge": { // an angle for a share, with a mark where it ends
      const v = tweened(s, t), end = -HALF + TAU * v * e
      if (v * e <= 0.001) break
      ctx.beginPath()
      ctx.arc(g.c.x, g.c.y, g.r, -HALF, end)
      ctx.stroke()
      const [x0, y0] = polar(g.c, g.r * 0.86, end), [x1, y1] = polar(g.c, g.r * 1.14, end), [x, y] = polar(g.c, g.r, end)
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(x1, y1)
      ctx.lineWidth = 0.7
      ctx.stroke()
      penDot(x, y, drawing ? 0.95 : 0.7, 1.3)
      break
    }
    case "sigil": drawSigil(s, g, p, since, drawing); break
    case "starpen": { // the pen that drew the star in one stroke keeps going round it
      const V = g.verts as [number, number][], n = V.length - 1
      if (n < 2 || !moving) break
      const pos = coast(since, 7, 0.45, 1.1), len = 1.6, steps = 20
      const at = (u: number): [number, number, number] => {
        const fl = Math.floor(u), j = ((fl % n) + n) % n, f = u - fl
        return [lerp(V[j][0], V[j + 1][0], f), lerp(V[j][1], V[j + 1][1], f), j]
      }
      const pts: [number, number, number][] = []
      for (let i = 0; i <= steps; i++) {
        const u = pos - len + (len * i) / steps
        if (i) for (let v = Math.floor(u - len / steps) + 1; v < u; v++) pts.push([v, ...at(v).slice(0, 2)] as [number, number, number])
        pts.push([u, ...at(u).slice(0, 2)] as [number, number, number])
      }
      ctx.setLineDash([])
      for (let i = 1; i < pts.length; i++) {
        const [u0, x0, y0] = pts[i - 1], [u1, x1, y1] = pts[i]
        const ok = g.up[((Math.floor((u0 + u1) / 2) % n) + n) % n]
        ctx.beginPath()
        ctx.moveTo(x0, y0)
        ctx.lineTo(x1, y1)
        ctx.lineWidth = 1.15
        ctx.strokeStyle = inkA(0.9 * e * ((u1 - pos + len) / len) ** 1.7 * (ok ? 1 : 0.25))
        ctx.stroke()
      }
      const [hx, hy, hj] = at(pos)
      if (g.up[hj]) {
        glow(hx, hy, 8, 0.35 * e)
        penDot(hx, hy, 0.95 * e)
      }
      break
    }
    case "spiralpen": { // light keeps running down the spiral into its eye
      if (s.doneT == null || !moving) break
      const P = g.pts as number[], L = g.L as number[], tot = L[L.length - 1], life = 13, period = 6.5, trail = 120 * env.fs
      ctx.setLineDash([])
      for (let k = Math.max(0, Math.floor((since - life) / period)); k * period <= since; k++) {
        const age = since - k * period
        if (age < 0 || age > life) continue
        const u = age / life, head = tot * u, envl = Math.sin(Math.PI * u) ** 0.6 * e
        for (let c = 0; c < 6; c++) {
          const d0 = head - trail + (trail * c) / 6, d1 = head - trail + (trail * (c + 1)) / 6
          if (d1 <= 0) continue
          const [x0, y0, i0] = along(P, L, Math.max(0, d0)), [x1, y1, i1] = along(P, L, d1)
          ctx.beginPath()
          ctx.moveTo(x0, y0)
          for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(P[2 * i], P[2 * i + 1])
          ctx.lineTo(x1, y1)
          ctx.lineWidth = 1
          ctx.strokeStyle = inkA(0.75 * envl * ((c + 1) / 6) ** 1.6)
          ctx.stroke()
        }
        const [hx, hy] = along(P, L, head)
        penDot(hx, hy, 0.9 * envl, 1.3)
      }
      break
    }
    case "beat": { // a second hand; each push is written as a stroke where the hand stands
      const now = Date.now() / 1000, th = (tt: number) => -HALF + ((tt % 60) / 60) * TAU, c = g.c
      const beats = g.beats() as { t: number; v: number }[]
      let max = 1
      for (const b of beats) max = Math.max(max, b.v)
      ctx.setLineDash([])
      for (const b of beats) {
        const age = now - b.t
        if (age > 59 || age < 0) continue
        const len = (0.12 + (0.88 * b.v) / max) * c.r * 0.68 * (moving ? easeOut(age / 0.5) : 1)
        const [x0, y0] = polar(c, c.r * 0.27, th(b.t)), [x1, y1] = polar(c, c.r * 0.27 + len, th(b.t))
        ctx.beginPath()
        ctx.moveTo(x0, y0)
        ctx.lineTo(x1, y1)
        ctx.lineWidth = 0.8
        ctx.strokeStyle = inkA(a * e * (1 - age / 60) ** 0.8)
        ctx.stroke()
      }
      if (!moving) break // kept still, the hand would only jump from push to push
      const [hx, hy] = polar(c, c.r * 0.98 * e, th(now))
      ctx.beginPath()
      ctx.moveTo(c.x, c.y)
      ctx.lineTo(hx, hy)
      ctx.lineWidth = 0.7
      ctx.strokeStyle = inkA(0.55 * e)
      ctx.stroke()
      penDot(c.x, c.y, 0.8 * e, 1.3)
      break
    }
    case "text": {
      const chars = [...(g.str as string)], k = Math.ceil(chars.length * e)
      if (!k) break
      ctx.font = `${g.weight || 300} ${(g.size || 11) * env.fs}px ${g.font || MONO}`
      const full = ctx.measureText(g.str).width
      let x = g.x
      const left = g.align === "right" ? x - full : x
      x += Math.max(0, 8 - left) - Math.max(0, left + full - (env.W - 8)) // kept inside the window
      ctx.textAlign = "left"
      ctx.textBaseline = "middle"
      ctx.fillStyle = inkA(a)
      ctx.fillText(chars.slice(0, k).join(""), g.align === "right" ? x - full : x, g.y)
      break
    }
    case "arctext": {
      const k = Math.ceil([...(g.str as string)].length * e)
      if (k) arcText(g, a, k)
      break
    }
  }
}

/**
 * A seal, drawn by its own turning circles. They start gently and end at speed;
 * once the curve is closed they slow and keep turning, a brighter stretch
 * following the pen round, their arms faded. Kept still, they withdraw.
 */
function drawSigil(s: Stroke, g: Geo, p: number, since: number, drawing: boolean) {
  const sig = g.sig as Sigil, P = sig.path, S = sig.S, cr = Math.cos(g.rot), sr = Math.sin(g.rot)
  const X = (px: number, py: number) => g.c.x + (px * cr - py * sr) * g.rad, Y = (px: number, py: number) => g.c.y + (px * sr + py * cr) * g.rad
  const k = 0.35, q = p < k ? (p * p) / (2 * k) : p - k / 2, drawn = q / (1 - k / 2)
  const done = s.doneT != null && s.dir > 0, turning = done && env.moving && !g.still
  const th = turning ? TAU + coast(since, TAU / ((1 - k / 2) * s.dur), 0.16, 1.6) : (done ? 1 : drawn) * TAU
  const m = (done ? 1 : drawn) * S, n = Math.floor(m)
  ctx.beginPath()
  ctx.moveTo(X(P[0], P[1]), Y(P[0], P[1]))
  for (let j = 1; j <= n; j++) ctx.lineTo(X(P[2 * j], P[2 * j + 1]), Y(P[2 * j], P[2 * j + 1]))
  if (n < S) {
    const f = m - n
    ctx.lineTo(X(lerp(P[2 * n], P[2 * n + 2], f), lerp(P[2 * n + 1], P[2 * n + 3], f)), Y(lerp(P[2 * n], P[2 * n + 2], f), lerp(P[2 * n + 1], P[2 * n + 3], f)))
  }
  ctx.stroke()
  if (s.dir < 0 || g.still) return
  ctx.setLineDash([])
  if (turning) {
    const head = ((th / TAU) % 1) * S, len = 0.1 * S
    for (let c = 0; c < 6; c++) {
      const from = head - len + (len * c) / 6, to = head - len + (len * (c + 1)) / 6
      ctx.beginPath()
      for (let u = from, first = true; ; u = Math.min(u + 1, to)) {
        const fl = Math.floor(u), j = ((fl % S) + S) % S, f = u - fl
        const x = X(lerp(P[2 * j], P[2 * j + 2], f), lerp(P[2 * j + 1], P[2 * j + 3], f)), y = Y(lerp(P[2 * j], P[2 * j + 2], f), lerp(P[2 * j + 1], P[2 * j + 3], f))
        if (first) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
        first = false
        if (u >= to) break
      }
      ctx.lineWidth = 1.2
      ctx.strokeStyle = inkA(0.9 * ((c + 1) / 6) ** 1.6)
      ctx.stroke()
    }
  }
  const arm = drawing ? 1 : turning ? 0.3 + 0.7 * Math.exp(-since / 1.6) : done ? clamp(1 - since / 0.8) : 0
  if (arm <= 0) return
  let px = 0, py = 0
  for (const term of sig.terms) {
    const nx = px + term.a * Math.cos(term.n * th + term.p), ny = py + term.a * Math.sin(term.n * th + term.p)
    ctx.beginPath()
    ctx.arc(X(px, py), Y(px, py), term.a * g.rad, 0, TAU)
    ctx.lineWidth = 0.5
    ctx.strokeStyle = inkA(0.2 * arm)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(X(px, py), Y(px, py))
    ctx.lineTo(X(nx, ny), Y(nx, ny))
    ctx.lineWidth = 0.7
    ctx.strokeStyle = inkA(0.5 * arm)
    ctx.stroke()
    px = nx
    py = ny
  }
  const [ex, ey] = pen(sig.terms, th)
  glow(X(ex, ey), Y(ex, ey), 7, 0.3 * arm)
  penDot(X(ex, ey), Y(ex, ey), 0.95 * arm)
}

// ---------------------------------------------------------------- the frame

let raf = 0, awakeUntil = 0
/** Keep drawing for a moment: something changed, or may be about to. */
export function wake(sec = 0.05) {
  awakeUntil = Math.max(awakeUntil, nowS() + sec)
  if (!raf) raf = requestAnimationFrame(frame)
}
function frame() {
  raf = 0
  const t = nowS()
  ctx.setTransform(env.dpr, 0, 0, env.dpr, 0, 0)
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, env.W, env.H)
  ctx.lineCap = "round"
  // with motion on, the drawing never rests; without it, it rests once all is drawn
  let active = env.moving
  for (const s of scene.values()) {
    const p = prog(s, t)
    if (s.dir < 0 && p <= 0 && t >= s.t0) {
      scene.delete(s.id)
      continue
    }
    if (s.dir > 0 && p >= 1 && s.doneT == null) s.doneT = doneAt(s)
    if (t < s.t0 || (p > 0 && p < 1) || (TWEEN.has(s.kind) && t - s.vt0 < 1) || (s.kind === "sigil" && s.doneT != null && t - s.doneT < 1)) active = true
    if (p > 0) draw(s, p, t)
  }
  ctx.setLineDash([])
  if (active || t < awakeUntil) raf = requestAnimationFrame(frame)
}
