import { css, lit, type Colour } from './paint'
import { squarely, type Point, type Side, type Slab } from './setup'
import type { Spot } from './coach-shape'
import type { Sun } from './sun'

const RAD = Math.PI / 180
const CANVAS: Colour = [214, 216, 220]
const BOARD: Colour = [142, 148, 160]
const POLE: Colour = [120, 122, 128]

type Raised = Point & { up: number }

/** A tent, display or building in the shot. Anything with clear space under it stands on poles. */
export function SlabView({
  id,
  slab,
  camera,
  sun,
  shadeOn,
  polygon,
}: {
  id: string
  slab: Slab
  camera: Raised
  sun: Sun
  /** The shade other things throw on one of its sides. */
  shadeOn: (side: Side) => Spot[][]
  polygon: (points: Raised[]) => string
}) {
  const { corners, under, tall } = slab
  const colour = under > 0 ? CANVAS : BOARD
  const level = (up: number) => corners.map((c) => ({ ...c, up }))
  const middle = { x: (corners[0].x + corners[2].x) / 2, y: (corners[0].y + corners[2].y) / 2 }

  const sides = corners.flatMap((a, i) => {
    const b = corners[(i + 1) % 4]!
    const long = Math.hypot(b.x - a.x, b.y - a.y)
    const along = { x: (b.x - a.x) / long, y: (b.y - a.y) / long }
    // Outward is away from the middle.
    const way = along.y * (a.x - middle.x) - along.x * (a.y - middle.y) > 0 ? 1 : -1
    const out = { x: along.y * way, y: -along.x * way }
    if (out.x * (camera.x - a.x) + out.y * (camera.y - a.y) <= 0) return []
    const facing = Math.atan2(out.x, out.y) / RAD
    const side: Side = { corners: [a, b, b, a], facing, nose: Math.atan2(along.x, along.y) / RAD, long }
    const at = ({ along: feet, up }: Spot) => ({ x: a.x + along.x * feet, y: a.y + along.y * feet, up })
    return [{ i, facing, shade: shadeOn(side).map((shape) => shape.map(at)), shape: [{ ...a, up: under }, { ...a, up: tall }, { ...b, up: tall }, { ...b, up: under }] }]
  })

  return (
    <>
      {camera.up < under && <polygon points={polygon(level(under))} fill={lit(colour, sun, 0)} />}
      {under > 0 &&
        corners.map((c, i) => {
          const away = Math.hypot(c.x - camera.x, c.y - camera.y) || 1
          const [dx, dy] = [((c.y - camera.y) / away) * 0.12, (-(c.x - camera.x) / away) * 0.12]
          const pole = [[-1, 0], [-1, under], [1, under], [1, 0]].map(([s, up]) => ({ x: c.x + dx * s!, y: c.y + dy * s!, up: up! }))
          return <polygon key={i} points={polygon(pole)} fill={lit(POLE, sun, 0.3)} />
        })}
      {sides.map(({ i, facing, shape, shade }) => (
        <g key={i}>
          <polygon points={polygon(shape)} fill={lit(colour, sun, squarely(sun, facing))} />
          {shade.length > 0 && (
            <>
              <clipPath id={`${id}face${i}`}>
                <polygon points={polygon(shape)} />
              </clipPath>
              <g clipPath={`url(#${id}face${i})`} fill={css([20, 22, 31])} opacity={0.42}>
                {shade.map((points, n) => (
                  <polygon key={n} points={polygon(points)} />
                ))}
              </g>
            </>
          )}
        </g>
      ))}
      {camera.up > tall && <polygon points={polygon(level(tall))} fill={lit(colour, sun, sun.altitude > 0 ? Math.sin(sun.altitude * RAD) : 0)} />}
    </>
  )
}
