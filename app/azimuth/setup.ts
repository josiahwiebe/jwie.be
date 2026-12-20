import { above, coachShape, type Spot } from './coach-shape'
import { follow, normalize, shadowRatio, turn, type Sun } from './sun'

const RAD = Math.PI / 180

/** Feet east and north of the middle of the motorhome, or of the person when there isn't one. */
export type Point = { x: number; y: number }

/** In feet. `person` is how far they stand out from the motorhome, `camera` how far it is from them. */
export type Sizes = { long: number; deep: number; tall: number; person: number; camera: number }

/** How tall the person in the shot is, and how high the camera is held, in feet. */
export const PERSON = 5.8
export const EYE = 5

/** What a slider or a drag can move. */
export type Mode = 'camera' | 'motorhome' | 'both'

/**
 * Degrees everything has moved from the reference photo. `camera` is how far it has walked round to
 * its own right; the other two turn clockwise, seen from above. `flipped` films the other side.
 */
export type Moves = Record<Mode, number> & { flipped: boolean }
export const STILL: Moves = { camera: 0, motorhome: 0, both: 0, flipped: false }

/** How far round the filmed side the camera can go before it's looking along it. */
const ROUND = 85

/** The least and most a mode can be set to, given where everything else is. */
export function reach(mode: Mode, moves: Moves, motorhome: boolean): [number, number] {
  if (!motorhome || mode === 'both') return [-180, 180]
  const other = mode === 'camera' ? moves.motorhome : moves.camera
  return [-ROUND - other, ROUND - other]
}

/** Compass directions: where the camera looks, and where the side it films faces. */
export function directions(photo: number, moves: Moves, motorhome: boolean) {
  const around = photo + moves.both + (motorhome && moves.flipped ? 180 : 0)
  return {
    heading: normalize(around - moves.camera),
    facing: motorhome ? normalize(around + moves.motorhome + 180) : null,
  }
}

const toward = (azimuth: number, distance: number): Point => ({
  x: Math.sin(azimuth * RAD) * distance,
  y: Math.cos(azimuth * RAD) * distance,
})
const add = (...points: Point[]): Point => ({
  x: points.reduce((sum, p) => sum + p.x, 0),
  y: points.reduce((sum, p) => sum + p.y, 0),
})

/** Corners run along the filmed side from tail to nose, then back along the far side. */
export type Motorhome = {
  facing: number
  nose: number
  corners: [Point, Point, Point, Point]
  long: number
  tall: number
  /** Whether the filmed side is the one with the door and awning. */
  doorSide: boolean
  /** Its shape, for working out shade. */
  shape: { pieces: Spot[][]; taper: readonly (readonly [number, number])[] }
}
/** Anything that throws shade. */
export type Solid = Pick<Motorhome, 'corners' | 'long' | 'tall' | 'shape'>
/** An upright side that shade can land on: from its first corner, `long` feet toward `nose`. */
export type Side = Pick<Motorhome, 'corners' | 'facing' | 'nose' | 'long'>
/** A tent, display or building: a box, with `under` feet of clear space below it. */
export type Slab = Solid & { under: number }
export type Setup = {
  heading: number
  camera: Point
  person: Point
  motorhome: Motorhome | null
  /** Any more parked nearby, which can be in the shot and cast shade too. */
  others?: Motorhome[]
  /** Tents, displays and buildings. */
  blocks?: Slab[]
}

/** A motorhome with its middle at a spot and its nose toward a compass direction, filmed from one side. */
export function park(middle: Point, nose: number, doorSide: boolean, { long, deep, tall }: Pick<Sizes, 'long' | 'deep' | 'tall'>): Motorhome {
  // The door is on the right-hand side, going forward.
  const facing = normalize(nose + (doorSide ? 90 : -90))
  const corner = (end: number, side: number) =>
    add(middle, toward(nose, (end * long) / 2), toward(facing, (side * deep) / 2))
  return {
    facing,
    nose: normalize(nose),
    corners: [corner(-1, 1), corner(1, 1), corner(1, -1), corner(-1, -1)],
    long,
    tall,
    doorSide,
    shape: coachShape(long, tall),
  }
}

/** A box with its middle at a spot. Unturned, `wide` runs east and `deep` runs north. */
export function slab(middle: Point, turned: number, { wide, deep, tall, under }: { wide: number; deep: number; tall: number; under: number }): Slab {
  const { corners } = park(middle, turned + 90, true, { long: wide, deep, tall })
  const piece = [[0, under], [0, tall], [wide, tall], [wide, under]].map(([along, up]) => ({ along: along!, up: up! }))
  return { corners, long: wide, tall, under, shape: { pieces: [piece], taper: [[0, 0], [wide, 0]] } }
}

/** Where everything stands. */
export function arrange(photo: number, moves: Moves, sizes: Sizes, withMotorhome: boolean): Setup {
  const { heading, facing } = directions(photo, moves, withMotorhome)
  const person = facing === null ? { x: 0, y: 0 } : toward(facing, sizes.deep / 2 + sizes.person)
  const camera = add(person, toward(heading + 180, sizes.camera))
  if (facing === null) return { heading, camera, person, motorhome: null }

  // In the photo the nose is to the camera's right; from the other side it's to the left.
  const nose = facing + (moves.flipped ? 90 : -90)
  return { heading, camera, person, motorhome: park({ x: 0, y: 0 }, nose, !moves.flipped, sizes) }
}

/** Where a shadow lands for each foot of height, measured from what casts it. Null with the sun down. */
export function shadowPerFoot(sun: Sun): Point | null {
  const ratio = shadowRatio(sun)
  return ratio === null ? null : toward(sun.azimuth + 180, ratio)
}

const cross = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)

/** A spot under the motorhome: feet forward from the tail, and 0 to 1 from the filmed side to the far one. */
export function stand({ corners: [tail, nose, , farTail], long }: Pick<Solid, 'corners' | 'long'>, along: number, across: number): Point {
  return {
    x: tail.x + ((nose.x - tail.x) * along) / long + (farTail.x - tail.x) * across,
    y: tail.y + ((nose.y - tail.y) * along) / long + (farTail.y - tail.y) * across,
  }
}

/** Whether a spot is inside a convex shape from `hull`. */
export const contains = (shape: Point[], spot: Point) =>
  shape.every((corner, i) => cross(corner, shape[(i + 1) % shape.length]!, spot) >= 0)

/** The smallest convex shape round some points. */
export function hull(some: Point[]): Point[] {
  const points = [...some].sort((a, b) => a.x - b.x || a.y - b.y)
  // Andrew's monotone chain: the lower edge left to right, then the upper edge back.
  const edge = (way: Point[]) => {
    const kept: Point[] = []
    for (const p of way) {
      while (kept.length > 1 && cross(kept.at(-2)!, kept.at(-1)!, p) <= 0) kept.pop()
      kept.push(p)
    }
    return kept.slice(0, -1)
  }
  return [...edge(points), ...edge([...points].reverse())]
}

/** What the motorhome shades at a height, as convex shapes that can overlap. On the ground unless told. */
export function shade(motorhome: Solid, perFoot: Point, height = 0): Point[][] {
  const { pieces, taper } = motorhome.shape
  return pieces.flatMap((piece) => {
    const part = above(piece, height)
    if (part.length === 0) return []
    const points = part.flatMap(({ along, up }) => {
      const inward = follow(along, taper)
      return [inward, 1 - inward].map((across) => {
        const p = stand(motorhome, along, across)
        return { x: p.x + perFoot.x * (up - height), y: p.y + perFoot.y * (up - height) }
      })
    })
    return [hull(points)]
  })
}

/** How far up the motorhome's shade comes at a spot, in feet. 0 when it's in the sun. */
export function shadeHeight({ motorhome, others = [] }: Setup, sun: Sun, spot: Point) {
  const perFoot = shadowPerFoot(sun)
  if (!perFoot) return 0
  // Most of a booth is too far off to matter, and looking closely at each one is slow.
  const parked = (motorhome ? [motorhome, ...others] : others).filter((one) => {
    const [a, , c] = one.corners
    const [x, y] = [spot.x - (a.x + c.x) / 2, spot.y - (a.y + c.y) / 2]
    const [dx, dy] = [perFoot.x * one.tall, perFoot.y * one.tall]
    // How far along the shade of its roof the spot is.
    const along = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx ** 2 + dy ** 2 || 1)))
    return Math.hypot(x - dx * along, y - dy * along) <= Math.hypot(a.x - c.x, a.y - c.y) / 2
  })
  if (parked.length === 0) return 0
  const shadedAt = (height: number) =>
    parked.some((one) => shade(one, perFoot, height).some((shape) => contains(shape, spot)))
  // Light can get underneath, so look down from the roof for the top of the shade, then close in on it.
  let low = Math.max(...parked.map((one) => one.tall))
  while (low > 0 && !shadedAt(low)) low = Math.max(0, low - 0.75)
  if (low === 0 && !shadedAt(0)) return 0
  let high = low + 0.75
  for (let i = 0; i < 12; i++) {
    const middle = (low + high) / 2
    if (shadedAt(middle)) low = middle
    else high = middle
  }
  return low
}

/**
 * The stretches of height that are in shade at a spot, in feet from the ground up. Light can get under
 * a tent, so there can be sun below shade.
 */
export function shadeBands(setup: Setup, sun: Sun, spot: Point): [number, number][] {
  const perFoot = shadowPerFoot(sun)
  if (!perFoot) return []
  const top = shadeHeight(setup, sun, spot)
  const bands = (setup.blocks ?? []).flatMap(({ corners, under, tall }): [number, number][] => {
    // Going up toward the sun, the feet of rise at which the way there enters and leaves the box's outline.
    let [enter, leave] = [0, Infinity]
    const middle = { x: (corners[0].x + corners[2].x) / 2, y: (corners[0].y + corners[2].y) / 2 }
    for (const [i, a] of corners.entries()) {
      const b = corners[(i + 1) % 4]!
      const way = cross(a, b, middle) > 0 ? 1 : -1
      const [nx, ny] = [(b.y - a.y) * way, -(b.x - a.x) * way]
      const outside = (spot.x - a.x) * nx + (spot.y - a.y) * ny
      const nearing = perFoot.x * nx + perFoot.y * ny
      if (Math.abs(nearing) < 1e-9) {
        if (outside > 0) return []
      } else if (nearing > 0) enter = Math.max(enter, outside / nearing)
      else leave = Math.min(leave, outside / nearing)
    }
    const band: [number, number] = [Math.max(0, under - leave), tall - enter]
    return enter <= leave && band[1] > band[0] ? [band] : []
  })
  return top > 0 ? [[0, top], ...bands] : bands
}

const shadedAtEye = (setup: Setup, sun: Sun, spot: Point) =>
  shadeBands(setup, sun, spot).some(([low, high]) => low <= EYE && high >= EYE)

/**
 * The order to draw things in so nearer ones cover further ones, given their outlines on the ground.
 * Distance alone gets it wrong beside something long.
 */
export function paintOrder(camera: Point, outlines: Point[][]): number[] {
  const middles = outlines.map((o) => ({ x: o.reduce((t, p) => t + p.x, 0) / o.length, y: o.reduce((t, p) => t + p.y, 0) / o.length }))
  const away = middles.map((m) => Math.hypot(m.x - camera.x, m.y - camera.y))
  /** Which of two is nearer, going by an edge of the first with all of the second beyond it. 0 if there's none. */
  const beyond = (a: number, b: number) => {
    const outline = outlines[a]!
    if (outline.length < 3) return 0
    for (const [i, p] of outline.entries()) {
      const q = outline[(i + 1) % outline.length]!
      const way = cross(p, q, middles[a]!) > 0 ? -1 : 1
      const long = Math.hypot(q.x - p.x, q.y - p.y)
      if (outlines[b]!.every((c) => (cross(p, q, c) * way) / long > -0.3)) return cross(p, q, camera) * way > 0 ? -1 : 1
    }
    return 0
  }
  /** Whether the first could cover the second. */
  const covers = (a: number, b: number) => (beyond(a, b) || -beyond(b, a)) > 0
  const left = outlines.map((_, i) => i).sort((a, b) => away[b]! - away[a]!)
  const order: number[] = []
  while (left.length) {
    const next = Math.max(0, left.findIndex((a) => left.every((b) => a === b || !covers(a, b))))
    order.push(...left.splice(next, 1))
  }
  return order
}

/**
 * The shade other things throw on the filmed side of one, as shapes along and up that side. Empty
 * when the sun isn't on that side at all.
 */
export function shadeOnSide(target: Side, others: Solid[], sun: Sun): Spot[][] {
  const perFoot = shadowPerFoot(sun)
  const start = target.corners[0]
  const [out, forward] = [toward(target.facing, 1), toward(target.nose, 1)]
  // How fast light closes on the side, for each foot it comes down.
  const closing = perFoot ? -(perFoot.x * out.x + perFoot.y * out.y) : 0
  if (!perFoot || closing < 0.01) return []

  return others.flatMap((other) => {
    const reach = Math.hypot(perFoot.x, perFoot.y) * other.tall + other.long + target.long
    if (Math.hypot(other.corners[0].x - start.x, other.corners[0].y - start.y) > reach) return []
    return other.shape.pieces.flatMap((piece) => {
      const rings = [0, 1].map((far) =>
        piece.map(({ along, up }) => {
          const inward = follow(along, other.shape.taper)
          const p = stand(other, along, far ? 1 - inward : inward)
          return { ...p, up, out: (p.x - start.x) * out.x + (p.y - start.y) * out.y }
        }),
      )
      type Corner = (typeof rings)[0] extends (infer C)[] | undefined ? C : never
      const edges: [Corner, Corner][] = rings.flatMap((ring, far) =>
        ring.flatMap((p, i): [Corner, Corner][] => [
          [p, ring[(i + 1) % ring.length]!],
          ...(far ? [] : [[p, rings[1]![i]!] as [Corner, Corner]]),
        ]),
      )
      // Only what stands in front of the side can shade it, so cut off the rest.
      const inFront = [
        ...rings.flat().filter((p) => p.out >= 0),
        ...edges.flatMap(([a, b]) => {
          if (a.out >= 0 === b.out >= 0) return []
          const t = a.out / (a.out - b.out)
          return [{ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, up: a.up + (b.up - a.up) * t, out: 0 }]
        }),
      ]
      if (inFront.length < 3) return []
      const landed = inFront.map((p) => {
        const down = p.out / closing
        const [x, y] = [p.x + perFoot.x * down - start.x, p.y + perFoot.y * down - start.y]
        return { x: x * forward.x + y * forward.y, y: p.up - down }
      })
      const misses =
        landed.every((p) => p.y <= 0) || landed.every((p) => p.x <= 0) || landed.every((p) => p.x >= target.long)
      return misses ? [] : [hull(landed).map((p) => ({ along: p.x, up: p.y }))]
    })
  })
}

/** How squarely the sun hits an upright surface facing `azimuth`, 0 to 1. */
export const squarely = (sun: Sun, azimuth: number) =>
  sun.altitude > 0 ? Math.max(0, Math.cos(sun.altitude * RAD) * Math.cos((sun.azimuth - azimuth) * RAD)) : 0

/** Whether the camera is pointed at the sun, near enough to flare. High sun is out of the frame. */
export const intoSun = (sun: Sun, heading: number) =>
  sun.altitude > 0 && sun.altitude <= 60 && Math.abs(turn(heading, sun.azimuth)) < 45

type Verdict = { text: string; tone: 'good' | 'fair' | 'poor' }

/** What the light is doing to the person's face, the filmed side and the lens, in a few words each. */
export function verdicts(setup: Setup, sun: Sun): { face: Verdict; side: Verdict | null; lens: Verdict } {
  const { heading, motorhome } = setup
  const up = sun.altitude > 0
  const off = turn(heading, sun.azimuth)
  const from = off < 0 ? 'left' : 'right'

  const face = (): Verdict => {
    if (!up) return { text: 'No sun', tone: 'poor' }
    if (shadedAtEye(setup, sun, setup.person)) return { text: 'In shade', tone: 'poor' }
    if (Math.abs(off) < 70) return { text: 'In shadow, sun behind', tone: 'poor' }
    if (Math.abs(off) < 110) return { text: `Half lit, from the ${from}`, tone: 'fair' }
    return { text: Math.abs(off) > 160 ? 'Lit straight on' : `Lit, from the ${from}`, tone: 'good' }
  }
  const side = (facing: number): Verdict => {
    if (!up) return { text: 'No sun', tone: 'poor' }
    const angle = Math.abs(turn(facing, sun.azimuth))
    if (angle >= 90) return { text: 'In shade', tone: 'poor' }
    return angle > 75 ? { text: 'Barely lit', tone: 'fair' } : { text: 'In the sun', tone: 'good' }
  }
  const lens = (): Verdict => {
    if (!intoSun(sun, heading)) return { text: 'Clear', tone: 'good' }
    return shadedAtEye(setup, sun, setup.camera)
      ? { text: 'Shaded from the sun', tone: 'fair' }
      : { text: 'Into the sun', tone: 'poor' }
  }
  return { face: face(), side: motorhome && side(motorhome.facing), lens: lens() }
}

/** Where everything is, compared with the photo. */
export function positionText({ camera, motorhome, both, flipped }: Moves, still: string) {
  const round = (degrees: number) => Math.abs(Math.round(degrees))
  const clockwise = (degrees: number) => `${round(degrees)}° ${degrees > 0 ? 'clockwise' : 'counterclockwise'}`
  const text = [
    flipped && 'other side',
    round(camera) > 0 && `camera ${round(camera)}° to the ${camera > 0 ? 'right' : 'left'}`,
    round(motorhome) > 0 && `motorhome ${clockwise(motorhome)}`,
    round(both) > 0 && `everything ${clockwise(both)}`,
  ]
    .filter((part) => part !== false)
    .join(', ')
  return text ? text[0]!.toUpperCase() + text.slice(1) : still
}
