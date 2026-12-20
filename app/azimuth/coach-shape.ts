/** A spot on something seen side-on, in feet: along it, and up from the ground. */
export type Spot = { along: number; up: number }

/**
 * The side view of a van-based motorhome: a tall body, a cap reaching over the cab, then windshield
 * and hood. The cab keeps its proportions, so a longer motorhome gets a longer body.
 */
export function coachShape(long: number, tall: number) {
  const cabLength = Math.min(long * 0.33, tall * 0.79)
  const start = long - cabLength
  /** A spot on the body: 0 to 1 from the tail to the cab, 0 to 1 up to the roof. */
  const body = (along: number, up: number): Spot => ({ along: start * along, up: tall * up })
  /** The same on the cab, from its back to the bumper. */
  const cab = (along: number, up: number): Spot => ({ along: start + cabLength * along, up: tall * up })

  const tail = [
    { along: 0, up: tall * 0.15 },
    { along: 0, up: tall - 0.55 },
    { along: 0.14, up: tall - 0.18 },
    { along: 0.5, up: tall },
  ]
  const cap = [cab(0, 1), cab(0.1, 0.992), cab(0.2, 0.965), cab(0.29, 0.915), cab(0.36, 0.845), cab(0.394, 0.77)]
  const windshield = [cab(0.33, 0.755), cab(0.7, 0.53)]
  const hood = [cab(0.84, 0.495), cab(0.94, 0.435), cab(0.985, 0.34), cab(1, 0.23), cab(0.985, 0.15)]

  const sill = tall * 0.15
  const down = (spot: Spot): Spot => ({ along: spot.along, up: sill })
  const wheels = { rear: body(0.45, 0).along, front: cab(0.7, 0).along, radius: Math.min(1.35, tall * 0.14) }
  const tire = (along: number): Spot[] => [
    { along: along - wheels.radius * 0.7, up: 0 },
    { along: along - wheels.radius * 0.7, up: sill },
    { along: along + wheels.radius * 0.7, up: sill },
    { along: along + wheels.radius * 0.7, up: 0 },
  ]
  // How far in from the side the body comes, as a share of its width: [feet forward, share].
  const taper = [
    [0, 0.02], [0.15, 0], [cab(0.2, 0).along, 0], [cab(0.45, 0).along, 0.06], [cab(0.75, 0).along, 0.09],
    [cab(0.93, 0).along, 0.16], [cab(1, 0).along, 0.3],
  ] as const
  return {
    body,
    cab,
    /** From the bottom of the tail, over the top, to the bottom of the bumper. */
    outline: { tail, cap, windshield, hood },
    /** The outline from above, as how far in from each side it comes: [feet forward, share of the width]. */
    taper,
    /** The same solid as convex pieces, to work out shade with. Light gets under all but the wheels. */
    pieces: [
      // The extra point is where the tight corner of the tail meets the side.
      [{ along: 0.15, up: sill }, down(tail[0]!), ...tail.slice(1), ...cap, down(cap.at(-1)!)],
      [down(cab(0.2, 0)), cab(0.2, 0.755), ...windshield, down(windshield[1]!)],
      [down(windshield[1]!), windshield[1]!, ...hood.slice(0, 4), down(hood[3]!)],
      tire(wheels.rear),
      tire(wheels.front),
    ],
    wheels,
  }
}

/** The part of a side view above a height. */
export function above(piece: Spot[], height: number): Spot[] {
  return piece.flatMap((a, i) => {
    const b = piece[(i + 1) % piece.length]!
    const kept = a.up >= height ? [a] : []
    if (a.up >= height === b.up >= height) return kept
    return [...kept, { along: a.along + ((height - a.up) / (b.up - a.up)) * (b.along - a.along), up: height }]
  })
}

const RAD = Math.PI / 180

/** A shape from its corners, with the corners rounded to a radius in feet. */
export function rounded(corners: Spot[], radius: number): Spot[] {
  return corners.flatMap((corner, i) => {
    const toward = (other: Spot) => {
      const length = Math.hypot(other.along - corner.along, other.up - corner.up)
      const share = Math.min(radius, length / 2) / length
      return { along: corner.along + (other.along - corner.along) * share, up: corner.up + (other.up - corner.up) * share }
    }
    const a = toward(corners.at(i - 1)!)
    const b = toward(corners[(i + 1) % corners.length]!)
    return [0, 0.25, 0.5, 0.75, 1].map((t) => ({
      along: (1 - t) ** 2 * a.along + 2 * t * (1 - t) * corner.along + t ** 2 * b.along,
      up: (1 - t) ** 2 * a.up + 2 * t * (1 - t) * corner.up + t ** 2 * b.up,
    }))
  })
}

/** A circle, or the part of one between two angles. */
export const circle = (along: number, up: number, radius: number, from = 0, to = 360): Spot[] =>
  Array.from({ length: 25 }, (_, i) => {
    const angle = (from + ((to - from) * i) / 24) * RAD
    return { along: along + Math.cos(angle) * radius, up: up + Math.sin(angle) * radius }
  })
