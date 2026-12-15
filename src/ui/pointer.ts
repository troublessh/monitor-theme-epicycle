// The pointer. Moving onto something draws its words in; moving off undraws
// them. A node's point opens it, or closes it if it is the one open; on a node's
// page a click inside its circles does nothing and a click elsewhere goes back
// to the site.
import { hit, refresh } from "../draw/compose.ts"
import { S } from "../state.ts"
import { closeNode, openNode } from "./open.ts"

export function initPointer(cv: HTMLCanvasElement) {
  cv.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return
    const h = hit(e.clientX, e.clientY)
    document.body.classList.toggle("hand", h?.kind === "node")
    if ((h?.key ?? "") === (S.hover?.key ?? "")) return
    S.hover = h
    refresh()
  })
  cv.addEventListener("pointerleave", () => {
    if (!S.hover) return
    S.hover = null
    refresh()
  })
  cv.addEventListener("click", (e) => {
    const h = hit(e.clientX, e.clientY)
    if (h?.kind === "node" && h.id != null) return S.sel === h.id ? closeNode() : openNode(h.id)
    if (S.sel != null && !h) closeNode()
  })
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeNode() })
}
