// The fleet's throughput over time, summed from each node's history. Pure.
import type { MetricRow } from "../types.ts"

export type FluxPoint = { ts: number; up: number; down: number; nodes: number }

/**
 * Each node's buckets added together, bucket by bucket. A bucket a node did not
 * report for adds nothing (it sent nothing we know of), and `nodes` says how
 * many reported, so a sum built from fewer nodes than usual can be told apart.
 */
export function sumFlux(series: MetricRow[][], since = -Infinity): FluxPoint[] {
  const by = new Map<number, FluxPoint>()
  for (const rows of series) {
    for (const r of rows) {
      if (r.ts < since) continue
      const p = by.get(r.ts) ?? { ts: r.ts, up: 0, down: 0, nodes: 0 }
      p.up += r.net_tx || 0
      p.down += r.net_rx || 0
      p.nodes++
      by.set(r.ts, p)
    }
  }
  return [...by.values()].sort((a, b) => a.ts - b.ts)
}

/** Never join the two sides of a gap in reporting. */
export function runs(pts: FluxPoint[], step: number): FluxPoint[][] {
  const out: FluxPoint[][] = []
  for (const p of pts) {
    const run = out.at(-1)
    if (!run || p.ts - run[run.length - 1].ts > step) out.push([p])
    else run.push(p)
  }
  return out
}

type Sample = { x: number; up: number; down: number }

/** Monotone cubic Hermite interpolation for one continuous run. The first
 * point is followed by pairs of Bézier controls and the next real sample.
 * Work in plot coordinates because the first and last buckets can be partial. */
export function fluxCurve(points: Sample[]): Sample[] {
  if (points.length < 2) return points
  const slopes = points.slice(1).map((p, i) => {
    const a = points[i], dx = p.x - a.x
    const up = (p.up - a.up) / dx, down = (p.down - a.down) / dx
    // Opposing flows need the same easing or their sum can invent a peak.
    return up * down < 0 ? { up: 0, down: 0 } : { up, down }
  })
  const tangent = (a: number, b: number) => a * b <= 0 ? 0 : 2 * a * b / (a + b)
  function control(i: number, dx: number): Sample {
    const p = points[i], a = slopes[i - 1], b = slopes[i]
    return {
      x: p.x + dx,
      up: p.up + (a && b ? tangent(a.up, b.up) * dx : 0),
      down: p.down + (a && b ? tangent(a.down, b.down) * dx : 0),
    }
  }
  const curve = [points[0]]
  for (let i = 1; i < points.length; i++) {
    const dx = (points[i].x - points[i - 1].x) / 3
    curve.push(control(i - 1, dx), control(i, -dx), points[i])
  }
  return curve
}

/** Now, the highest and the mean of the summed throughput, both ways together. */
export function fluxFigures(pts: FluxPoint[]) {
  if (!pts.length) return null
  const total = pts.map((p) => p.up + p.down)
  const peak = Math.max(...total)
  return {
    now: total[total.length - 1],
    peak,
    peakAt: pts[total.indexOf(peak)].ts,
    mean: total.reduce((a, b) => a + b, 0) / total.length,
  }
}
