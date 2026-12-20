import tzLookup from '@photostructure/tz-lookup'
import { instantOf, type Place, type WallTime } from './sun'

/** Every UTC offset in civil use, in minutes, from UTC−12:00 to UTC+14:00. */
export const OFFSETS = [
  ...Array.from({ length: 27 }, (_, i) => (i - 12) * 60),
  ...[-570, -210, -150, 210, 270, 330, 345, 390, 525, 570, 630, 765, 825],
].sort((a, b) => a - b)

/** "UTC−05:00" */
export function offsetLabel(minutes: number) {
  const abs = Math.abs(minutes)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `UTC${minutes < 0 ? '−' : '+'}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
}

/** "+05:30", "-05:00" or "Z", as Exif writes it. Anything else, including blanks, is null and never zero. */
export function parseOffset(text: string | undefined): number | null {
  if (text?.trim() === 'Z') return 0
  const match = /^([+-])(\d{2}):?(\d{2})$/.exec(text?.trim() ?? '')
  if (!match) return null
  const minutes = Number(match[2]) * 60 + Number(match[3])
  return minutes > 14 * 60 ? null : match[1] === '-' ? -minutes || 0 : minutes
}

/**
 * A zone's offset at an instant. Intl writes it as "GMT-05:00", or just "GMT" for zero. Before standard
 * time it has seconds too ("GMT-06:28:36"), which are dropped. A year still being typed gets there.
 */
function offsetAt(zone: string, instant: Date) {
  const name = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' })
    .formatToParts(instant)
    .find((part) => part.type === 'timeZoneName')?.value
  return name === 'GMT' ? 0 : parseOffset(name?.slice(3, 9))
}

/** The time zone at a place, and its offset when clocks there showed this time. */
export function localOffset(place: Place, wall: WallTime): { zone: string; minutes: number } | null {
  const zone = tzLookup(place.lat, place.lon)
  // The offset depends on the instant, which depends on the offset: start near and correct once.
  const near = offsetAt(zone, instantOf(wall, 0))
  const minutes = near === null ? null : offsetAt(zone, instantOf(wall, near))
  return minutes === null ? null : { zone, minutes }
}
