import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent, type ReactNode } from 'react'
import { fromLink, SAMPLE, toLink, type Booth, type Shared } from './booth'
import { compassPoint, formatDate, formatMinute } from './format'
import { Numbers, Row } from './numbers'
import { localOffset, offsetLabel, OFFSETS } from './offset'
import type { PhotoDetails } from './read-photo'
import { arrange, STILL } from './setup'
import { Match } from './match'
import { Stage, toSizes, type TypedSizes } from './stage'
import { acrossFrame, dayAt, instantOf, normalize, parseWallTime, sunAt, turn, type Place, type Day } from './sun'
import './azimuth.css'

const PlaceMap = lazy(() => import('./place-map'))
const BoothPlanner = lazy(() => import('./booth-planner'))

/** A booth shared in the part of the address after #, which browsers keep to themselves. */
const BOOTH = '#booth='
const sharedBooth = () => (location.hash.startsWith(BOOTH) ? fromLink(location.hash.slice(BOOTH.length)) : null)

/**
 * What's in the form, as typed. `offset` is minutes, or "place" to use local time at the place.
 * `plan` is the day to look at, or blank for the photo's own.
 */
type Fields = { taken: string; offset: string; lat: string; lon: string; heading: string; plan: string }

const BLANK: Fields = { taken: '', offset: 'place', lat: '', lon: '', heading: '', plan: '' }
/** On the Tampa Riverwalk, looking northwest. */
const EXAMPLE: Fields = { ...BLANK, lat: '27.9486', lon: '-82.4616', heading: '315' }

/** Today's date where the viewer is. */
const today = () => new Date().toLocaleDateString('en-CA')

type Photo = { name: string; url: string } & (
  | { state: 'reading' | 'failed' }
  | { state: 'read'; details: PhotoDetails }
)

/** A typed number, or null when it is blank or out of range. Blank must never become zero. */
function parseNumber(text: string, min: number, max: number) {
  if (text.trim() === '') return null
  const number = Number(text)
  return Number.isFinite(number) && number >= min && number <= max ? number : null
}

function toFields({ taken, offset, place, heading }: PhotoDetails): Omit<Fields, 'plan'> {
  const pad = (n: number) => String(n).padStart(2, '0')
  return {
    taken: taken ? `${taken.wall.date}T${pad(Math.floor(taken.wall.minute / 60))}:${pad(taken.wall.minute % 60)}` : '',
    offset: offset ? String(offset.minutes) : 'place',
    lat: place ? place.lat.toFixed(5) : '',
    lon: place ? place.lon.toFixed(5) : '',
    heading: heading ? String(Number((heading.degrees % 360).toFixed(1))) : '',
  }
}

/** What to know before trusting the result: anything worked out, corrected or missing. */
function notesOn({ taken, offset, place, heading }: PhotoDetails) {
  const notes: string[] = []
  if (!taken) notes.push('The photo doesn’t say when it was taken.')
  if (taken?.edited) notes.push('The photo only records when it was last changed, which may not be when it was taken.')
  if (taken && !offset)
    notes.push(
      'The photo doesn’t record its UTC offset, so this uses local time at the place. Change it if the camera’s clock was set to somewhere else.',
    )
  if (offset?.from === 'gps clock')
    notes.push(
      `The photo doesn’t record its UTC offset. ${offsetLabel(offset.minutes)} is the difference between its clock and its GPS time.`,
    )
  if (!place)
    notes.push(
      'The photo has no location. Phones can leave it out when you share a photo: on an iPhone, check Options in the photo picker.',
    )
  if (!heading) notes.push('The photo doesn’t say which way the camera pointed.')
  if (heading?.north === 'magnetic')
    notes.push(
      heading.correction
        ? `The heading was from magnetic north. It has been turned ${Math.abs(heading.correction).toFixed(1)}° ${heading.correction > 0 ? 'east' : 'west'} to true north.`
        : 'The heading is from magnetic north, and can’t be corrected without a time and place.',
    )
  if (heading?.north === 'unstated')
    notes.push('The photo doesn’t say if its heading is from true or magnetic north. This takes it as true.')
  return notes
}

/**
 * Plan a shoot around the sun. A test photo gives the place and the camera's direction; pick a day
 * and it shows where the sun will be and when to start. The photo is read in the browser and never
 * uploaded.
 */
export default function Azimuth() {
  const [shared] = useState(sharedBooth)
  const [fields, setFields] = useState(shared?.at ? { ...BLANK, ...shared.at } : BLANK)
  const [photo, setPhoto] = useState<Photo | null>(null)
  const [open, setOpen] = useState(false)
  /** The slider's minute, or null while it sits at the photo's own time. */
  const [scrubbed, setScrubbed] = useState<number | null>(null)
  const [moves, setMoves] = useState(STILL)
  const [motorhome, setMotorhome] = useState(true)
  const [typed, setTyped] = useState<TypedSizes>({})
  /** Whether the photo's direction has been checked against its shadows. */
  const [matched, setMatched] = useState(false)
  /** Counts returns to the photo's day, to refill the day input. */
  const [returns, setReturns] = useState(0)
  const [dragging, setDragging] = useState(false)
  const latest = useRef<File | null>(null)

  const url = photo?.url
  useEffect(() => (url ? () => URL.revokeObjectURL(url) : undefined), [url])

  const change = (changes: Partial<Fields>) => {
    setFields((f) => ({ ...f, ...changes }))
    if (changes.taken !== undefined) setScrubbed(null)
  }

  async function load(file: File | undefined) {
    if (!file) return
    latest.current = file
    const base = { name: file.name, url: URL.createObjectURL(file) }
    // Clear first: one photo's place must not carry over to the next. The day being planned can.
    setFields((f) => ({ ...BLANK, plan: f.plan }))
    setScrubbed(null)
    setMoves(STILL)
    setMatched(false)
    setPhoto({ ...base, state: 'reading' })
    try {
      const { readPhoto } = await import('./read-photo')
      const details = await readPhoto(file)
      if (latest.current !== file) return
      setPhoto({ ...base, state: 'read', details })
      setFields((f) => ({ ...toFields(details), plan: f.plan }))
      setOpen(!details.taken || !details.place || !details.heading)
    } catch {
      if (latest.current !== file) return
      setPhoto({ ...base, state: 'failed' })
      setOpen(true)
    }
  }

  function showExample() {
    latest.current = null
    setPhoto(null)
    setFields({ ...EXAMPLE, taken: `${today()}T15:00` })
    setScrubbed(null)
    setMoves(STILL)
    setOpen(false)
  }

  function startByHand() {
    change({ taken: `${today()}T12:00` })
    setOpen(true)
  }

  const drop = {
    onDragOver: (e: DragEvent) => {
      e.preventDefault()
      setDragging(true)
    },
    onDragLeave: (e: DragEvent) => {
      // Moving over something inside counts as leaving, so check where it went.
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false)
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      setDragging(false)
      void load(e.dataTransfer.files[0])
    },
  }

  /** Maps copy a place as "49.8951, -97.1384"; put each half where it goes. */
  const pastePlace = (e: ClipboardEvent) => {
    const pair = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(e.clipboardData.getData('text'))
    if (!pair) return
    e.preventDefault()
    change({ lat: pair[1], lon: pair[2] })
  }

  const details = photo?.state === 'read' ? photo.details : null
  const taken = parseWallTime(fields.taken)
  const lat = parseNumber(fields.lat, -90, 90)
  const lon = parseNumber(fields.lon, -180, 180)
  const place = useMemo<Place | null>(() => (lat === null || lon === null ? null : { lat, lon }), [lat, lon])
  const typedHeading = parseNumber(fields.heading, -360, 360)
  const heading = typedHeading === null ? null : normalize(typedHeading)
  const fov = details?.fov ?? null

  const date = fields.plan || taken?.date
  const noon = date ? { date, minute: 720 } : null
  const own = taken ?? noon
  const local = own && place ? localOffset(place, own) : null
  /** The offset of the photo's own time, or of the planned day when there isn't one. */
  const ownOffset = fields.offset === 'place' ? (local?.minutes ?? null) : Number(fields.offset)
  const onPhotoDay = taken !== null && date === taken.date
  // Another day can be on the other side of a clock change, so it gets its own offset.
  const offset = !taken || onPhotoDay ? ownOffset : place && noon ? (localOffset(place, noon)?.minutes ?? null) : null
  const day = useMemo(
    () => (date && place && offset !== null ? dayAt(date, offset, place) : null),
    [date, place, offset],
  )
  const minute = scrubbed ?? taken?.minute ?? 720
  const sun = day?.suns[minute] ?? null
  const takenSun = taken && place && ownOffset !== null ? sunAt(instantOf(taken, ownOffset), place) : null
  const saved = details?.heading ? normalize(details.heading.degrees) : null
  /** Shadows only say something about a photo taken with the sun up. */
  const checkable = details !== null && takenSun !== null && takenSun.altitude > 0
  const missing = [
    !date && 'a date and time',
    !place && 'a place',
    heading === null && 'the direction the camera faces',
  ].filter((m) => m !== false)
  const across = sun && sun.altitude > 0 && heading !== null && fov ? acrossFrame(turn(heading, sun.azimuth), fov) : null
  const started = photo !== null || fields !== BLANK
  const ready = date !== undefined && place !== null && heading !== null
  const adjusting = open || !ready
  const offsets = OFFSETS.includes(ownOffset ?? 0) ? OFFSETS : [...OFFSETS, ownOffset!].sort((a, b) => a - b)

  const chooser = (
    <input
      type="file"
      // Naming HEIC stops iPhones from converting the photo to JPEG first.
      accept="image/jpeg,image/heic,image/heif,image/avif,.jpg,.jpeg,.heic,.heif,.avif"
      onChange={(e) => {
        void load(e.target.files?.[0])
        e.target.value = ''
      }}
    />
  )

  if (!started)
    return (
      <div className="sun" data-dragging={dragging || undefined} {...drop}>
        <section className="sun-start">
          <label className="sun-drop">
            {chooser}
            <strong>Choose a photo</strong>
            <span>or drop one here. JPEG or HEIC, straight from the camera.</span>
          </label>
          <div>
            <p>
              Stand where the camera will be and take a test photo. It usually records the place and which way you were
              facing, so you only have to pick the day.
            </p>
            <p className="sun-buttons">
              <button type="button" onClick={showExample}>
                Try an example
              </button>
              <button type="button" onClick={startByHand}>
                Start without a photo
              </button>
            </p>
            <p className="sun-hint">
              Your photo stays on this device. If you open the map, OpenStreetMap’s server sees roughly which area you’re
              looking at.
            </p>
          </div>
        </section>
      </div>
    )

  return (
    <div className="sun" data-dragging={dragging || undefined} {...drop}>
      <section className="sun-reference">
        <div className="sun-bar">
          <label className="sun-change" title={photo?.name}>
            {chooser}
            {photo && <Picture key={photo.url} photo={photo} fallback={<span className="sun-thumb">Can’t preview</span>} />}
            <span>{photo ? 'Change photo' : 'Choose a photo'}</span>
          </label>
          <dl className="sun-facts">
            <Row name={photo ? 'Taken' : 'When'}>
              {taken ? `${formatDate(taken.date)}, ${formatMinute(taken.minute)}` : 'Unknown'}
              {taken && ownOffset !== null && <span>{offsetLabel(ownOffset)}</span>}
            </Row>
            <Row name="Place">{place ? `${place.lat.toFixed(5)}, ${place.lon.toFixed(5)}` : 'Unknown'}</Row>
            <Row name={photo ? 'Camera faced' : 'Camera faces'}>
              {heading === null ? 'Unknown' : `${Number(heading.toFixed(1))}° ${compassPoint(heading)}`}
              {saved !== null && heading !== null && Math.abs(turn(saved, heading)) >= 1 ? (
                <span>phone said {Math.round(saved) % 360}°</span>
              ) : (
                fov && <span>{Math.round(fov)}° wide view</span>
              )}
            </Row>
          </dl>
          <div className="sun-buttons">
            {checkable && matched && (
              <button type="button" onClick={() => setMatched(false)}>
                Check direction
              </button>
            )}
            <button type="button" disabled={!ready} aria-expanded={adjusting} onClick={() => setOpen(!adjusting)}>
              {adjusting ? 'Done' : 'Adjust'}
            </button>
          </div>
        </div>

        <div className="sun-found" aria-live="polite">
          {photo?.state === 'reading' && <p>Reading the photo…</p>}
          {photo?.state === 'failed' && (
            <p>This file’s details couldn’t be read. Try the original JPEG or HEIC, or fill them in below.</p>
          )}
          {details && notesOn(details).map((note) => <p key={note}>{note}</p>)}
        </div>

        {checkable && !matched && (
          <Match
            picture={<Picture key={photo!.url} photo={photo!} fallback={null} />}
            sun={takenSun}
            fov={fov}
            sizes={toSizes(typed)}
            motorhome={motorhome}
            saved={saved}
            heading={heading}
            onTurn={(h) => change({ heading: String(Number(h.toFixed(1))) })}
            onDone={() => setMatched(true)}
          />
        )}

        {adjusting && photo?.state !== 'reading' && (
          <div className="sun-adjust">
            {photo && (
              <Picture key={photo.url} photo={photo} fallback={null}>
                {across !== null && (
                  <span className="sun-line" data-right={across > 0.5 || undefined} style={{ left: `${across * 100}%` }}>
                    <span>sun</span>
                  </span>
                )}
              </Picture>
            )}
            <figure className="sun-where">
              <Suspense fallback={<div className="sun-map" />}>
                <PlaceMap
                  place={place}
                  sun={sun}
                  heading={heading}
                  fov={fov}
                  onPlace={(p) => change({ lat: String(p.lat), lon: String(p.lon) })}
                  onHeading={(h) => change({ heading: String(h) })}
                />
              </Suspense>
              <figcaption>
                {!place
                  ? `Zoom in and click where the ${photo ? 'photo was taken' : 'camera will stand'}.`
                  : heading === null
                    ? 'Now drag the blue dot to where the camera will face.'
                    : 'Click to move the place. Drag the blue dot to turn the camera.'}
              </figcaption>
            </figure>
          <div className="sun-fields">
            <label className="wide">
              <span>Date and time, on the camera’s clock</span>
              <input type="datetime-local" value={fields.taken} onChange={(e) => change({ taken: e.target.value })} />
            </label>
            <label className="wide">
              <span>UTC offset</span>
              <select value={fields.offset} onChange={(e) => change({ offset: e.target.value })}>
                <option value="place">
                  {local ? `Local time there: ${offsetLabel(local.minutes)}, ${local.zone}` : 'Local time at the place'}
                </option>
                {offsets.map((o) => (
                  <option key={o} value={o}>
                    {offsetLabel(o)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Latitude</span>
              <input
                type="number"
                min={-90}
                max={90}
                step="any"
                placeholder="49.8951"
                value={fields.lat}
                onPaste={pastePlace}
                onChange={(e) => change({ lat: e.target.value })}
              />
            </label>
            <label>
              <span>Longitude</span>
              <input
                type="number"
                min={-180}
                max={180}
                step="any"
                placeholder="-97.1384"
                value={fields.lon}
                onPaste={pastePlace}
                onChange={(e) => change({ lon: e.target.value })}
              />
            </label>
            <label className="wide">
              <span>Camera heading, degrees from true north</span>
              <input
                type="number"
                min={0}
                max={360}
                step="any"
                placeholder="0 is north, 90 is east"
                value={fields.heading}
                onChange={(e) => change({ heading: e.target.value })}
              />
            </label>
          </div>
          </div>
        )}
        {!ready && photo?.state !== 'reading' && (
          <p className="sun-missing">Still needs {new Intl.ListFormat('en-CA').format(missing)}.</p>
        )}
      </section>

      {day && date && sun && offset !== null && place && (
        <>
          {heading !== null && (
            <Stage
              day={day}
              minute={minute}
              photoMinute={onPhotoDay ? taken.minute : null}
              photo={heading}
              still={photo ? 'As in the photo' : 'Starting position'}
              fov={fov}
              moves={moves}
              motorhome={motorhome}
              typed={typed}
              daySetting={dayInput(date)}
              onMinute={setScrubbed}
              onMoves={setMoves}
              onMotorhome={setMotorhome}
              onTyped={setTyped}
            />
          )}
          <Numbers
            when={`${formatMinute(minute)} on ${formatDate(date)}`}
            past={+instantOf({ date, minute }, offset) < Date.now()}
            day={day}
            minute={minute}
            sun={sun}
            setup={heading === null ? null : arrange(heading, moves, toSizes(typed), motorhome)}
            fov={fov}
            onMinute={setScrubbed}
          />
        </>
      )}
      {/* Always here, so the booth isn't lost while a new photo is read. */}
      <BoothSection
        shared={shared}
        day={sun && day}
        date={date}
        minute={minute}
        lat={lat}
        lon={lon}
        heading={fields.heading}
        fov={fov}
        onMinute={setScrubbed}
      />
      {/* A year still being typed can have no known offset, so keep its input on the page. */}
      {date && place && !day && <div className="sun-settings">{dayInput(date)}</div>}
    </div>
  )

  function dayInput(shown: string) {
    return (
      <>
        <label>
          <span>Day, past or future</span>
          <input
            // Not controlled: a half-typed date reads as blank, and React would wipe it.
            key={`${photo?.url} ${fields.taken} ${returns}`}
            type="date"
            // Stops the year taking six digits.
            max="9999-12-31"
            defaultValue={shown}
            onChange={(e) => e.target.value && change({ plan: e.target.value })}
          />
        </label>
        {taken && !onPhotoDay && (
          <button
            type="button"
            onClick={() => {
              change({ plan: '' })
              setReturns((n) => n + 1)
            }}
          >
            Back to {formatDate(taken.date)}
          </button>
        )}
      </>
    )
  }
}

/** The photo, with whatever is drawn over it, or `fallback` in a browser that can't show its format. */
function Picture({ photo, fallback, children }: { photo: Photo; fallback: ReactNode; children?: ReactNode }) {
  const [shown, setShown] = useState(true)
  if (!shown) return fallback
  return (
    <span className="sun-picture">
      <img src={photo.url} alt={photo.name} onError={() => setShown(false)} />
      {children}
    </span>
  )
}

/** Keeps the booth to itself, so moving something in it doesn't redraw the rest of the page. */
function BoothSection({
  shared,
  day,
  date,
  minute,
  lat,
  lon,
  heading,
  fov,
  onMinute,
}: {
  shared: Shared | null
  day: Day | null
  date: string | null | undefined
  minute: number
  lat: number | null
  lon: number | null
  heading: string
  fov: number | null
  onMinute: (minute: number) => void
}) {
  const [booth, setBooth] = useState<Booth>(shared?.booth ?? SAMPLE)
  const [open, setOpen] = useState(shared !== null)

  // The address keeps up with the booth, so a reload or a copied link brings it back.
  useEffect(() => {
    if (booth === SAMPLE || !date || lat === null || lon === null) return
    const clock = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
    const at = { taken: `${date}T${clock}`, lat: String(lat), lon: String(lon), heading }
    const timer = setTimeout(
      () => history.replaceState(history.state, '', `${location.pathname}${location.search}${BOOTH}${toLink({ booth, at })}`),
      300,
    )
    return () => clearTimeout(timer)
  }, [booth, date, minute, lat, lon, heading])

  return (
    day && (
      <div className="sun-booth-toggle">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Hide the booth layout' : 'Test a booth layout'}
        </button>
        {open && (
          <Suspense fallback={<p className="sun-hint">Loading the booth layout…</p>}>
            <BoothPlanner
              booth={booth}
              day={day}
              minute={minute}
              fov={fov}
              shared={shared !== null}
              onBooth={setBooth}
              onMinute={onMinute}
            />
          </Suspense>
        )}
      </div>
    )
  )
}
