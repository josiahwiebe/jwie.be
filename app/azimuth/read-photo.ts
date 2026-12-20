import { createReader } from 'exifreader/core'
import { avif, heic, jpeg } from 'exifreader/formats'
import { gps } from 'exifreader/groups'
import {
  DateTime,
  DateTimeDigitized,
  DateTimeOriginal,
  FocalLengthIn35mmFilm,
  GPSDateStamp,
  GPSImgDirection,
  GPSImgDirectionRef,
  GPSTimeStamp,
  Model,
  OffsetTime,
  OffsetTimeDigitized,
  OffsetTimeOriginal,
  Orientation,
  PixelXDimension,
  PixelYDimension,
} from 'exifreader/tags/exif'
import { model as magneticModel } from 'geomagnetism'
import { parseOffset } from './offset'
import { fieldOfView, instantOf, normalize, parseWallTime, type Place, type WallTime } from './sun'

export type PhotoDetails = {
  camera: string | null
  /** `edited` means only a last-modified time was recorded. */
  taken: { wall: WallTime; edited: boolean } | null
  offset: { minutes: number; from: 'photo' | 'gps clock' } | null
  place: Place | null
  /** Degrees from true north. `correction` is what was added to a magnetic reading to get there. */
  heading: { degrees: number; north: 'true' | 'unstated' | 'magnetic'; correction: number } | null
  /** Horizontal, in degrees. */
  fov: number | null
}

const reader = createReader({
  formats: [jpeg, heic, avif],
  groups: [gps],
  tags: [
    DateTime,
    DateTimeDigitized,
    DateTimeOriginal,
    FocalLengthIn35mmFilm,
    GPSDateStamp,
    GPSImgDirection,
    GPSImgDirectionRef,
    GPSTimeStamp,
    Model,
    OffsetTime,
    OffsetTimeDigitized,
    OffsetTimeOriginal,
    Orientation,
    PixelXDimension,
    PixelYDimension,
  ],
})

type Tag = { value: unknown } | undefined

const text = (tag: Tag) => {
  const value = Array.isArray(tag?.value) ? tag.value[0] : tag?.value
  return typeof value === 'string' ? value.replace(/\0/g, '').trim() : undefined
}

const positive = (tag: Tag) => (typeof tag?.value === 'number' && tag.value > 0 ? tag.value : null)

/** A fraction stored as [top, bottom]. Cameras write 0/0 for "unknown". */
const fraction = (value: unknown) => {
  if (!Array.isArray(value) || typeof value[0] !== 'number' || typeof value[1] !== 'number') return null
  return value[1] === 0 ? null : value[0] / value[1]
}

/** Exif writes "2025:06:21 15:30:00", with no zone: the time the camera's clock showed. */
const wallTime = (tag: Tag) =>
  parseWallTime((text(tag) ?? '').replace(/^(\d{4}):(\d{2}):(\d{2}) /, '$1-$2-$3T'))

/**
 * GPS time is UTC, so the camera clock minus the GPS clock is the offset. Offsets come in quarter
 * hours; anything that doesn't land near one is a stale GPS fix, not an offset.
 */
function offsetFromGps(wall: WallTime, dateTag: Tag, timeTag: Tag) {
  const date = text(dateTag)?.replaceAll(':', '-')
  const time = Array.isArray(timeTag?.value) ? timeTag.value.map(fraction) : []
  const [h, m, s] = time
  if (!date || h == null || m == null || s == null) return null
  const utc = Date.parse(`${date}T00:00Z`) + (h * 60 + m + s / 60) * 60_000
  // The photo's time has been cut to the minute, so add half of one.
  const gap = (+instantOf(wall, 0) - utc) / 60_000 + 0.5
  const minutes = Math.round(gap / 15) * 15
  return Math.abs(gap - minutes) <= 3 && minutes >= -12 * 60 && minutes <= 14 * 60 ? minutes || 0 : null
}

/**
 * Reads what a photo recorded about its time, place and direction. Everything happens in this tab:
 * the file is read from disk and never sent. Missing details come back as null, never as zero.
 */
export async function readPhoto(file: Blob): Promise<PhotoDetails> {
  const { exif = {}, gps: position } = await reader.load(file)

  // Each time goes with its own offset tag, since an edit can rewrite one pair and not the others.
  const times = [
    { tag: exif.DateTimeOriginal, offset: exif.OffsetTimeOriginal, edited: false },
    { tag: exif.DateTimeDigitized, offset: exif.OffsetTimeDigitized, edited: false },
    { tag: exif.DateTime, offset: exif.OffsetTime, edited: true },
  ]
  const time = times.flatMap((t) => {
    const wall = wallTime(t.tag)
    return wall ? [{ ...t, wall }] : []
  })[0]

  const written = parseOffset(text(time?.offset))
  // GPS time belongs to the moment of capture, so it says nothing about an edit's time.
  const measured =
    time && !time.edited && written === null ? offsetFromGps(time.wall, exif.GPSDateStamp, exif.GPSTimeStamp) : null

  const lat = position?.Latitude
  const lon = position?.Longitude
  // Exactly 0,0 is open ocean, and what some cameras write without a fix.
  const located = Number.isFinite(lat) && Number.isFinite(lon) && (lat !== 0 || lon !== 0)
  const place = located && Math.abs(lat!) <= 90 && Math.abs(lon!) <= 180 ? { lat: lat!, lon: lon! } : null

  // Only GPSImgDirection says where the camera pointed. GPSTrack is the direction of travel and
  // GPSDestBearing the way to a destination.
  const direction = fraction(exif.GPSImgDirection?.value)
  const ref = text(exif.GPSImgDirectionRef)
  const north = ref === 'M' ? 'magnetic' : ref === 'T' ? 'true' : 'unstated'
  const correction =
    north === 'magnetic' && place && time
      ? magneticModel(instantOf(time.wall, 0), { allowOutOfBoundsModel: true }).point([place.lat, place.lon]).decl
      : 0

  const focal = positive(exif.FocalLengthIn35mmFilm)
  const width = positive(exif.PixelXDimension)
  const height = positive(exif.PixelYDimension)
  // Orientations 5 to 8 are turned a quarter: the stored width is the height you see.
  const onSide = (positive(exif.Orientation) ?? 1) >= 5

  return {
    camera: text(exif.Model) || null,
    taken: time ? { wall: time.wall, edited: time.edited } : null,
    offset:
      written !== null
        ? { minutes: written, from: 'photo' }
        : measured !== null
          ? { minutes: measured, from: 'gps clock' }
          : null,
    place,
    heading:
      direction !== null && direction >= 0 && direction <= 360
        ? { degrees: normalize(direction + correction), north, correction }
        : null,
    fov: focal && width && height ? fieldOfView(focal, onSide ? height : width, onSide ? width : height) : null,
  }
}
