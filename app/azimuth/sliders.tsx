import { formatMinute } from './format'
import { rateLight } from './best'
import { directions, intoSun, positionText, reach, type Mode, type Moves } from './setup'
import { DAY, type Day, type Sun } from './sun'

/** Gold for good light, grey for poor, and red for shooting into the sun. */
function lightColour(sun: Sun, heading: number, facing: number | null) {
  if (sun.altitude <= 0) return 'var(--sun-night)'
  if (intoSun(sun, heading)) return 'var(--sun-into)'
  return `color-mix(in oklab, var(--sun-good) ${Math.round(rateLight(sun, heading, facing) * 100)}%, var(--sun-poor))`
}

/** A strip of those colours, one for each step across it. */
const strip = (steps: number, colour: (share: number) => string) =>
  `linear-gradient(to right, ${Array.from({ length: steps }, (_, i) => colour((i + 0.5) / steps)).join(', ')})`

/** The light through the day with everything where it is. */
export const dayLight = (day: Day, heading: number, facing: number | null) =>
  strip(96, (share) => lightColour(day.suns[Math.floor(share * DAY)]!, heading, facing))

/**
 * The sun's height through the day, coloured by the light it gives with everything where it is, with the
 * time slider laid over it. Golden and blue hour are marked along the bottom.
 */
export function TimeSlider({
  day,
  minute,
  photoMinute,
  light,
  best,
  onChange,
}: {
  day: Day
  minute: number
  /** The photo's own time, when it's on this day. */
  photoMinute: number | null
  /** The strip from `dayLight`; null until the camera has a direction. */
  light: string | null
  /** The stretch to outline as the best light. */
  best: { from: number; to: number } | null
  onChange: (minute: number) => void
}) {
  const altitudes = day.suns.map((s) => s.altitude)
  // Always show some sky and some ground, so the horizon line has a side to be on.
  const top = Math.max(20, ...altitudes) + 8
  const bottom = Math.min(-20, ...altitudes) - 4
  const y = (altitude: number) => ((top - altitude) / (top - bottom)) * 100
  const sun = day.suns[minute]!
  const across = (m: number) => `${(m / DAY) * 100}%`
  const hill = altitudes
    .flatMap((a, m) => (m % 10 ? [] : [`${across(m)} ${y(Math.max(a, 0)).toFixed(2)}%`]))
    .concat(`100% ${y(0)}%`, `0% ${y(0)}%`)
    .join(', ')
  const ticks = [
    { at: day.sunrises[0], label: '↑ ' },
    { at: day.sunsets.at(-1), label: '↓ ' },
  ]

  return (
    <div className="sun-slider sun-times">
      <div className="sun-track">
        <div className="sun-hill" style={{ background: light ?? undefined, clipPath: `polygon(${hill})` }} />
        <svg viewBox={`0 0 ${DAY} 100`} preserveAspectRatio="none" aria-hidden="true">
          <path className="sun-ground" d={`M0 ${y(0)} H${DAY}`} />
          <path
            className="sun-curve"
            d={altitudes.flatMap((a, m) => (m % 10 ? [] : [`${m ? 'L' : 'M'}${m} ${y(a).toFixed(2)}`])).join('')}
          />
        </svg>
        {best && (
          <span className="sun-best-span" style={{ left: across(best.from), width: across(best.to - best.from) }} aria-hidden="true">
            best
          </span>
        )}
        {photoMinute !== null && photoMinute !== minute && (
          <span className="sun-photo-mark" style={{ left: across(photoMinute) }} aria-hidden="true" />
        )}
        <span
          className={sun.altitude > 0 ? 'sun-dot' : 'sun-dot down'}
          style={{ left: across(minute), top: `${y(sun.altitude)}%` }}
          aria-hidden="true"
        />
      </div>
      <input
        type="range"
        min={0}
        max={DAY - 1}
        value={minute}
        onChange={(e) => onChange(e.target.valueAsNumber)}
        aria-label="Time of day"
        aria-valuetext={`${formatMinute(minute)}, sun ${Math.round(Math.abs(sun.altitude))}° ${sun.altitude > 0 ? 'above' : 'below'} the horizon`}
      />
      <div className="sun-phases" aria-hidden="true">
        {day.spans.map((span) => (
          <span key={span.from} className={`sun-${span.phase}`} style={{ flexGrow: span.to - span.from }} />
        ))}
      </div>
      <div className="sun-ticks" aria-hidden="true">
        {/* On a phone, short days bring sunrise and sunset too close to fit it between them. */}
        {ticks.every(({ at }) => at === undefined || Math.abs(at - DAY / 2) > 330) && <span style={{ left: '50%' }}>noon</span>}
        {ticks.map(
          ({ at, label }) =>
            // Close to noon there's no room; the figures below have them too.
            at !== undefined &&
            Math.abs(at - DAY / 2) > 150 && (
              <span key={label} style={{ left: across(at) }}>
                {label}
                {formatMinute(at)}
              </span>
            ),
        )}
      </div>
    </div>
  )
}

/** Moves the camera, the motorhome or both, over the light each position gets at the time shown. */
export function MoveSlider({
  photo,
  moves,
  mode,
  motorhome,
  sun,
  still,
  onChange,
}: {
  photo: number
  moves: Moves
  mode: Mode
  motorhome: boolean
  sun: Sun
  /** What to call the position nothing has moved from. */
  still: string
  onChange: (degrees: number) => void
}) {
  const [least, most] = reach(mode, moves, motorhome)
  const light = strip(72, (share) => {
    const { heading, facing } = directions(photo, { ...moves, [mode]: least + share * (most - least) }, motorhome)
    return lightColour(sun, heading, facing)
  })
  const ends = mode === 'camera' ? ['left', 'right'] : ['counterclockwise', 'clockwise']

  return (
    <div className="sun-slider sun-moves">
      <div className="sun-track" style={{ background: light }} aria-hidden="true">
        <span className="sun-photo-mark" style={{ left: `${(-least / (most - least)) * 100}%` }} />
      </div>
      <input
        type="range"
        min={least}
        max={most}
        value={moves[mode]}
        onChange={(e) => onChange(e.target.valueAsNumber)}
        aria-label={mode === 'both' ? 'Turn everything' : `Move the ${mode}`}
        aria-valuetext={positionText(moves, still)}
      />
      <div className="sun-ticks" aria-hidden="true">
        <span>{ends[0]}</span>
        <span>{ends[1]}</span>
      </div>
    </div>
  )
}
