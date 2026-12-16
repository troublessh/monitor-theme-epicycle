// Reading Komari: the theme was written for the monitor hub's shapes
// (/api/nodes, /api/ws, /api/me, /nodes/{id}/metrics, /themes/{short}/config).
// This layer keeps those shapes and fills them from Komari instead:
//   GET  /api/nodes   static node facts (uuid, name, region, price, expiry...)
//   GET  /api/public  site name, private flag, record retention, theme_settings
//   POST /api/rpc2    common:getNodesLatestStatus (live), common:getRecords
//                     (load + ping history)
// There is no socket push for themes, so the live feed polls rpc2; the static
// facts are re-read once a minute alongside it.
import { T } from "./words.ts"

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const TIMEOUT = 20_000
const RETRIES = 4

async function request(path: string, init?: RequestInit): Promise<any> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(path, { ...init, signal: AbortSignal.timeout(TIMEOUT) })
      if (!res.ok) throw new ApiError(res.status, res.status >= 500 ? T.unreachable(res.status) : T.blocked(res.status))
      return await res.json().catch((e) => {
        throw e instanceof SyntaxError ? new ApiError(res.status, T.notStatus) : e
      })
    } catch (e) {
      if (e instanceof ApiError) throw e
      const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")
      if (!timedOut || attempt === RETRIES) throw new ApiError(0, T.offline)
    }
  }
}

const getJson = (path: string) => request(path)
let rpcId = 0
async function rpc(method: string, params: Record<string, unknown> = {}): Promise<any> {
  const d = await request("/api/rpc2", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method, params }),
  })
  if (d?.error) throw new ApiError(502, T.unreachable(502))
  return d?.result
}

// ---- Komari shapes (only the fields read here) ----
type KNode = Record<string, any>
type KStatus = Record<string, any>

/** Stable numeric id for a uuid: routes and seals key on it across reloads. */
export function idOf(uuid: string): number {
  let h = 2166136261
  for (let i = 0; i < uuid.length; i++) h = Math.imul(h ^ uuid.charCodeAt(i), 16777619)
  return (h >>> 0) % 2_000_000_000 + 1
}

const uuidById = new Map<number, string>()
/** Remember which uuid a numeric id stands for (history reads key on it). */
export const rememberNode = (id: number, uuid: string) => uuidById.set(id, uuid)
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0)
const tsOf = (v: unknown) => {
  const t = typeof v === "string" ? Date.parse(v) : NaN
  return Number.isFinite(t) ? t / 1000 : 0
}
const CURRENCY: Record<string, string> = { "$": "USD", "€": "EUR", "￥": "CNY", "¥": "CNY", "£": "GBP" }

/** One Komari node + its latest status, in the hub's node shape. */
export function mapNode(n: KNode, st: KStatus | undefined): Record<string, any> {
  const online = !!st?.online
  const totalRx = num(st?.net_total_down), totalTx = num(st?.net_total_up)
  // Komari's public API has no monthly traffic; the cumulative counters are
  // the closest real figure, counted the way the node's limit counts.
  const used = n.traffic_limit_type === "max" ? Math.max(totalRx, totalTx)
    : n.traffic_limit_type === "up" ? totalTx
    : n.traffic_limit_type === "down" ? totalRx
    : totalRx + totalTx
  const cycleDays = num(n.billing_cycle)
  const expires = typeof n.expired_at === "string" && n.expired_at.slice(0, 4) > "2000" ? n.expired_at.slice(0, 10) : null
  return {
    id: idOf(String(n.uuid)),
    name: n.name,
    public: !n.hidden,
    online,
    country: typeof n.region === "string" ? n.region : "",
    group: n.group || "",
    public_remark: n.tags || "",
    last_seen: online ? tsOf(st?.time) : tsOf(n.updated_at),
    metrics: online && st ? {
      uptime: num(st.uptime),
      cpu: num(st.cpu),
      load: [num(st.load), num(st.load5), num(st.load15)],
      mem_total: num(st.ram_total) || num(n.mem_total),
      mem_used: num(st.ram),
      swap_total: num(st.swap_total) || num(n.swap_total),
      swap_used: num(st.swap),
      disk_total: num(st.disk_total) || num(n.disk_total),
      disk_used: num(st.disk),
      net_rx: num(st.net_in),
      net_tx: num(st.net_out),
      tcp: num(st.connections),
      udp: num(st.connections_udp),
      procs: num(st.process),
    } : null,
    os: n.os || "",
    kernel: n.kernel_version || "",
    arch: n.arch || "",
    virt: n.virtualization || "",
    cpu_name: n.cpu_name || "",
    cpu_cores: num(n.cpu_cores),
    mem_total: num(n.mem_total),
    agent_version: "",
    price: num(n.price),
    currency: CURRENCY[n.currency] || n.currency || "",
    billing_cycle: cycleDays > 0 ? `${Math.max(1, Math.round(cycleDays / 30.44))}m` : "once",
    expires_at: expires,
    traffic_limit: num(n.traffic_limit),
    traffic_base: 1024,
    traffic_mode: n.traffic_limit_type || "sum",
    traffic_reset_day: 0,
    total_rx: totalRx,
    total_tx: totalTx,
    month_rx: totalRx,
    month_tx: totalTx,
    month_used: used,
    day_rx: 0,
    day_tx: 0,
  }
}

let statics: KNode[] = []
let staticsAt = 0
async function snapshot(): Promise<unknown[]> {
  const jobs: Promise<any>[] = [rpc("common:getNodesLatestStatus")]
  if (!statics.length || Date.now() - staticsAt > 60_000) jobs.push(getJson("/api/nodes"))
  const [status, nodesRes] = await Promise.all(jobs)
  if (nodesRes) {
    statics = Array.isArray(nodesRes.data) ? nodesRes.data : []
    staticsAt = Date.now()
    uuidById.clear()
    for (const n of statics) rememberNode(idOf(String(n.uuid)), String(n.uuid))
  }
  const byUuid: Record<string, KStatus> = status && typeof status === "object" ? status : {}
  return statics
    .filter((n) => !n.hidden)
    .sort((a, b) => num(a.weight) - num(b.weight))
    .map((n) => mapNode(n, byUuid[String(n.uuid)]))
}

async function publicInfo(): Promise<Record<string, any>> {
  const d = await getJson("/api/public")
  return d?.data ?? {}
}

/** History for one node, bucketed to at most `points` rows over `hours`. */
async function history(id: number, hours: number, points: number, series: string): Promise<any> {
  const uuid = uuidById.get(id)
  const step = Math.max(60, Math.round((hours * 3600) / Math.max(1, points)))
  if (!uuid) return { metrics: [], ping: [], probes: {}, loss: {}, step }
  const loadP = rpc("common:getRecords", { uuid, type: "load", hours })
  const pingP = series === "metrics"
    ? Promise.resolve(null)
    : rpc("common:getRecords", { uuid, type: "ping", hours }).catch(() => null)
  const [load, ping] = await Promise.all([loadP, pingP])

  const raw: any[] = Array.isArray(load?.records?.[uuid]) ? load.records[uuid]
    : Array.isArray(load?.records) ? load.records : []
  const rows = raw
    .map((r) => ({ ts: tsOf(r.time), r }))
    .filter((x) => x.ts > 0)
    .sort((a, b) => a.ts - b.ts)
  // the records' own spacing, so a bucket's covered minutes read honestly
  const gaps = rows.slice(1).map((x, i) => x.ts - rows[i].ts).filter((g) => g > 0).sort((a, b) => a - b)
  const spacingMin = gaps.length ? gaps[gaps.length >> 1] / 60 : step / 60
  const buckets = new Map<number, any[]>()
  for (const x of rows) {
    const b = Math.floor(x.ts / step) * step
    const arr = buckets.get(b)
    if (arr) arr.push(x.r)
    else buckets.set(b, [x.r])
  }
  const avg = (rs: any[], k: string) => rs.reduce((s, r) => s + num(r[k]), 0) / rs.length
  const metrics = [...buckets.entries()].sort((a, b) => a[0] - b[0]).map(([ts, rs]) => ({
    ts,
    minutes: Math.min(step / 60, rs.length * spacingMin),
    cpu: avg(rs, "cpu"),
    cpu_max: Math.max(...rs.map((r) => num(r.cpu))),
    mem_used: avg(rs, "ram"),
    net_rx: avg(rs, "net_in"),
    net_tx: avg(rs, "net_out"),
  }))

  const probes: Record<string, string> = {}
  const pingRows: any[] = []
  const lossCount: Record<string, [number, number]> = {}
  if (ping) {
    for (const t of Array.isArray(ping.tasks) ? ping.tasks : []) probes[String(t.id)] = t.name || `Task ${t.id}`
    const recs: any[] = Array.isArray(ping.records) ? ping.records
      : (Object.values(ping.records ?? {}).flat() as any[])
    for (const r of recs) {
      const task = String(r.task_id ?? r.task ?? "")
      if (!task) continue
      if (!(task in probes)) probes[task] = `Task ${task}`
      const v = typeof r.value === "number" ? r.value : typeof r.latency === "number" ? r.latency : null
      const latency = v != null && v >= 0 ? v : null
      pingRows.push({ ts: tsOf(r.time), task_id: Number(task), latency })
      const c = (lossCount[task] ??= [0, 0])
      c[1]++
      if (latency == null) c[0]++
    }
  }
  const loss: Record<string, number> = {}
  for (const [task, [lost, all]] of Object.entries(lossCount)) if (all) loss[task] = lost / all
  return { metrics, ping: pingRows, probes, loss, step }
}

/**
 * The hub-shaped reads the rest of the theme makes, answered from Komari.
 * /me, /themes/{short}/config and /nodes/{id}/metrics are the only ones.
 */
export async function api<T>(path: string): Promise<T> {
  if (path === "/me") {
    const p = await publicInfo()
    return {
      authed: false,
      public_page: p.private_site !== true,
      site_name: p.sitename || "Komari",
      // record_preserve_time is hours of detailed history Komari keeps
      history_days: Math.max(1, Math.ceil(num(p.record_preserve_time) / 24)),
    } as T
  }
  if (/^\/themes\/[^/]+\/config$/.test(path)) {
    const p = await publicInfo()
    return (p.theme_settings ?? {}) as T
  }
  const m = /^\/nodes\/(\d+)\/metrics\?(.+)$/.exec(path)
  if (m) {
    const q = new URLSearchParams(m[2])
    return history(Number(m[1]), Number(q.get("hours")) || 24, Number(q.get("points")) || 144, q.get("series") || "") as Promise<T>
  }
  throw new ApiError(404, T.blocked(404))
}

const POLL = 2_000 // the hub pushed every two seconds; rpc2 polling keeps the pace
const SILENT = 20_000 // no successful snapshot for this long reads as down

/**
 * Live nodes by polling. A hidden page stops polling -- phones suspend it and
 * cut its connections silently -- and discards anything in flight; coming
 * back fetches at once.
 */
export function feed(onNodes: (raw: unknown[]) => void, onError: (e: ApiError) => void) {
  let poll = 0, stale = 0, epoch = 0
  const watch = () => {
    clearTimeout(stale)
    stale = window.setTimeout(() => onError(new ApiError(0, T.offline)), SILENT)
  }
  const fetchOnce = () => {
    const started = epoch
    snapshot()
      .then((nodes) => {
        if (started !== epoch) return
        watch()
        onNodes(nodes)
      })
      .catch((e: ApiError) => {
        if (started !== epoch) return
        clearTimeout(stale)
        onError(e)
      })
  }
  const stop = () => {
    epoch++
    clearInterval(poll)
    poll = 0
    clearTimeout(stale)
  }
  const start = () => {
    watch()
    fetchOnce()
    poll = window.setInterval(fetchOnce, POLL)
  }
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()))
  if (!document.hidden) start()
}
