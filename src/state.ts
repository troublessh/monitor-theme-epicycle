// What every part reads: the nodes as last received, the site, the settings, the
// node open, the record of the last days once read, the open node's last day,
// and the last minute of pushes.
import type { Config } from "./lib/config.ts"
import { defaults } from "./lib/config.ts"
import { still } from "./lib/dom.ts"
import type { Digest } from "./lib/record.ts"
import type { History, MetricRow, Node } from "./types.ts"

export type Beat = { t: number; v: Map<number, number> }
/** What is under the pointer: a node's point, a group's arc, a day, a circle. */
export type Hit = { kind: string; key: string; id?: number; d?: number; g?: number; hour?: number }

export const S = {
  nodes: [] as Node[],
  byId: new Map<number, Node>(),
  /** The nodes in the order of their groups, the ungrouped last. */
  order: [] as Node[],
  groups: [] as { key: string; nodes: Node[] }[],
  last: 0,
  ready: false,
  error: "" as "" | "private" | "down",
  site: "Monitor",
  authed: false,
  days: 7,
  /** Whether /me has answered: until then the record's window is not known. */
  meKnown: false,
  /** Seconds the hub's clock runs ahead of this browser's. */
  skew: 0,
  config: defaults as Config,
  configured: false,
  /** Each node's history over the record's window, once read. */
  record: new Map<number, { rows: MetricRow[]; digest: Digest }>(),
  recordAt: 0,
  /** The node drawn, when one is. */
  sel: null as number | null,
  /** That node's last day, finer than the record, with its latency. */
  day: null as { id: number; data: History } | null,
  /** Each push over the last minute: when, and every node's throughput. */
  beats: [] as Beat[],
  hover: null as Hit | null,
}

/** The hub's clock, estimated from the newest report among online nodes. */
export const hubNow = () => Date.now() / 1000 + S.skew
/** The record's window in days: what the hub keeps, thirty at most. */
export const recordDays = () => Math.max(1, Math.min(30, Math.floor(S.days)))
/** Whether anything should keep moving once it is drawn. */
export const moving = () => S.config.ambient && !still.matches
/** How the page is first drawn. */
export const drawing = () => (still.matches ? "none" : S.config.drawing)
