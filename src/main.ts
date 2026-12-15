// Epicycle: a status page for monitor (https://github.com/monitor-probe/monitor),
// drawn in black and white with compass and ruler on a golden rectangle. The
// settings, the site and the nodes are asked for together; the sheet starts to
// be drawn as soon as the settings are known, and everything that arrives
// afterwards is drawn in, or undrawn, as it changes.
import "./style.css"
import { ApiError, api, feed } from "./lib/api.ts"
import { loadConfig } from "./lib/config.ts"
import { K } from "./lib/dom.ts"
import { groupsOf, normalize } from "./lib/nodes.ts"
import { T } from "./lib/words.ts"
import { layout, refresh, view } from "./draw/compose.ts"
import { clear, env, fontsChanged, opening, resize } from "./draw/engine.ts"
import { S, drawing, moving } from "./state.ts"
import type { Me } from "./types.ts"
import { applyLook, initLook } from "./ui/look.ts"
import { closeNode, initOpen, retitle, route } from "./ui/open.ts"
import { onRecord, wantRecord } from "./ui/past.ts"
import { initPointer } from "./ui/pointer.ts"

let opened = false

/** The first drawing of the page, at the pace the settings ask for. */
function open() {
  if (opened) return
  opened = true
  const mode = drawing()
  opening.pace = mode === "none" ? 0 : mode === "brisk" ? 0.4 : 1
  env.moving = moving()
  clear()
  refresh("open")
}

function receive(raw: unknown[]) {
  const now = Date.now()
  const nodes = raw.filter((n): n is Record<string, any> => !!n && typeof n === "object").map((n) => normalize(n, now / 1000))
  S.nodes = nodes
  S.byId = new Map(nodes.map((n) => [n.id, n]))
  // groups in the operator's order, the ungrouped last
  const keys = groupsOf(nodes)
  if (nodes.some((n) => !n.group)) keys.push("")
  S.groups = keys.map((key) => ({ key, nodes: nodes.filter((n) => n.group === key) }))
  S.order = S.groups.flatMap((g) => g.nodes)
  const seen = nodes.filter((n) => n.online && n.last_seen > 0).map((n) => n.last_seen)
  if (seen.length) S.skew = Math.max(...seen) - now / 1000
  // the last minute of pushes, for the circle that writes each one
  S.beats.push({ t: now / 1000, v: new Map(nodes.filter((n) => n.online && n.metrics).map((n) => [n.id, n.metrics!.net_rx + n.metrics!.net_tx])) })
  while (S.beats.length && now / 1000 - S.beats[0].t > 61) S.beats.shift()
  S.last = now
  S.error = ""
  const first = !S.ready
  S.ready = true
  if (first) route()
  else if (S.sel != null && !S.byId.has(S.sel)) closeNode()
  if (opened) refresh()
  wantRecord()
}

function fail(e: ApiError) {
  S.error = e.status === 401 ? "private" : "down"
  if (opened) refresh()
}

const cv = document.querySelector("canvas") as HTMLCanvasElement
resize()
layout()
initLook()
initOpen()
initPointer(cv)
const sign = K("sign") as HTMLAnchorElement
sign.textContent = T.signIn

addEventListener("resize", () => {
  resize()
  layout()
  refresh()
})
document.fonts?.ready.then(fontsChanged)
onRecord(() => refresh())

loadConfig().then((c) => {
  S.config = c
  S.configured = true
  applyLook()
  open()
  wantRecord()
})
// the settings are usually first; if they are slow, the sheet is drawn with the defaults
setTimeout(open, 900)
feed(receive, fail)
api<Me>("/me").then((me) => {
  S.days = me.history_days || 7 // hubs before 1.3.2 gave anonymous visitors a week
  S.authed = !!me.authed
  S.meKnown = true
  S.site = me.site_name || "Monitor"
  sign.textContent = S.authed ? T.admin : T.signIn
  retitle()
  wantRecord()
  if (me.public_page === false && !me.authed) fail(new ApiError(401, ""))
  else if (opened) refresh()
}).catch(fail)

// the dial's hand and the days' edges move with the clock even when nothing is pushed
setInterval(() => { if (opened && !document.hidden) refresh() }, 30_000)

if (import.meta.env.DEV) Object.assign(window, { __view: view })
