import { api, feed, idOf, mapNode } from "./api.ts"
import { done, eq } from "./test.ts"

// Komari node + status map onto the hub shape the theme draws.
const node = mapNode(
  { uuid: "u-1", name: "HK", region: "🇭🇰", group: "g", tags: "note", price: 7, currency: "$",
    billing_cycle: 365, expired_at: "2027-06-10T00:00:00Z", traffic_limit: 1000, traffic_limit_type: "max",
    mem_total: 100, swap_total: 10, disk_total: 200, cpu_cores: 2, os: "Debian", kernel_version: "6.1",
    arch: "amd64", virtualization: "kvm", cpu_name: "EPYC", updated_at: "2026-12-16T00:00:00Z" },
  { online: true, time: "2026-12-16T01:00:00Z", cpu: 12, load: 0.1, load5: 0.2, load15: 0.3,
    ram: 40, ram_total: 100, swap: 1, swap_total: 10, disk: 50, disk_total: 200,
    net_in: 300, net_out: 200, net_total_down: 900, net_total_up: 800,
    connections: 3, connections_udp: 1, process: 42, uptime: 3600 },
)
eq(node.id, idOf("u-1"), "id is the stable uuid hash")
eq(node.online, true, "online from status")
eq(node.metrics.net_rx, 300, "net_in is rx")
eq(node.metrics.tcp, 3, "connections are tcp")
eq(node.month_used, 900, "max traffic counts the larger counter")
eq(node.billing_cycle, "12m", "365 days is a 12-month cycle")
eq(node.currency, "USD", "currency symbol becomes ISO")
eq(node.expires_at, "2027-06-10", "expiry keeps the date")
eq(mapNode({ uuid: "u-2", name: "off" }, undefined).metrics, null, "no status, no metrics")

// The feed polls rpc2; a hidden page stops and discards in-flight answers.
const timers = new Map<number, () => void>()
const schedule = (fn: () => void, ms: number) => { timers.set(ms, fn); return ms }
let visibility: any = null
const answers: ((r: Response) => void)[] = []
Object.assign(globalThis, {
  window: { setTimeout: schedule, setInterval: schedule },
  clearTimeout: (ms: number) => timers.delete(ms),
  clearInterval: (ms: number) => timers.delete(ms),
  document: { hidden: false, addEventListener: (_: string, fn: () => void) => { visibility = fn } },
  fetch: () => new Promise<Response>((resolve) => answers.push((r) => resolve(r))),
})
const seen: unknown[] = []
feed((nodes) => seen.push(nodes.length), (e) => seen.push(e.status))
eq(answers.length, 2, "first snapshot reads status and statics")
answers[0](Response.json({ result: { "u-1": { online: true, time: "2026-12-16T01:00:00Z" } } }))
answers[1](Response.json({ data: [{ uuid: "u-1", name: "HK" }, { uuid: "u-2", name: "hidden", hidden: true }] }))
await new Promise((r) => setImmediate(r))
eq(seen, [1], "hidden nodes are left out")
timers.get(2_000)?.()
eq(answers.length, 3, "the poll re-reads status only")
;(globalThis as any).document.hidden = true
visibility?.()
answers[2](Response.json({ result: {} }))
await new Promise((r) => setImmediate(r))
eq(seen, [1], "an answer landing after hiding is discarded")

// /me and theme config come from /api/public.
;(globalThis as any).fetch = async () => Response.json({ data: {
  sitename: "Mokari", private_site: false, record_preserve_time: 24,
  theme_settings: { appearance: "light" },
} })
eq(await api("/me"), { authed: false, public_page: true, site_name: "Mokari", history_days: 1 }, "me from public")
eq(await api("/themes/epicycle/config"), { appearance: "light" }, "config from theme_settings")
done("api")
