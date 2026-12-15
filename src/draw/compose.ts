// The whole drawing, from the state: the sheet (its border, its squares, its
// spiral), then either the site or one node in the sheet's circles, the
// corners' words, and whatever is under the pointer. Called on every push, on
// the pointer moving to something else, and on a node opened or closed; the
// engine works out what to draw and undraw.
import { bytes, day as dayName, price } from "../lib/format.ts"
import { sheet, type Sheet } from "../lib/golden.ts"
import { daily } from "../lib/record.ts"
import { starStep } from "../lib/sigil.ts"
import { T } from "../lib/words.ts"
import { S, hubNow, moving, recordDays, type Hit } from "../state.ts"
import type { Node } from "../types.ts"
import { collector, short, type Add, type Circles } from "./add.ts"
import { CJK, HALF, MONO, TAU, env, polar, reconcile, textWidth, type Mode } from "./engine.ts"
import { nodeCorners, node } from "./node.ts"
import { angles, fleetDays, flowNow, isLost, renewals, site, siteCircles, upPct, type Place } from "./site.ts"

const SITE_ROLES = ["site", "dial", "days", "load", "renew", "beat"]
const NODE_ROLES = ["core", "net", "ping", "procs", "ndays", "bill"]

let paper: Sheet | null = null
let C: Circles = {}
let place = new Map<number, Place>()
let spans: [number, number][] = []

/** The sheet for the window's size. */
export function layout() {
  paper = sheet(env.W, env.H, SITE_ROLES.length)
  env.fs = paper.fs
}

export const refresh = (mode: Mode = "update") => reconcile(compose(), mode)

function compose() {
  if (!paper) layout()
  const sh = paper as Sheet, { list, add: A } = collector()
  const F = S.sel != null ? S.byId.get(S.sel) ?? null : null
  C = {}
  SITE_ROLES.forEach((k, i) => { C[k] = sh.rank[i].c })
  NODE_ROLES.forEach((k, i) => { C[k] = sh.rank[i].c })
  const a = angles(S.order, S.groups)
  spans = a.spans
  place = new Map(S.order.map((n) => {
    const va = a.va.get(n.id) as number, [px, py] = polar(C.site, C.site.r * 0.9, va), [qx, qy] = polar(C.core, C.core.r * 0.93, va)
    return [n.id, { va, px, py, qx, qy }]
  }))

  // the sheet: its border runs on to the edges of the screen; each square is ruled off in turn
  const ruled = new Set<string>()
  const rule = (x0: number, y0: number, x1: number, y1: number, o: { at: number; dur: number; a: number; w: number; pen?: boolean }) => {
    const key = [x0, y0, x1, y1].map(Math.round).join(",")
    if (ruled.has(key)) return
    ruled.add(key)
    A(`rule.${key}`, "line", { x0, y0, x1, y1, pen: o.pen }, o)
  }
  const { W, H } = env
  for (const r of sh.rects) {
    rule(0, r.y, W, r.y, { at: 0, dur: 0.9, a: 0.08, w: 0.6 })
    rule(W, r.y + r.h, 0, r.y + r.h, { at: 0.1, dur: 0.9, a: 0.08, w: 0.6 })
    rule(r.x, 0, r.x, H, { at: 0.15, dur: 0.9, a: 0.08, w: 0.6 })
    rule(r.x + r.w, H, r.x + r.w, 0, { at: 0.2, dur: 0.9, a: 0.08, w: 0.6 })
    rule(r.x, r.y, r.x + r.w, r.y, { at: 0.05, dur: 0.55, a: 0.22, w: 0.7, pen: true })
    rule(r.x + r.w, r.y + r.h, r.x, r.y + r.h, { at: 0.15, dur: 0.55, a: 0.22, w: 0.7, pen: true })
  }
  for (const t of sh.tiles) {
    const [x0, y0, x1, y1] = t.edge
    rule(x0, y0, x1, y1, { at: 0.4 + t.k * 0.12, dur: 0.3, a: 0.17, w: 0.65, pen: true })
    A(`sp.${t.ri}.${t.k}`, "arc", t.arc, { at: t.at, dur: t.dur, a: 0.3, w: 0.75, aid: true, lin: true })
    if (t.rank >= SITE_ROLES.length && t.c.r > 2.5) {
      A(`rg.${t.ri}.${t.k}`, "circle", { c: t.c, r: t.c.r, start: -HALF }, { at: t.at + 0.05, dur: 0.4, a: 0.3, w: 0.6 })
      A(`rgd.${t.ri}.${t.k}`, "dot", { x: t.c.x, y: t.c.y, r: 0.9 }, { at: t.at + 0.3, dur: 0.2, a: 0.5 })
    }
  }
  sh.spirals.forEach((sp, i) => {
    if (moving()) A(`spen.${i}`, "spiralpen", { pts: sp.pts, L: sp.L }, { at: sp.end, dur: 0.3, a: 0.9 })
    A(`pole.${i}`, "ring", { x: sp.pole[0], y: sp.pole[1], r: 2.6, breath: 4.5 }, { at: sp.end, dur: 0.4, a: 0.7, w: 0.8 })
  })
  // circles through the corners of the larger squares, left to run off the sheet
  sh.rank.slice(0, 3).forEach((t, i) => {
    A(`halo.${i}`, "circle", { c: t.c, r: t.s / Math.SQRT2, start: -HALF, spin: ((i % 2 ? -1 : 1) * TAU) / 1100 }, { at: t.at + 0.7, dur: 1.6, a: 0.13, w: 0.6, dash: [1, 6] })
  })

  // Keep the sheet and selection, but don't present the last snapshot as live.
  if (S.error) {
    const c = C.site, str = T[S.error]
    A("hub.ring", "circle", { c, r: c.r, start: -HALF }, { a: 0.45, w: 1 })
    A("hub.status", "text", { x: c.x - textWidth(str, 14, 0) / 2, y: c.y, str, size: 14 }, { a: 0.95 })
    return list
  }
  if (F) {
    node(A, C, F, place)
    nodeCorners(A, C.core, F)
  } else {
    site(A, C, place, spans)
    siteCircles(A, C)
    siteCorners(A, C.site)
  }
  hovered(A, F)
  return list
}

/** The corners of the site's square: what the drawing obeys, and the operator's notice. */
function siteCorners(A: Add, c: Circles[string]) {
  const b = c.at, N = S.order.length
  const f = (id: string, mid: number, str: string, at: number, a = 0.28) => A(`${id}.${str}`, "arctext", { c, r: c.r * 1.14, mid, str, size: 10 }, { at, dur: Math.max(0.4, [...str].length * 0.03), a })
  f("f.phi", -Math.PI * 0.75, T.formulas.phi, b + 5.2)
  f("f.ratio", -Math.PI * 0.25, T.formulas.ratio, b + 5.4)
  if (N > 2) f("f.star", Math.PI * 0.75, T.formulas.star(N, starStep(N)), b + 5.6)
  const notice = S.config.notice.trim().replace(/\s+/g, " ")
  if (notice) f("f.notice", Math.PI * 0.25, short(notice, 48), b + 5.8, 0.62)
  else f("f.sum", Math.PI * 0.25, T.formulas.squares, b + 5.8)
}

/** A name and readings on a leader out of the rim, a day's figure, a price: what the pointer is on. */
function hovered(A: Add, F: Node | null) {
  const h = S.hover
  if (!h) return
  if (h.kind === "node" && h.id != null) {
    const n = S.byId.get(h.id), p = place.get(h.id)
    if (!n || !p) return
    const c = F ? C.core : C.site, px = F ? p.qx : p.px, py = F ? p.qy : p.py
    A(`hv.c.${n.id}`, "circle", { c: { x: px, y: py }, r: 9, start: p.va + Math.PI }, { at: 0, dur: 0.35, a: 0.75, w: 0.7 })
    const [x0, y0] = polar(c, c.r * (F ? 0.96 : 0.935), p.va), [x1, y1] = polar(c, c.r * 1.16, p.va)
    const right = Math.cos(p.va) >= 0, tx = x1 + (right ? 6 : -6), al = right ? "left" : "right"
    const named = F || !isLost(n)
    if (named) {
      A(`hv.l.${n.id}`, "line", { x0, y0, x1, y1 }, { at: 0.15, dur: 0.25, a: 0.45, w: 0.6 })
      A(`hv.t.${n.id}`, "text", { x: tx, y: y1 - 7, str: short(n.name, 24), align: al, font: CJK, size: 12, weight: 400 }, { at: 0.35, dur: 0.3, a: 0.95 })
    }
    const m = n.metrics
    const s = n.online && m ? `${T.cpu} ${Math.round(m.cpu)}%  ${T.mem} ${Math.round((100 * m.mem_used) / (m.mem_total || 1))}%  ${flowNow([n]).join("   ")}` : n.public_remark || ""
    if (s) A(`hv.m.${n.id}`, "text", { x: tx, y: named ? y1 + 9 : y1 + 16, str: short(s, 60), align: al, size: 10 }, { at: 0.5, dur: 0.35, a: 0.7 })
  } else if (h.kind === "beat") {
    const c = C.beat
    flowNow(S.order).forEach((str, i) => {
      A(`hv.beat.${i}`, "arctext", { c, r: c.r * 1.06, mid: i ? HALF : -HALF, str, size: 8.5, sp: 0.06 }, { dur: 0.35, a: 0.85 })
    })
  } else if ((h.kind === "days" || h.kind === "ndays") && h.d != null) {
    const c = C[h.kind], n = recordDays(), d = h.d, a = -HALF + ((d + 0.5) / n) * TAU
    const cols = F ? nodeCols(F) : fleetDays()?.cols ?? []
    const v = cols[d], when = (daily([], n, hubNow())[d]?.ts ?? 0) * 1000
    const s = `${dayName(when)}  ${v == null ? T.noData : upPct(v)}`
    const [x0, y0] = polar(c, c.r * 0.3, a), [x1, y1] = polar(c, c.r * 1.02, a)
    A(`hv.dl.${h.kind}.${d}`, "line", { x0, y0, x1, y1 }, { at: 0, dur: 0.25, a: 0.5, w: 0.6 })
    A(`hv.d.${h.kind}.${d}`, "arctext", { c, r: c.r * 1.12, mid: HALF, str: s, size: 10, sp: 0.08 }, { at: 0.1, dur: 0.3, a: 0.85 })
  } else if (h.kind === "renew" && h.id != null) {
    const c = C.renew, n = S.byId.get(h.id)
    if (!n || n.expires_in == null) return
    const s = `${short(n.name, 10)}  ${T.due(n.expires_in)}`
    A(`hv.r.${n.id}`, "arctext", { c, r: c.r * 1.14, mid: -HALF, str: s, size: 9, sp: 0.06, font: `${CJK}, ${MONO}` }, { at: 0, dur: 0.3, a: 0.85 })
  } else if (h.kind === "bill" && F) {
    const c = C.bill, s = [S.config.show_price ? price(F.price, F.currency, F.billing_cycle) : "", F.traffic_limit > 0 ? `${bytes(F.month_used, F.traffic_base)} / ${bytes(F.traffic_limit, F.traffic_base)}` : ""].filter(Boolean).join("  ·  ")
    if (s) A("hv.bill", "arctext", { c, r: c.r * 1.16, mid: -HALF, str: s, size: 9, sp: 0.06 }, { at: 0, dur: 0.3, a: 0.85 })
  } else if (h.kind === "group" && h.g != null) {
    const g = S.groups[h.g], [a0, a1] = spans[h.g] ?? [0, 0]
    if (g?.key) A(`hv.g.${h.g}`, "arctext", { c: C.site, r: C.site.r * 0.82, mid: (a0 + a1) / 2, str: g.key, size: 10.5, sp: 0.4, font: CJK, weight: 400 }, { at: 0, dur: 0.3, a: 0.75 })
  }
}

const nodeCols = (n: Node) => {
  const r = S.record.get(n.id)
  return r ? daily(r.digest.ticks, recordDays(), hubNow()).map((k) => (k.level === "none" ? null : k.expect ? 1 - k.miss / k.expect : 1)) : []
}

/** What is at a point of the window, in the drawing shown now. */
export function hit(x: number, y: number): Hit | null {
  const c0 = C.site
  if (!c0 || S.error) return null
  const F = S.sel != null
  let best: number | null = null, bd = 13
  for (const [id, p] of place) {
    const d = Math.hypot(x - (F ? p.qx : p.px), y - (F ? p.qy : p.py))
    if (d < bd) { bd = d; best = id }
  }
  if (best != null) return { kind: "node", id: best, key: `n${best}` }
  const angle = (c: { x: number; y: number }) => (((Math.atan2(y - c.y, x - c.x) + HALF) % TAU) + TAU) % TAU
  const inside = (c: { x: number; y: number; r: number }, k = 1) => Math.hypot(x - c.x, y - c.y) <= c.r * k
  if (F) {
    for (const role of NODE_ROLES) {
      const c = C[role]
      if (!c || !inside(c, 1.04)) continue
      if (role === "ndays") { const d = Math.floor((angle(c) / TAU) * recordDays()); return { kind: "ndays", d, key: `nd${d}` } }
      return { kind: role, key: role }
    }
    return null
  }
  const d0 = Math.hypot(x - c0.x, y - c0.y)
  if (d0 > c0.r * 0.8 && d0 < c0.r * 1.02) {
    const a = Math.atan2(y - c0.y, x - c0.x)
    for (const [i, [a0, a1]] of spans.entries()) {
      let u = a
      while (u < a0) u += TAU
      if (u <= a1) return { kind: "group", g: i, key: `g${i}` }
    }
  }
  if (inside(c0)) return { kind: "site", key: "site" }
  for (const role of ["dial", "days", "load", "renew", "beat"]) {
    const c = C[role]
    if (!c || !inside(c)) continue
    const a = angle(c)
    if (role === "dial" && S.config.show_history && !inside(c, 0.3)) {
      const hour = Math.round((a / TAU) * 24) % 24
      return { kind: role, hour, key: `hour${hour}` }
    }
    if (role === "days") { const d = Math.floor((a / TAU) * recordDays()); return { kind: "days", d, key: `d${d}` } }
    if (role === "renew") {
      let id: number | undefined, bd2 = 0.25
      for (const n of renewals()) { const da = Math.abs(a - (Math.max(0, n.expires_in!) / 365) * TAU); if (da < bd2) { bd2 = da; id = n.id } }
      return { kind: "renew", id, key: `r${id ?? ""}` }
    }
    return { kind: role, key: role }
  }
  return null
}

/** For the dev server's checks only: where the points and circles are now. */
export const view = () => ({
  points: [...place].map(([id, p]) => ({ id, name: S.byId.get(id)?.name ?? "", x: S.sel != null ? p.qx : p.px, y: S.sel != null ? p.qy : p.py })),
  circles: C,
})
