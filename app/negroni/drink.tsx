import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { StageProps } from '~/experiments'
import type { Wall } from './engine/wall.js'
import { SHELF } from './engine/bar.js'
import { runWall } from './run-wall'
import { HREF, STEPS } from './steps'

type Actions = { pick: (step: number) => void; play: () => void }

/**
 * Negroni's drink, made on its tile wall. Below the post's header a band runs the width of
 * the browser with the bar painted on it: a shelf with the mixing glass and tumbler. The
 * first time the band is well in view the drink is made: each bottle uncaps and pours,
 * saline drops in, the spoon stirs it red, it is strained over ice, the rosemary drops in,
 * and the glasses clink, which fires the wall. Under the band the recipe runs left to
 * right as stations on a line that fills as it goes; picking one (or tapping the wall)
 * takes over by hand. The write-up follows.
 */
export default function NegroniDrink({ head, body }: StageProps) {
  const wallRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const actions = useRef<Actions>({ pick: () => {}, play: () => {} })
  const [step, setStep] = useState(-1)
  const [playing, setPlaying] = useState(false)
  const [live, setLive] = useState(false)

  useEffect(() => {
    const wallEl = wallRef.current
    const canvas = canvasRef.current
    if (!wallEl || !canvas) return

    const layout = (wall: Wall) => {
      wall.resize()
      const { w, h } = wall.size
      // the bar is about five tiles wide and four high, standing on a shelf near the
      // bottom of the band; the wall's origin (where the piece's rosette was) is above it
      const tile = Math.min(h / 3.9, w / 5.2)
      wall.state.cam = { x: w / 2, y: h - 0.85 * tile - SHELF * tile, tile }
    }
    const runner = runWall({ canvas, surface: wallEl, layout, onStep: setStep, onPlaying: setPlaying })
    if (!runner) return
    actions.current = runner
    runner.start()
    setLive(true)

    // pour once, the first time the drink is well in view
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting) return
        io.disconnect()
        if (!runner.calm) runner.play()
      },
      { threshold: 0.6 },
    )
    io.observe(wallEl)
    return () => {
      io.disconnect()
      runner.dispose()
    }
  }, [])

  const now = STEPS[step]
  // how far along the line is filled: to the current station
  const fill = step > 0 ? step / (STEPS.length - 1) : 0
  return (
    <>
      <div className="x-head">{head}</div>
      <section className="dk" aria-label="Negroni, interactive">
        <div ref={wallRef} className="dk-band" data-live={live ? '' : undefined}>
          <canvas ref={canvasRef} aria-hidden="true" />
        </div>
        <div className="dk-rail">
          <ol className="dk-steps" style={{ '--fill': fill } as CSSProperties}>
            {STEPS.map((s, i) => (
              <li key={s.id}>
                <button
                  type="button"
                  aria-pressed={live ? i === step : undefined}
                  data-ahead={i > step ? '' : undefined}
                  disabled={!live}
                  onClick={() => actions.current.pick(i)}
                >
                  <i style={{ '--swatch': s.swatch } as CSSProperties} />
                  <span className="dk-name">{s.label}</span>
                  <span className="dk-amount">{s.amount}</span>
                </button>
              </li>
            ))}
          </ol>
          <p className="dk-foot">
            <span className="dk-now">{now && [now.label, now.amount].filter(Boolean).join(' · ')}</span>
            <button type="button" disabled={!live || playing} onClick={() => actions.current.play()}>
              {playing ? 'Making it…' : step < 0 ? 'Make the drink ▸' : 'Make it again ↻'}
            </button>
            <a href={HREF}>The full piece ↗</a>
          </p>
        </div>
      </section>
      {body}
    </>
  )
}
