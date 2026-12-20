import { circle, rounded, type Spot } from './coach-shape'
import { css, lit, type Colour } from './paint'
import { PERSON, squarely } from './setup'
import type { Sun } from './sun'

const MATERIALS = {
  shirt: [92, 138, 130],
  skin: [204, 152, 124],
  jeans: [66, 80, 108],
  hair: [74, 54, 44],
  shoes: [206, 204, 200],
  mic: [44, 46, 52],
} as const satisfies Record<string, Colour>
type Material = keyof typeof MATERIALS

/** A shape from [feet to the camera's right of the middle, feet up] corners, rounded off. */
const part = (material: Material, corners: [number, number][], radius = 0.1) => ({
  material,
  outline: rounded(corners.map(([along, up]) => ({ along, up })), radius),
})
const dot = (material: Material, along: number, up: number, radius: number) => ({ material, outline: circle(along, up, radius) })

/** A presenter facing the camera with a microphone, from back to front. */
const PARTS: { material: Material; outline: Spot[] }[] = [
  part('shoes', [[-0.46, 0], [-0.12, 0], [-0.13, 0.2], [-0.17, 0.36], [-0.39, 0.36], [-0.45, 0.16]], 0.07),
  part('shoes', [[0.12, 0], [0.5, 0], [0.49, 0.16], [0.43, 0.36], [0.21, 0.36], [0.15, 0.2]], 0.07),
  part('jeans', [[-0.53, 3.15], [0.02, 3.15], [-0.02, 2.65], [-0.1, 1.5], [-0.15, 0.24], [-0.42, 0.24], [-0.44, 1.5], [-0.55, 2.6]]),
  part('jeans', [[-0.02, 3.15], [0.53, 3.15], [0.56, 2.6], [0.48, 1.5], [0.46, 0.24], [0.19, 0.24], [0.13, 1.5], [0.02, 2.65]]),
  // the arm at their side
  part('skin', [[-0.91, 2.86], [-0.7, 2.86], [-0.68, 2.6], [-0.74, 2.4], [-0.86, 2.42], [-0.92, 2.62]], 0.08),
  part('skin', [[-0.88, 4.02], [-0.64, 4.02], [-0.66, 3.4], [-0.71, 2.76], [-0.89, 2.76], [-0.92, 3.4]]),
  part('shirt', [[-0.5, 4.8], [-0.72, 4.7], [-0.82, 4.45], [-0.92, 3.86], [-0.62, 3.8], [-0.5, 4.35]], 0.14),
  part('skin', [[-0.14, 4.8], [0.14, 4.8], [0.13, 5.2], [-0.13, 5.2]], 0.04),
  part('shirt', [[-0.15, 4.9], [-0.64, 4.76], [-0.74, 4.5], [-0.55, 4.05], [-0.5, 3.5], [-0.56, 2.92], [0.56, 2.92], [0.5, 3.5], [0.55, 4.05], [0.74, 4.5], [0.64, 4.76], [0.15, 4.9], [0, 4.8]], 0.12),
  // head, then hair
  dot('skin', -0.27, 5.4, 0.055),
  dot('skin', 0.27, 5.4, 0.055),
  part('skin', [[0, 5.0], [0.17, 5.06], [0.26, 5.26], [0.27, 5.6], [0.14, 5.76], [-0.14, 5.76], [-0.27, 5.6], [-0.26, 5.26], [-0.17, 5.06]], 0.12),
  part('hair', [[-0.28, 5.4], [-0.31, 5.64], [-0.18, PERSON], [0.18, PERSON], [0.31, 5.64], [0.28, 5.4], [0.23, 5.56], [0.06, 5.63], [-0.14, 5.58], [-0.23, 5.54]], 0.08),
  // the arm holding the microphone
  part('shirt', [[0.5, 4.8], [0.72, 4.7], [0.84, 4.45], [1.0, 3.88], [0.72, 3.74], [0.5, 4.35]], 0.14),
  part('mic', [[0.16, 4.02], [0.26, 4.02], [0.21, 4.62], [0.09, 4.62]], 0.03),
  dot('mic', 0.145, 4.7, 0.105),
  part('skin', [[0.98, 3.94], [0.94, 3.68], [0.76, 3.62], [0.2, 4.1], [0.3, 4.32], [0.76, 3.96]]),
  dot('skin', 0.22, 4.23, 0.135),
]

/** The same figure with its plain colours, for a small drawing. */
export const FIGURE = PARTS.map(({ material, outline }) => ({ colour: MATERIALS[material] as Colour, outline }))

/** The shapes that make up someone's shadow. */
export const OUTLINES = PARTS.map((p) => p.outline)

/**
 * The person in the shot. Each arm, leg and so on is round, so it catches the sun across its own width.
 * `shades` are the stretches of the frame where they're in shade, each from its top down.
 */
export function Person({
  id,
  sun,
  heading,
  shades,
  width,
  polygon,
}: {
  id: string
  sun: Sun
  heading: number
  shades: [number, number][]
  width: number
  polygon: (outline: Spot[]) => string
}) {
  const shapes = PARTS.map(({ material, outline }) => ({ material, points: polygon(outline) }))
  const sunlit: [number, number][] = []
  let reached = -width
  for (const [top, bottom] of [...shades].sort((a, b) => a[0] - b[0])) {
    if (top > reached) sunlit.push([reached, top])
    reached = Math.max(reached, bottom)
  }
  sunlit.push([reached, width * 2])
  const chin = polygon(rounded([[-0.13, 5.0], [0.13, 5.0], [0.11, 4.9], [0, 4.84], [-0.11, 4.9]].map(([along, up]) => ({ along: along!, up: up! })), 0.05))
  return (
    <>
      <defs>
        {Object.entries(MATERIALS).map(([material, colour]) => (
          <linearGradient key={material} id={`${id}${material}`}>
            {[-75, -45, -15, 15, 45, 75].map((right, i) => (
              <stop key={right} offset={i / 5} stopColor={lit(colour, sun, squarely(sun, heading + 180 - right))} />
            ))}
          </linearGradient>
        ))}
        <clipPath id={`${id}above`}>
          {sunlit.map(([from, to]) => (
            <rect key={from} x={0} y={from} width={width} height={Math.max(0, to - from)} />
          ))}
        </clipPath>
      </defs>
      {shapes.map(({ material, points }, i) => (
        <polygon key={i} points={points} fill={lit(MATERIALS[material], sun, 0)} />
      ))}
      {sun.altitude > 0 && (
        <g clipPath={`url(#${id}above)`}>
          {shapes.map(({ material, points }, i) => (
            <polygon key={i} points={points} fill={`url(#${id}${material})`} />
          ))}
        </g>
      )}
      <polygon points={chin} fill={css([30, 20, 22])} fillOpacity={0.28} />
    </>
  )
}
