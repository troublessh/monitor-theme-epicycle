// Ink or paper: white lines on black, or black on white. The visitor's own
// choice is kept in their browser; without one the operator's setting decides,
// and "auto" follows the system. The page's few HTML pieces read data-theme on
// <html>; the drawing reads the ink and ground set here.
import { K, store } from "../lib/dom.ts"
import { T } from "../lib/words.ts"
import { setInk } from "../draw/engine.ts"
import { S } from "../state.ts"

export type Look = "dark" | "light"
const LOOKS: Record<Look, { ink: [number, number, number]; ground: string }> = {
  dark: { ink: [236, 235, 230], ground: "#080808" },
  light: { ink: [22, 22, 20], ground: "#f1efea" },
}
const KEY = "epicycle.look", SEEN = "epicycle.look.seen"
const system = matchMedia("(prefers-color-scheme: light)")
const valid = (v: string | null): v is Look => v === "dark" || v === "light"
let chosen: Look | null = valid(store.get(KEY)) ? (store.get(KEY) as Look) : null

export function currentLook(): Look {
  if (chosen) return chosen
  if (!S.configured) {
    // before the settings arrive, keep what the page opened with
    const first = document.documentElement.dataset.theme ?? null
    if (valid(first)) return first
  }
  const set = S.config.appearance
  if (set === "dark" || set === "light") return set
  return system.matches ? "light" : "dark"
}

export function applyLook() {
  const look = currentLook(), l = LOOKS[look]
  document.documentElement.dataset.theme = look
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", l.ground)
  setInk(l.ink, l.ground)
  const b = K("look"), label = look === "dark" ? T.toPaper : T.toInk
  b.title = label
  b.setAttribute("aria-label", label)
  store.set(SEEN, look)
}

export function initLook() {
  applyLook()
  K("look").addEventListener("click", () => {
    chosen = currentLook() === "dark" ? "light" : "dark"
    store.set(KEY, chosen)
    applyLook()
  })
  system.addEventListener("change", applyLook)
}
