import { DAY, normalize, turn } from './sun'

const time = new Intl.DateTimeFormat('en-CA', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })
const day = new Intl.DateTimeFormat('en-CA', { dateStyle: 'long', timeZone: 'UTC' })

/** A minute of the day as a clock time. Formatted as UTC so the viewer's own zone can't shift it. */
export const formatMinute = (minute: number) => time.format(Math.round(minute) * 60_000)

export const formatSpan = ({ from, to }: { from: number; to: number }) =>
  `${from === 0 ? 'midnight' : formatMinute(from)} – ${to === DAY ? 'midnight' : formatMinute(to)}`

export const formatDate = (date: string) => day.format(new Date(`${date}T00:00Z`))

const POINTS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'] as const

export const compassPoint = (azimuth: number) => POINTS[Math.round(azimuth / 45) % 8]!

const SIDES = [
  'straight ahead of the camera',
  'ahead of the camera, to the right',
  'to the right of the camera',
  'behind the camera, to the right',
  'directly behind the camera',
  'behind the camera, to the left',
  'to the left of the camera',
  'ahead of the camera, to the left',
] as const

/** Where a direction lies for someone looking along `heading`. */
export const side = (heading: number, azimuth: number) =>
  SIDES[Math.round(((turn(heading, azimuth) + 360) % 360) / 45) % 8]!

const FALLS = [
  'away from you',
  'away from you, to the right',
  'to the right',
  'toward you, to the right',
  'toward you',
  'toward you, to the left',
  'to the left',
  'away from you, to the left',
] as const

/** Which way shadows fall, said to whoever is behind a camera looking along `heading`. */
export const shadowFalls = (heading: number, azimuth: number) =>
  FALLS[Math.round(normalize(azimuth + 180 - heading) / 45) % 8]!

/** A length in words: "8.5 ft", or "12.3 m". */
export const formatLength = (length: number, unit: 'ft' | 'm') =>
  `${length.toLocaleString('en-CA', { maximumFractionDigits: length < 100 ? 1 : 0 })} ${unit}`
