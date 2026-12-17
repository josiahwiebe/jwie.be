// Types for bar.js (plain JS from ~/dev/negroni). Only what the drink piece uses.

/** How the painted bar stands at one moment; numbers for the shader, see makeBar in bar.js. */
export type Bar = Record<string, number | number[]>

/** A step as poseBar reads it: `pours` the ingredient it adds (0..3), `poured` how many are in already. */
export type BarStep = { id: string; poured: number; pours?: number }

/** Wall y of the shelf line, in tiles below the rosette. */
export const SHELF: number
/** Everything on the shelf is drawn this much bigger, measured from the shelf line. */
export const ZOOM: number
/** When the glasses touch at the toast, seconds after it opened. */
export const CLINK: number

/** Put everything where it is `t` seconds into a step. */
export function poseBar(
  bar: Bar,
  step: BarStep,
  t: number,
  opts?: {
    from?: Bar | null
    edge?: number
    stir?: { wind: number; mixed: number; speed: number }
    calm?: boolean
  },
): void
