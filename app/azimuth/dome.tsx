import { Fragment, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { circle, coachShape, type Spot } from './coach-shape'
import { compassPoint, formatMinute } from './format'
import { css, lit, skyColours, type Colour } from './paint'
import { FIGURE } from './person'
import { holdStill } from './plan'
import { PERSON, shade, shadowPerFoot, stand, type Motorhome, type Point, type Setup } from './setup'
import { follow, normalize, type Day, type Sun } from './sun'

const RAD = Math.PI / 180
/** The dome's radius in the drawing. */
const R = 100
/** How far the view can tip, in degrees above the horizon. */
const TILT = [10, 42] as const
const HEIGHT = 182

/** East, north and up. */
type Spot3 = readonly [number, number, number]

const PAINT: Colour = [186, 190, 198]
const DARK: Colour = [50, 53, 62]
const ASPHALT: Colour = [120, 120, 124]

const onSphere = (sun: Sun): Spot3 => {
  const level = Math.cos(sun.altitude * RAD) * R
  return [Math.sin(sun.azimuth * RAD) * level, Math.cos(sun.azimuth * RAD) * level, Math.sin(sun.altitude * RAD) * R]
}

/**
 * The shoot under a dome of sky, with the sun's path over it. Drag the view to turn it, or the sun to
 * change the time. The sky is far away, so the things on the ground are drawn much larger than scale.
 */
export function Dome({
  day,
  minute,
  sun,
  setup,
  fov,
  onMinute,
}: {
  day: Day
  minute: number
  sun: Sun
  /** Null until the camera has a direction. */
  setup: Setup | null
  fov: number
  onMinute: (minute: number) => void
}) {
  const id = useId().replace(/\W/g, '')
  // Starts behind the camera and off to one side, so it's a step back from the shot.
  const [view, setView] = useState(() => ({ turn: normalize((setup?.heading ?? 0) + 32), tilt: 24 }))
  const grab = useRef({ x: 0, y: 0, ...view })
  const [sinT, cosT] = [Math.sin(view.turn * RAD), Math.cos(view.turn * RAD)]
  const [sinE, cosE] = [Math.sin(view.tilt * RAD), Math.cos(view.tilt * RAD)]

  const project = ([x, y, up]: Spot3) => [x * cosT - y * sinT, -((x * sinT + y * cosT) * sinE + up * cosE)] as const
  /** How near the viewer something is. The middle of the dome is 0. */
  const near = ([x, y, up]: Spot3) => up * sinE - (x * sinT + y * cosT) * cosE
  const points = (shape: Spot3[]) => shape.map((p) => project(p).map((n) => n.toFixed(2)).join(',')).join(' ')
  const path = (line: Spot3[]) => `M${line.map((p) => project(p).map((n) => n.toFixed(2)).join(' ')).join(' L')}`
  const centre = (p: Spot3) => {
    const [cx, cy] = project(p)
    return { cx, cy }
  }

  // ---- the things on the ground, sized to fill most of it
  const reach = setup ? Math.max(...[setup.camera, ...(setup.motorhome?.corners ?? [])].map((p) => Math.hypot(p.x, p.y))) : 20
  const scale = (R * 0.76) / reach
  const ground = ({ x, y }: Point, up = 0): Spot3 => [x * scale, y * scale, up * scale]
  const person = setup?.person ?? { x: 0, y: 0 }

  const up = sun.altitude > 0
  const place = onSphere(sun)
  const perFoot = shadowPerFoot(sun)
  const sky = skyColours(sun)
  const rim = `M${-R} 0 A${R} ${R} 0 0 1 ${R} 0 A${R} ${R * sinE} 0 0 1 ${-R} 0 Z`

  /** Runs of a line on the dome that are behind its middle, or in front of it. */
  const split = (line: Spot3[], front: boolean) => {
    const runs: Spot3[][] = []
    let run: Spot3[] = []
    for (const p of line) {
      if (near(p) >= 0 === front) run.push(p)
      else if (run.length) {
        // One point over the edge, so the two halves meet.
        runs.push([...run, p])
        run = []
      }
    }
    if (run.length) runs.push(run)
    return runs.filter((r) => r.length > 1)
  }
  const rings = [30, 60].map((altitude) =>
    Array.from({ length: 73 }, (_, i) => onSphere({ azimuth: i * 5, altitude, trueAltitude: altitude })),
  )
  const arc = day.suns.filter((s, m) => m % 10 === 0 && s.altitude >= 0).map(onSphere)
  const hours = day.suns.flatMap((s, m) => (m % 60 === 0 && m < 1440 && s.altitude > 2 ? [{ hour: m / 60, at: onSphere(s) }] : []))

  const onSky = (front: boolean) => (
    <g opacity={front ? 1 : 0.8}>
      {rings.flatMap((ring, i) =>
        split(ring, front).map((run, j) => <path key={`${i} ${j}`} className="sun-dome-ring" d={path(run)} opacity={front ? 0.25 : 0.5} />),
      )}
      {split(arc, front).map((run, i) => (
        <path key={i} className="sun-dome-path" d={path(run)} />
      ))}
      {hours
        .filter((h) => near(h.at) >= 0 === front)
        .map(({ hour, at }) => {
          const [x, y] = project(at)
          // Labels sit just inside the path, so they don't cross the edge of the dome.
          const [inX, inY] = [-x, -20 - y]
          const nudge = 9 / Math.hypot(inX, inY)
          return (
            <g key={hour}>
              <circle className="sun-dome-hour" cx={x} cy={y} r={1.1} />
              {hour % 3 === 0 && (
                <text x={x + inX * nudge * 1.5} y={y + inY * nudge}>
                  {hour === 12 ? 'noon' : formatMinute(hour * 60).replace(':00', '')}
                </text>
              )}
            </g>
          )
        })}
      {up && near(place) >= 0 === front && (
        <>
          <circle {...centre(place)} r={16} fill={`url(#${id}glow)`} />
          <circle className="sun-dome-disc" {...centre(place)} r={5} />
        </>
      )}
    </g>
  )

  // ---- dragging
  const inDrawing = (e: PointerEvent<SVGElement>) => {
    const svg = e.currentTarget.ownerSVGElement ?? (e.currentTarget as SVGSVGElement)
    const at = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse())
    return [at.x, at.y] as const
  }
  const tip = (tilt: number) => Math.min(TILT[1], Math.max(TILT[0], tilt))
  const things = setup
    ? [
        ...(setup.motorhome ? [{ at: ground({ x: 0, y: 0 }), draw: <Fragment key="coach">{coach(setup.motorhome)}</Fragment> }] : []),
        { at: ground(person), draw: <Fragment key="person">{presenter()}</Fragment> },
        { at: ground(setup.camera), draw: <Fragment key="camera">{tripod(setup.camera)}</Fragment> },
      ]
    : [{ at: ground(person), draw: <Fragment key="person">{presenter()}</Fragment> }]
  // What's further away goes first. These stand on the ground, so only that decides it.
  things.sort((a, b) => near(a.at) - near(b.at))

  return (
    <svg
      ref={holdStill}
      className="sun-dome"
      // The same size at any tilt, with the dome in the middle of it.
      viewBox={`-118 ${((R * sinE - R - HEIGHT) / 2).toFixed(2)} 236 ${HEIGHT}`}
      role="img"
      tabIndex={0}
      aria-label={`The shoot under a dome of sky. The sun is ${up ? `in the ${compassPoint(sun.azimuth)}, ${Math.round(sun.altitude)}° up` : 'below the horizon'}. Arrow keys turn the view.`}
      onKeyDown={(e: KeyboardEvent) => {
        const step = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key]
        if (!step) return
        e.preventDefault()
        setView((v) => ({ turn: normalize(v.turn + step[0]!), tilt: tip(v.tilt + step[1]!) }))
      }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        grab.current = { x: e.clientX, y: e.clientY, ...view }
      }}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
        const { x, y, turn, tilt } = grab.current
        setView({ turn: normalize(turn - (e.clientX - x) * 0.5), tilt: tip(tilt + (e.clientY - y) * 0.25) })
      }}
    >
      <defs>
        <linearGradient id={`${id}sky`} gradientUnits="userSpaceOnUse" x1="0" y1={-R} x2="0" y2="0">
          <stop offset="0" stopColor={css(sky.overhead)} />
          <stop offset="1" stopColor={css(sky.horizon)} />
        </linearGradient>
        <radialGradient id={`${id}glow`}>
          <stop offset="0" stopColor="#fff3cf" stopOpacity="0.95" />
          <stop offset="1" stopColor="#ffe3a0" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${id}ground`}>
          <ellipse rx={R} ry={R * sinE} />
        </clipPath>
      </defs>

      <path d={rim} fill={`url(#${id}sky)`} />
      {onSky(false)}

      <ellipse rx={R} ry={R * sinE} fill={lit(ASPHALT, sun, up ? Math.sin(sun.altitude * RAD) : 0)} />
      <g clipPath={`url(#${id}ground)`}>
        {setup && (
          <polygon
            className="sun-view"
            points={points([
              ground(setup.camera),
              ...[-fov / 2, 0, fov / 2].map((angle): Spot3 => {
                const [from, direction] = [ground(setup.camera), (setup.heading + angle) * RAD]
                return [from[0] + Math.sin(direction) * R * 2, from[1] + Math.cos(direction) * R * 2, 0]
              }),
            ])}
          />
        )}
        {perFoot && (
          <g fill={lit(ASPHALT, sun, 0)} stroke={lit(ASPHALT, sun, 0)} strokeLinecap="round">
            {setup?.motorhome &&
              shade(setup.motorhome, perFoot).map((shape, i) => <polygon key={i} stroke="none" points={points(shape.map((p) => ground(p)))} />)}
            <path
              d={path([ground(person), ground({ x: person.x + perFoot.x * PERSON, y: person.y + perFoot.y * PERSON })])}
              strokeWidth={1.3 * scale * Math.max(sinE, 0.4)}
            />
          </g>
        )}
      </g>
      {(['N', 'E', 'S', 'W'] as const).map((name, i) => {
        const [x, y] = project([Math.sin(i * 90 * RAD) * R * 0.9, Math.cos(i * 90 * RAD) * R * 0.9, 0])
        return (
          <text key={name} className="sun-dome-compass" x={x} y={y}>
            {name}
          </text>
        )
      })}

      {/* the sun's direction along the ground, and its height above it */}
      {up && (
        <>
          <path className="sun-dome-drop" d={path([[0, 0, 0], [place[0], place[1], 0], place])} />
          <path className="sun-dome-ray" d={path([place, ground(person, PERSON * 0.8)])} />
        </>
      )}

      {things.map((thing) => thing.draw)}
      {onSky(true)}
      <path className="sun-dome-edge" d={rim} />
      {up && (
            <circle
          className="sun-dome-sun"
          {...centre(place)}
          r={14}
          onPointerDown={(e) => {
            e.stopPropagation()
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
            e.stopPropagation()
            const [x, y] = inDrawing(e)
            // The front and back of the path can cross in the drawing, so only look near the time shown.
            let best = { minute, away: Infinity }
            for (let m = Math.max(0, minute - 100); m <= Math.min(1439, minute + 100); m++) {
              const s = day.suns[m]!
              if (s.altitude <= 0) continue
              const [sx, sy] = project(onSphere(s))
              const away = Math.hypot(sx - x, sy - y)
              if (away < best.away) best = { minute: m, away }
            }
            if (best.minute !== minute) onMinute(best.minute)
          }}
            />
      )}
    </svg>
  )

  function coach(motorhome: Motorhome) {
    const { outline, taper, wheels, body, cab } = coachShape(motorhome.long, motorhome.tall)
    const at = ({ along, up: height }: Spot, side: 0 | 1) => {
      const inward = follow(along, taper)
      return ground(stand(motorhome, along, side ? 1 - inward : inward), height)
    }
    const flat = (azimuth: number) => [Math.sin(azimuth * RAD), Math.cos(azimuth * RAD)] as const
    const [forward, out] = [flat(motorhome.nose), flat(motorhome.facing)]
    const toSun = place.map((n) => n / R)
    const toViewer = [-sinT * cosE, -cosT * cosE, sinE]
    const dot = (a: Spot3, b: number[]) => a[0] * b[0]! + a[1] * b[1]! + a[2] * b[2]!
    const colour = (surface: Colour, normal: Spot3) => lit(surface, sun, up ? Math.max(0, dot(normal, toSun)) : 0)

    const top = [...outline.tail, ...outline.cap, ...outline.windshield, ...outline.hood]
    const faces = top.slice(1).flatMap((to, i) => {
      const from = top[i]!
      const length = Math.hypot(to.along - from.along, to.up - from.up)
      // Going over the top from tail to nose, outward is to the left of the way.
      const [ahead, rise] = [-(to.up - from.up) / length, (to.along - from.along) / length]
      const normal: Spot3 = [forward[0] * ahead, forward[1] * ahead, rise]
      if (dot(normal, toViewer) <= 0) return []
      const glass = from === outline.windshield[0]
      const shape = [at(from, 0), at(from, 1), at(to, 1), at(to, 0)]
      const fill = colour(glass ? DARK : PAINT, normal)
      return [{ away: near(shape[0]!) + near(shape[2]!), draw: <polygon key={i} points={points(shape)} fill={fill} stroke={fill} strokeWidth={0.3} /> }]
    })
    faces.sort((a, b) => a.away - b.away)

    return (
      <>
        {faces.map((face) => face.draw)}
        {([0, 1] as const).map((side) => {
          const normal: Spot3 = side ? [-out[0], -out[1], 0] : [out[0], out[1], 0]
          if (dot(normal, toViewer) <= 0) return null
          const draw = (spots: Spot[]) => points(spots.map((s) => at(s, side)))
          return (
            <g key={side}>
              {[wheels.rear, wheels.front].map((along) => (
                <polygon key={along} points={draw(circle(along, wheels.radius, wheels.radius))} fill={colour([34, 34, 37], normal)} />
              ))}
              <polygon points={draw(top)} fill={colour(PAINT, normal)} />
              <polygon points={draw([body(0.04, 0.88), body(0.98, 0.88), body(0.98, 0.5), body(0.62, 0.52), body(0.1, 0.6)])} fill={colour(DARK, normal)} />
              <polygon points={draw([cab(0.15, 0.72), cab(0.33, 0.72), cab(0.6, 0.54), cab(0.18, 0.53)])} fill={colour(DARK, normal)} />
              {[wheels.rear, wheels.front].map((along) => (
                <polygon key={along} points={draw(circle(along, wheels.radius, wheels.radius * 0.95))} fill={colour([34, 34, 37], normal)} />
              ))}
              {[wheels.rear, wheels.front].map((along) => (
                <polygon key={along} points={draw(circle(along, wheels.radius, wheels.radius * 0.5))} fill={colour([150, 153, 160], normal)} />
              ))}
            </g>
          )
        })}
      </>
    )
  }

  /** Always turned to the viewer, like a cut-out: at this size that reads best. */
  function presenter() {
    const [x, y] = project(ground(person))
    return FIGURE.map(({ colour, outline }, i) => (
      <polygon
        key={i}
        points={outline.map(({ along, up: height }) => `${(x + along * scale).toFixed(2)},${(y - height * scale * cosE).toFixed(2)}`).join(' ')}
        fill={lit(colour, sun, up ? 0.45 : 0)}
      />
    ))
  }

  function tripod(at: Point) {
    const head = ground(at, 4.6)
    const feet = [0, 120, 240].map((angle) =>
      ground({ x: at.x + Math.sin(angle * RAD) * 1.5, y: at.y + Math.cos(angle * RAD) * 1.5 }),
    )
    const [x, y] = project(head)
    return (
      <>
        {feet.map((foot, i) => (
          <path key={i} className="sun-dome-tripod" d={path([head, foot])} />
        ))}
        <circle className="sun-dome-camera" cx={x} cy={y} r={3} />
        <text x={x} y={y - 6.5}>
          Camera
        </text>
      </>
    )
  }
}
