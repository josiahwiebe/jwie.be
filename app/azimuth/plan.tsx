import { useRef, type PointerEvent } from 'react'
import { coachShape } from './coach-shape'
import { PERSON, reach, shade, shadowPerFoot, stand, type Mode, type Motorhome, type Moves, type Point, type Setup, type Sizes } from './setup'
import { normalize, turn, type Day, type Sun } from './sun'

const RAD = Math.PI / 180

/**
 * The shoot from above, to scale, turned so the photo was taken from the bottom of it and left and right
 * match the sketch. The blue dots drag: the camera round the person, and
 * the motorhome about its middle. With `mode` at "both", either one turns everything.
 */
export function Plan({
  photo,
  setup,
  sizes,
  day,
  sun,
  fov,
  moves,
  mode,
  onMove,
}: {
  /** The compass direction that points up. */
  photo: number
  setup: Setup
  sizes: Sizes
  day: Day
  sun: Sun
  fov: number
  moves: Moves
  mode: Mode
  onMove: (mode: Mode, degrees: number) => void
}) {
  const { heading, camera, person, motorhome } = setup
  const grab = useRef({ angle: 0, value: 0 })

  // Sized by what could be in it, not where things are now, so it never rescales during a drag.
  const extent = motorhome
    ? Math.max(Math.hypot(sizes.long, sizes.deep) / 2, sizes.deep / 2 + sizes.person + sizes.camera)
    : sizes.camera
  const ring = extent * 1.16
  const half = extent * 1.32
  const em = half / 15
  const dot = half / 22

  const [sin, cos] = [Math.sin(photo * RAD), Math.cos(photo * RAD)]
  /** Where a spot goes in the drawing, which counts down the page. */
  const on = ({ x, y }: Point) => ({ x: x * cos - y * sin, y: -(x * sin + y * cos) })
  const at = (p: Point) => {
    const { x, y } = on(p)
    return `${x.toFixed(2)} ${y.toFixed(2)}`
  }
  const shape = (points: Point[]) => points.map((p) => at(p).replace(' ', ',')).join(' ')
  const onRing = (azimuth: number) => ({ x: Math.sin(azimuth * RAD) * ring, y: Math.cos(azimuth * RAD) * ring })
  const view = (angle: number) => ({
    x: camera.x + Math.sin((heading + angle) * RAD) * sizes.camera * 1.1,
    y: camera.y + Math.cos((heading + angle) * RAD) * sizes.camera * 1.1,
  })

  const perFoot = shadowPerFoot(sun)
  const up = sun.altitude > 0
  const sunAt = onRing(sun.azimuth)
  const north = { x: 0, y: ring + em * 0.75 }
  const daytime = day.suns.filter((s, minute) => minute % 10 === 0 && s.altitude > 0)
  const nose = motorhome && {
    x: (motorhome.corners[1].x + motorhome.corners[2].x) / 2,
    y: (motorhome.corners[1].y + motorhome.corners[2].y) / 2,
  }

  const roof = motorhome && fromAbove(motorhome)

  /** Makes a dot draggable. Dragging one picks it as the thing being moved, unless everything is. */
  const draggable = (own: Mode, pivot: Point) => {
    const moving = mode === 'both' ? mode : own
    const angleOf = (e: PointerEvent<SVGElement>) => {
      const frame = e.currentTarget.ownerSVGElement!.getBoundingClientRect()
      const scale = (half * 2) / frame.width
      const x = (e.clientX - frame.left) * scale - half - on(pivot).x
      const y = (e.clientY - frame.top) * scale - half - on(pivot).y
      return normalize(Math.atan2(x, -y) / RAD)
    }
    return {
      onPointerDown: (e: PointerEvent<SVGElement>) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        grab.current = { angle: angleOf(e), value: moves[moving] }
      },
      onPointerMove: (e: PointerEvent<SVGElement>) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
        // Seen from above, a camera walking to its right goes counterclockwise.
        const by = turn(grab.current.angle, angleOf(e)) * (moving === 'camera' ? -1 : 1)
        const [least, most] = reach(moving, moves, motorhome !== null)
        const value = Math.round(grab.current.value + by)
        onMove(moving, least === -180 ? turn(0, value) : Math.min(most, Math.max(least, value)))
      },
    }
  }

  return (
    <svg ref={holdStill} className="sun-plan-view" viewBox={`${-half} ${-half} ${half * 2} ${half * 2}`} fontSize={em} aria-hidden="true">
      <circle className="sun-ring" r={ring} />
      {daytime.length > 1 && <path className="sun-path" d={`M${daytime.map((s) => at(onRing(s.azimuth))).join(' L')}`} />}
      <text className="sun-north" {...on(north)}>
        N
      </text>

      {perFoot && (
        <g className="sun-shaded">
          {motorhome && shade(motorhome, perFoot).map((ground, i) => <polygon key={i} points={shape(ground)} />)}
          <path d={`M${at(person)} L${at({ x: person.x + perFoot.x * PERSON, y: person.y + perFoot.y * PERSON })}`} strokeWidth={1.5} />
        </g>
      )}
      {up && <path className="sun-ray" d={`M${at(sunAt)} L${at(person)}`} />}
      <path className="sun-view" d={`M${at(camera)} L${at(view(-fov / 2))} L${at(view(fov / 2))} Z`} />

      {motorhome && nose && roof && (
        <>
          <polygon className="sun-coach" points={shape(roof.body)} />
          <polygon className="sun-glass" points={shape(roof.windshield)} />
          <path
            className={Math.abs(turn(motorhome.facing, sun.azimuth)) < 90 && up ? 'sun-side lit' : 'sun-side'}
            d={`M${at(stand(motorhome, 0.6, 0))} L${at(stand(motorhome, roof.cab, 0))}`}
          />
          <text transform={`translate(${at(stand(motorhome, roof.cab / 2, 0.5))}) rotate(${upright(motorhome.nose - photo - 90)})`}>Motorhome</text>
        </>
      )}
      <circle className="sun-you" {...centre(on(person))} r={dot * 0.8} />
      <circle className={up ? 'sun-disc' : 'sun-disc down'} {...centre(on(sunAt))} r={dot * 1.2} />

      {nose && (
        <g className="sun-grip" data-on={mode !== 'camera' || undefined} {...draggable('motorhome', { x: 0, y: 0 })}>
          <circle className="sun-hit" {...centre(on(nose))} r={dot * 2.4} />
          <circle className="sun-halo" {...centre(on(nose))} r={dot * 1.75} />
          <circle {...centre(on(nose))} r={dot} />
        </g>
      )}
      <g className="sun-grip" data-on={mode !== 'motorhome' || undefined} {...draggable('camera', person)}>
        <circle className="sun-hit" {...centre(on(camera))} r={dot * 2.4} />
        <circle className="sun-halo" {...centre(on(camera))} r={dot * 1.75} />
        <circle {...centre(on(camera))} r={dot} />
      </g>
      <text x={on(camera).x} y={on(camera).y + em * 1.6}>
        Camera
      </text>

      <path className="sun-scale" d={`M${-half + em} ${half - em} h10`} />
      <text className="sun-scale-text" x={-half + em} y={half - em * 1.8}>
        10 ft
      </text>
    </svg>
  )
}

/**
 * A `ref` for a drawing with parts to drag. It keeps a finger on one of them from scrolling the page,
 * which `touch-action` can't be relied on for inside a drawing.
 */
export function holdStill(drawing: Element | null) {
  if (!drawing) return
  const hold = (e: Event) => {
    if ((e.target as Element).closest('.sun-grip, .sun-dome-sun, .sun-booth-thing, .sun-booth-mark')) e.preventDefault()
  }
  // Not passive, as React's own touch handlers are, or it couldn't stop the scroll.
  drawing.addEventListener('touchstart', hold, { passive: false })
  return () => drawing.removeEventListener('touchstart', hold)
}

/** The motorhome's outline from above: square at the tail, narrowing round the hood. */
export function fromAbove(motorhome: Motorhome) {
  const { cab, taper } = coachShape(motorhome.long, motorhome.tall)
  const along = (share: number) => cab(share, 0).along
  const glass = [[along(0.34), 0.07], [along(0.68), 0.12]] as const
  const both = (points: readonly (readonly [number, number])[]) => [
    ...points.map(([a, across]) => stand(motorhome, a, across)),
    ...points.map(([a, across]) => stand(motorhome, a, 1 - across)).reverse(),
  ]
  return { body: both(taper), windshield: both(glass), cab: along(0) }
}

const centre = ({ x, y }: Point) => ({ cx: x.toFixed(2), cy: y.toFixed(2) })

/** Turns a label's angle so it never reads upside down. */
export const upright = (angle: number) => {
  const a = turn(0, angle)
  return a > 90 ? a - 180 : a <= -90 ? a + 180 : a
}
