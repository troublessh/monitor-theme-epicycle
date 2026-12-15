// The last day laid on a clock face: local midnight at the top, the hours
// clockwise. What came before today's midnight fills the rest of the face and is
// drawn faint; the hand stands at now, between the two. Pure, so dial.test.ts
// runs it under Node.

const TAU = Math.PI * 2, HALF = Math.PI / 2

/** The angle of a moment on the face. */
export const clockAngle = (ts: number, midnight: number) => -HALF + ((((ts - midnight) % 86400) + 86400) % 86400 / 86400) * TAU

/** Local midnight before a moment, in seconds. */
export function midnightOf(ts: number) {
  const d = new Date(ts * 1000)
  d.setHours(0, 0, 0, 0)
  return d.getTime() / 1000
}

export type DialPoint = { ts: number; a: number; b: number }
export type DialDay = { pts: DialPoint[]; step: number }

/** The latest hour at this tick. Only time covered by reported buckets counts. */
export function dialHour(day: DialDay | null, hour: number, now: number) {
  let ts = midnightOf(now) + hour * 3600
  if (ts > now) ts -= 86400
  const end = Math.min(ts + 3600, now)
  let down = 0, up = 0, seconds = 0
  if (day) for (const p of day.pts) {
    const overlap = Math.min(p.ts + day.step, end) - Math.max(p.ts, ts)
    if (overlap <= 0) continue
    down += p.a * overlap
    up += p.b * overlap
    seconds += overlap
  }
  return { ts, rates: seconds ? { down: down / seconds, up: up / seconds } : null }
}

export type DialSeg = {
  /** Angles of the two ends; the later can pass 2π where a segment crosses midnight. */
  a0: number; a1: number
  v0: [number, number]; v1: [number, number]
  /** Before today's midnight. */
  past: boolean
  /** Ends on an hour: it carries a hairline. */
  hour: boolean
  key: string
}

/**
 * Segments between consecutive buckets over the last day, never across a gap
 * in reporting. A bucket stands at its middle, or at now while it is still running.
 */
export function dialSegments(pts: DialPoint[], step: number, now: number): DialSeg[] {
  const midnight = midnightOf(now), out: DialSeg[] = []
  const at = (p: DialPoint) => Math.min(p.ts + step / 2, now)
  const day = pts.filter((p) => at(p) > now - 86400 && p.ts <= now).sort((x, y) => x.ts - y.ts)
  for (let i = 1; i < day.length; i++) {
    const p = day[i - 1], q = day[i]
    if (q.ts - p.ts > step * 1.5) continue
    const a0 = clockAngle(at(p), midnight)
    let a1 = clockAngle(at(q), midnight)
    if (a1 < a0) a1 += TAU
    const hourly = step >= 3600 || Math.floor(at(q) / 3600) !== Math.floor(at(p) / 3600)
    out.push({ a0, a1, v0: [p.a, p.b], v1: [q.a, q.b], past: at(q) <= midnight, hour: hourly, key: String(q.ts) })
  }
  return out
}

/** The range each series covers, its floor lowered a little so the quietest hour still shows. */
export function spans(segs: DialSeg[]): [[number, number], [number, number]] {
  const one = (j: 0 | 1): [number, number] => {
    let lo = Infinity, hi = 0
    for (const s of segs) for (const v of [s.v0[j], s.v1[j]]) { lo = Math.min(lo, v); hi = Math.max(hi, v) }
    return Number.isFinite(lo) ? [lo * 0.8, Math.max(hi, lo * 0.8 + 1)] : [0, 1]
  }
  return [one(0), one(1)]
}
