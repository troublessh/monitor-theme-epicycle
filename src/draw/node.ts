// One node, drawn in circles of its own on the same sheet: itself (cpu, memory,
// this month's traffic and disk round its seal, every other node on the rim to
// choose from), its network, its latency, its processes, its days on record and
// its billing cycle.
import { bytes, months, pct, rate, uptime } from "../lib/format.ts"
import { stateWord } from "../lib/nodes.ts"
import { daily } from "../lib/record.ts"
import { clockAngle, midnightOf } from "../lib/dial.ts"
import { hashStr, sigil, type Sigil } from "../lib/sigil.ts"
import { T } from "../lib/words.ts"
import { S, hubNow, recordDays } from "../state.ts"
import type { History, Node } from "../types.ts"
import type { Circle } from "../lib/golden.ts"
import { short, words, type Add, type Circles } from "./add.ts"
import { CJK, HALF, MONO, TAU, clamp, polar, textWidth } from "./engine.ts"
import { days, dial, type Place } from "./site.ts"

const GOLDEN = Math.PI * (3 - Math.sqrt(5))
const seals = new Map<number, Sigil>()
/** A node's seal, from its name; the same wherever it is drawn. */
export const sealOf = (n: Node) => {
  let s = seals.get(n.id)
  if (!s) seals.set(n.id, (s = sigil(hashStr(`${n.name}#${n.id}`))))
  return s
}

export function node(A: Add, C: Circles, F: Node, place: Map<number, Place>) {
  const day = S.day?.id === F.id ? S.day.data : null
  core(A, C.core, F, place)
  dial(A, C.net, 0.3, day ? { pts: (day.metrics || []).map((r) => ({ ts: r.ts, a: r.net_rx, b: r.net_tx })), step: day.step || 300 } : null, "nt", 0.64)
  net(A, C.net, F, day)
  ping(A, C.ping, F, day)
  procs(A, C.procs, F)
  const r = S.record.get(F.id)
  const cols = r && S.config.show_history ? daily(r.digest.ticks, recordDays(), hubNow()).map((k) => (k.level === "none" ? null : k.expect ? 1 - k.miss / k.expect : 1)) : []
  days(A, C.ndays, 0.8, cols, 0.999, `nd${F.id}`)
  bill(A, C.bill, F)
}

// itself: four tick bands round its seal, and every node on the rim to choose another
function core(A: Add, c: Circle, F: Node, place: Map<number, Place>) {
  const m = F.metrics
  A("n.pivot", "dot", { x: c.x, y: c.y, r: 1.5 }, { at: 0, dur: 0.3, a: 0.9 })
  A("n.outer", "circle", { c, r: c.r, start: -HALF }, { at: 0.1, dur: 1.2, a: 0.9, w: 1.1, aid: true })
  A("n.band", "circle", { c, r: c.r * 1.035, start: HALF }, { at: 0.7, dur: 0.9, a: 0.28, w: 0.6, aid: true })
  A("n.fine", "ticks", { c, r0: c.r * 1.006, r1: c.r * 1.029, count: 180, from: -HALF, spin: TAU / 600 }, { at: 1.1, dur: 1, a: 0.22, w: 0.55 })
  A("n.ring", "circle", { c, r: c.r * 0.93, start: HALF }, { at: 0.8, dur: 1, a: 0.38, w: 0.7, aid: true })
  S.order.forEach((n, i) => {
    const p = place.get(n.id)!, at = 1.4 + i * 0.03
    if (n.id === F.id) {
      A(`n.sel.${n.id}`, "ring", { x: p.qx, y: p.qy, r: 6 }, { at, dur: 0.4, a: 0.95, w: 1 })
      A(`n.seld.${n.id}`, "dot", { x: p.qx, y: p.qy, r: 2.2 }, { at, dur: 0.25, a: 0.95 })
    } else if (n.online) A(`n.pt.${n.id}`, "dot", { x: p.qx, y: p.qy, r: 1.7 }, { at, dur: 0.2, a: 0.65 })
    else A(`n.pt.${n.id}.off`, "ring", { x: p.qx, y: p.qy, r: 2.8, breath: n.last_seen_ago != null ? 3.2 : 0 }, { at, dur: 0.3, a: 0.8, w: 0.9 })
  })
  // cpu, memory, this month's traffic against its allowance, disk
  const lim = F.traffic_limit, used = F.month_used
  const bands: [string, number, string][] = [
    [T.cpu, m ? m.cpu / 100 : 0, m ? `${Math.round(m.cpu)}%` : "—"],
    [T.mem, m ? pct(m.mem_used, m.mem_total) / 100 : 0, m ? `${Math.round(pct(m.mem_used, m.mem_total))}%` : "—"],
    [T.traffic, lim > 0 ? used / lim : 0, lim > 0 ? `${Math.round(pct(used, lim))}%` : bytes(used, F.traffic_base)],
    [T.disk, m ? pct(m.disk_used, m.disk_total) / 100 : 0, m ? `${Math.round(pct(m.disk_used, m.disk_total))}%` : "—"],
  ]
  bands.forEach(([k, v, shown], i) => {
    const r0 = c.r * (0.83 - i * 0.085), r1 = r0 + c.r * 0.045
    A(`n.g${i}`, "band", { c, r0, r1, count: 96, gap: 0.2, val: clamp(v) }, { at: 0.9 + i * 0.22, dur: 1, a: 0.9, w: 0.8 })
    const str = `${k} ${shown}`
    A(`n.gl${i}`, "arctext", { c, r: (r0 + r1) / 2, mid: -HALF, str, size: 8.5, sp: 0.06 }, { at: 1.3 + i * 0.22, dur: words(str), a: 0.7 })
  })
  const still = !F.online || !m
  A(`n.seal.${F.id}`, "sigil", { sig: sealOf(F), c, rad: c.r * 0.38, rot: -HALF, still }, { at: 1.8, dur: 3, a: still ? 0.35 : 0.85, w: 0.95, dash: still ? [3, 4] : undefined })
  const title = short(F.name, 20)
  A(`n.name.${F.id}`, "arctext", { c, r: c.r * 1.085, mid: -HALF, str: title, size: 14, sp: 0.32, font: CJK, weight: 400 }, { at: 2, dur: words(title, 0.09), a: 0.92 })
  const lower = F.online && m ? `${T.up} ${uptime(m.uptime)}     ${T.load}  ${m.load.map((v) => v.toFixed(2)).join("  ")}` : stateWord(F).toLowerCase()
  A(`n.lower.${F.id}`, "arctext", { c, r: c.r * 1.085, mid: HALF, str: lower, size: 11, sp: 0.08 }, { at: 2.2, dur: words(lower, 0.025), a: 0.75 })
}

// the network: the day on the dial; now, two circles for in and out whose overlap is the vesica
function net(A: Add, c: Circle, F: Node, day: History | null) {
  const m = F.metrics, rows = day?.metrics || []
  let hi = 1
  for (const r of rows) hi = Math.max(hi, r.net_rx, r.net_tx)
  if (m) hi = Math.max(hi, m.net_rx, m.net_tx)
  const off = c.r * 0.15, rmax = c.r * 0.42
  if (m && F.online) {
    A("nt.in", "rcircle", { cx: c.x - off, cy: c.y, rmax, val: m.net_rx / hi }, { at: 1.6, dur: 0.8, a: 0.8, w: 0.9 })
    A("nt.out", "rcircle", { cx: c.x + off, cy: c.y, rmax, val: m.net_tx / hi }, { at: 1.9, dur: 0.8, a: 0.55, w: 0.8, dash: [3, 3] })
    A("nt.inv", "text", { x: c.x - off, y: c.y + c.r * 0.5, str: `↓ ${rate(m.net_rx)}`, align: "right", size: 10 }, { at: 2.4, dur: 0.4, a: 0.8 })
    A("nt.outv", "text", { x: c.x + off, y: c.y + c.r * 0.5, str: `  ↑ ${rate(m.net_tx)}`, align: "left", size: 10 }, { at: 2.6, dur: 0.4, a: 0.6 })
  }
  const s = `${T.month}  ↓ ${bytes(F.month_rx, F.traffic_base)}   ↑ ${bytes(F.month_tx, F.traffic_base)}`
  A(`nt.month.${F.id}`, "arctext", { c, r: c.r * 1.17, mid: HALF, str: s, size: 9.5, sp: 0.06 }, { at: 3.1, dur: words(s, 0.025), a: 0.6 })
}

// latency: a ring per probe, bent by the delay through the day; a loss breaks it
function ping(A: Add, c: Circle, F: Node, day: History | null) {
  A("pg.pivot", "dot", { x: c.x, y: c.y, r: 1.1 }, { at: 0.5, dur: 0.25, a: 0.8 })
  A("pg.outer", "circle", { c, r: c.r, start: -HALF }, { at: 0.55, dur: 0.9, a: 0.82, w: 0.95, aid: true })
  A("pg.ticks", "ticks", { c, r0: c.r * 0.94, r1: c.r * 0.98, count: 24, from: -HALF }, { at: 1, dur: 0.5, a: 0.35, w: 0.6 })
  const probes = Object.entries(day?.probes || {}).slice(0, 4)
  if (!probes.length) {
    if (day) A(`pg.none.${F.id}`, "arctext", { c, r: c.r * 1.13, mid: HALF, str: T.noProbes, size: 9 }, { at: 1.4, dur: 0.4, a: 0.5 })
    return
  }
  const radii = [[0.6], [0.72, 0.48], [0.78, 0.58, 0.38], [0.8, 0.64, 0.48, 0.32]][probes.length - 1]
  const step = day!.step || 300, now = hubNow(), mid = midnightOf(now), labels: string[] = []
  probes.forEach(([task, name], j) => {
    const r0 = c.r * radii[j], dev = c.r * 0.07
    const rows = (day!.ping || []).filter((p) => String(p.task_id) === task && p.ts > now - 86400).sort((a, b) => a.ts - b.ts)
    const seen = rows.map((p) => p.latency).filter((v): v is number => v != null).sort((a, b) => a - b)
    const med = seen[seen.length >> 1] ?? 0
    const spread = Math.max(1, (seen[Math.floor(seen.length * 0.9)] ?? med) - (seen[Math.floor(seen.length * 0.1)] ?? med))
    A(`pg.guide.${j}`, "circle", { c, r: r0, start: -HALF }, { at: 1 + j * 0.1, dur: 0.5, a: 0.1, w: 0.5 })
    // runs of answered pings, broken where one was lost, where none came, and at midnight
    let run: [number, number][] = [], past = false, last = -Infinity, k0 = 0, n = 0
    const flush = () => {
      if (run.length > 1) {
        const pts: number[] = [], L: number[] = []
        for (const [x, y] of run) {
          L.push(pts.length ? L[L.length - 1] + Math.hypot(x - pts[pts.length - 2], y - pts[pts.length - 1]) : 0)
          pts.push(x, y)
        }
        A(`pg.${F.id}.${task}.${k0}.${run.length}`, "path", { pts, L }, { at: 1.3 + j * 0.25 + (n++ * 0.1), dur: 0.25 + run.length / 300, a: past ? 0.25 : 0.8, w: 0.8, lin: true })
      }
      run = []
    }
    for (const p of rows) {
      const isPast = p.ts < mid
      if (p.latency == null || p.ts - last > step * 1.5 || (run.length && isPast !== past)) flush()
      last = p.ts
      if (p.latency == null) {
        const [x, y] = polar(c, r0, clockAngle(p.ts, mid))
        A(`pg.l.${F.id}.${task}.${p.ts}`, "dot", { x, y, r: 0.9 }, { at: 1.5 + j * 0.25, dur: 0.2, a: 0.5 })
        continue
      }
      if (!run.length) { k0 = p.ts; past = isPast }
      run.push(polar(c, r0 + dev * clamp((p.latency - med) / (spread * 1.2), -1, 1), clockAngle(p.ts, mid)))
    }
    flush()
    const avg = seen.length ? seen.reduce((a, b) => a + b, 0) / seen.length : null
    labels.push(`${name} ${avg == null ? "—" : T.ms(avg)}`)
  })
  // outer ring to inner, as the probes are listed
  const str = labels.join("   ")
  A(`pg.lab.${F.id}.${str}`, "arctext", { c, r: c.r * 1.13, mid: HALF, str, size: 9, sp: 0.06, font: `${MONO}, ${CJK}` }, { at: 2.4, dur: words(str, 0.03), a: 0.7 })
}

// processes, set out like seeds in a sunflower: each at the golden angle from the last
function procs(A: Add, c: Circle, F: Node) {
  const m = F.metrics, count = m ? m.procs : 0, max = Math.max(320, Math.ceil(count / 80) * 80)
  A("pc.pivot", "dot", { x: c.x, y: c.y, r: 1 }, { at: 0.7, dur: 0.25, a: 0.8 })
  A("pc.outer", "circle", { c, r: c.r, start: -HALF }, { at: 0.75, dur: 0.8, a: 0.82, w: 0.95, aid: true })
  const dot = Math.max(0.6, c.r * 0.011)
  for (let k = 0; k < Math.min(count, 2000); k++) {
    const [x, y] = polar(c, c.r * 0.9 * Math.sqrt((k + 0.5) / max), k * GOLDEN)
    A(`pc.${F.id}.${max}.${k}`, "dot", { x, y, r: dot }, { at: 1.2 + k * 0.006, dur: 0.15, a: 0.75 })
  }
  A("pc.f", "arctext", { c, r: c.r * 1.12, mid: -HALF, str: T.formulas.seeds, size: 9, sp: 0.06 }, { at: 2.4, dur: 0.5, a: 0.3 })
  const s = m ? `${T.procs} ${m.procs}  ${T.tcp} ${m.tcp}  ${T.udp} ${m.udp}` : "—"
  A("pc.txt", "arctext", { c, r: c.r * 1.13, mid: HALF, str: s, size: 8.5, sp: 0.04 }, { at: 2.6, dur: words(s, 0.02), a: 0.6 })
}

// the billing cycle: how far through it the node is, and the days left
function bill(A: Add, c: Circle, F: Node) {
  A("bl.outer", "circle", { c, r: c.r, start: -HALF }, { at: 0.9, dur: 0.6, a: 0.82, w: 0.9, aid: true })
  A("bl.pivot", "dot", { x: c.x, y: c.y, r: 1 }, { at: 0.9, dur: 0.25, a: 0.8 })
  const d = F.expires_in, cycle = months(F.billing_cycle) * 30.44
  if (d != null && cycle > 0) {
    const through = clamp(1 - d / cycle)
    A(`bl.arc.${F.id}.${through.toFixed(3)}`, "arc", { cx: c.x, cy: c.y, r: c.r * 0.68, a0: -HALF, sweep: TAU * through }, { at: 1.3, dur: 0.7, a: 0.85, w: 1.3 })
  }
  const s = d == null ? T.never : T.due(d)
  A(`bl.txt.${F.id}.${s}`, "arctext", { c, r: c.r * 1.16, mid: HALF, str: s, size: 9, sp: 0.08 }, { at: 1.6, dur: words(s), a: 0.6 })
}

/** The four corners of the node's square: what the machine is, and what its seal obeys. */
export function nodeCorners(A: Add, c: Circle, F: Node) {
  const f = (id: string, mid: number, str: string, at: number, a = 0.42) => {
    if (!str) return
    let fit = str
    while ([...fit].length > 8 && textWidth(fit, 10) > c.r * 1.14 * 0.95) fit = short(fit, [...fit].length - 1)
    A(`${id}.${fit}`, "arctext", { c, r: c.r * 1.14, mid, str: fit, size: 10 }, { at, dur: words(fit, 0.03), a })
  }
  f("f.os", -Math.PI * 0.75, [F.os, F.kernel].filter(Boolean).join(" · "), 2.6)
  f("f.arch", -Math.PI * 0.25, [F.arch, F.virt].filter(Boolean).join(" · "), 2.8)
  f("f.cpu", Math.PI * 0.75, F.cpu_name ? `${F.cpu_cores ? `${F.cpu_cores} × ` : ""}${F.cpu_name}` : "", 3)
  f("f.seal", Math.PI * 0.25, T.formulas.seal, 3.2, 0.28)
}
