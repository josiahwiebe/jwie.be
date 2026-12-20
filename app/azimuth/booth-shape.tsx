import { useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { areaOf, bump, crossed, cutCorner, flip, freshBooth, lengthen, moveCorner, parked, slabOf, tidy, type Booth, type Corner } from './booth'
import { compassPoint } from './format'
import { NumberField } from './number-field'
import { fromAbove, holdStill, upright } from './plan'
import { normalize } from './sun'

const MOST_CORNERS = 40
const WAYS = [
  ['← Left', 'Left', -1, 0],
  ['↑ Up', 'Up', 0, -1],
  ['↓ Down', 'Down', 0, 1],
  ['→ Right', 'Right', 1, 0],
  ['↖', 'Up and left', -Math.SQRT1_2, -Math.SQRT1_2],
  ['↗', 'Up and right', Math.SQRT1_2, -Math.SQRT1_2],
  ['↙', 'Down and left', -Math.SQRT1_2, Math.SQRT1_2],
  ['↘', 'Down and right', Math.SQRT1_2, Math.SQRT1_2],
] as const

const apart = (a: Corner, b: Corner) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** Where a click or touch is, in a drawing's own units. */
export function inDrawing(svg: SVGSVGElement, e: { clientX: number; clientY: number }) {
  const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse())
  return { x, y }
}

/** The length of each wall, written along the outside of it. Short ones are left out unless they're numbered. */
export function WallLengths({ outline, closed = true, numbered = false }: { outline: Corner[]; closed?: boolean; numbered?: boolean }) {
  // Outward is to one side of every wall, depending on which way round the outline goes.
  const out = areaOf(outline) > 0 ? 1 : -1
  return outline.slice(0, closed ? undefined : -1).map(([x, y], i) => {
    const [nx, ny] = outline[(i + 1) % outline.length]!
    const long = Math.hypot(nx - x, ny - y)
    if (long < (numbered ? 1 : 4)) return null
    const at = [(x + nx) / 2 + ((ny - y) / long) * 1.7 * out, (y + ny) / 2 - ((nx - x) / long) * 1.7 * out]
    const turn = upright((Math.atan2(ny - y, nx - x) * 180) / Math.PI)
    return (
      <text key={i} className="sun-booth-size" transform={`translate(${at[0]} ${at[1]}) rotate(${turn})`}>
        {numbered && `${i + 1}: `}
        {Number(long.toFixed(1))} ft
      </text>
    )
  })
}

/** Draws a booth from nothing, or changes the shape of one. Nothing is kept until it's used. */
export function BoothShape({
  booth,
  fresh,
  onDone,
  onCancel,
}: {
  booth: Booth
  /** Whether to draw a new one. */
  fresh: boolean
  onDone: (booth: Booth) => void
  onCancel: () => void
}) {
  const [corners, setCorners] = useState<Corner[]>(fresh ? [] : booth.outline)
  const [closed, setClosed] = useState(!fresh)
  const [name, setName] = useState(fresh ? 'My booth' : booth.name)
  const [up, setUp] = useState(booth.up)
  const [next, setNext] = useState(20)
  const [pointer, setPointer] = useState<Corner | null>(null)
  const [wall, setWall] = useState<number | null>(null)
  const [corner, setCorner] = useState<number | null>(null)
  /** The view while a corner is dragged. It would otherwise rescale under the finger. */
  const [held, setHeld] = useState<string | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const grab = useRef<{ from: Corner; corners: Corner[] } | null>(null)

  const [first, last] = [corners[0], corners.at(-1)]
  // An empty page needs room to draw in, and more of it as the walls go out.
  const xs = [...corners.map((c) => c[0]), ...(closed ? [] : [0, 80])]
  const ys = [...corners.map((c) => c[1]), ...(closed ? [] : [0, 50])]
  const room = closed ? 8 : 14
  const [left, top] = [Math.min(...xs) - room, Math.min(...ys) - room]
  const [wide, high] = [Math.max(...xs) + room - left, Math.max(...ys) + room - top]
  const view = held ?? `${left} ${top} ${wide} ${high}`
  const lines = (from: number, long: number) =>
    Array.from({ length: Math.floor((from + long) / 10) - Math.ceil(from / 10) + 1 }, (_, i) => (Math.ceil(from / 10) + i) * 10)

  /** Whether a spot finishes the shape. Generous, as a fingertip covers a few feet. */
  const finishes = (c: Corner, within: number) => corners.length >= 3 && apart(c, first!) <= within

  /** The nearest whole foot, square to the last corner and in line with the first when it's close to either. */
  const snap = (e: MouseEvent): Corner => {
    const spot = inDrawing(svg.current!, e)
    let [x, y] = [Math.round(spot.x), Math.round(spot.y)]
    const [dx, dy] = last ? [Math.abs(x - last[0]), Math.abs(y - last[1])] : [1, 1]
    const [upright, level] = [dx < dy * 0.2, dy < dx * 0.2]
    if (upright) x = last![0]
    else if (first && Math.abs(x - first[0]) <= 2) x = first[0]
    if (level) y = last![1]
    else if (first && Math.abs(y - first[1]) <= 2) y = first[1]
    return [x, y]
  }
  const place = (to: Corner) => {
    if (finishes(to, wide * 0.04)) setClosed(true)
    else if (corners.length < MOST_CORNERS && !(last && apart(to, last) < 1)) setCorners([...corners, to])
  }
  const addWall = (x: number, y: number) => {
    const from = corners.length ? corners : [[0, 0] satisfies Corner]
    const [lx, ly] = from.at(-1)!
    const to: Corner = [Number((lx + x * next).toFixed(2)), Number((ly + y * next).toFixed(2))]
    if (finishes(to, 0.5)) setClosed(true)
    else if (from.length < MOST_CORNERS) setCorners([...from, to])
  }

  const pick = (what: 'wall' | 'corner', i: number) => {
    setWall(what === 'wall' ? i : null)
    setCorner(what === 'corner' ? i : null)
  }
  /** Changes the shape in a way that renumbers it. */
  const reshape = (next: Corner[]) => {
    setCorners(next)
    setWall(null)
    setCorner(null)
  }
  const wallLong = wall === null || !corners[wall] ? 0 : apart(corners[wall], corners[(wall + 1) % corners.length]!)

  const problem = !closed
    ? null
    : crossed(corners)
      ? 'Some walls cross each other.'
      : Math.abs(areaOf(corners)) < 200
        ? 'That’s too small to park anything in.'
        : null
  const ghost = !closed && last && pointer && !finishes(pointer, wide * 0.04) && apart(pointer, last) >= 1 ? pointer : null

  return (
    <>
      <div className="sun-booth-head">
        <h3>{fresh ? 'Draw your booth' : 'Change the booth’s shape'}</h3>
        <p>
          {closed
            ? 'Drag a corner or type a wall’s length, and square walls stay square. Pick a wall or corner for more ways to change it.'
            : 'Tap to put in each corner, or add walls by length. Come back to the first corner to finish.'}
        </p>
      </div>
      <div className="sun-booth-desk">
        <div ref={holdStill} className="sun-booth-plan">
          <svg
            ref={svg}
            viewBox={view}
            className={closed ? undefined : 'sun-booth-drawing'}
            onClick={(e) => !closed && place(snap(e))}
            onPointerMove={(e) => !closed && e.pointerType === 'mouse' && setPointer(snap(e))}
            onPointerLeave={() => setPointer(null)}
          >
            <path
              className="sun-booth-grid"
              d={[
                ...lines(left, wide).map((x) => `M${x} ${top}v${high}`),
                ...lines(top, high).map((y) => `M${left} ${y}h${wide}`),
              ].join('')}
            />
            {closed ? (
              <polygon className="sun-booth-floor" points={corners.map((c) => c.join()).join(' ')} />
            ) : (
              <polyline className="sun-booth-wall" points={corners.map((c) => c.join()).join(' ')} />
            )}
            {closed &&
              !fresh &&
              booth.layouts[0]!.vehicles.map((v) => (
                <polygon
                  key={v.id}
                  className="sun-booth-parked"
                  points={fromAbove(parked(v)).body.map((p) => `${flip(p).x.toFixed(2)},${flip(p).y.toFixed(2)}`).join(' ')}
                />
              ))}
            {closed &&
              !fresh &&
              booth.layouts[0]!.blocks.map((b) => (
                <polygon key={b.id} className="sun-booth-parked" points={slabOf(b).corners.map((p) => `${p.x.toFixed(2)},${(-p.y).toFixed(2)}`).join(' ')} />
              ))}
            {closed &&
              corners.map((c, i) => (
                <path key={i} className="sun-booth-wallhit" d={`M${c.join(' ')} L${corners[(i + 1) % corners.length]!.join(' ')}`} onClick={() => pick('wall', i)} />
              ))}
            {wall !== null && corners[wall] && (closed || wall < corners.length - 1) && (
              <path className="sun-booth-chosen" d={`M${corners[wall].join(' ')} L${corners[(wall + 1) % corners.length]!.join(' ')}`} />
            )}
            <WallLengths outline={corners} closed={closed} numbered />
            {ghost && (
              <g className="sun-booth-next">
                <path d={`M${last!.join(' ')} L${ghost.join(' ')}`} />
                <text x={(last![0] + ghost[0]) / 2} y={(last![1] + ghost[1]) / 2 - 1.6}>
                  {Number(apart(last!, ghost).toFixed(1))} ft
                </text>
              </g>
            )}
            {corners.map(([x, y], i) => (
              <g
                key={i}
                className={closed ? 'sun-booth-mark' : 'sun-booth-corner'}
                data-picked={corner === i || undefined}
                {...(closed && {
                  tabIndex: 0,
                  role: 'button',
                  'aria-label': `Corner ${i + 1}. Arrow keys move it.`,
                  onFocus: () => pick('corner', i),
                  onPointerDown: (e: PointerEvent<SVGElement>) => {
                    pick('corner', i)
                    e.currentTarget.setPointerCapture(e.pointerId)
                    const at = inDrawing(svg.current!, e)
                    grab.current = { from: [at.x, at.y], corners }
                    setHeld(view)
                  },
                  onPointerMove: (e: PointerEvent<SVGElement>) => {
                    const g = grab.current
                    if (!g || !e.currentTarget.hasPointerCapture(e.pointerId)) return
                    const at = inDrawing(svg.current!, e)
                    const [sx, sy] = g.corners[i]!
                    setCorners(moveCorner(g.corners, i, [Math.round(sx + at.x - g.from[0]), Math.round(sy + at.y - g.from[1])]))
                  },
                  onLostPointerCapture: () => setHeld(null),
                  onKeyDown: (e: KeyboardEvent) => {
                    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
                    if (!step) return
                    e.preventDefault()
                    setCorners(moveCorner(corners, i, [x + step[0]!, y + step[1]!]))
                  },
                })}
              >
                <circle className="sun-hit" cx={x} cy={y} r={3.5} />
                <circle className={!closed && i === 0 ? 'sun-booth-first' : 'sun-booth-camera'} cx={x} cy={y} r={!closed && i === 0 ? 1.7 : 1.1} />
              </g>
            ))}
          </svg>
          {problem && (
            <p className="sun-missing" role="status">
              {problem}
            </p>
          )}
        </div>

        <div className="sun-booth-side">
          {!closed && (
            <fieldset className="sun-booth-picked">
              <legend>Next wall</legend>
              <label className="sun-next">
                <span>Length</span>
                <NumberField value={next} min={1} max={500} unit="ft" onChange={setNext} />
              </label>
              <p className="sun-buttons">
                {WAYS.map(([label, words, x, y]) => (
                  <button key={label} type="button" aria-label={words} onClick={() => addWall(x, y)}>
                    {label}
                  </button>
                ))}
              </p>
            </fieldset>
          )}
          {closed && (wall !== null || corner !== null) && (
            <fieldset className="sun-booth-picked sun-shape-tools">
              <legend>{wall !== null ? `Wall ${wall + 1}` : `Corner ${corner! + 1}`}</legend>
              <p className="sun-buttons">
                {wall !== null ? (
                  ([['Bump it out', 10], ['Bump it in', -10]] as const).map(([label, by]) => (
                    <button
                      key={label}
                      type="button"
                      disabled={wallLong < 9 || corners.length > MOST_CORNERS - 4}
                      onClick={() => reshape(bump(corners, wall, by))}
                    >
                      {label}
                    </button>
                  ))
                ) : (
                  <>
                    <button type="button" disabled={corners.length >= MOST_CORNERS} onClick={() => reshape(cutCorner(corners, corner!, 8))}>
                      Cut it at an angle
                    </button>
                    <button type="button" disabled={corners.length <= 3} onClick={() => reshape(corners.filter((_, i) => i !== corner))}>
                      Remove it
                    </button>
                  </>
                )}
              </p>
            </fieldset>
          )}
          {corners.length > 1 && (
            <fieldset className="sun-booth-picked sun-walls">
              <legend>Walls</legend>
              {corners.slice(0, closed ? undefined : -1).map((corner, i) => (
                <label key={i}>
                  <span>Wall {i + 1}</span>
                  <NumberField
                    value={apart(corner, corners[(i + 1) % corners.length]!)}
                    min={1}
                    max={500}
                    unit="ft"
                    onFocus={() => pick('wall', i)}
                    onChange={(long) => setCorners(lengthen(corners, i, long, closed))}
                  />
                </label>
              ))}
            </fieldset>
          )}
          <div className="sun-booth-picked">
            <label>
              <span>Booth name</span>
              <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
            </label>
            <label>
              <span>Up on the plan faces</span>
              <NumberField value={up} min={0} max={359} unit={`° ${compassPoint(up)}`} onChange={(to) => setUp(normalize(to))} />
            </label>
          </div>
          <p className="sun-buttons">
            {closed && (
              <button
                type="button"
                className="sun-main"
                disabled={problem !== null}
                onClick={() => {
                  const shape = { name: name.trim() || 'My booth', outline: tidy(corners), up }
                  onDone(fresh ? freshBooth(shape) : { ...booth, ...shape })
                }}
              >
                Use this booth
              </button>
            )}
            {!closed && corners.length >= 3 && (
              <button type="button" onClick={() => setClosed(true)}>
                Join to the first corner
              </button>
            )}
            {fresh && corners.length > 0 && (
              <button type="button" onClick={() => (closed ? setClosed(false) : setCorners(corners.slice(0, -1)))}>
                {closed ? 'Keep drawing' : 'Remove the last corner'}
              </button>
            )}
            <button type="button" onClick={onCancel}>
              Cancel
            </button>
          </p>
        </div>
      </div>
    </>
  )
}
