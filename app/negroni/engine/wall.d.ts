// Types for wall.js (plain JS from ~/dev/negroni). Only what the drink piece uses.
import type { Bar } from './bar.js'

export type Look = Record<string, number | string>

export type WallState = {
  /** Where wall (0,0) sits and how big a tile is, in CSS px from the canvas's top left. */
  cam: { x: number; y: number; tile: number }
  /** Wall y, in tiles, of the shelf the painted bar stands on. */
  junc: number
  /** Where the painted bottle, mixing glass and tumblers are (see bar.js). */
  bar: Bar
  /** slides the window reflection across the wall */
  light: [number, number]
  /** xy: a tile being pressed, z: how far in (0..1) */
  press: [number, number, number]
  /** 0..1 firing flash */
  kiln: number
  /** 0..1 how far the drink has been stirred */
  stir: number
  /** how far it has been stirred round, radians */
  wind: number
}

export type Wall = {
  state: WallState
  resize(): void
  frame(dt: number, time: number): void
  readonly size: { w: number; h: number }
  setQuality(q: number): void
  readonly quality: number
  /** Change the wall to a look, from (x, y) in CSS px. `mural` is lettering from mural.js, unused here. */
  changeTo(look: Look, fills: Float32Array | null, mural: null, x: number, y: number, opts?: { instant?: boolean }): number
}

/** `wet: false` skips the glaze simulation (our one change to the copied engine). */
export function createWall(canvas: HTMLCanvasElement, opts?: { calm?: boolean; wet?: boolean }): Wall | null
