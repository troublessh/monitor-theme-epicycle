// The site, drawn in six circles: the great one with every node as a point and
// the star they make, the day of traffic on a dial, the days on record, the
// load, the year of renewals, and the last minute of pushes.
import { dialHour, dialSegments, spans, type DialDay } from "../lib/dial.ts"
import { sumFlux } from "../lib/flux.ts"
import { day as dayName, hhmm, pct, rate } from "../lib/format.ts"
import { daily } from "../lib/record.ts"
import { SITE_SIGIL, starStep } from "../lib/sigil.ts"
import { MONTH_INITIALS, T } from "../lib/words.ts"
import { S, hubNow, moving, recordDays } from "../state.ts"
import type { Node } from "../types.ts"
import type { Circle } from "../lib/golden.ts"
import { short, words, type Add, type Circles } from "./add.ts"
import { CJK, HALF, TAU, clamp, polar } from "./engine.ts"

export type Place = { va: number; px: number; py: number; qx: number; qy: number }

/** Each node's angle on the rim: groups in their order, one empty place between them, the gap at the top. */
export function angles(order: Node[], groups: { nodes: Node[] }[]) {
  const step = TAU / Math.max(1, order.length + groups.length), va = new Map<number, number>(), spans: [number, number][] = []
  let q = 0
  for (const g of groups) {
    const a0 = -HALF + (q + 0.5) * step
    g.nodes.forEach((n, j) => va.set(n.id, -HALF + (q + j + 1) * step))
    q += g.nodes.length + 1
    spans.push([a0, -HALF + (q - 0.5) * step])
  }
  return { va, spans }
}

/** Down after reporting before: its chords break and its name is written. Never connected: only a hollow point. */
const lost = (n: Node) => !n.online && n.last_seen_ago != null

export function site(A: Add, C: Circles, place: Map<number, Place>, spans: [number, number][]) {
  const c = C.site, b = c.at, N = S.order.length
  const up = S.order.filter((n) => n.online).length
  A("c0.pivot", "dot", { x: c.x, y: c.y, r: 1.5 }, { at: b, dur: 0.3, a: 0.9 })
  A("c0.outer", "circle", { c, r: c.r, start: -HALF }, { at: b + 0.1, dur: 1.3, a: 0.9, w: 1.1, aid: true })
  A("c0.band", "circle", { c, r: c.r * 1.035, start: HALF }, { at: b + 0.8, dur: 1, a: 0.28, w: 0.6, aid: true })
  A("c0.fine", "ticks", { c, r0: c.r * 1.006, r1: c.r * 1.029, count: 180, from: -HALF, spin: -TAU / 600 }, { at: b + 1.3, dur: 1.1, a: 0.22, w: 0.55 })
  A("c0.ring", "circle", { c, r: c.r * 0.9, start: HALF }, { at: b + 0.9, dur: 1.1, a: 0.45, w: 0.7, aid: true })
  A("c0.ticks", "ticks", { c, r0: c.r * 0.958, r1: c.r * 0.985, r2: c.r * 0.94, count: 120, major: 10, from: -HALF, spin: TAU / 240 }, { at: b + 1.5, dur: 1.2, a: 0.4, w: 0.65 })
  S.order.forEach((n, i) => {
    const p = place.get(n.id) as Place, at = b + 2 + i * 0.04
    if (n.online) A(`pt.${n.id}.on`, "dot", { x: p.px, y: p.py, r: 2.2 }, { at, dur: 0.25, a: 0.95 })
    else A(`pt.${n.id}.off`, "ring", { x: p.px, y: p.py, r: 3.2, breath: lost(n) ? 3.2 : 0 }, { at, dur: 0.35, a: lost(n) ? 0.95 : 0.5, w: 1 })
  })
  spans.forEach(([a0, a1], i) => {
    for (const [j, a] of [a0, a1].entries()) {
      const [x0, y0] = polar(c, c.r * 0.875, a), [x1, y1] = polar(c, c.r * 0.925, a)
      A(`bar.${i}.${j}`, "line", { x0, y0, x1, y1 }, { at: b + 2.1 + i * 0.1, dur: 0.2, a: 0.6, w: 0.8 })
    }
  })
  if (N > 2) A(`c0.poly.${N}`, "poly", { pts: S.order.map((n) => [place.get(n.id)!.px, place.get(n.id)!.py]) }, { at: b + 2.5, dur: 0.9, a: 0.1, w: 0.6, lin: true })
  // the star {N/k}, drawn in one stroke; a chord breaks where a node is down
  if (N > 2) {
    const k = starStep(N), path: [number, number][] = [], ok: boolean[] = []
    for (let j = 0; j < N; j++) {
      const p = S.order[(j * k) % N], q = S.order[((j + 1) * k) % N], live = p.online && q.online
      const P = place.get(p.id)!, Q = place.get(q.id)!
      path.push([P.px, P.py])
      ok.push(live)
      A(`${live ? "ch" : "gh"}.${p.id}.${q.id}`, "line", { x0: P.px, y0: P.py, x1: Q.px, y1: Q.py, pen: live },
        live ? { at: b + 2.9 + j * 0.14, dur: 0.14, a: 0.58, w: 0.75, lin: true } : { at: b + 2.9 + j * 0.14, dur: 0.14, a: 0.2, w: 0.65, dash: [1.5, 4], lin: true })
    }
    path.push(path[0])
    if (moving()) A("starpen", "starpen", { verts: path, up: ok }, { at: b + 2.9 + N * 0.14, dur: 0.25, a: 0.9 })
    A("c0.incircle", "circle", { c, r: c.r * 0.9 * Math.cos((Math.PI * k) / N), start: -HALF, spin: -TAU / 900 }, { at: b + 3.7, dur: 1, a: 0.16, w: 0.6, dash: [2, 5] })
  }
  A("seal.s", "sigil", { sig: SITE_SIGIL, c, rad: c.r * 0.34, rot: -HALF }, { at: b + 3.8, dur: 3, a: 0.85, w: 0.9 })
  A(`name.s.${S.site}`, "arctext", { c, r: c.r * 1.085, mid: -HALF, str: S.site.toUpperCase(), size: 13, sp: 0.9, weight: 400 }, { at: b + 4.4, dur: words(S.site, 0.09), a: 0.92 })
  const state = S.ready ? `${up} / ${N}` : T.connecting
  A(`count.${state}`, "arctext", { c, r: c.r * 1.085, mid: HALF, str: state, size: 11.5, sp: 0.2 }, { at: b + 4.8, dur: words(state), a: 0.75 })
  // a node lost after reporting keeps its name written beside it
  for (const n of S.order) if (lost(n)) {
    const p = place.get(n.id)!, [x0, y0] = polar(c, c.r * 0.935, p.va), [x1, y1] = polar(c, c.r * 1.16, p.va)
    const right = Math.cos(p.va) >= 0, t = short(n.name, 12)
    A(`dn.l.${n.id}`, "line", { x0, y0, x1, y1 }, { at: b + 3.2, dur: 0.3, a: 0.45, w: 0.6 })
    A(`dn.t.${n.id}.${t}`, "text", { x: x1 + (right ? 6 : -6), y: y1, str: t, align: right ? "left" : "right", font: CJK, size: 11.5, weight: 400 }, { at: b + 3.5, dur: words(t, 0.06), a: 0.85 })
  }
}

/** The fleet's last day, from the record's buckets, every node summed. */
function fleetDay(): DialDay | null {
  const records = [...S.record.values()], step = records[0]?.digest.step
  if (!step || !S.config.show_history) return null
  const now = hubNow()
  const pts = sumFlux(records.map((r) => r.rows), Math.floor((now - 90000) / step) * step)
  return { pts: pts.map((p) => ({ ts: p.ts, a: p.down, b: p.up })), step }
}

/** A day of traffic on a dial: in outward and out inward from a base circle, the hand at now. */
export function dial(A: Add, c: Circle, b: number, day: DialDay | null, pre: string, inner = 0.5) {
  const base = c.r * 0.78, amp = c.r * 0.17
  A(`${pre}.pivot`, "dot", { x: c.x, y: c.y, r: 1.3 }, { at: b, dur: 0.25, a: 0.8 })
  A(`${pre}.outer`, "circle", { c, r: c.r, start: -HALF }, { at: b + 0.05, dur: 1, a: 0.82, w: 0.95, aid: true })
  A(`${pre}.base`, "circle", { c, r: base, start: -HALF }, { at: b + 0.5, dur: 0.8, a: 0.18, w: 0.6 })
  A(`${pre}.ticks`, "ticks", { c, r0: c.r * 0.915, r1: c.r * 0.95, r2: c.r * 0.875, count: 24, major: 6, from: -HALF }, { at: b + 0.7, dur: 0.6, a: 0.5, w: 0.7 })
  ;["00", "06", "12", "18"].forEach((s, i) => A(`${pre}.h${i}`, "arctext", { c, r: c.r * 1.075, mid: -HALF + i * HALF, str: s, size: 8.5, sp: 0.1 }, { at: b + 2.8 + i * 0.08, dur: 0.2, a: 0.38 }))
  if (day) {
    const segs = dialSegments(day.pts, day.step, hubNow())
    const [sa, sb] = spans(segs)
    const rad = (v: number, [lo, hi]: [number, number], sign: number) => base + sign * amp * (0.06 + 0.94 * clamp((v - lo) / (hi - lo || 1)))
    segs.forEach((s, i) => A(`${pre}.tr.${s.key}.${s.past ? "p" : "t"}`, "seg", {
      c, a0: s.a0, a1: s.a1, b: base, hair: s.hour,
      d0: rad(s.v0[0], sa, 1), d1: rad(s.v1[0], sa, 1), u0: rad(s.v0[1], sb, -1), u1: rad(s.v1[1], sb, -1),
    }, { at: b + 1 + (i / Math.max(1, segs.length)) * 1.6, dur: 0.05, a: s.past ? 0.26 : 0.8, lin: true }))
  }
  A(`${pre}.hand`, "hand", { c, r0: c.r * inner, r1: c.r * 1.04 }, { at: b + 2.5, dur: 0.35, a: 0.7, w: 0.8 })
}

/** The centre reads live traffic. Further out, follow the nearest hour tick. */
function dialReading(A: Add, c: Circle, day: DialDay | null, hour?: number) {
  let str: string
  if (hour == null) {
    str = flowNow(S.order).join("   ")
  } else {
    const { ts, rates } = dialHour(day, hour, hubNow())
    const when = ts * 1000, a = -HALF + (hour / 24) * TAU
    const [x0, y0] = polar(c, c.r * 0.3, a), [x1, y1] = polar(c, c.r * 1.02, a)
    A(`hv.dial.line.${hour}`, "line", { x0, y0, x1, y1 }, { dur: 0.25, a: 0.5, w: 0.6 })
    str = `${dayName(when)} ${hhmm(when)}   ${rates ? `↓ ${rate(rates.down)}   ↑ ${rate(rates.up)}` : T.noData}`
  }
  A("hv.dial", "arctext", { c, r: c.r * 1.17, mid: HALF, str, size: 9.5, sp: 0.06 }, { at: 0.1, dur: 0.3, a: 0.85 })
}

/** Thirty days (or as many as the hub keeps): a day that lost time reaches inward. */
export function days(A: Add, c: Circle, b: number, cols: (number | null)[], ok: number, pre: string) {
  const n = cols.length, ang = (d: number) => -HALF + ((d + 0.5) / n) * TAU
  A(`${pre}.pivot`, "dot", { x: c.x, y: c.y, r: 1.2 }, { at: b, dur: 0.25, a: 0.8 })
  A(`${pre}.outer`, "circle", { c, r: c.r, start: -HALF }, { at: b + 0.05, dur: 0.9, a: 0.82, w: 0.95, aid: true })
  A(`${pre}.inner`, "circle", { c, r: c.r * 0.9, start: HALF }, { at: b + 0.45, dur: 0.6, a: 0.2, w: 0.6 })
  A(`${pre}.ticks.${n}`, "ticks", { c, r0: c.r * 0.9, r1: c.r, count: n, from: -HALF }, { at: b + 0.5, dur: 0.55, a: 0.42, w: 0.65 })
  cols.forEach((v, d) => {
    const a = ang(d), at = b + 0.8 + d * 0.03
    if (v == null) {
      const [x, y] = polar(c, c.r * 0.8, a)
      A(`${pre}.d.${n}.${d}.none`, "ring", { x, y, r: 1.2 }, { at, dur: 0.2, a: 0.3, w: 0.6 })
    } else if (v >= ok) {
      const [x, y] = polar(c, c.r * 0.8, a)
      A(`${pre}.d.${n}.${d}`, "dot", { x, y, r: 1.25 }, { at, dur: 0.2, a: 0.7 })
    } else {
      const r1 = c.r * (0.82 - 0.4 * Math.min(1, Math.sqrt((1 - v) / 0.2)))
      const [x0, y0] = polar(c, c.r * 0.84, a), [x1, y1] = polar(c, r1, a)
      A(`${pre}.d.${n}.${d}.l.${r1.toFixed(1)}`, "line", { x0, y0, x1, y1 }, { at, dur: 0.25, a: 0.85, w: 0.8 })
      A(`${pre}.d.${n}.${d}.r.${r1.toFixed(1)}`, "ring", { x: x1, y: y1, r: 2.2 }, { at: at + 0.2, dur: 0.25, a: 0.85, w: 0.8 })
    }
  })
  if (n) {
    const [tx, ty] = polar(c, c.r * 0.8, ang(n - 1))
    A(`${pre}.today`, "ring", { x: tx, y: ty, r: 4.5, breath: 3.6 }, { at: b + 1.9, dur: 0.4, a: 0.55, w: 0.7 })
  }
}

/** The fleet's availability per day: minutes reported against minutes due, all nodes together. */
export function fleetDays(): { cols: (number | null)[]; up: number | null } | null {
  if (!S.config.show_history || !S.record.size) return null
  const n = recordDays(), now = hubNow()
  const cols = daily([], n, now).map(() => ({ expect: 0, miss: 0 }))
  let expect = 0, miss = 0
  for (const r of S.record.values()) {
    daily(r.digest.ticks, n, now).forEach((k, i) => {
      if (k.level === "none") return
      cols[i].expect += k.expect
      cols[i].miss += k.miss
    })
    for (const k of r.digest.ticks) if (k.level !== "none") { expect += k.expect; miss += k.miss }
  }
  return { cols: cols.map((c) => (c.expect ? 1 - c.miss / c.expect : null)), up: expect ? 1 - miss / expect : null }
}

export const upPct = (u: number | null) => (u == null ? "—" : u >= 0.99995 ? "100%" : `${(u * 100).toFixed(2)}%`)

export function siteCircles(A: Add, C: Circles) {
  const day = fleetDay()
  dial(A, C.dial, C.dial.at, day, "c1")
  if (S.hover?.kind === "dial") dialReading(A, C.dial, day, S.hover.hour)
  const fd = fleetDays()
  days(A, C.days, C.days.at, fd?.cols ?? [], 0.995, "c2")
  if (fd && S.hover?.kind !== "days") {
    const s = upPct(fd.up)
    A(`c2.pct.${s}`, "arctext", { c: C.days, r: C.days.r * 1.12, mid: HALF, str: s, size: 10, sp: 0.14 }, { at: C.days.at + 1.9, dur: words(s), a: 0.6 })
  }
  load(A, C.load)
  renew(A, C.renew)
  // Reserve room above and below the minute hand for the two curved readings.
  beat(A, { ...C.beat, r: C.beat.r * 0.85 }, null)
}

/** The load of the nodes reporting: three angles, cpu, memory and disk, following each push. */
function load(A: Add, c: Circle) {
  const b = c.at, live = S.order.filter((n) => n.online && n.metrics)
  const mean = (f: (n: Node) => number) => (live.length ? live.reduce((s, n) => s + f(n), 0) / live.length : 0)
  const vals = [mean((n) => n.metrics!.cpu / 100), mean((n) => pct(n.metrics!.mem_used, n.metrics!.mem_total) / 100), mean((n) => pct(n.metrics!.disk_used, n.metrics!.disk_total) / 100)]
  A("c3.pivot", "dot", { x: c.x, y: c.y, r: 1.1 }, { at: b, dur: 0.25, a: 0.8 })
  A("c3.outer", "circle", { c, r: c.r, start: -HALF }, { at: b + 0.05, dur: 0.8, a: 0.85, w: 1, aid: true })
  ;[0.78, 0.58, 0.38].forEach((rr, i) => {
    A(`c3.guide.${i}`, "circle", { c, r: c.r * rr, start: -HALF }, { at: b + 0.4 + i * 0.1, dur: 0.5, a: 0.13, w: 0.6 })
    A(`c3.g${i}`, "gauge", { c, r: c.r * rr, val: clamp(vals[i]) }, { at: b + 0.6 + i * 0.18, dur: 0.8, a: 0.88, w: 1.1 })
  })
  if (!live.length) return
  const s = `${T.cpu} ${Math.round(vals[0] * 100)}%  ${T.mem} ${Math.round(vals[1] * 100)}%  ${T.disk} ${Math.round(vals[2] * 100)}%`
  A("c3.txt", "arctext", { c, r: c.r * 1.14, mid: HALF, str: s, size: 8.5, sp: 0.04 }, { at: b + 1.4, dur: words(s, 0.02), a: 0.55 })
}

/** The year ahead: where each node's term ends, the nearest ringed. */
function renew(A: Add, c: Circle) {
  const b = c.at, today = new Date(hubNow() * 1000), ang = (d: number) => -HALF + (d / 365) * TAU
  A("c4.pivot", "dot", { x: c.x, y: c.y, r: 1 }, { at: b, dur: 0.25, a: 0.8 })
  A("c4.outer", "circle", { c, r: c.r, start: -HALF }, { at: b + 0.05, dur: 0.7, a: 0.82, w: 0.9, aid: true })
  for (let m = 1; m <= 12; m++) {
    const d = new Date(today.getFullYear(), today.getMonth() + m, 1), dd = (d.getTime() - today.getTime()) / 86400e3
    if (dd > 365) break
    const [x0, y0] = polar(c, c.r * 0.88, ang(dd)), [x1, y1] = polar(c, c.r, ang(dd))
    A(`c4.m.${d.getMonth()}`, "line", { x0, y0, x1, y1 }, { at: b + 0.4 + m * 0.04, dur: 0.12, a: 0.45, w: 0.6 })
    if (c.r > 40 && dd + 15 < 350) A(`c4.l.${d.getMonth()}`, "arctext", { c, r: c.r * 0.78, mid: ang(dd + 15), str: MONTH_INITIALS[d.getMonth()], size: 7, sp: 0 }, { at: b + 0.6 + m * 0.04, dur: 0.1, a: 0.3 })
  }
  const due = renewals()
  const lanes: { a: number; lane: number }[] = []
  for (const n of due) {
    const a = ang(Math.max(0, n.expires_in!))
    let lane = 0
    while (lanes.some((l) => l.lane === lane && Math.abs(l.a - a) < 0.16)) lane++
    lanes.push({ a, lane })
    const [x, y] = polar(c, c.r * (0.6 - Math.min(lane, 3) * 0.12), a)
    A(`rn.${n.id}.${n.expires_in}`, "dot", { x, y, r: 1.5 }, { at: b + 0.9 + lanes.length * 0.05, dur: 0.2, a: 0.85 })
  }
  if (!due.length) return
  const n = due[0], [x, y] = polar(c, c.r * 0.6, ang(Math.max(0, n.expires_in!)))
  A(`rn.next.${n.id}.${n.expires_in}`, "ring", { x, y, r: 4.2, breath: 3 }, { at: b + 1.6, dur: 0.35, a: 0.7, w: 0.7 })
  const s = T.due(n.expires_in!)
  A(`c4.txt.${s}`, "arctext", { c, r: c.r * 1.14, mid: HALF, str: s, size: 9, sp: 0.08 }, { at: b + 1.8, dur: words(s), a: 0.6 })
}

/** Nodes whose term ends within the year, the soonest first; one already past counts as now. */
export const renewals = () => S.order.filter((n) => n.expires_in != null && n.expires_in <= 365).sort((p, q) => p.expires_in! - q.expires_in!)

/** The last minute: a second hand, and a stroke for each push where it stood. One node's, or all summed. */
export function beat(A: Add, c: Circle, id: number | null) {
  const b = c.at
  A("c5.outer", "circle", { c, r: c.r, start: -HALF }, { at: b, dur: 0.6, a: 0.82, w: 0.9, aid: true })
  A("c5.inner", "circle", { c, r: c.r * 0.25, start: -HALF }, { at: b + 0.3, dur: 0.4, a: 0.2, w: 0.6 })
  const beats = () => S.beats.map((x) => ({ t: x.t, v: id == null ? [...x.v.values()].reduce((a, v) => a + v, 0) : x.v.get(id) ?? 0 }))
  A(`c5.beat.${id ?? "s"}`, "beat", { c, beats }, { at: b + 0.5, dur: 0.5, a: 0.85, w: 0.8 })
}

/** The fleet's throughput now, for a reading under the pointer. */
export function flowNow(nodes: Node[]) {
  let rx = 0, tx = 0
  for (const n of nodes) if (n.online && n.metrics) { rx += n.metrics.net_rx; tx += n.metrics.net_tx }
  return [`↓ ${rate(rx)}`, `↑ ${rate(tx)}`]
}

export const isLost = lost
