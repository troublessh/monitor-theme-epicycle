// The record behind the site's day of traffic and its thirty days, and a
// node's thirty days: each node's history over the record's window (thirty days
// at most, what the hub keeps), read once the nodes are known and again every
// ten minutes. One read per node serves all of them. With history turned off in
// the settings nothing is read.
import { history } from "../lib/history.ts"
import { digest } from "../lib/record.ts"
import { S, hubNow, recordDays } from "../state.ts"

const EVERY = 10 * 60_000
const listeners: (() => void)[] = []
let started = false, timer = 0

export const onRecord = (fn: () => void) => listeners.push(fn)

/** Buckets for the window: hourly over thirty days, finer when the hub keeps less. */
export const recordQuery = () => {
  const hours = recordDays() * 24
  return { hours, points: Math.min(720, hours * 4) }
}

function publish() {
  S.recordAt = Date.now()
  for (const fn of listeners) fn()
}

const darkSince = (id: number) => {
  const n = S.byId.get(id)
  return n && !n.online && n.last_seen > 0 ? n.last_seen : null
}

/** One node's record, stored when it arrives. */
export function readOne(id: number, high = false) {
  const { hours, points } = recordQuery()
  return history(id, hours, points, { series: "metrics", fresh: !high, high }).then(({ data }) => {
    if (!S.byId.has(id)) return
    S.record.set(id, { rows: data.metrics || [], digest: digest(data, hours, hubNow(), darkSince(id)) })
  })
}

function readAll() {
  let pending = S.order.length
  if (!pending) return publish()
  for (const n of S.order) {
    readOne(n.id)
      .catch(() => { /* a node that cannot be read is left out of the record */ })
      .finally(() => {
        // the views redraw as the record fills, not only at its end
        if (--pending === 0 || pending % 6 === 0) publish()
      })
  }
}

/** Starts the record once the nodes, the window and the settings are known. */
export function wantRecord() {
  if (started || !S.ready || !S.meKnown || !S.configured || !S.config.show_history) return
  started = true
  readAll()
  timer = window.setInterval(() => { if (!document.hidden) readAll() }, EVERY)
}

/** Nodes added or removed: their record is read anew. */
export function nodesChanged() {
  for (const id of S.record.keys()) if (!S.byId.has(id)) S.record.delete(id)
  if (!started) return
  clearInterval(timer)
  started = false
  wantRecord()
}
