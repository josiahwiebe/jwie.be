import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { bestPosition, bestStarts, ratingWord, suggest, type Choice, type Start, type Suggestion } from './best'
import { formatMinute, shadowFalls } from './format'
import { Plan } from './plan'
import { arrange, positionText, STILL, verdicts, type Mode, type Moves, type Sizes } from './setup'
import { ShotView, USUAL_FOV } from './shot-view'
import { dayLight, MoveSlider, TimeSlider } from './sliders'
import { type Day } from './sun'

/** About the size of a small motorhome. */
const USUAL: Sizes = { long: 25, deep: 8, tall: 10, person: 6, camera: 20 }
const SIZES = [
  ['camera', 'Camera to person'],
  ['person', 'Person to motorhome'],
  ['long', 'Motorhome length'],
  ['deep', 'Motorhome width'],
  ['tall', 'Height to the roof'],
] as const satisfies (readonly [keyof Sizes, string])[]

/** Sizes as typed, in feet. */
export type TypedSizes = Partial<Record<keyof Sizes, string>>

/** A blank or impossible size counts as the usual one, which its placeholder shows. */
export function toSizes(typed: TypedSizes): Sizes {
  const sizes = { ...USUAL }
  for (const [key] of SIZES) sizes[key] = numberIn(typed[key] ?? '', 0.5, 500) ?? USUAL[key]
  return sizes
}

const MODES = [
  ['camera', 'Camera', 'The motorhome stays parked and the camera walks round it.'],
  ['motorhome', 'Motorhome', 'The camera keeps facing the same way and the motorhome turns.'],
  ['both', 'Both', 'Everything turns together, so the shot stays framed the same.'],
] as const satisfies (readonly [Mode, string, string])[]

const same = (a: Moves, b: Moves) =>
  a.camera === b.camera && a.motorhome === b.motorhome && a.both === b.both && a.flipped === b.flipped

/** Whether staying put is about as good as moving, at about the same time. */
const asGood = (here: Start, there: Suggestion) =>
  here.rating >= there.rating - 0.1 && there.minute >= here.earliest - 60 && there.minute <= here.latest + 60

/**
 * The working area: what the camera sees, the shoot from above, and everything that can be changed,
 * followed by the best setups found by moving only what's allowed to move.
 */
export function Stage({
  day,
  minute,
  photoMinute,
  photo,
  still,
  fov,
  moves,
  motorhome,
  typed,
  daySetting,
  onMinute,
  onMoves,
  onMotorhome,
  onTyped,
}: {
  day: Day
  minute: number
  /** The photo's own time, when it's on this day. */
  photoMinute: number | null
  /** The direction everything is measured from: the photo's, or the one typed in. */
  photo: number
  still: string
  fov: number | null
  moves: Moves
  /** Whether there's a motorhome in the shot. */
  motorhome: boolean
  typed: TypedSizes
  daySetting: ReactNode
  onMinute: (minute: number | null) => void
  onMoves: (moves: Moves) => void
  onMotorhome: (motorhome: boolean) => void
  onTyped: (typed: TypedSizes) => void
}) {
  const [picked, setMode] = useState<Mode>('camera')
  const [length, setLength] = useState('60')

  const mode = motorhome ? picked : 'camera'
  const minutes = Math.round(numberIn(length, 1, 720) ?? 60)
  const sizes = toSizes(typed)

  const sun = day.suns[minute]!
  const setup = arrange(photo, moves, sizes, motorhome)
  const { heading } = setup
  const facing = setup.motorhome?.facing ?? null
  const light = useMemo(() => dayLight(day, heading, facing), [day, heading, facing])
  const starts = useMemo(() => bestStarts(day, heading, facing, minutes), [day, heading, facing, minutes])

  // What's being dragged doesn't change where it could go, so leave it out and keep the answer.
  const rest: Moves = { ...moves, [mode]: 0 }
  const { camera, motorhome: parked, both, flipped } = rest
  const choice = useMemo<Choice>(
    () => ({ photo, mode, motorhome, moves: { camera, motorhome: parked, both, flipped } }),
    [photo, mode, motorhome, camera, parked, both, flipped],
  )
  const suggestions = useMemo(() => suggest(day, minutes, choice), [day, minutes, choice])
  const now = bestPosition(day, minute, minutes, choice)

  const move = (which: Mode, degrees: number) => {
    setMode(which)
    onMoves({ ...moves, [which]: degrees })
  }
  const { face, side, lens } = verdicts(setup, sun)
  const what = mode === 'both' ? 'everything' : `the ${mode}`

  return (
    <section className="sun-stage">
      <div className="sun-settings">
        {daySetting}
        <label>
          <span>Shooting for</span>
          <span className="sun-unit">
            <input type="number" min={1} max={720} value={length} onChange={(e) => setLength(e.target.value)} /> min
          </span>
        </label>
        <Switch
          name="shot"
          label="In the shot"
          options={[
            ['person', 'Person'],
            ['motorhome', 'Person and motorhome'],
          ]}
          value={motorhome ? 'motorhome' : 'person'}
          onChange={(value) => {
            onMotorhome(value === 'motorhome')
            onMoves(STILL)
          }}
        />
        <details>
          <summary>Sizes and distances</summary>
          <div className="sun-sizes">
            {SIZES.filter(([key]) => motorhome || key === 'camera').map(([key, label]) => (
              <label key={key}>
                <span>{label}</span>
                <span className="sun-unit">
                  <input
                    type="number"
                    min={0.5}
                    max={500}
                    step="any"
                    placeholder={String(USUAL[key])}
                    value={typed[key] ?? String(USUAL[key])}
                    onChange={(e) => onTyped({ ...typed, [key]: e.target.value })}
                  />{' '}
                  ft
                </span>
              </label>
            ))}
          </div>
        </details>
      </div>

      <div className="sun-desk">
        <div className="sun-seen">
          <ShotView setup={setup} sun={sun} fov={fov} />
        </div>
        <dl className="sun-verdicts">
          <Verdict name="Face" {...face} />
          {side && <Verdict name="Motorhome" {...side} />}
          <Verdict name="Lens" {...lens} />
          <Verdict name="Shadows fall" text={sun.altitude > 0 ? shadowFalls(heading, sun.azimuth) : 'None'} />
        </dl>

        <div className="sun-when">
          <div className="sun-head">
            <h3>Time</h3>
            <output>{formatMinute(minute)}</output>
            {photoMinute !== null && (
              <button type="button" disabled={minute === photoMinute} onClick={() => onMinute(null)}>
                Back to {formatMinute(photoMinute)}
              </button>
            )}
          </div>
          <TimeSlider
            day={day}
            minute={minute}
            photoMinute={photoMinute}
            light={light}
            best={starts[0] ? { from: starts[0].earliest, to: starts[0].latest + minutes } : null}
            onChange={onMinute}
          />
        </div>

        <div className="sun-above">
          <Plan
            photo={photo}
            setup={setup}
            sizes={sizes}
            day={day}
            sun={sun}
            fov={fov ?? USUAL_FOV}
            moves={moves}
            mode={mode}
            onMove={move}
          />
        </div>

        <div className="sun-move">
          {motorhome && <Switch name="mode" label="What moves" options={MODES} value={mode} onChange={setMode} />}
          <div className="sun-head">
            {!motorhome && <h3>Camera</h3>}
            <output>{positionText(moves, still)}</output>
            <button type="button" disabled={same(moves, STILL)} onClick={() => onMoves(STILL)}>
              Put back
            </button>
          </div>
          <MoveSlider
            photo={photo}
            moves={moves}
            mode={mode}
            motorhome={motorhome}
            sun={sun}
            still={still}
            onChange={(degrees) => move(mode, degrees)}
          />
          <p className="sun-hint">
            {motorhome ? MODES.find(([key]) => key === mode)![2] : 'The camera walks round the person.'}
          </p>
          <p className="sun-buttons">
            {motorhome && (
              <button type="button" onClick={() => onMoves({ ...moves, flipped: !moves.flipped })}>
                Film the {moves.flipped ? 'first' : 'other'} side
              </button>
            )}
            <button type="button" disabled={!now || same(now.moves, moves)} onClick={() => now && onMoves(now.moves)}>
              Find the best spot
            </button>
          </p>
        </div>

        <p className="sun-key" aria-hidden="true">
          <span className="fine">Good light</span>
          <span className="poor">Poor light</span>
          <span className="into">Into the sun</span>
          <span className="golden">Golden hour</span>
          <span className="blue">Blue hour</span>
        </p>
      </div>

      <div className="sun-answers">
        <h3>Best light for {minutes} minutes</h3>
        <ul>
          {starts.map((s) => (
            <Answer
              key={`here ${s.earliest}`}
              when={s.earliest === s.latest ? formatMinute(s.earliest) : `${formatMinute(s.earliest)} to ${formatMinute(s.latest)}`}
              how="Leave it as it is now"
              rating={s.rating}
              on={minute >= s.earliest && minute <= s.latest}
              onPick={() => onMinute(s.earliest)}
            />
          ))}
          {starts.length === 0 && <li className="sun-none">As it is now, there’s no good light that day.</li>}
          {suggestions
            .filter((s) => !same(s.moves, choice.moves) && !starts.some((here) => asGood(here, s)))
            .map((s) => (
              <Answer
                key={`${s.minute} ${positionText(s.moves, still)}`}
                when={formatMinute(s.minute)}
                how={positionText(s.moves, still)}
                rating={s.rating}
                on={minute === s.minute && same(s.moves, moves)}
                onPick={() => {
                  onMinute(s.minute)
                  onMoves(s.moves)
                }}
              />
            ))}
          {suggestions.length === 0 && (
            <li className="sun-none">
              Moving {what} doesn’t find good light that day. Try {motorhome && mode !== 'both' ? 'moving something else, ' : ''}a
              shorter shoot or another day.
            </li>
          )}
        </ul>
        <p className="sun-hint">
          Start times, judged by the worst light before you finish. This can’t see clouds, buildings or trees.
        </p>
      </div>
    </section>
  )
}

/** A typed number, or null when it is blank or out of range. */
function numberIn(text: string, least: number, most: number) {
  const number = Number(text)
  return text.trim() !== '' && number >= least && number <= most ? number : null
}

/** A few choices side by side, of which one is on. */
export function Switch<T extends string>({
  name,
  label,
  options,
  value,
  onChange,
}: {
  name: string
  label: string
  options: readonly (readonly [T, string, ...string[]])[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <fieldset className="sun-switch">
      <legend>{label}</legend>
      {options.map(([key, text]) => (
        <label key={key}>
          <input type="radio" name={`sun-${name}`} checked={key === value} onChange={() => onChange(key)} />
          <span>{text}</span>
        </label>
      ))}
    </fieldset>
  )
}

export function Verdict({ name, text, tone }: { name: string; text: string; tone?: string }) {
  return (
    <div data-tone={tone}>
      <dt>{name}</dt>
      <dd>{text}</dd>
    </div>
  )
}

function Answer({
  when,
  how,
  rating,
  on,
  onPick,
}: {
  when: string
  how: string
  rating: number
  on: boolean
  onPick: () => void
}) {
  return (
    <li>
      <button type="button" aria-pressed={on} onClick={onPick}>
        <strong>{when}</strong>
        <span>{how}</span>
        <em style={{ '--rating': `${Math.round(rating * 100)}%` } as CSSProperties}>{ratingWord(rating)}</em>
      </button>
    </li>
  )
}
