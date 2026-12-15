// What every drawing is given: a way to ask for a stroke, and the circles of the sheet.
import type { Circle } from "../lib/golden.ts"
import type { Geo, Kind, Want } from "./engine.ts"

export type Opts = { at?: number; dur?: number; a?: number; w?: number; dash?: number[]; aid?: boolean; lin?: boolean }
export type Add = (id: string, kind: Kind, g: Geo, o?: Opts) => void
export type Circles = Record<string, Circle>

export function collector() {
  const list: Want[] = []
  const add: Add = (id, kind, g, o = {}) => {
    list.push({ id, kind, g, at: o.at ?? 0, dur: o.dur ?? 0.5, a: o.a ?? 0.8, w: o.w ?? 0.8, dash: o.dash, aid: o.aid, lin: o.lin })
  }
  return { list, add }
}

/** How long writing takes: a little per letter. */
export const words = (s: string, per = 0.045) => Math.max(0.3, [...s].length * per)
/** A name cut short with an ellipsis. */
export const short = (s: string, n: number) => ([...s].length > n ? [...s].slice(0, n - 1).join("") + "…" : s)
