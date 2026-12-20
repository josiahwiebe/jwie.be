import type { ReactNode } from 'react'
import { compassPoint, shadowFalls } from './format'
import { arrange, STILL, type Sizes } from './setup'
import { ShotView } from './shot-view'
import { normalize, turn, type Sun } from './sun'

/**
 * Checks the photo's direction against its own shadows. A phone's compass can be far out beside a
 * vehicle, and then everything that follows is wrong too, so this comes before the planning.
 */
export function Match({
  picture,
  sun,
  fov,
  sizes,
  motorhome,
  saved,
  heading,
  onTurn,
  onDone,
}: {
  picture: ReactNode
  /** The sun when the photo was taken. */
  sun: Sun
  fov: number | null
  sizes: Sizes
  motorhome: boolean
  /** The direction the phone recorded, if it did. */
  saved: number | null
  heading: number | null
  onTurn: (heading: number) => void
  onDone: () => void
}) {
  const middle = saved ?? 180
  const facing = heading ?? middle
  const by = Math.round(turn(middle, facing))
  return (
    <section className="sun-match">
      {picture}
      <div className="sun-match-sketch">
        <ShotView setup={arrange(facing, STILL, sizes, motorhome)} sun={sun} fov={fov} />
      </div>
      <div className="sun-match-ask">
        <h3>Do the shadows match your photo?</h3>
        <p>
          {saved === null
            ? 'Your photo doesn’t say which way the camera faced, but its shadows do. Drag until they fall the same way.'
            : 'Metal nearby can throw a phone’s compass off. If the shadows fall another way in your photo, drag until they match.'}
        </p>
        <output>
          Facing {Math.round(facing) % 360}° {compassPoint(facing)}, shadows {shadowFalls(facing, sun.azimuth)}
        </output>
        <div className="sun-slider sun-turns">
          <div className="sun-track" aria-hidden="true">
            {saved !== null && <span className="sun-photo-mark" style={{ left: '50%' }} />}
          </div>
          <input
            type="range"
            min={-180}
            max={180}
            value={by}
            onChange={(e) => onTurn(normalize(middle + e.target.valueAsNumber))}
            aria-label="Direction the camera faced"
            aria-valuetext={`${Math.round(facing) % 360}° ${compassPoint(facing)}, shadows ${shadowFalls(facing, sun.azimuth)}`}
          />
          <div className="sun-ticks" aria-hidden="true">
            <span>turn left</span>
            {saved !== null && <span>phone’s {Math.round(saved) % 360}°</span>}
            <span>turn right</span>
          </div>
        </div>
        <p className="sun-buttons">
          <button type="button" className="sun-main" onClick={() => (heading === null && onTurn(facing), onDone())}>
            They match
          </button>
          {saved !== null && (
            <button type="button" disabled={by === 0} onClick={() => onTurn(saved)}>
              Back to the phone’s
            </button>
          )}
        </p>
      </div>
    </section>
  )
}
