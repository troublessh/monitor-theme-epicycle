import { clockAngle, dialSegments, midnightOf, spans } from "./dial.ts"
import { done, eq } from "./test.ts"

const near = (a: number, b: number) => Math.abs(a - b) < 1e-9
const HALF = Math.PI / 2

// midnight at the top, six in the morning to the right, noon at the bottom
const m = midnightOf(Date.UTC(2026, 11, 14, 12) / 1000)
eq(near(clockAngle(m, m), -HALF), true, "midnight at the top")
eq(near(clockAngle(m + 6 * 3600, m), 0), true, "six to the right")
eq(near(clockAngle(m + 12 * 3600, m), HALF), true, "noon at the bottom")
eq(near(clockAngle(m - 6 * 3600, m), Math.PI), true, "yesterday's six in the evening to the left")

// buckets an hour apart over the last day; one missing
const now = m + 10 * 3600 + 1800 // 10:30
const pts = []
for (let ts = now - 26 * 3600; ts <= now; ts += 3600) {
  const t = Math.floor(ts / 3600) * 3600
  if (t === m + 3 * 3600) continue // nothing reported at three
  pts.push({ ts: t, a: 100, b: 50 })
}
const segs = dialSegments(pts, 3600, now)
eq(segs.some((s) => s.key === String(m + 4 * 3600)), false, "no segment across the gap")
eq(segs.every((s) => s.a1 > s.a0), true, "every segment runs clockwise")
const cross = segs.find((s) => s.key === String(m))
eq(!!cross && cross.a1 > Math.PI, true, "the segment over midnight runs past the top")
eq(segs.filter((s) => !s.past).length > 0 && segs.filter((s) => s.past).length > 0, true, "today bright, before midnight faint")
eq(segs.every((s) => s.hour), true, "hourly buckets each carry a hairline")
eq(spans(segs)[0], [80, 100], "a series' range, its floor lowered")
eq(dialSegments([], 300, now), [], "nothing reported, nothing drawn")

done("dial")
