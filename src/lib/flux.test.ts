import { fluxCurve, fluxFigures, runs, sumFlux } from "./flux.ts"
import { done, eq } from "./test.ts"

const row = (ts: number, rx: number, tx: number) => ({ ts, cpu: 0, mem_used: 0, net_rx: rx, net_tx: tx })

// two nodes summed bucket by bucket; one missing a bucket adds nothing there
const a = [row(0, 10, 1), row(3600, 20, 2), row(7200, 30, 3)]
const b = [row(0, 100, 10), row(7200, 300, 30)]
eq(sumFlux([a, b]), [
  { ts: 0, up: 11, down: 110, nodes: 2 },
  { ts: 3600, up: 2, down: 20, nodes: 1 },
  { ts: 7200, up: 33, down: 330, nodes: 2 },
], "summed in time order")
eq(sumFlux([a, b], 3600).map((p) => p.ts), [3600, 7200], "only buckets since the window opened")
eq(sumFlux([]), [], "no record")
eq(runs(sumFlux([b]), 3600).map((run) => run.length), [1, 1], "a gap between reports")
eq(runs(sumFlux([a, b]), 3600).map((run) => run.length), [3], "another node covered the gap")

// The 17:00 spike used to be drawn lower than the 16:00 and 20:00 readings.
const spike = [
  { x: 0, up: 207, down: 212 }, { x: 1, up: 663, down: 671 },
  { x: 2, up: 48, down: 52 }, { x: 3, up: 229, down: 233 },
  { x: 4, up: 291, down: 295 }, { x: 5, up: 461, down: 467 },
]
const curve = fluxCurve(spike)
eq(curve.filter((_, i) => i % 3 === 0), spike, "both contours pass through every reading")
eq([curve[2].up, curve[4].up], [663, 663], "horizontal tangent at the real peak")
eq(fluxCurve([spike[0]]), [spike[0]], "an isolated bucket stays flat")
eq(fluxCurve([]), [], "empty run")

// Bézier segments stay inside their controls' bounds, including for clipped
// edge buckets, flat sections and opposite changes in the two directions.
const mixed = [
  { x: 0, up: 0, down: 0 }, { x: .6, up: 50, down: 60 },
  { x: 1.6, up: 55, down: 60 }, { x: 2.6, up: 95, down: 20 },
  { x: 3.25, up: 96, down: 100 },
]
const path = fluxCurve(mixed)
for (let i = 1; i < mixed.length; i++) {
  const a = mixed[i - 1], b = mixed[i]
  const between = (v: number, l: number, r: number) => Math.min(l, r) <= v && v <= Math.max(l, r)
  for (const c of path.slice(3 * i - 2, 3 * i)) {
    eq(between(c.x, a.x, b.x), true, "control stays within the time interval")
    eq(between(c.up, a.up, b.up) && between(c.down, a.down, b.down), true, "no overshoot in either direction")
    eq(between(c.up + c.down, a.up + a.down, b.up + b.down), true, "no invented combined peak")
  }
}

eq(fluxFigures(sumFlux([a])), { now: 33, peak: 33, peakAt: 7200, mean: 22 }, "now, peak and mean, both ways together")
eq(fluxFigures(sumFlux([[row(0, 5, 9), row(60, 8, 7), row(120, 10, 0)]]))?.peakAt, 60, "mark the combined peak, not the highest upload")
eq(fluxFigures([]), null, "nothing to tell")

done("flux")
