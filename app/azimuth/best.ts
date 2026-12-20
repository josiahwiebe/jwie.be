import { directions, reach, type Mode, type Moves } from './setup'
import { DAY, follow, turn, type Day, type Sun } from './sun'

/**
 * How flattering the light is, 0 to 1. A judgement, not physics: best with the sun over the camera
 * operator's shoulder and fairly low. Straight behind the camera is a little worse, since people
 * squint and the camera's shadow lands in the shot. `facing` is the motorhome's filmed side, which
 * has to be in the sun too.
 */
export function rateLight(sun: Sun, heading: number, facing: number | null) {
  if (sun.altitude <= 0) return 0
  const off = Math.abs(turn(heading, sun.azimuth))
  const face = follow(off, [[0, 0], [45, 0.15], [70, 0.6], [110, 1], [155, 1], [180, 0.8]])
  const height = follow(sun.altitude, [[0, 0], [3, 0.6], [8, 1], [30, 1], [50, 0.6], [70, 0.3], [90, 0.2]])
  const side = facing === null ? 1 : follow(Math.abs(turn(facing, sun.azimuth)), [[0, 1], [60, 1], [88, 0], [180, 0]])
  return face * height * side
}

export const ratingWord = (rating: number) => (rating >= 0.85 ? 'Great' : rating >= 0.65 ? 'Good' : 'Fair')

const STEP = 5
/** Below this the light isn't worth recommending. */
const WORTH_IT = 0.45

/** The sun at about 25 moments from `from`, or every 5 minutes if that's fewer, and always at the end. */
function during({ suns }: Day, from: number, length: number) {
  const some = [suns[from + length]!]
  const step = Math.max(STEP, Math.floor(length / 24))
  for (let minute = from; minute < from + length; minute += step) some.push(suns[minute]!)
  return some
}

/** The worst light in a stretch, so a good rating means light that holds to the end. */
const rateStretch = (stretch: Sun[], heading: number, facing: number | null) =>
  stretch.reduce((worst, sun) => Math.min(worst, rateLight(sun, heading, facing)), 1)

/** The minute the sun is highest. */
const highest = ({ suns }: Day) => suns.reduce((best, sun, i) => (sun.altitude > suns[best]!.altitude ? i : best), 0)

/** Any start from `earliest` to `latest` is about as good. `rating` is the best one's, 0 to 1. */
export type Start = { earliest: number; latest: number; rating: number }

/**
 * When to start something `length` minutes long without moving anything, best first: at most one
 * start before the sun's highest point and one after.
 */
export function bestStarts(day: Day, heading: number, facing: number | null, length: number): Start[] {
  const starts: { minute: number; rating: number }[] = []
  for (let minute = 0; minute + length <= DAY; minute += STEP) {
    starts.push({ minute, rating: rateStretch(during(day, minute, length), heading, facing) })
  }
  const noon = highest(day)
  const halves = [
    starts.filter((s) => s.minute + length / 2 < noon),
    starts.filter((s) => s.minute + length / 2 >= noon),
  ].flatMap((half) => {
    const top = half.reduce((best, s, i) => (s.rating > half[best]!.rating ? i : best), 0)
    const rating = half[top]?.rating ?? 0
    if (rating < WORTH_IT) return []
    const close = (i: number) => (half[i]?.rating ?? 0) >= rating - 0.05
    let first = top
    let last = top
    while (close(first - 1)) first--
    while (close(last + 1)) last++
    return [{ earliest: half[first]!.minute, latest: half[last]!.minute, rating }]
  })

  // One long good stretch across midday is one answer, not two.
  const [before, after] = halves
  if (before && after && after.earliest - before.latest <= STEP) {
    return [{ earliest: before.earliest, latest: after.latest, rating: Math.min(before.rating, after.rating) }]
  }
  return halves.sort((a, b) => b.rating - a.rating)
}

export type Suggestion = { minute: number; moves: Moves; rating: number }
export type Choice = { photo: number; moves: Moves; mode: Mode; motorhome: boolean }

/** Every position a mode allows, in 5° steps. Walking the camera round can take it to the other side. */
function positions({ moves, mode, motorhome }: Choice): Moves[] {
  const [least, most] = reach(mode, moves, motorhome)
  const sides = motorhome && mode === 'camera' ? [false, true] : [moves.flipped]
  const steps = Array.from({ length: Math.floor(most / 5) - Math.ceil(least / 5) + 1 }, (_, i) => (Math.ceil(least / 5) + i) * 5)
  return sides.flatMap((flipped) => steps.map((by) => ({ ...moves, [mode]: by, flipped })))
}

/** Moving is work: 90° has to buy a tenth more light to be worth suggesting. */
const effort = ({ camera, motorhome, both, flipped }: Moves) =>
  (Math.abs(camera) + Math.abs(motorhome) + Math.abs(both) + (flipped ? 60 : 0)) / 900

/** The best position for a stretch starting at `minute`, or null when none gives good light. */
export function bestPosition(day: Day, minute: number, length: number, choice: Choice): Suggestion | null {
  if (minute + length > DAY) return null
  const stretch = during(day, minute, length)
  if (stretch.some((sun) => sun.altitude <= 0)) return null
  let best: Suggestion | null = null
  for (const moves of positions(choice)) {
    const { heading, facing } = directions(choice.photo, moves, choice.motorhome)
    const rating = rateStretch(stretch, heading, facing)
    if (rating >= WORTH_IT && (!best || rating - effort(moves) > best.rating - effort(best.moves))) {
      best = { minute, moves, rating }
    }
  }
  return best
}

/** The best time and position together: at most one before the sun's highest point and one after. */
export function suggest(day: Day, length: number, choice: Choice): Suggestion[] {
  const noon = highest(day)
  const halves: (Suggestion | null)[] = [null, null]
  for (let minute = 0; minute + length <= DAY; minute += 15) {
    const half = minute + length / 2 < noon ? 0 : 1
    const found = bestPosition(day, minute, length, choice)
    const held = halves[half]
    if (found && (!held || found.rating - effort(found.moves) > held.rating - effort(held.moves))) halves[half] = found
  }
  return halves.filter((s) => s !== null).sort((a, b) => b.rating - a.rating)
}
