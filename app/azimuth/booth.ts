import { contains, hull, park, shadeOnSide, slab, stand, type Motorhome, type Point, type Slab, type Solid } from './setup'
import { DAY, normalize, type Day, type Sun } from './sun'

/**
 * A booth's floor plan. Positions are feet right and down from the plan's top left corner, and turns
 * are degrees clockwise from the plan's up, so both read the way the drawing does.
 */
export type Vehicle = { id: string; name: string; x: number; y: number; turn: number; long: number; tall: number }
/** A tent, display or building. `under` is the clear space below it, so 0 is solid to the ground. */
export type Block = { id: string; name: string; x: number; y: number; turn: number; wide: number; deep: number; tall: number; under: number }
export type Seats = { id: string; x: number; y: number }
export type Layout = { name: string; vehicles: Vehicle[]; seats: Seats[]; blocks: Block[]; camera: Point; person: Point }
/** Feet right and down, as everything on the plan is. */
export type Corner = [number, number]
export type Booth = {
  name: string
  outline: Corner[]
  /** The compass direction the plan's up points in. */
  up: number
  layouts: Layout[]
}

const DEEP = 8
/** How tall a motorhome is unless it's been changed. */
export const TALL = 10

/** The plan counts down the page, and the rest of the maths counts up. */
export const flip = ({ x, y }: Point): Point => ({ x, y: -y })

export const parked = (v: Vehicle, doorSide = true): Motorhome =>
  park(flip(v), v.turn, doorSide, { long: v.long, deep: DEEP, tall: v.tall })

export const slabOf = (b: Block): Slab => slab(flip(b), b.turn, b)

/** The sun as the plan sees it, with up as north. Everything on the plan can then ignore the compass. */
export const sunOnPlan = (sun: Sun, up: number): Sun => ({ ...sun, azimuth: normalize(sun.azimuth - up) })

/** The same motorhome from whichever side a spot is on. */
export function sideToward(v: Vehicle, from: Point): Motorhome {
  const door = parked(v)
  const [tail, nose] = door.corners
  // Left of the way from tail to nose along the door side is the door's own side.
  const side = (nose.x - tail.x) * (from.y - tail.y) - (nose.y - tail.y) * (from.x - tail.x)
  return side < 0 ? door : parked(v, false)
}

/** Where on a side to look, as shares along and up it. */
const LOOK = [0.06, 0.2, 0.34, 0.48, 0.62, 0.76].flatMap((along) => [0.25, 0.5, 0.8].map((up) => ({ along, up })))

/** How much of a motorhome's door side the sun is on, 0 to 1, with the others in the way. */
export function doorSun(target: Motorhome, others: Solid[], sun: Sun) {
  if (sun.altitude <= 0 || Math.cos(((sun.azimuth - target.facing) * Math.PI) / 180) <= 0.03) return 0
  const shapes = shadeOnSide(target, others, sun).map((shape) => shape.map((s) => ({ x: s.along, y: s.up })))
  const lit = LOOK.filter(({ along, up }) => {
    const spot = { x: along * target.long, y: up * target.tall }
    return !shapes.some((shape) => contains(shape, spot))
  })
  return lit.length / LOOK.length
}

/** Minutes between looks at the sun through the day. */
export const EVERY = 30

/** The share of one motorhome's door side in the sun, every half hour from midnight. */
export function doorSunThroughDay({ vehicles, blocks }: Layout, index: number, up: number, day: Day): number[] {
  const all = vehicles.map((v) => parked(v))
  const others = [...all.filter((_, i) => i !== index), ...blocks.map(slabOf)]
  return Array.from({ length: DAY / EVERY }, (_, i) => doorSun(all[index]!, others, sunOnPlan(day.suns[i * EVERY]!, up)))
}

export const hours = (shares: number[]) => (shares.reduce((sum, s) => sum + s, 0) * EVERY) / 60

const cornersOf = (v: Vehicle) => parked(v).corners.map(flip)

/** The space one takes up on the ground, narrowing round the hood. */
function footprint(v: Vehicle) {
  const one = parked(v)
  return hull(one.shape.taper.flatMap(([along, across]) => [stand(one, along, across), stand(one, along, 1 - across)]))
}

/** Whether two convex shapes run into each other. Touching doesn't count. */
const collide = (...shapes: [Point[], Point[]]) =>
  // They're apart if, looking along the edge of either one, there's a gap between them.
  shapes.every((shape) =>
    shape.every((p, i) => {
      const q = shape[(i + 1) % shape.length]!
      const long = Math.hypot(q.x - p.x, q.y - p.y)
      const [s, t] = shapes.map((each) => each.map((c) => (c.x * (q.y - p.y) - c.y * (q.x - p.x)) / long))
      return Math.min(Math.max(...s!), Math.max(...t!)) - Math.max(Math.min(...s!), Math.min(...t!)) > 0.25
    }),
  )

/** Whether two parked motorhomes run into each other. */
export const overlap = (a: Vehicle, b: Vehicle) => collide(footprint(a), footprint(b))

/** Whether a motorhome runs into a block, or is too tall to go under it. */
export const hits = (v: Vehicle, b: Block) => b.under < v.tall && collide(footprint(v), slabOf(b).corners)

/** Whether a spot is inside some walls, and how far it is from the nearest one. */
function within({ x, y }: Point, outline: Corner[]) {
  let inside = false
  let away = Infinity
  outline.forEach(([ax, ay], i) => {
    const [bx, by] = outline[(i + 1) % outline.length]!
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)))
    away = Math.min(away, Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t))
  })
  return { inside, away }
}

/** Whether any corner is outside the booth by more than a rounded bumper. */
export const sticksOut = (v: Vehicle, outline: Corner[]) =>
  cornersOf(v).some((corner) => {
    const { inside, away } = within(corner, outline)
    return !inside && away > 1
  })

/** Spots every couple of feet over a booth, row by row. */
function spots(outline: Corner[], every = 2): Point[] {
  const [xs, ys] = [outline.map((c) => c[0]), outline.map((c) => c[1])]
  const [left, top] = [Math.min(...xs), Math.min(...ys)]
  const count = (all: number[], from: number) => Math.min(150, Math.floor((Math.max(...all) - from) / every) + 1)
  return Array.from({ length: count(ys, top) }, (_, row) =>
    Array.from({ length: count(xs, left) }, (_, column) => ({ x: left + column * every, y: top + row * every })),
  ).flat()
}

/** The spot furthest from any wall, and how far that is. */
export function roomiest(outline: Corner[]) {
  let best = { x: outline[0]![0], y: outline[0]![1], away: 0 }
  for (const spot of spots(outline)) {
    const { inside, away } = within(spot, outline)
    if (inside && away > best.away) best = { ...spot, away }
  }
  return best
}

/** Somewhere a motorhome fits without hitting a wall or another one. In the middle if nowhere does. */
export function freeSpot(outline: Corner[], { vehicles, blocks }: Pick<Layout, 'vehicles' | 'blocks'>, long: number): { x: number; y: number; turn: number } {
  for (const turn of [0, 90]) {
    for (const { x, y } of spots(outline)) {
      const one = { id: '', name: '', x, y, turn, long, tall: TALL }
      if (!sticksOut(one, outline) && !vehicles.some((v) => overlap(one, v)) && !blocks.some((b) => hits(one, b))) return { x, y, turn }
    }
  }
  const { x, y } = roomiest(outline)
  return { x, y, turn: 0 }
}

/** The area inside some walls, below zero when they go counterclockwise. */
export const areaOf = (outline: Corner[]) =>
  outline.reduce((sum, [x, y], i) => {
    const [nx, ny] = outline[(i + 1) % outline.length]!
    return sum + (x * ny - nx * y) / 2
  }, 0)

/** Whether any two walls cross, or run back over each other. */
export function crossed(outline: Corner[]) {
  const side = ([ax, ay]: Corner, [bx, by]: Corner, [x, y]: Corner) => Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax))
  const between = (a: Corner, b: Corner, c: Corner) =>
    [0, 1].every((k) => Math.min(a[k]!, b[k]!) <= c[k]! && c[k]! <= Math.max(a[k]!, b[k]!))
  const wall = (i: number) => [outline[i]!, outline[(i + 1) % outline.length]!] as const
  return outline.some((_, i) => {
    const [a, b] = wall(i)
    const [, after] = wall((i + 1) % outline.length)
    // The next wall shares a corner, so it only matters if it doubles back.
    if (side(a, b, after) === 0 && (b[0] - a[0]) * (after[0] - b[0]) + (b[1] - a[1]) * (after[1] - b[1]) < 0) return true
    return outline.some((_, j) => {
      if (j < i + 2 || (i === 0 && j === outline.length - 1)) return false
      const [c, d] = wall(j)
      const [s, t, u, v] = [side(a, b, c), side(a, b, d), side(c, d, a), side(c, d, b)]
      if (s !== t && u !== v) return true
      return (s === 0 && between(a, b, c)) || (t === 0 && between(a, b, d)) || (u === 0 && between(c, d, a)) || (v === 0 && between(c, d, b))
    })
  })
}

/**
 * Changes a wall's length by sliding the wall after it along, so square corners stay square. While the
 * shape is still open, everything after it slides.
 */
export function lengthen(outline: Corner[], i: number, long: number, closed = true): Corner[] {
  const [a, b] = [outline[i]!, outline[(i + 1) % outline.length]!]
  const now = Math.hypot(b[0] - a[0], b[1] - a[1])
  if (!now) return outline
  const [dx, dy] = [((b[0] - a[0]) / now) * (long - now), ((b[1] - a[1]) / now) * (long - now)]
  const slides = (n: number) => (closed ? n === (i + 1) % outline.length || n === (i + 2) % outline.length : n > i)
  return outline.map(([x, y], n) => (slides(n) ? [x + dx, y + dy] : [x, y]))
}

/** Moves a corner, taking its level and upright walls with it so they stay that way. */
export function moveCorner(outline: Corner[], i: number, to: Corner): Corner[] {
  const from = outline[i]!
  const beside = [(i + outline.length - 1) % outline.length, (i + 1) % outline.length]
  return outline.map(([x, y], n) => {
    if (n === i) return to
    if (!beside.includes(n)) return [x, y]
    return [Math.abs(x - from[0]) < 0.01 ? to[0] : x, Math.abs(y - from[1]) < 0.01 ? to[1] : y]
  })
}

/** Pushes the middle third of a wall out of the booth by some feet, or into it if that's below zero. */
export function bump(outline: Corner[], i: number, feet: number): Corner[] {
  const [[ax, ay], [bx, by]] = [outline[i]!, outline[(i + 1) % outline.length]!]
  const long = Math.hypot(bx - ax, by - ay)
  const [dx, dy] = [(bx - ax) / long, (by - ay) / long]
  const way = areaOf(outline) > 0 ? feet : -feet
  const on = (far: number, out: number): Corner => [ax + dx * far + dy * out, ay + dy * far - dx * out]
  const third = Math.round(long / 3)
  const jog = [on(third, 0), on(third, way), on(long - third, way), on(long - third, 0)]
  return [...outline.slice(0, i + 1), ...jog, ...outline.slice(i + 1)]
}

/** Swaps a corner for a slanted wall, starting up to some feet back from it on each side. */
export function cutCorner(outline: Corner[], i: number, back: number): Corner[] {
  const [x, y] = outline[i]!
  const toward = ([tx, ty]: Corner): Corner => {
    const long = Math.hypot(tx - x, ty - y)
    const far = Math.min(back, long / 2)
    return [x + ((tx - x) / long) * far, y + ((ty - y) / long) * far]
  }
  return outline.flatMap((c, n) => (n === i ? [toward(outline.at(i - 1)!), toward(outline[(i + 1) % outline.length]!)] : [c]))
}

/** Drops corners that don't turn. */
export const tidy = (outline: Corner[]) =>
  outline.filter(([x, y], i) => {
    const [[px, py], [nx, ny]] = [outline.at(i - 1)!, outline[(i + 1) % outline.length]!]
    return Math.abs((x - px) * (ny - y) - (y - py) * (nx - x)) > 0.01
  })

/** An empty booth, with the camera and person where there's room. */
export function freshBooth(shape: Omit<Booth, 'layouts'>): Booth {
  const { x, y, away } = roomiest(shape.outline)
  const camera = { x, y: y + Math.min(12, Math.round(away * 0.8)) }
  return { ...shape, layouts: [{ name: 'Layout 1', vehicles: [], seats: [], blocks: [], camera, person: { x, y } }] }
}

/** Somewhere to start, for anyone without a plan of their own. */
export const SAMPLE: Booth = {
  name: 'Sample booth',
  outline: [[0, 0], [70, 0], [70, 50], [0, 50]],
  up: 0,
  layouts: [
    {
      name: 'Layout 1',
      vehicles: [
        { id: 'a', name: 'Motorhome 1', x: 17, y: 6, turn: 90, long: 25, tall: TALL },
        { id: 'b', name: 'Motorhome 2', x: 51, y: 6, turn: 90, long: 25, tall: TALL },
        { id: 'c', name: 'Motorhome 3', x: 6, y: 32, turn: 0, long: 25, tall: TALL },
        { id: 'd', name: 'Motorhome 4', x: 52, y: 34, turn: 320, long: 25, tall: TALL },
      ],
      seats: [{ id: 's', x: 27, y: 25 }],
      blocks: [],
      camera: { x: 22, y: 45 },
      person: { x: 38, y: 35 },
    },
  ],
}

/** What a shared link holds: a booth, and the place and time to look at it. */
export type Shared = { booth: Booth; at: { taken: string; lat: string; lon: string; heading: string } | null }

export function toLink(shared: Shared) {
  const bytes = new TextEncoder().encode(JSON.stringify(shared))
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

/** Reads a link, or null if any of it isn't what a booth looks like. Links can come from anyone. */
export function fromLink(text: string): Shared | null {
  try {
    const bytes = Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
    const { booth, at } = JSON.parse(new TextDecoder().decode(bytes))
    const read = readBooth(booth)
    const words = at && ['taken', 'lat', 'lon', 'heading'].every((key) => typeof at[key] === 'string' && at[key].length < 30)
    return read && { booth: read, at: words ? { taken: at.taken, lat: at.lat, lon: at.lon, heading: at.heading } : null }
  } catch {
    return null
  }
}

/** A booth from something saved or shared, or null. */
export function readBooth(value: unknown): Booth | null {
  class Wrong extends Error {}
  const record = (v: unknown) => {
    if (typeof v !== 'object' || v === null) throw new Wrong()
    return v as Record<string, unknown>
  }
  const number = (v: unknown, most = 1000) => {
    if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > most) throw new Wrong()
    return v
  }
  const between = (v: unknown, least: number, most: number) => {
    if (number(v) < least || number(v) > most) throw new Wrong()
    return number(v)
  }
  const name = (v: unknown) => {
    if (typeof v !== 'string') throw new Wrong()
    return v.slice(0, 40)
  }
  const list = <T>(v: unknown, least: number, most: number, read: (item: unknown, i: number) => T) => {
    if (!Array.isArray(v) || v.length < least || v.length > most) throw new Wrong()
    return v.map(read)
  }
  const spot = (v: unknown): Point => ({ x: number(record(v).x), y: number(record(v).y) })
  try {
    const b = record(value)
    return {
      name: name(b.name),
      outline: list(b.outline, 3, 40, (p) => {
        const [x, y] = list(p, 2, 2, (n) => number(n))
        return [x!, y!]
      }),
      up: normalize(number(b.up)),
      layouts: list(b.layouts, 1, 12, (l) => {
        const layout = record(l)
        return {
          name: name(layout.name),
          // Names needn't be unique, so number them to tell them apart.
          vehicles: list(layout.vehicles, 0, 30, (v, i) => {
            const vehicle = record(v)
            const long = number(vehicle.long, 60)
            if (long < 10) throw new Wrong()
            return { id: `v${i}`, name: name(vehicle.name), ...spot(v), turn: normalize(number(vehicle.turn)), long, tall: between(vehicle.tall ?? TALL, 4, 20) }
          }),
          // Links from before there were blocks don't have any.
          blocks: list(layout.blocks ?? [], 0, 30, (v, i) => {
            const b = record(v)
            const tall = between(b.tall, 1, 100)
            return {
              id: `b${i}`,
              name: name(b.name),
              ...spot(v),
              turn: normalize(number(b.turn)),
              wide: between(b.wide, 0.5, 300),
              deep: between(b.deep, 0.5, 300),
              tall,
              under: between(b.under, 0, tall - 0.5),
            }
          }),
          seats: list(layout.seats, 0, 30, (s, i) => ({ id: `s${i}`, ...spot(s) })),
          camera: spot(layout.camera),
          person: spot(layout.person),
        }
      }),
    }
  } catch (error) {
    if (error instanceof Wrong) return null
    throw error
  }
}
