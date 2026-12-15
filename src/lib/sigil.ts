// Seals: closed curves drawn by a few circles turning on each other (epicycles,
// a short Fourier series). Every frequency is 1 more than a multiple of m, so
// the curve has m-fold symmetry. A node's seal comes from its name and stays
// the same wherever it is drawn. Pure, so sigil.test.ts runs it under Node.

const TAU = Math.PI * 2

export function mulberry(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function hashStr(s: string) {
  let h = 2166136261
  for (const ch of s) {
    h ^= ch.codePointAt(0) as number
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** One turning circle: frequency, radius (the radii add up to 1) and phase. */
export type Term = { n: number; a: number; p: number }
export type Sigil = { terms: Term[]; path: Float32Array; S: number; m: number }

const SAMPLES = 720

export function build(terms: Term[], m: number): Sigil {
  const sum = terms.reduce((s, t) => s + t.a, 0)
  const t = terms.map((q) => ({ ...q, a: q.a / sum })).sort((a, b) => b.a - a.a)
  const path = new Float32Array(SAMPLES * 2 + 2)
  for (let j = 0; j <= SAMPLES; j++) {
    const [x, y] = pen(t, (j / SAMPLES) * TAU)
    path[2 * j] = x
    path[2 * j + 1] = y
  }
  return { terms: t, path, S: SAMPLES, m }
}

/** Where the pen at the end of the chain is when the first circle has turned by th. */
export function pen(terms: Term[], th: number): [number, number] {
  let x = 0, y = 0
  for (const q of terms) {
    x += q.a * Math.cos(q.n * th + q.p)
    y += q.a * Math.sin(q.n * th + q.p)
  }
  return [x, y]
}

/** A seal for a seed: one main harmonic sets the symmetry, a smaller one embroiders it. */
export function sigil(seed: number): Sigil {
  const r = mulberry(seed)
  const m = [3, 4, 5, 5, 6, 6, 7, 7, 8, 9][Math.floor(r() * 10)]
  const side = () => (r() < 0.6 ? -1 : 1)
  return build([
    { n: 1, a: 1, p: 0 },
    { n: 1 + side() * m, a: 0.3 + 0.32 * r(), p: r() * TAU },
    { n: 1 + side() * 2 * m, a: 0.05 + 0.1 * r(), p: r() * TAU },
  ], m)
}

/** The site's own seal: a five-fold rose, true to its mirror. */
export const SITE_SIGIL = build([{ n: 1, a: 1, p: 0 }, { n: -4, a: 0.55, p: 0 }, { n: 6, a: 0.16, p: 0 }, { n: -9, a: 0.06, p: 0 }], 5)

/** A star polygon's step for n points: near 0.38 n and sharing no factor with it, so one stroke visits every point. */
export function starStep(n: number): number {
  if (n < 5) return 1
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)
  const k = Math.round(n * 0.38)
  for (let d = 0; d < n; d++) for (const kk of [k - d, k + d]) if (kk > 1 && kk < n / 2 && gcd(n, kk) === 1) return kk
  return Math.max(1, Math.floor((n - 1) / 2))
}
