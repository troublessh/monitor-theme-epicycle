import { PHI, cut, rectsFor, sheet } from "./golden.ts"
import { done, eq } from "./test.ts"

const near = (a: number, b: number, tol = 0.5) => Math.abs(a - b) <= tol
const r1 = (v: number) => Math.round(v)

// a wide screen is one golden rectangle lying down, as tall as the margin allows
const wide = rectsFor(1600, 900)
eq(wide.length, 1, "one rectangle on a wide screen")
eq(near(wide[0].w / wide[0].h, PHI, 1e-9), true, "it is golden")
eq(wide[0].cycle, "LTRB", "its first square is on the left")
eq(near(wide[0].x, 1600 - wide[0].x - wide[0].w), true, "centred")

// a tablet stands it up; a phone puts one on another laid down: 1 : √5
eq(rectsFor(820, 1180)[0].cycle, "TRBL", "standing on a tablet")
const phone = rectsFor(400, 860)
eq(phone.length, 2, "two rectangles on a phone")
eq(near((phone[0].h + phone[1].h) / phone[0].w, Math.sqrt(5), 1e-9), true, "together 1 : √5")
eq(phone[1].mirror, true, "the lower one turns the other way")

// the squares shrink by φ and fill the rectangle, all but a sliver at the eye
const sq = cut({ x: 0, y: 0, w: 1000 * PHI, h: 1000, cycle: "LTRB" })
eq(r1(sq[0].s), 1000, "the first square is the rectangle's height")
eq(near(sq[1].s, 1000 / PHI), true, "the next is 1/φ of it")
eq(near(sq[4].s, 1000 / PHI ** 4), true, "and so on")
const area = sq.reduce((a, t) => a + t.s * t.s, 0)
eq(area / (1000 * 1000 * PHI) > 0.999, true, "the squares cover the rectangle")
eq([sq[0].x, sq[0].y, r1(sq[1].x), sq[1].y], [0, 0, 1000, 0], "left, then the top of what is left")

// each quarter arc ends where the next begins: one unbroken spiral
const end = (t: (typeof sq)[number]) => [t.arc.cx + Math.cos(t.arc.a0 + t.arc.sweep) * t.arc.r, t.arc.cy + Math.sin(t.arc.a0 + t.arc.sweep) * t.arc.r]
const start = (t: (typeof sq)[number]) => [t.arc.cx + Math.cos(t.arc.a0) * t.arc.r, t.arc.cy + Math.sin(t.arc.a0) * t.arc.r]
eq(sq.slice(1).every((t, i) => near(start(t)[0], end(sq[i])[0], 1e-6) && near(start(t)[1], end(sq[i])[1], 1e-6)), true, "the arcs join")
const mirrored = cut({ x: 0, y: 0, w: 1000 * PHI, h: 1000, cycle: "LTRB", mirror: true })
eq(r1(mirrored[0].x), r1(1000 * PHI - 1000), "mirrored, the first square is on the right")
eq(mirrored.slice(1).every((t, i) => near(start(t)[0], end(mirrored[i])[0], 1e-6)), true, "and its arcs join too")

// circles go to squares by size; the spiral reaches each square in turn
const s = sheet(1600, 900)
eq(s.rank[0].k, 0, "the largest circle sits in the first square")
eq(s.rank.slice(0, 6).every((t, i, a) => i === 0 || t.s <= a[i - 1].s), true, "ranked by size")
eq(s.tiles.every((t, i, a) => i === 0 || t.at > a[i - 1].at), true, "the pen enters the squares in order")
eq(s.spirals[0].end >= 0.45 + 2.5 && s.spirals[0].end < 0.45 + 2.5 + 0.4, true, "the spiral takes its span, and a moment for the smallest squares")
const p = sheet(400, 860)
eq([p.rank[1].ri, p.rank[2].ri], [0, 1], "a tie in size goes to the upper rectangle first")

done("golden")
