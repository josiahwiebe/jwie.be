import { useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import {
  doorSun,
  doorSunThroughDay,
  EVERY,
  flip,
  freeSpot,
  hits,
  hours,
  overlap,
  parked,
  roomiest,
  sideToward,
  slabOf,
  sticksOut,
  sunOnPlan,
  TALL,
  type Block,
  type Booth,
  type Layout,
  type Vehicle,
} from './booth'
import { BoothShape, inDrawing, WallLengths } from './booth-shape'
import { compassPoint, formatMinute } from './format'
import { NumberField } from './number-field'
import { fromAbove, holdStill, upright } from './plan'
import { PERSON, shade, shadowPerFoot, stand, verdicts, type Point } from './setup'
import { ShotView, USUAL_FOV } from './shot-view'
import { dayLight, TimeSlider } from './sliders'
import { Switch, Verdict } from './stage'
import { DAY, normalize, type Day } from './sun'

const RAD = Math.PI / 180
const half = (feet: number) => Math.round(feet * 2) / 2
const points = (shape: Point[]) => shape.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')

type Grab = { what: 'move' | 'turn'; from: Point; at: Point; turn: number; moved: boolean }

/** Rearranges a booth of several motorhomes, and shows what the sun does to each arrangement. */
export default function BoothPlanner({
  booth,
  day,
  minute,
  fov,
  shared,
  onBooth,
  onMinute,
}: {
  booth: Booth
  day: Day
  minute: number
  fov: number | null
  /** Whether it came from a link, so it's what to look at first. */
  shared: boolean
  onBooth: (booth: Booth) => void
  onMinute: (minute: number) => void
}) {
  const [index, setIndex] = useState(0)
  const [picked, setPicked] = useState<string | null>(null)
  const [past, setPast] = useState<Booth[]>([])
  const [copied, setCopied] = useState(false)
  const [shaping, setShaping] = useState<'change' | 'draw' | null>(null)
  const section = useRef<HTMLElement>(null)
  useEffect(() => {
    if (shared) section.current?.scrollIntoView()
  }, [shared])
  const current = Math.min(index, booth.layouts.length - 1)
  const layout = booth.layouts[current]!
  const { vehicles, seats, blocks, camera, person } = layout
  const vehicle = vehicles.find((v) => v.id === picked)
  const block = blocks.find((b) => b.id === picked)

  /** `fresh` starts a new step to undo. A drag is one step however far it goes. */
  const save = (next: Booth, fresh = true) => {
    if (fresh) setPast((p) => [...p.slice(-30), booth])
    setCopied(false)
    onBooth(next)
  }
  const change = (changes: Partial<Layout>, fresh = true) =>
    save({ ...booth, layouts: booth.layouts.map((l, i) => (i === current ? { ...l, ...changes } : l)) }, fresh)
  const changeVehicle = (id: string, changes: Partial<Vehicle>, fresh = true) =>
    change({ vehicles: vehicles.map((v) => (v.id === id ? { ...v, ...changes } : v)) }, fresh)
  const changeBlock = (id: string, changes: Partial<Block>, fresh = true) =>
    change({ blocks: blocks.map((b) => (b.id === id ? { ...b, ...changes } : b)) }, fresh)
  const add = (kind: 'motorhome' | 'table' | 'tent' | 'display') => {
    const taken = [...vehicles, ...seats, ...blocks].map((item) => Number(item.id.replace(/\D/g, '')) || 0)
    const id = `n${Math.max(0, ...taken) + 1}`
    const room = roomiest(booth.outline)
    // A few feet apart, so two in a row don't land exactly on each other.
    const at = { x: half(room.x + (blocks.length % 5) * 3), y: half(room.y + (blocks.length % 5) * 3) }
    if (kind === 'table') change({ seats: [...seats, { id, ...at }] })
    else if (kind === 'motorhome') {
      const name = `Motorhome ${vehicles.length + 1}`
      change({ vehicles: [...vehicles, { id, name, ...freeSpot(booth.outline, layout, 25), long: 25, tall: TALL }] })
    } else {
      const made = kind === 'tent' ? { name: 'Tent', wide: 20, deep: 10, tall: 11, under: 8 } : { name: 'Display', wide: 10, deep: 2, tall: 8, under: 0 }
      change({ blocks: [...blocks, { id, ...made, ...at, turn: 0 }] })
    }
    setPicked(id)
  }

  // ---- the light. Up on the plan counts as north from here on, and the sun is turned to suit.
  const sun = sunOnPlan(day.suns[minute]!, booth.up)
  const perFoot = shadowPerFoot(sun)
  const all = vehicles.map((v) => parked(v))
  const slabs = blocks.map(slabOf)
  const solids = [...all, ...slabs]
  const heading = normalize(Math.atan2(person.x - camera.x, camera.y - person.y) / RAD)
  const setup = {
    heading,
    camera: flip(camera),
    person: flip(person),
    motorhome: null,
    others: vehicles.map((v) => sideToward(v, flip(camera))),
    blocks: slabs,
  }
  const { face, lens } = verdicts(setup, sun)
  const light = useMemo(() => dayLight(day, normalize(heading + booth.up), null), [day, heading, booth.up])

  // Looking through the whole day takes a moment, so it catches up after a drag instead of slowing it.
  const settled = useDeferredValue(booth)
  const through = useMemo(() => {
    const cache = new WeakMap<Layout, number[][]>()
    return (l: Layout, i: number) => {
      const known = cache.get(l) ?? []
      cache.set(l, known)
      return (known[i] ??= doorSunThroughDay(l, i, settled.up, day))
    }
  }, [settled.up, day])
  const settledLayout = settled.layouts[Math.min(current, settled.layouts.length - 1)]!
  // The bars run from sunrise to sunset. Near the poles there may be neither, so they run all day.
  const [rise, set] = [day.sunrises[0], day.sunsets.at(-1)]
  const [from, to] =
    rise !== undefined && set !== undefined && rise < set
      ? [Math.floor(rise / EVERY) * EVERY, Math.ceil(set / EVERY) * EVERY]
      : [0, DAY]

  // ---- the drawing
  // Blocks can stand outside, like the building next door.
  const extent = [...booth.outline, ...slabs.flatMap((one) => one.corners.map((c) => [c.x, -c.y] as const))]
  const [left, right] = [Math.min(...extent.map((p) => p[0])), Math.max(...extent.map((p) => p[0]))]
  const [top, bottom] = [Math.min(...extent.map((p) => p[1])), Math.max(...extent.map((p) => p[1]))]
  /** The view while something's dragged. It would otherwise rescale under the finger. */
  const [held, setHeld] = useState<[number, number, number, number] | null>(null)
  const view = held ?? [left - 5, top - 12, right - left + 10, bottom - top + 17]
  const svg = useRef<SVGSVGElement>(null)
  const grab = useRef<Grab | null>(null)
  const where = (e: PointerEvent): Point => inDrawing(svg.current!, e)
  const facing = (from: Point, to: Point) => normalize(Math.atan2(to.x - from.x, from.y - to.y) / RAD)

  /** Makes something on the plan move with a drag or the arrow keys. */
  const movable = (id: string, at: Point, name: string, move: (to: Point, fresh: boolean) => void) => ({
    tabIndex: 0,
    role: 'button' as const,
    'aria-label': `${name}. Arrow keys move it.`,
    onFocus: () => setPicked(id),
    onPointerDown: (e: PointerEvent<SVGElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId)
      grab.current = { what: 'move', from: where(e), at, turn: 0, moved: false }
      setPicked(id)
      setHeld(view)
    },
    onLostPointerCapture: () => setHeld(null),
    onPointerMove: (e: PointerEvent<SVGElement>) => {
      const g = grab.current
      if (g?.what !== 'move' || !e.currentTarget.hasPointerCapture(e.pointerId)) return
      const now = where(e)
      const to = { x: half(g.at.x + now.x - g.from.x), y: half(g.at.y + now.y - g.from.y) }
      if (to.x === at.x && to.y === at.y) return
      move(to, !g.moved)
      g.moved = true
    },
    onKeyDown: (e: KeyboardEvent) => {
      const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
      if (!step) return
      e.preventDefault()
      move({ x: at.x + step[0]!, y: at.y + step[1]! }, true)
    },
  })
  const turnable = (v: Vehicle | Block, turnTo: (turn: number, fresh: boolean) => void) => ({
    onPointerDown: (e: PointerEvent<SVGElement>) => {
      e.stopPropagation()
      e.currentTarget.setPointerCapture(e.pointerId)
      grab.current = { what: 'turn', from: where(e), at: v, turn: v.turn, moved: false }
      setPicked(v.id)
      setHeld(view)
    },
    onLostPointerCapture: () => setHeld(null),
    onPointerMove: (e: PointerEvent<SVGElement>) => {
      const g = grab.current
      if (g?.what !== 'turn' || !e.currentTarget.hasPointerCapture(e.pointerId)) return
      e.stopPropagation()
      const turn = normalize(Math.round((g.turn + facing(v, where(e)) - facing(v, g.from)) / 5) * 5)
      if (turn === v.turn) return
      turnTo(turn, !g.moved)
      g.moved = true
    },
  })

  const compass = { x: view[0] + view[2] - 8.5, y: view[1] + 5 }
  const around = (bearing: number, far: number) => ({
    x: compass.x + Math.sin(bearing * RAD) * far,
    y: compass.y - Math.cos(bearing * RAD) * far,
  })
  const [sunMark, north] = [around(sun.azimuth, 3.4), around(-booth.up, 3.4)]

  const problems = [
    ...vehicles.flatMap((a, i) =>
      vehicles.slice(i + 1).flatMap((b) => (overlap(a, b) ? [`${a.name} and ${b.name} overlap.`] : [])),
    ),
    ...vehicles.flatMap((v) =>
      blocks.filter((b) => hits(v, b)).map((b) => (b.under > 0 ? `${v.name} is too tall to go under ${b.name}.` : `${v.name} and ${b.name} overlap.`)),
    ),
    ...vehicles.filter((v) => sticksOut(v, booth.outline)).map((v) => `${v.name} sticks out of the booth.`),
  ]

  if (shaping)
    return (
      <section ref={section} className="sun-booth">
        <BoothShape
          booth={booth}
          fresh={shaping === 'draw'}
          onCancel={() => setShaping(null)}
          onDone={(next) => {
            save(next)
            if (shaping === 'draw') setIndex(0)
            setPicked(null)
            setShaping(null)
          }}
        />
      </section>
    )

  return (
    <section ref={section} className="sun-booth">
      <div className="sun-booth-head">
        <h3>{booth.name}</h3>
        <p>Drag things around the booth, and turn them by the blue dots. Everything shades everything else.</p>
        <p className="sun-buttons">
          <button type="button" onClick={() => setShaping('draw')}>
            Draw your own booth
          </button>
          <button type="button" onClick={() => setShaping('change')}>
            Change this one’s shape
          </button>
        </p>
      </div>

      <div className="sun-settings">
        <Switch
          name="layout"
          label="Layout"
          options={booth.layouts.map((l, i) => [String(i), l.name] as const)}
          value={String(current)}
          onChange={(i) => {
            setIndex(Number(i))
            setPicked(null)
          }}
        />
        <p className="sun-buttons">
          <button
            type="button"
            disabled={booth.layouts.length >= 12}
            onClick={() => {
              save({ ...booth, layouts: [...booth.layouts, { ...layout, name: `Layout ${booth.layouts.length + 1}` }] })
              setIndex(booth.layouts.length)
            }}
          >
            Copy to a new layout
          </button>
          <button
            type="button"
            disabled={booth.layouts.length < 2}
            onClick={() => {
              save({ ...booth, layouts: booth.layouts.filter((_, i) => i !== current) })
              setIndex(Math.max(0, current - 1))
            }}
          >
            Delete layout
          </button>
          <button
            type="button"
            disabled={past.length === 0}
            onClick={() => {
              onBooth(past.at(-1)!)
              setPast(past.slice(0, -1))
            }}
          >
            Undo
          </button>
        </p>
      </div>

      <div className="sun-booth-desk">
        <div ref={holdStill} className="sun-booth-plan">
          <svg
            ref={svg}
            viewBox={view.join(' ')}
            onPointerDown={(e) => {
              if (e.target === e.currentTarget) setPicked(null)
            }}
          >
            <polygon className="sun-booth-floor" points={booth.outline.map((p) => p.join()).join(' ')} />
            <WallLengths outline={booth.outline} />
            {perFoot && (
              <g className="sun-shaded">
                {solids.flatMap((one, n) =>
                  shade(one, perFoot).map((shape, i) => <polygon key={`${n} ${i}`} points={points(shape.map(flip))} />),
                )}
                <path
                  d={`M${person.x} ${person.y} l${(perFoot.x * PERSON).toFixed(2)} ${(-perFoot.y * PERSON).toFixed(2)}`}
                  strokeWidth={1.5}
                />
              </g>
            )}
            <polygon
              className="sun-view"
              points={points(
                [0, -(fov ?? USUAL_FOV) / 2, (fov ?? USUAL_FOV) / 2].map((by, i) => ({
                  x: camera.x + (i && Math.sin((heading + by) * RAD) * 34),
                  y: camera.y - (i && Math.cos((heading + by) * RAD) * 34),
                })),
              )}
            />

            {seats.map((s) => (
              <g
                key={s.id}
                className="sun-booth-thing"
                data-picked={picked === s.id || undefined}
                {...movable(s.id, s, 'Table and chairs', (to, fresh) =>
                  change({ seats: seats.map((o) => (o.id === s.id ? { ...o, ...to } : o)) }, fresh),
                )}
              >
                <circle className="sun-hit" cx={s.x} cy={s.y} r={5} />
                {[[0, 0, 2.4], [-2.9, -2.9, 2.2], [2.9, -2.9, 2.2], [-2.9, 2.9, 2.2], [2.9, 2.9, 2.2]].map(([x, y, size], i) => (
                  <rect
                    key={i}
                    x={-size! / 2}
                    y={-size! / 2}
                    width={size}
                    height={size}
                    transform={`translate(${s.x + x!} ${s.y + y!}) rotate(45)`}
                  />
                ))}
              </g>
            ))}

            {blocks.map((b, i) => (
              <g
                key={b.id}
                className={b.under > 0 ? 'sun-booth-thing sun-booth-tent' : 'sun-booth-thing sun-booth-block'}
                data-picked={picked === b.id || undefined}
                {...movable(b.id, b, b.name, (to, fresh) => changeBlock(b.id, to, fresh))}
              >
                <polygon points={points(slabs[i]!.corners.map(flip))} />
                <text transform={`translate(${b.x} ${b.y}) rotate(${upright(b.turn)})`}>{b.name}</text>
              </g>
            ))}

            {vehicles.map((v, i) => {
              const one = all[i]!
              const roof = fromAbove(one)
              const lit = doorSun(one, solids.filter((other) => other !== one), sun)
              const label = flip(stand(one, roof.cab / 2, 0.5))
              const side = [0.6, roof.cab].map((along) => flip(stand(one, along, 0)))
              const door = [stand(one, roof.cab * 0.85, 0), stand(one, roof.cab * 0.78, -0.24)].map(flip)
              return (
                <g
                  key={v.id}
                  className="sun-booth-thing"
                  data-picked={picked === v.id || undefined}
                  {...movable(v.id, v, v.name, (to, fresh) => changeVehicle(v.id, to, fresh))}
                >
                  <polygon points={points(roof.body.map(flip))} />
                  <polygon className="sun-glass" points={points(roof.windshield.map(flip))} />
                  <path className="sun-booth-door" d={`M${door[0]!.x} ${door[0]!.y} L${door[1]!.x} ${door[1]!.y}`} />
                  <path
                    className={lit >= 0.5 ? 'sun-side lit' : 'sun-side'}
                    d={`M${side[0]!.x} ${side[0]!.y} L${side[1]!.x} ${side[1]!.y}`}
                  />
                  <text transform={`translate(${label.x} ${label.y}) rotate(${upright(v.turn - 90)})`}>{v.name}</text>
                </g>
              )
            })}

            {/* On top of them all, as the next one can be parked over a nose. */}
            {[
              ...vehicles.map((v) => [v, (turn: number, fresh: boolean) => changeVehicle(v.id, { turn }, fresh)] as const),
              ...blocks.map((b) => [b, (turn: number, fresh: boolean) => changeBlock(b.id, { turn }, fresh)] as const),
            ].map(([item, turnTo], i) => {
              const nose = flip(stand(solids[i]!, solids[i]!.long, 0.5))
              return (
                <g key={item.id} className="sun-grip" data-on={picked === item.id || undefined} {...turnable(item, turnTo)}>
                  <circle className="sun-hit" cx={nose.x} cy={nose.y} r={2.6} />
                  <circle className="sun-halo" cx={nose.x} cy={nose.y} r={1.9} />
                  <circle cx={nose.x} cy={nose.y} r={1} />
                </g>
              )
            })}

            {([['person', person, 'Person'], ['camera', camera, 'Camera']] as const).map(([key, at, name]) => (
              <g
                key={key}
                className="sun-booth-mark"
                data-picked={picked === key || undefined}
                {...movable(key, at, name, (to, fresh) => change({ [key]: to }, fresh))}
              >
                <circle className="sun-hit" cx={at.x} cy={at.y} r={3} />
                <circle className={key === 'person' ? 'sun-you' : 'sun-booth-camera'} cx={at.x} cy={at.y} r={1.1} />
                <text x={at.x} y={at.y + 2.6}>
                  {name}
                </text>
              </g>
            ))}

            <circle className="sun-ring" cx={compass.x} cy={compass.y} r={3.4} />
            <path className="sun-scale" d={`M${compass.x} ${compass.y} L${north.x} ${north.y}`} />
            <text className="sun-north" {...around(-booth.up, 4.6)}>
              N
            </text>
            {sun.altitude > 0 && <circle className="sun-disc" cx={sunMark.x} cy={sunMark.y} r={1.1} />}
          </svg>
          {problems.length > 0 && (
            <p className="sun-missing" role="status">
              {problems.join(' ')}
            </p>
          )}
          <p className="sun-buttons">
            <button type="button" disabled={vehicles.length >= 30} onClick={() => add('motorhome')}>
              Add a motorhome
            </button>
            <button type="button" disabled={seats.length >= 30} onClick={() => add('table')}>
              Add a table
            </button>
            <button type="button" disabled={blocks.length >= 30} onClick={() => add('tent')}>
              Add a tent
            </button>
            <button type="button" disabled={blocks.length >= 30} onClick={() => add('display')}>
              Add a display or building
            </button>
            {seats.some((s) => s.id === picked) && (
              <button type="button" onClick={() => change({ seats: seats.filter((s) => s.id !== picked) })}>
                Remove this table
              </button>
            )}
          </p>
        </div>

        <div className="sun-booth-side">
          <div>
            <ShotView setup={setup} sun={sun} fov={fov} />
            <dl className="sun-verdicts">
              <Verdict name="Face" {...face} />
              <Verdict name="Lens" {...lens} />
            </dl>
          </div>
          <div>
            <div className="sun-head">
              <h3>Time</h3>
              <output>{formatMinute(minute)}</output>
            </div>
            <TimeSlider day={day} minute={minute} photoMinute={null} light={light} best={null} onChange={onMinute} />
          </div>

          {vehicle ? (
            <fieldset className="sun-booth-picked">
              <legend>Selected</legend>
              <label className="wide">
                <span>Name</span>
                <input value={vehicle.name} maxLength={40} onChange={(e) => changeVehicle(vehicle.id, { name: e.target.value })} />
              </label>
              {([['Length', 'long', 10, 60], ['Height', 'tall', 4, 20]] as const).map(([label, size, min, max]) => (
                <label key={size}>
                  <span>{label}</span>
                  <NumberField
                    key={vehicle.id}
                    value={vehicle[size]}
                    min={min}
                    max={max}
                    unit="ft"
                    onChange={(feet, fresh) => changeVehicle(vehicle.id, { [size]: feet }, fresh)}
                  />
                </label>
              ))}
              <p className="sun-buttons">
                {[
                  ['15° left', -15],
                  ['15° right', 15],
                  ['Turn round', 180],
                ].map(([label, by]) => (
                  <button key={label} type="button" onClick={() => changeVehicle(vehicle.id, { turn: normalize(vehicle.turn + Number(by)) })}>
                    {label}
                  </button>
                ))}
                <button type="button" onClick={() => change({ vehicles: vehicles.filter((v) => v.id !== vehicle.id) })}>
                  Remove
                </button>
              </p>
            </fieldset>
          ) : block ? (
            <fieldset className="sun-booth-picked">
              <legend>Selected</legend>
              <label className="wide">
                <span>Name</span>
                <input value={block.name} maxLength={40} onChange={(e) => changeBlock(block.id, { name: e.target.value })} />
              </label>
              {(
                [
                  ['Width', 'wide', 0.5, 300],
                  ['Depth', 'deep', 0.5, 300],
                  ['Height', 'tall', block.under + 0.5, 100],
                  ['Clear space under it', 'under', 0, block.tall - 0.5],
                ] as const
              ).map(([label, size, min, max]) => (
                <label key={size}>
                  <span>{label}</span>
                  <NumberField
                    key={block.id}
                    value={block[size]}
                    min={min}
                    max={max}
                    unit="ft"
                    onChange={(feet, fresh) => changeBlock(block.id, { [size]: feet }, fresh)}
                  />
                </label>
              ))}
              <p className="sun-buttons">
                {([['15° left', -15], ['15° right', 15], ['Quarter turn', 90]] as const).map(([label, by]) => (
                  <button key={label} type="button" onClick={() => changeBlock(block.id, { turn: normalize(block.turn + by) })}>
                    {label}
                  </button>
                ))}
                <button type="button" onClick={() => change({ blocks: blocks.filter((b) => b.id !== block.id) })}>
                  Remove
                </button>
              </p>
            </fieldset>
          ) : (
            <div className="sun-booth-picked">
              <label>
                <span>Layout name</span>
                <input value={layout.name} maxLength={40} onChange={(e) => change({ name: e.target.value })} />
              </label>
              <label>
                <span>Up on the plan faces</span>
                <NumberField
                  value={booth.up}
                  min={0}
                  max={359}
                  unit={`° ${compassPoint(booth.up)}`}
                  onChange={(up, fresh) => save({ ...booth, up: normalize(up) }, fresh)}
                />
              </label>
            </div>
          )}
        </div>
      </div>

      <div className="sun-booth-day">
        {vehicles.length > 0 && (
          <>
            <h3>When each door side gets the sun</h3>
            <p className="sun-booth-hours" aria-hidden="true">
              <span>{formatMinute(from)}</span>
              <span>{formatMinute(to % DAY)}</span>
            </p>
            <ul>
              {vehicles.map((v, i) => (
                <li key={v.id} data-picked={picked === v.id || undefined}>
                  <button type="button" onClick={() => setPicked(v.id)}>
                    {v.name}
                  </button>
                  <DoorSun layout={settledLayout} index={i} through={through} minute={minute} from={from} to={to} />
                </li>
              ))}
            </ul>
          </>
        )}
        {booth.layouts.length > 1 && <Averages layouts={settled.layouts} through={through} />}
        <p className="sun-buttons">
          <button type="button" onClick={() => void navigator.clipboard.writeText(location.href).then(() => setCopied(true))}>
            {copied ? 'Link copied' : 'Copy a link to this booth'}
          </button>
        </p>
        <p className="sun-hint">
          The link holds the whole booth, with the place and time. Anyone you send it to can see them. They stay out of
          what’s sent to this site’s server.
        </p>
      </div>
    </section>
  )
}

type Through = (layout: Layout, index: number) => number[]

/** One motorhome's day. Each is worked out in its own component, so React can draw a drag in between. */
function DoorSun({ layout, index, through, minute, from, to }: { layout: Layout; index: number; through: Through; minute: number; from: number; to: number }) {
  // One that was just added isn't in the settled layout yet.
  const shares = layout.vehicles[index] ? through(layout, index) : []
  return (
    <>
      <span className="sun-booth-strip" style={{ background: strip(shares.slice(from / EVERY, to / EVERY)) }} aria-hidden="true">
        {minute >= from && minute <= to && <i style={{ left: `${((minute - from) / (to - from)) * 100}%` }} />}
      </span>
      <span>{hours(shares).toFixed(1)} h</span>
    </>
  )
}

/** Comes after the bars, which have already worked out the layout being changed. */
function Averages({ layouts, through }: { layouts: Layout[]; through: Through }) {
  const average = (l: Layout) => l.vehicles.reduce((sum, _, i) => sum + hours(through(l, i)), 0) / Math.max(1, l.vehicles.length)
  return <p>Average for each layout: {layouts.map((l) => `${l.name}, ${average(l).toFixed(1)} h`).join('; ')}.</p>
}

/** Gold where the sun is on the door side, one step for each look. */
const strip = (shares: number[]) =>
  `linear-gradient(to right, ${shares
    .map((share, i) => {
      const at = (n: number) => `${((n / shares.length) * 100).toFixed(2)}%`
      return `color-mix(in oklab, var(--sun-good) ${Math.round(share * 100)}%, var(--sun-poor)) ${at(i)} ${at(i + 1)}`
    })
    .join(', ')})`
