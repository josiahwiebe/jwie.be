import { follow, type Sun } from './sun'

export type Colour = readonly [number, number, number]

export const css = (colour: Colour) => `rgb(${colour.map((c) => Math.round(Math.min(255, Math.max(0, c)))).join(' ')})`

/** The sky's red, green and blue at a sun altitude: overhead, then at the horizon. */
const SKY = [
  [[-12, 12], [-4, 45], [3, 112], [15, 112]], [[-12, 17], [-4, 62], [3, 148], [15, 165]], [[-12, 34], [-4, 112], [3, 196], [15, 222]],
  [[-12, 22], [-4, 205], [3, 245], [15, 214]], [[-12, 28], [-4, 142], [3, 204], [15, 230]], [[-12, 48], [-4, 116], [3, 152], [15, 244]],
] as const

export function skyColours(sun: Sun) {
  const c = SKY.map((points) => follow(sun.trueAltitude, points))
  return { overhead: [c[0]!, c[1]!, c[2]!] as Colour, horizon: [c[3]!, c[4]!, c[5]!] as Colour }
}

/** Rolls bright light off toward white, as film does, so sunlit paint keeps its shape. */
const soften = (light: number) => (light <= 170 ? light : 170 + 80 * (1 - Math.exp((170 - light) / 80)))

/** A surface's colour: light from the whole sky, plus `facing` (0 to 1) of the sun's own. */
export function lit(surface: Colour, sun: Sun, facing: number) {
  const a = sun.trueAltitude
  const sky = follow(a, [[-12, 0.1], [-4, 0.28], [3, 0.46], [15, 0.56]])
  const direct = facing * follow(a, [[-0.5, 0], [3, 0.5], [15, 0.8], [60, 0.9]])
  // Low sun is warm: it loses green, and more blue.
  const green = follow(a, [[0, 0.68], [10, 0.9], [30, 0.98]])
  const blue = follow(a, [[0, 0.4], [10, 0.74], [30, 0.93]])
  return css([
    soften(surface[0] * (sky * 0.88 + direct)),
    soften(surface[1] * (sky * 0.96 + direct * green)),
    soften(surface[2] * (sky * 1.12 + direct * blue)),
  ])
}
