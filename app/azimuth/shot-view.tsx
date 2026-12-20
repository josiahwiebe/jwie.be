import { useId } from 'react'
import { Coach } from './coach'
import { css, lit, skyColours, type Colour } from './paint'
import { OUTLINES, Person } from './person'
import { EYE, paintOrder, shade, shadeBands, shadeOnSide, shadowPerFoot, type Motorhome, type Point, type Setup, type Slab } from './setup'
import { SlabView } from './slab-view'
import { turn, type Sun } from './sun'

const RAD = Math.PI / 180
/** The frame, 16:9, with the horizon a little above the middle. */
const W = 160
const H = 90
const HORIZON = 42
/** A phone's main lens, for when the photo doesn't say. */
export const USUAL_FOV = 67

const ASPHALT: Colour = [120, 120, 124]

/** A spot as the camera has it: feet to the right, feet ahead, feet off the ground. */
type Seen = { right: number; ahead: number; up: number }

/** Cuts off what's beside or behind the camera, which would otherwise come out upside down. */
function inFront(shape: Seen[]) {
  const near = 0.5
  return shape.flatMap((p, i) => {
    const next = shape[(i + 1) % shape.length]!
    const kept = p.ahead >= near ? [p] : []
    if (p.ahead < near === next.ahead < near) return kept
    const share = (near - p.ahead) / (next.ahead - p.ahead)
    return [...kept, { right: p.right + share * (next.right - p.right), ahead: near, up: p.up + share * (next.up - p.up) }]
  })
}

/**
 * Roughly what the camera sees: a person, the motorhome behind them if there is one, and where the
 * sun and shadows fall. A sketch for a clear day on flat ground.
 */
export function ShotView({ setup, sun, fov }: { setup: Setup; sun: Sun; fov: number | null }) {
  const id = useId().replace(/\W/g, '')
  const { heading, camera, person, motorhome, others = [], blocks = [] } = setup
  const solids: (Motorhome | Slab)[] = [...(motorhome ? [motorhome] : []), ...others, ...blocks]
  const spread = Math.tan(((fov ?? USUAL_FOV) / 2) * RAD)
  const [sin, cos] = [Math.sin(heading * RAD), Math.cos(heading * RAD)]

  const see = ({ x, y }: Point, up = 0): Seen => {
    const [east, north] = [x - camera.x, y - camera.y]
    return { right: east * cos - north * sin, ahead: east * sin + north * cos, up }
  }
  const project = ({ right, ahead, up }: Seen) => {
    const scale = W / 2 / spread / ahead
    return [W / 2 + right * scale, HORIZON + (EYE - up) * scale] as const
  }
  const polygon = (shape: Seen[]) =>
    inFront(shape)
      .map((p) => project(p).map((n) => n.toFixed(2)).join(','))
      .join(' ')

  const up = sun.altitude > 0
  const off = turn(heading, sun.azimuth) * RAD
  const perFoot = shadowPerFoot(sun)
  // Shadows come from outlines turned square to the sun, or side light would cast a thin line. They turn
  // the short way, so the microphone stays in the same hand.
  const way = Math.cos(off) < 0 ? -1 : 1
  const [sunSin, sunCos] = [Math.sin(sun.azimuth * RAD) * way, Math.cos(sun.azimuth * RAD) * way]
  const casters = OUTLINES.map((outline) =>
    outline.map(({ along, up }) => ({ x: person.x + along * sunCos, y: person.y - along * sunSin, up })),
  )

  const shades = shadeBands(setup, sun, person).map(([low, high]): [number, number] => [
    project(see(person, high))[1],
    // Shade from the ground up carries on down the frame.
    low > 0 ? project(see(person, low))[1] : W * 2,
  ])

  // What's all behind the camera or past one edge is left out, with room for mirrors.
  const inFrame = solids.filter((one) => {
    const corners = one.corners.map((p) => see(p))
    return (
      corners.some((p) => p.ahead > 0.5) &&
      [-1, 1].every((side) => corners.some((p) => p.right * side - p.ahead * spread < 2))
    )
  })
  const all = [...inFrame, 'person' as const]
  const drawn = paintOrder(camera, all.map((thing) => (thing === 'person' ? [person] : thing.corners))).map((i) => all[i]!)

  const sunAhead = up && Math.cos(off) > 0.05
  const sunX = W / 2 + ((Math.tan(off) / spread) * W) / 2
  const sunY = HORIZON - ((Math.tan(sun.altitude * RAD) / Math.cos(off) / spread) * W) / 2
  const sky = skyColours(sun)

  return (
    <svg className="sun-shot" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="A sketch of the light in the shot">
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={css(sky.overhead)} />
          <stop offset="1" stopColor={css(sky.horizon)} />
        </linearGradient>
        <radialGradient id={`${id}glow`}>
          <stop offset="0" stopColor="#fff6dc" stopOpacity="0.95" />
          <stop offset="0.12" stopColor="#fff1c9" stopOpacity="0.6" />
          <stop offset="1" stopColor="#ffe9b0" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width={W} height={HORIZON + 0.5} fill={`url(#${id}sky)`} />
      {sunAhead && <circle cx={sunX} cy={sunY} r={34} fill={`url(#${id}glow)`} />}
      {sunAhead && <circle cx={sunX} cy={sunY} r={2.4} fill="#fffbef" />}

      <rect y={HORIZON} width={W} height={H - HORIZON} fill={lit(ASPHALT, sun, up ? Math.sin(sun.altitude * RAD) : 0)} />
      {perFoot && (
        <g fill={lit(ASPHALT, sun, 0)}>
          {solids.flatMap((one, n) =>
            shade(one, perFoot).map((shape, i) => <polygon key={`${n} ${i}`} points={polygon(shape.map((p) => see(p)))} />),
          )}
          {casters.map((outline, i) => (
            <polygon key={i} points={polygon(outline.map((p) => see({ x: p.x + perFoot.x * p.up, y: p.y + perFoot.y * p.up })))} />
          ))}
        </g>
      )}

      {drawn.map((thing, i) =>
        thing === 'person' ? (
          <Person
            key="person"
            id={id}
            sun={sun}
            heading={heading}
            shades={shades}
            width={W}
            polygon={(outline) =>
              polygon(outline.map(({ along, up }) => see({ x: person.x + along * cos, y: person.y - along * sin }, up)))
            }
          />
        ) : 'under' in thing ? (
          <SlabView
            key={i}
            id={`${id}${i}`}
            slab={thing}
            camera={{ ...camera, up: EYE }}
            sun={sun}
            shadeOn={(side) => shadeOnSide(side, solids.filter((one) => one !== thing), sun)}
            polygon={(points) => polygon(points.map((p) => see(p, p.up)))}
          />
        ) : (
          <Coach
            key={i}
            id={`${id}${i}`}
            motorhome={thing}
            camera={{ ...camera, up: EYE }}
            sun={sun}
            person={casters}
            shaded={shadeOnSide(thing, solids.filter((one) => one !== thing), sun)}
            polygon={(points) => polygon(points.map((p) => see(p, p.up)))}
          />
        ),
      )}
    </svg>
  )
}
