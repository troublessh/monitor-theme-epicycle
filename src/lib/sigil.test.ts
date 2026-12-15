import { SITE_SIGIL, hashStr, pen, sigil, starStep } from "./sigil.ts"
import { done, eq } from "./test.ts"

const near = (a: number, b: number) => Math.abs(a - b) < 1e-5

// a seal is a closed curve, the same every time for the same name
const s = sigil(hashStr("东京 · 软银"))
eq(near(s.path[0], s.path[2 * s.S]) && near(s.path[1], s.path[2 * s.S + 1]), true, "the curve closes")
eq(near(s.terms.reduce((a, t) => a + t.a, 0), 1), true, "the circles' radii add up to one")
eq(s.terms.every((t, i, a) => i === 0 || t.a <= a[i - 1].a), true, "the chain runs from the largest circle")
eq(Array.from(sigil(hashStr("东京 · 软银")).path.slice(0, 6)), Array.from(s.path.slice(0, 6)), "the same name, the same seal")
eq(hashStr("a") === hashStr("b"), false, "different names, different seeds")

// every frequency is 1 more than a multiple of m: turning by 2π/m turns the curve by 2π/m
const rot = (k: number, th: number) => {
  const [x, y] = pen(s.terms, th)
  const a = (2 * Math.PI * k) / s.m
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]
}
const [x1, y1] = pen(s.terms, 0.7 + (2 * Math.PI) / s.m), [x2, y2] = rot(1, 0.7)
eq(near(x1, x2) && near(y1, y2), true, "m-fold symmetric")
eq(SITE_SIGIL.m, 5, "the site's seal is five-fold")

// one stroke visits every point of the star
for (const n of [5, 7, 12, 18, 30, 31]) {
  const k = starStep(n), seen = new Set<number>()
  for (let j = 0, p = 0; j < n; j++, p = (p + k) % n) seen.add(p)
  eq(seen.size, n, `{${n}/${k}} is a single stroke`)
}
eq(starStep(3), 1, "too few for a star: a polygon")

done("sigil")
