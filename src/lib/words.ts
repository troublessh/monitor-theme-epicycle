// The page's words. English only for now; every sentence the page writes is
// here, so a second language is one more table of the same shape. Pure, so the
// modules that read it run under plain Node in the tests. The page says little:
// most of what it shows is drawn.

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
/** The months' initials, for the ring of the year ahead. */
export const MONTH_INITIALS = "JFMAMJJASOND"

export const T = {
  // the hub's answers, when they are not status data
  unreachable: (s: number) => `The hub can't be reached (HTTP ${s})`,
  blocked: (s: number) => `Request blocked (HTTP ${s})`,
  notStatus: "The hub answered with something other than status data",
  offline: "The network is unreachable",

  // a node's state, in a word or two
  online: "Online",
  awaiting: "Awaiting first report",
  notConnected: "Never connected",
  offlineFor: (ago: string) => `Offline ${ago}`,
  expired: "Expired",
  expiresToday: "Expires today",
  expiresIn: (d: number) => `Expires in ${plural(d, "day")}`,
  trafficPct: (p: number) => `Traffic ${p}%`,
  cpuPct: (p: number) => `CPU ${p}%`,
  memPct: (p: number) => `Memory ${p}%`,
  diskPct: (p: number) => `Disk ${p}%`,

  // the site's circle
  connecting: "connecting",
  private: "private · sign in to view",
  down: "hub unreachable",

  // the corner
  toPaper: "Paper",
  toInk: "Ink",
  signIn: "sign in",
  admin: "admin",

  // short readings on the circles
  cpu: "cpu",
  mem: "mem",
  disk: "disk",
  traffic: "traffic",
  up: "up",
  load: "load",
  month: "month",
  procs: "procs",
  tcp: "tcp",
  udp: "udp",
  noProbes: "no probes",
  noData: "no data",
  once: "once",
  never: "T ∞",
  due: (d: number) => (d < 0 ? `T + ${-d}d` : `T − ${d}d`),
  ms: (v: number) => `${Math.round(v)}ms`,

  // what the drawing obeys, in its corners
  formulas: {
    phi: "φ = (1 + √5) / 2",
    ratio: "sₖ₊₁ = sₖ / φ",
    star: (n: number, k: number) => `{${n}/${k}}   θₖ = 2π · ${k}k / ${n}`,
    squares: "Σ sₖ² = φ · s₀²",
    dial: "θ = 2π · t / 24h",
    seal: "z(t) = Σ aₖ · e^{i(nₖ t + φₖ)}",
    seeds: "θₙ = n · 137.5°",
  },
}
