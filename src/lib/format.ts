// Every figure on the page passes through here. Pure functions only, so that
// format.test.ts can run them under plain Node.
import { MONTHS } from "./words.ts"

const UNITS = ["B", "KB", "MB", "GB", "TB", "PB"]

/** A size as [figure, unit]: at most three digits before the point, more places for smaller figures. */
export function size(n: number, base: number = 1024): [string, string] {
  if (!Number.isFinite(n) || n < 0) return ["—", ""]
  let i = 0
  while (n >= 1000 && i < UNITS.length - 1) {
    n /= base
    i++
  }
  return [n.toFixed(i === 0 || n >= 100 ? 0 : n >= 10 ? 1 : 2), UNITS[i]]
}

export const bytes = (n: number, base?: number) => size(n, base).join(" ").trim()
/** A rate as [figure, unit]. */
export const rateParts = (n: number): [string, string] => {
  const [v, u] = size(n)
  return [v, u ? `${u}/s` : ""]
}
export const rate = (n: number) => rateParts(n).join(" ").trim()

export const pct = (used: number, total: number) => (total > 0 ? (100 * used) / total : 0)

/** How long ago, in words: 40 seconds, 12 minutes, 5 hours, 3 days. */
export function ago(s: number | null): string {
  if (s == null) return "—"
  const n = (v: number, u: string) => `${v} ${u}${v === 1 ? "" : "s"}`
  if (s < 90) return n(Math.max(1, Math.round(s)), "second")
  if (s < 5400) return n(Math.round(s / 60), "minute")
  if (s < 172800) return n(Math.round(s / 3600), "hour")
  return n(Math.round(s / 86400), "day")
}

/** How long ago, as a display reads it: 40s, 12m, 5h, 3d. */
export function agoShort(s: number | null): string {
  if (s == null) return "—"
  if (s < 90) return `${Math.max(1, Math.round(s))}s`
  if (s < 5400) return `${Math.round(s / 60)}m`
  if (s < 172800) return `${Math.round(s / 3600)}h`
  return `${Math.round(s / 86400)}d`
}

/** A span of minutes: 40 minutes, 2h 10m, 3d 4h. */
export function dur(min: number): string {
  min = Math.round(min)
  if (min < 60) return `${min} minute${min === 1 ? "" : "s"}`
  if (min < 1440) return `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ""}`
  return `${Math.floor(min / 1440)}d ${Math.floor((min % 1440) / 60)}h`
}

export function uptime(s: number): string {
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`
}

// The locale is fixed so the figure does not vary with the visitor's language,
// and so US$, HK$ and JP¥ never read as the yuan's bare ¥. Fractions stop at two
// places, the precision a price is entered in. One formatter per currency.
const MONEY = new Map<string, Intl.NumberFormat>()
export function money(amount: number, currency: string): string {
  try {
    let f = MONEY.get(currency)
    if (!f) {
      f = new Intl.NumberFormat("zh-CN", { style: "currency", currency, maximumFractionDigits: 2 })
      MONEY.set(currency, f)
    }
    return f.format(amount)
  } catch {
    // Hubs before 1.3.1 stored the code unchecked.
    return `${currency} ${amount.toFixed(2)}`.trim()
  }
}

const NAMED: Record<string, number> = { monthly: 1, quarterly: 3, semiannual: 6, yearly: 12, biennial: 24, triennial: 36 }

/** Months in a billing cycle: 0 for once, NaN for anything unknown. */
export function months(cycle: string): number {
  if (cycle === "once") return 0
  return NAMED[cycle] ?? Number(/^(\d+)m$/.exec(cycle)?.[1])
}

/** The price as a plan reads: ¥29.90 / month, US$49.99 / year, US$120.00 once; empty when unpriced. */
export function price(amount: number, currency: string, cycle: string): string {
  if (!(amount > 0)) return ""
  const m = months(cycle)
  const per = m === 0 ? " once" : !m ? "" : m === 1 ? " / month" : m === 12 ? " / year" : m % 12 ? ` / ${m} months` : ` / ${m / 12} years`
  return `${money(amount, currency)}${per}`
}

export const pad = (v: number) => String(v).padStart(2, "0")
export const hhmm = (ms: number) => {
  const d = new Date(ms)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}
/** A day as Dec 14. */
export const day = (ms: number) => {
  const d = new Date(ms)
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`
}
/** A date as Dec 14, 2026. */
export const date = (ms: number) => `${day(ms)}, ${new Date(ms).getFullYear()}`
