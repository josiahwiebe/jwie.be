import { useState, type ReactNode } from 'react'
import { compassPoint, formatLength, formatMinute, formatSpan, shadowFalls, side } from './format'
import { intoSun, type Setup } from './setup'
import { USUAL_FOV } from './shot-view'
import { Dome } from './dome'
import { normalize, shadowRatio, splitDay, type Day, type Phase, type Sun } from './sun'

/** The figures behind the picture: the sun's path, where it is now, and the day's light. */
export function Numbers({
  when,
  past,
  day,
  minute,
  sun,
  setup,
  fov,
  onMinute,
}: {
  when: string
  past: boolean
  day: Day
  minute: number
  sun: Sun
  setup: Setup | null
  fov: number | null
  onMinute: (minute: number) => void
}) {
  const heading = setup?.heading ?? null
  const height = Math.abs(sun.altitude) < 10 ? Math.abs(sun.altitude).toFixed(1) : Math.round(Math.abs(sun.altitude))
  const where = heading === null ? '' : `, ${side(heading, sun.azimuth)}`
  const into = heading === null ? null : splitDay(day, (s) => intoSun(s, heading)).filter((s) => s.value)
  return (
    <section className="sun-numbers">
      <figure>
        <Dome
          // A new starting view when the camera first gets a direction.
          key={String(setup === null)}
          day={day}
          minute={minute}
          sun={sun}
          setup={setup}
          fov={fov ?? USUAL_FOV}
          onMinute={onMinute}
        />
        <figcaption>The sun’s path that day. Drag to look around, or drag the sun to change the time. Not to scale.</figcaption>
      </figure>
      <div className="sun-tables">
        <p className="sun-now">
          At {when}, the sun {past ? 'was' : 'will be'}{' '}
          {sun.altitude > 0 ? `${height}° up in the ${compassPoint(sun.azimuth)}${where}` : `down, ${height}° below the horizon`}.
        </p>
        <Shadow ratio={shadowRatio(sun)} azimuth={sun.azimuth} heading={heading} />
        <dl>
          {into && (
            <Row name="Shooting into the sun">
              {into.length === 0 ? 'Not on this day' : into.map((s) => <span key={s.from}>{formatSpan(s)}</span>)}
            </Row>
          )}
          <Row name="Sunrise">{day.sunrises.map(formatMinute).join(', ') || 'None'}</Row>
          <Row name="Sunset">{day.sunsets.map(formatMinute).join(', ') || 'None'}</Row>
          <PhaseRow name="Golden hour" phase="golden" day={day} />
          <PhaseRow name="Blue hour" phase="blue" day={day} />
        </dl>
      </div>
    </section>
  )
}

function Shadow({ ratio, azimuth, heading }: { ratio: number | null; azimuth: number; heading: number | null }) {
  const [height, setHeight] = useState('6')
  const [unit, setUnit] = useState<'ft' | 'm'>('ft')
  const tall = height.trim() !== '' && Number(height) >= 0 ? Number(height) : null
  return (
    <dl>
      <Row name="Sun direction">
        {azimuth.toFixed(1)}° {compassPoint(azimuth)}
      </Row>
      <Row name="Shadows point">
        {ratio === null ? (
          'No shadows, the sun is down'
        ) : (
          <>
            {normalize(azimuth + 180).toFixed(1)}° {compassPoint(normalize(azimuth + 180))}
            {heading !== null && <span>{shadowFalls(heading, azimuth)}</span>}
          </>
        )}
      </Row>
      <div>
        <dt>
          <label htmlFor="sun-tall">Something this tall</label>
        </dt>
        <dd className="sun-tall">
          <input id="sun-tall" type="number" min={0} step="any" value={height} onChange={(e) => setHeight(e.target.value)} />
          <select aria-label="Unit" value={unit} onChange={(e) => setUnit(e.target.value === 'm' ? 'm' : 'ft')}>
            <option value="ft">ft</option>
            <option value="m">m</option>
          </select>
        </dd>
      </div>
      <Row name="Casts a shadow of">
        {ratio === null || tall === null ? '–' : ratio > 100 ? 'Over 100 times its height' : formatLength(tall * ratio, unit)}
      </Row>
    </dl>
  )
}

/** One line of a list of facts. */
export function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  )
}

function PhaseRow({ name, phase, day }: { name: string; phase: Phase; day: Day }) {
  const mine = day.spans.filter((s) => s.phase === phase)
  return <Row name={name}>{mine.length === 0 ? 'None' : mine.map((s) => <span key={s.from}>{formatSpan(s)}</span>)}</Row>
}
