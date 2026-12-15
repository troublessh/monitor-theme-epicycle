// A node opened: the site is undrawn and the node drawn in its place. It lives
// at /node/{id}, so a refresh or a shared link opens the same node. Its last day
// (finer than the record, with the latency of each probe) is read at once and
// again every minute while it stays open.
import { history } from "../lib/history.ts"
import { refresh } from "../draw/compose.ts"
import { S } from "../state.ts"
import { readOne } from "./past.ts"

const ROUTE = /^\/node\/(\d+)\/?$/
const address = window.history // the address bar's; lib/history.ts is the hub's
let timer = 0, req = 0

/** The tab's title: the open node's name before the site's. */
export function retitle() {
  const n = S.sel != null ? S.byId.get(S.sel) : null
  document.title = n ? `${n.name} · ${S.site}` : S.site
}

export function openNode(id: number, push = true) {
  if (!S.byId.has(id) || S.sel === id) return
  S.sel = id
  S.hover = null
  if (push && location.pathname !== `/node/${id}`) address.pushState(null, "", `/node/${id}`)
  retitle()
  readDay(id)
  if (S.config.show_history && !S.record.has(id) && S.meKnown) readOne(id, true).then(() => { if (S.sel === id) refresh() }).catch(() => {})
  refresh("switch")
}

export function closeNode(push = true) {
  if (S.sel == null) return
  S.sel = null
  S.hover = null
  if (push && ROUTE.test(location.pathname)) address.pushState(null, "", "/")
  retitle()
  clearInterval(timer)
  refresh("switch")
}

/** The address bar decides: /node/{id} opens that node, anything else none. */
export function route() {
  const m = ROUTE.exec(location.pathname)
  const id = m ? Number(m[1]) : null
  if (id != null && S.byId.has(id)) openNode(id, false)
  else {
    if (m) address.replaceState(null, "", "/") // a node no longer there
    closeNode(false)
  }
}

function readDay(id: number) {
  clearInterval(timer)
  if (S.day?.id !== id) S.day = null
  const read = (fresh: boolean) => {
    const mine = ++req
    history(id, 24, 144, { high: true, fresh }).then(({ data }) => {
      if (mine !== req || S.sel !== id) return
      S.day = { id, data }
      refresh()
    }).catch(() => { /* the dial and the rings stay empty */ })
  }
  read(false)
  timer = window.setInterval(() => { if (!document.hidden && S.sel === id) read(true) }, 60_000)
}

export function initOpen() {
  window.addEventListener("popstate", route)
}
