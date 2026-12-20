import { getPosition } from 'suncalc'

/** Degrees; north and east positive. */
export type Place = { lat: number; lon: number }

/** A date and time as the camera's clock showed it. Deliberately not a `Date`: it has no time zone. */
export type WallTime = { date: string; minute: number }

export type Sun = {
  /** Degrees clockwise from true north. */
  azimuth: number
  /** Degrees above the horizon as seen, with the air's bending of light included. */
  altitude: number
  /** Degrees above the horizon without the air. Sunrise and twilight are defined on this one. */
  trueAltitude: number
}

export const DAY = 1440
const RAD = Math.PI / 180

export const normalize = (degrees: number) => ((degrees % 360) + 360) % 360

/** The turn from one heading to another: -180 to 180, positive to the right. */
export const turn = (from: number, to: number) => normalize(to - from + 180) - 180

/** Reads `YYYY-MM-DDTHH:MM`, the format of a datetime-local input. */
export function parseWallTime(text: string): WallTime | null {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(text)
  if (!match) return null
  const minute = Number(match[2]) * 60 + Number(match[3])
  const day = new Date(`${match[1]}T00:00Z`)
  // Date rolls 31 February over into March; a real date comes back unchanged.
  const real = !Number.isNaN(+day) && day.toISOString().startsWith(match[1]!)
  return real && minute < DAY ? { date: match[1]!, minute } : null
}

/** The instant a camera clock showed this time, `offset` minutes ahead of UTC. */
export const instantOf = ({ date, minute }: WallTime, offset: number) =>
  new Date(Date.parse(`${date}T00:00Z`) + (minute - offset) * 60_000)

/**
 * The refraction SunCalc adds to every altitude, in degrees (Meeus 16.4). It stops at the horizon,
 * so everything below gets the same half degree.
 */
function suncalcRefraction(altitude: number) {
  const h = Math.max(altitude, 0) * RAD
  return 0.0002967 / Math.tan(h + 0.00312536 / (h + 0.08901179)) / RAD
}

/** Refraction below the horizon, in degrees, fading out as the sun sinks (NOAA's solar calculator). */
const refractionBelow = (h: number) =>
  (h > -0.575 ? 1735 + h * (-518.2 + h * (103.4 + h * (-12.79 + h * 0.711))) : -20.772 / Math.tan(h * RAD)) / 3600

/** Where the sun is at an instant. */
export function sunAt(instant: Date, { lat, lon }: Place): Sun {
  const { azimuth, altitude: lifted } = getPosition(instant, lat, lon)
  let trueAltitude = lifted
  for (let i = 0; i < 4; i++) trueAltitude = lifted - suncalcRefraction(trueAltitude)
  const altitude = trueAltitude >= 0 ? lifted : trueAltitude + refractionBelow(trueAltitude)
  return { azimuth, altitude, trueAltitude }
}

export type Phase = 'night' | 'blue' | 'golden' | 'day'
export type Span = { phase: Phase; from: number; to: number }
export type Day = {
  /** One per minute, 0 to 1440. */
  suns: Sun[]
  /** The day split into phases, in order and without gaps. */
  spans: Span[]
  /** Minutes of the day. Empty when the sun stays up or down; two are possible near the poles. */
  sunrises: number[]
  sunsets: number[]
}

/** True altitude of the sun's centre when its top edge touches the horizon. */
const HORIZON = -0.833
const BLUE = -6
const GOLDEN = -4
const DAYLIGHT = 6

const phaseAt = (altitude: number): Phase =>
  altitude < BLUE ? 'night' : altitude < GOLDEN ? 'blue' : altitude < DAYLIGHT ? 'golden' : 'day'

/**
 * The sun over one civil day at a fixed UTC offset. Crossings are found by walking the day minute by
 * minute, so polar days and days with two sunsets need no special handling.
 */
export function dayAt(date: string, offset: number, place: Place): Day {
  const suns = Array.from({ length: DAY + 1 }, (_, minute) => sunAt(instantOf({ date, minute }, offset), place))

  const crossings = (level: number) =>
    suns.flatMap((sun, i) => {
      const before = suns[i - 1]
      if (!before || before.trueAltitude < level === sun.trueAltitude < level) return []
      const share = (level - before.trueAltitude) / (sun.trueAltitude - before.trueAltitude)
      return [{ minute: i - 1 + share, rising: sun.trueAltitude > before.trueAltitude }]
    })

  const edges = [
    0,
    ...[BLUE, GOLDEN, DAYLIGHT].flatMap((level) => crossings(level).map((c) => c.minute)).sort((a, b) => a - b),
    DAY,
  ]
  const horizon = crossings(HORIZON)
  return {
    suns,
    spans: edges.slice(1).map((to, i) => {
      const from = edges[i]!
      return { from, to, phase: phaseAt(sunAt(instantOf({ date, minute: (from + to) / 2 }, offset), place).trueAltitude) }
    }),
    sunrises: horizon.filter((c) => c.rising).map((c) => c.minute),
    sunsets: horizon.filter((c) => !c.rising).map((c) => c.minute),
  }
}

/** How many times longer than its object a shadow is on flat ground, or null with the sun down. */
export const shadowRatio = (sun: Sun) => (sun.altitude > 0 ? 1 / Math.tan(sun.altitude * RAD) : null)

/**
 * A lens's horizontal field of view from its 35 mm equivalent focal length. The equivalence is by the
 * diagonal (CIPA), so the frame's shape matters.
 */
export function fieldOfView(focalLength: number, width: number, height: number) {
  const frameWidth = (Math.hypot(36, 24) * width) / Math.hypot(width, height)
  return (2 * Math.atan(frameWidth / 2 / focalLength)) / RAD
}

/** How far across the frame a direction falls: 0 is the left edge, 1 the right, null if outside. */
export function acrossFrame(relative: number, fov: number) {
  if (Math.abs(relative) > fov / 2) return null
  return 0.5 + Math.tan(relative * RAD) / Math.tan((fov / 2) * RAD) / 2
}

/** The day split by what `label` says of each minute, in order and without gaps. */
export function splitDay<T>({ suns }: Day, label: (sun: Sun) => T) {
  const spans: { value: T; from: number; to: number }[] = []
  for (let minute = 0; minute < DAY; minute++) {
    const value = label(suns[minute]!)
    const last = spans.at(-1)
    if (last?.value === value) last.to = minute + 1
    else spans.push({ value, from: minute, to: minute + 1 })
  }
  return spans
}

/** Reads a value off a line drawn through `points`, which are in order of x. */
export function follow(x: number, points: readonly (readonly [number, number])[]) {
  const i = points.findIndex(([px]) => px >= x)
  if (i <= 0) return points.at(i)![1]
  const [x0, y0] = points[i - 1]!
  const [x1, y1] = points[i]!
  return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0)
}
