import { Fragment } from 'react'
import { circle, coachShape, rounded, type Spot } from './coach-shape'
import { css, lit, skyColours, type Colour } from './paint'
import { shadowPerFoot, stand, type Motorhome, type Point } from './setup'
import type { Sun } from './sun'

const RAD = Math.PI / 180

const PAINT: Colour = [186, 190, 198]
const PLASTIC: Colour = [46, 48, 54]
const RUBBER: Colour = [34, 34, 37]
const ALLOY: Colour = [150, 153, 160]

const box = (from: Spot, to: Spot): Spot[] => [
  { along: from.along, up: to.up },
  to,
  { along: to.along, up: from.up },
  from,
]

/**
 * The motorhome in the shot, in perspective. `polygon` draws a shape given as spots on the ground
 * and heights. The filmed side is flat; the roof, windshield, hood and tail run across from it.
 */
export function Coach({
  id,
  motorhome,
  camera,
  sun,
  person,
  shaded,
  polygon,
}: {
  id: string
  motorhome: Motorhome
  camera: Point & { up: number }
  sun: Sun
  /** The person's outlines, square to the sun, for their shadow on the side. */
  person: (Point & { up: number })[][]
  /** Shade from other motorhomes on the filmed side. */
  shaded: Spot[][]
  polygon: (points: (Point & { up: number })[]) => string
}) {
  const { long, tall, facing, nose, doorSide } = motorhome
  const shape = coachShape(long, tall)
  const { body, cab, outline, wheels } = shape

  const at = ({ along, up }: Spot, across = 0) => ({ ...stand(motorhome, along, across), up })
  const side = (spots: Spot[]) => polygon(spots.map((s) => at(s)))
  /** A thin line along the side, drawn as a shape so it thins with distance. */
  const line = (from: Spot, to: Spot, width = 0.05) => {
    const length = Math.hypot(to.along - from.along, to.up - from.up)
    const [a, u] = [(-(to.up - from.up) / length) * width, ((to.along - from.along) / length) * width]
    return side([from, to, { along: to.along + a, up: to.up + u }, { along: from.along + a, up: from.up + u }])
  }

  // Directions as east, north and up, to see what faces the sun and the camera.
  const flat = (azimuth: number) => [Math.sin(azimuth * RAD), Math.cos(azimuth * RAD)] as const
  const [forward, out] = [flat(nose), flat(facing)]
  const level = Math.cos(sun.altitude * RAD)
  const toSun = [level * Math.sin(sun.azimuth * RAD), level * Math.cos(sun.azimuth * RAD), Math.sin(sun.altitude * RAD)] as const
  const sunny = (east: number, north: number, up: number) =>
    sun.altitude > 0 ? Math.max(0, east * toSun[0] + north * toSun[1] + up * toSun[2]) : 0
  const sideSun = sunny(out[0], out[1], 0)
  const corner = stand(motorhome, 0, 0)
  /** How far something is out in front of the side. */
  const outFrom = (p: Point) => out[0] * (p.x - corner.x) + out[1] * (p.y - corner.y)

  const sky = skyColours(sun)
  const tint = (colour: Colour, by: number) => colour.map((c) => c * by) as unknown as Colour
  const glass = (facingSun: number) => ({
    top: css(tint(sky.overhead, 0.5)),
    middle: lit([44, 49, 60], sun, facingSun * 0.35),
    low: lit([66, 68, 74], sun, facingSun * 0.35),
  })

  // ---- what runs across the width: each edge of the side view, pulled over to the far side
  const runs: { kind: 'paint' | 'glass' | 'under' | 'front' | 'rear'; from: Spot; to: Spot }[] = []
  const top = [...outline.tail, ...outline.cap, ...outline.windshield, ...outline.hood]
  top.slice(1).forEach((to, i) => {
    const from = top[i]!
    const past = outline.tail.length + outline.cap.length
    const kind =
      i === 0 ? 'rear' : i + 1 === past ? 'under' : i === past ? 'glass' : i >= top.length - 4 ? 'front' : 'paint'
    runs.push({ kind, from, to })
  })
  const across = runs.flatMap((run) => {
    const length = Math.hypot(run.to.along - run.from.along, run.to.up - run.from.up)
    // Going over the top from tail to nose, outward is to the left of the way.
    const [ahead, up] = [-(run.to.up - run.from.up) / length, (run.to.along - run.from.along) / length]
    const normal = [forward[0] * ahead, forward[1] * ahead, up] as const
    const [near, far] = [at(run.from), at(run.to, 1)]
    const seen = normal[0] * (camera.x - near.x) + normal[1] * (camera.y - near.y) + normal[2] * (camera.up - near.up)
    if (seen <= 0) return []
    const middle = { x: (near.x + far.x) / 2, y: (near.y + far.y) / 2 }
    return [{ ...run, light: sunny(...normal), away: Math.hypot(middle.x - camera.x, middle.y - camera.y) }]
  })
  across.sort((a, b) => b.away - a.away)
  /** A patch on one of those: 0 to 1 across the width, and 0 to 1 along the edge. */
  const patch = (run: { from: Spot; to: Spot }, a: number, b: number, low: number, high: number) => {
    const on = (t: number) => ({
      along: run.from.along + (run.to.along - run.from.along) * t,
      up: run.from.up + (run.to.up - run.from.up) * t,
    })
    return polygon([at(on(low), a), at(on(low), b), at(on(high), b), at(on(high), a)])
  }

  // ---- the side
  const { rear, front, radius } = wheels
  const sill = tall * 0.15
  const arch = (along: number) => circle(along, radius, radius * 1.24, 12, 168)
  const panel = [...top, ...arch(front), ...arch(rear)]
  const roofline = [...outline.tail.slice(2), ...outline.cap]

  // What stands out from the side throws a little shade down it.
  const perFoot = shadowPerFoot(sun)
  const wall = perFoot ? out[0] * perFoot.x + out[1] * perFoot.y : 0
  const overhang = wall < -0.05 ? Math.min(tall * 0.3, 0.45 / -wall) : 0

  const window = (corners: Spot[], radius = 0.28) => <polygon points={side(rounded(corners, radius))} fill={`url(#${id}glass)`} />
  const gap = lit([96, 98, 104], sun, sideSun)

  return (
    <>
      <defs>
        {[
          ['glass', glass(sideSun)],
          ['shield', glass(across.find((run) => run.kind === 'glass')?.light ?? 0)],
        ].map(([name, colours]) => {
          const { top, middle, low } = colours as ReturnType<typeof glass>
          return (
            <linearGradient key={name as string} id={`${id}${name as string}`} x1="0" y1="0" x2="0.25" y2="1">
              <stop offset="0" stopColor={top} />
              <stop offset="0.55" stopColor={middle} />
              <stop offset="1" stopColor={low} />
            </linearGradient>
          )
        })}
        {/* Bright sky on the upper curve of the side, the dark of the ground on the lower. */}
        <linearGradient id={`${id}sheen`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.22" />
          <stop offset="0.3" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.62" stopColor="#10131c" stopOpacity="0" />
          <stop offset="1" stopColor="#10131c" stopOpacity="0.26" />
        </linearGradient>
        <clipPath id={`${id}side`}>
          <polygon points={side(panel)} />
        </clipPath>
      </defs>

      {/* underneath, with the far wheels in it */}
      <polygon points={side([{ along: 0.4, up: sill + 0.15 }, { along: long - 0.5, up: sill + 0.15 }, { along: long - 1.2, up: 0.95 }, { along: 1.4, up: 0.95 }])} fill="#0f1014" />
      {[rear, front].map((along) => (
        <polygon key={along} points={polygon(circle(along, radius, radius).map((s) => at(s, 0.9)))} fill="#131317" />
      ))}

      {across.map((run, i) => (
        <Fragment key={i}>
          <polygon
            points={patch(run, 0, 1, 0, 1)}
            fill={
              run.kind === 'glass' ? `url(#${id}shield)` : run.kind === 'under' ? lit(PLASTIC, sun, 0) : lit(PAINT, sun, run.light)
            }
            // Same colour along the joins, so no light shows between neighbours.
            stroke={run.kind === 'glass' || run.kind === 'under' ? 'none' : lit(PAINT, sun, run.light)}
            strokeWidth={0.15}
          />
          {run.kind === 'glass' && (
            <>
              <polygon points={patch(run, 0, 0.05, 0, 1)} fill={lit(PLASTIC, sun, run.light)} />
              <polygon points={patch(run, 0.95, 1, 0, 1)} fill={lit(PLASTIC, sun, run.light)} />
              <polygon points={patch(run, 0.05, 0.95, 0.94, 1)} fill={lit(PLASTIC, sun, run.light)} />
            </>
          )}
          {run.kind === 'rear' && (
            <>
              <polygon points={patch(run, 0.2, 0.8, 0.6, 0.86)} fill={`url(#${id}glass)`} />
              <polygon points={patch(run, 0, 1, 0, 0.1)} fill={lit(PLASTIC, sun, run.light)} />
              <polygon points={patch(run, 0.04, 0.1, 0.2, 0.36)} fill={lit([190, 40, 34], sun, run.light)} />
              <polygon points={patch(run, 0.9, 0.96, 0.2, 0.36)} fill={lit([190, 40, 34], sun, run.light)} />
              <polygon points={patch(run, 0.4, 0.6, 0.2, 0.28)} fill={lit(PLASTIC, sun, run.light)} />
            </>
          )}
          {run.kind === 'front' && run.to === outline.hood[2] && (
            <>
              <polygon points={patch(run, 0.26, 0.74, 0.05, 1)} fill={lit(RUBBER, sun, run.light)} />
              <polygon points={patch(run, 0.28, 0.72, 0.4, 0.5)} fill={lit(ALLOY, sun, run.light)} />
              <polygon points={patch(run, 0.02, 0.2, 0.15, 0.8)} fill={lit([236, 240, 246], sun, run.light)} />
              <polygon points={patch(run, 0.8, 0.98, 0.15, 0.8)} fill={lit([236, 240, 246], sun, run.light)} />
            </>
          )}
          {run.kind === 'front' && run.to === outline.hood[3] && (
            <polygon points={patch(run, 0.26, 0.74, 0, 0.45)} fill={lit(RUBBER, sun, run.light)} />
          )}
          {run.kind === 'front' && run.to === outline.hood[4] && (
            <polygon points={patch(run, 0, 1, 0, 1)} fill={lit(PLASTIC, sun, run.light)} />
          )}
        </Fragment>
      ))}

      {/* on the roof */}
      {[
        [0.3, 0.54, 0.75],
        [0.68, 0.76, 0.3],
      ].map(([from, to, height]) => (
        <polygon
          key={from}
          fill={lit(PLASTIC, sun, sideSun)}
          points={polygon(
            [
              [body(from!, 1).along, 0],
              [body(from!, 1).along + 0.35, height!],
              [body(to!, 1).along - 0.6, height!],
              [body(to!, 1).along, 0],
            ].map(([along, up]) => at({ along: along!, up: tall + up! }, 0.35)),
          )}
        />
      ))}

      {outFrom(camera) > 0 && (
        <>
          {/* wheels, under the edge of the arches */}
          {[rear, front].map((along) => (
            <Fragment key={along}>
              <polygon points={side(circle(along, radius, radius * 1.22))} fill="#0c0d10" />
              <polygon points={side(circle(along, radius, radius))} fill={lit(RUBBER, sun, sideSun)} />
              <polygon points={side(circle(along, radius, radius * 0.66))} fill={lit(ALLOY, sun, sideSun)} />
              <polygon points={side(circle(along, radius, radius * 0.58))} fill={lit([70, 72, 78], sun, sideSun)} />
              {[0, 1, 2, 3, 4].map((spoke) => {
                const turn = (90 + spoke * 72) * RAD
                const rim = (angle: number, r: number) => ({ along: along + Math.cos(turn + angle) * radius * r, up: radius + Math.sin(turn + angle) * radius * r })
                return (
                  <polygon
                    key={spoke}
                    points={side([rim(-0.5, 0.16), rim(-0.17, 0.6), rim(0.17, 0.6), rim(0.5, 0.16)])}
                    fill={lit(ALLOY, sun, sideSun)}
                  />
                )
              })}
              <polygon points={side(circle(along, radius, radius * 0.16))} fill={lit([100, 102, 108], sun, sideSun)} />
            </Fragment>
          ))}

          <polygon points={side(panel)} fill={lit(PAINT, sun, sideSun)} />

          {/* the dark band the windows sit in, sweeping up toward the tail */}
          <polygon
            points={side(rounded([body(0.035, 0.885), body(0.985, 0.885), body(0.985, 0.49), body(0.62, 0.51), body(0.09, 0.6)], 0.3))}
            fill={lit([58, 61, 70], sun, sideSun)}
          />
          {doorSide ? (
            <>
              {window([body(0.09, 0.85), body(0.35, 0.85), body(0.35, 0.625), body(0.115, 0.64)])}
              {window([body(0.42, 0.85), body(0.7, 0.85), body(0.7, 0.56), body(0.44, 0.6)])}
              <polygon points={line(body(0.22, 0.63), body(0.22, 0.85))} fill={lit([84, 88, 98], sun, sideSun * 0.4)} />
            </>
          ) : (
            <>
              {window([body(0.09, 0.85), body(0.26, 0.85), body(0.26, 0.635), body(0.115, 0.64)])}
              {window([body(0.34, 0.85), body(0.62, 0.85), body(0.62, 0.575), body(0.36, 0.61)])}
              {window([body(0.71, 0.83), body(0.93, 0.83), body(0.93, 0.56), body(0.72, 0.56)])}
            </>
          )}
          {/* a pale stripe through the band */}
          <polygon points={side([body(0.375, 0.885), body(0.395, 0.885), body(0.425, 0.545), body(0.405, 0.55)])} fill={lit(PAINT, sun, sideSun)} />

          {/* storage doors, rub rail and the join with the cab */}
          <polygon points={line(body(0, 0.265), cab(0.2, 0.265), 0.06)} fill={gap} />
          <polygon points={line(body(0.19, 0.265), body(0.19, 0.5))} fill={gap} />
          <polygon points={line(body(0.02, 0.5), body(0.19, 0.5))} fill={gap} />
          <polygon points={line(body(1, 0.15), body(1, 0.97))} fill={gap} />
          {[0.1, 0.62, 0.7].map((along) => (
            <polygon key={along} points={side(rounded(box(body(along, 0.19), { along: body(along, 0).along + 0.4, up: tall * 0.212 }), 0.1))} fill={lit(PLASTIC, sun, sideSun)} />
          ))}
          <polygon points={side(rounded(box(body(0.56, 0.31), body(0.65, 0.455)), 0.12))} fill={lit([170, 174, 182], sun, sideSun)} />
          <polygon points={side(rounded(box(body(0.575, 0.33), body(0.635, 0.385)), 0.06))} fill={lit(PLASTIC, sun, sideSun)} />

          {doorSide && (
            <>
              <polygon points={side(rounded(box(body(0.775, 0.17), body(0.925, 0.865)), 0.3))} fill={gap} />
              <polygon points={side(rounded(box(body(0.78, 0.177), body(0.92, 0.858)), 0.27))} fill={lit(PAINT, sun, sideSun)} />
              <polygon points={side(rounded([body(0.78, 0.858), body(0.92, 0.858), body(0.92, 0.497), body(0.78, 0.503)], 0.2))} fill={lit([58, 61, 70], sun, sideSun)} />
              {window(box(body(0.8, 0.57), body(0.9, 0.83)), 0.2)}
              <polygon points={side(rounded(box(body(0.79, 0.44), { along: body(0.79, 0).along + 0.32, up: tall * 0.535 }), 0.1))} fill={lit(RUBBER, sun, sideSun)} />
              <polygon points={side(box(body(0.765, 0.36), { along: body(0.765, 0).along + 0.1, up: tall * 0.56 }))} fill={lit(PLASTIC, sun, sideSun)} />
            </>
          )}

          {/* the cab: door, window, handle and trim */}
          <polygon points={side([cab(0.13, 0.735), cab(0.335, 0.735), cab(0.69, 0.525), cab(0.69, 0.5), cab(0.13, 0.5)])} fill={lit([50, 52, 60], sun, sideSun)} />
          {window([cab(0.17, 0.715), cab(0.33, 0.715), cab(0.53, 0.595), cab(0.555, 0.53), cab(0.19, 0.53)], 0.16)}
          <polygon points={line(cab(0.44, 0.53), cab(0.4, 0.675), 0.07)} fill={lit(PLASTIC, sun, sideSun)} />
          <polygon points={line(cab(0.13, 0.17), cab(0.13, 0.735))} fill={gap} />
          <polygon points={line(cab(0.46, 0.33), cab(0.56, 0.5))} fill={gap} />
          <polygon points={line(cab(0.44, 0.17), cab(0.46, 0.33))} fill={gap} />
          <polygon points={line(cab(0.13, 0.345), cab(0.46, 0.345), 0.04)} fill={gap} />
          <polygon points={side(rounded(box(cab(0.17, 0.452), cab(0.27, 0.478)), 0.08))} fill={lit(RUBBER, sun, sideSun)} />
          <polygon points={side(rounded([cab(0.85, 0.452), cab(0.935, 0.432), cab(0.972, 0.35), cab(0.9, 0.375)], 0.1))} fill={lit([232, 236, 242], sun, sideSun)} />
          <polygon points={side(rounded([cab(0.85, 0.44), cab(0.885, 0.44), cab(0.915, 0.38), cab(0.895, 0.378)], 0.05))} fill={lit([222, 120, 44], sun, sideSun)} />
          <polygon points={side([cab(0.955, 0.24), cab(1, 0.23), cab(0.985, 0.15), cab(0.94, 0.15)])} fill={lit(PLASTIC, sun, sideSun)} />
          <polygon points={side(rounded(box(body(0, 0.33), { along: 0.22, up: tall * 0.42 }), 0.06))} fill={lit([190, 40, 34], sun, sideSun)} />

          {/* awning */}
          {doorSide && (
            <>
              {overhang > 0 && (
                <polygon points={side(box({ along: body(0.12, 0).along, up: tall * 0.905 - overhang }, body(0.97, 0.905)))} fill="#14161f" fillOpacity={0.3} />
              )}
              <polygon points={side(rounded(box(body(0.12, 0.905), body(0.97, 0.965)), 0.12))} fill={lit(PLASTIC, sun, sideSun)} />
              <polygon points={line(body(0.125, 0.947), body(0.965, 0.947), 0.06)} fill={lit([112, 115, 124], sun, sideSun)} />
            </>
          )}

          <polygon points={side(panel)} fill={`url(#${id}sheen)`} />
          {/* the edge of the roof catches the light */}
          {roofline.slice(1).map((to, i) => (
            <polygon key={i} points={line(to, roofline[i]!, 0.07)} fill={lit([250, 251, 253], sun, sunny(out[0] * 0.7, out[1] * 0.7, 0.7))} />
          ))}
          {/* mirror */}
          <polygon points={side(rounded(box(cab(0.6, 0.5), cab(0.675, 0.635)), 0.16))} fill={lit(RUBBER, sun, sideSun)} />
          <polygon points={side(rounded(box(cab(0.612, 0.5), cab(0.663, 0.535)), 0.08))} fill={lit(PAINT, sun, sideSun)} />

          {shaded.length > 0 && (
            <g clipPath={`url(#${id}side)`} fill="#14161f" opacity={0.42}>
              {shaded.map((shape, i) => (
                <polygon key={i} points={side(shape)} />
              ))}
            </g>
          )}
          {perFoot && wall < -0.05 && person.length > 0 && outFrom(person[0]![0]!) > 0 && (
            // The shapes overlap, so the group is see-through and not each of them.
            <g clipPath={`url(#${id}side)`} fill="#14161f" opacity={0.42}>
              {person.map((outline, i) => (
                <polygon
                  key={i}
                  points={polygon(
                    outline.map((p) => {
                      // Each foot down moves the shadow `perFoot`, so this is how far down it meets the side.
                      const drop = -outFrom(p) / wall
                      return { x: p.x + perFoot.x * drop, y: p.y + perFoot.y * drop, up: p.up - drop }
                    }),
                  )}
                />
              ))}
            </g>
          )}
        </>
      )}
    </>
  )
}
