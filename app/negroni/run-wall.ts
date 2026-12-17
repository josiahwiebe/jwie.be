import { createWall, type Wall } from './engine/wall.js'
import { CLINK, poseBar, SHELF, ZOOM, type Bar } from './engine/bar.js'
import { lookFor, STEPS, STIR } from './steps'

/** How far the drink has to go round to be stirred, in radians (as in negroni's story.js). */
const STIRRED = Math.PI * 2 * 2.25
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const smooth = (v: number) => {
  v = clamp(v, 0, 1)
  return v * v * (3 - 2 * v)
}

type Options = {
  canvas: HTMLCanvasElement
  /** Takes taps and must be on screen for the wall to draw. The canvas fills it. */
  surface: HTMLElement
  /** Lays the wall out for its current size (sets `wall.state.cam`). */
  layout: (wall: Wall) => void
  onStep: (step: number) => void
  onPlaying: (playing: boolean) => void
}

/**
 * Runs the tile wall and the bar painted on it, the way negroni's story.js does: each step
 * changes the wall to its look and poses the bar through it (a bottle pours, saline drops,
 * the spoon stirs, the glass is strained, the sprig drops in, the glasses clink and fire
 * the wall). The stir runs by itself here. `play()` makes the whole drink; a tap or
 * `pick()` takes over by hand. Until either, the bar waits with an empty glass. The frame
 * loop runs only while `surface` is on screen and the tab is visible. No wet glaze.
 * Returns null when the browser can't draw the wall.
 */
export function runWall({ canvas, surface, layout, onStep, onPlaying }: Options) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const wall = createWall(canvas, { calm, wet: false })
  if (!wall) return null
  const s = wall.state

  let current = 0
  let begun = false // nothing moves on the bar until the drink is started
  let since = 0 // seconds into the current step
  let barWas: Bar | null = null // how the bar stood when the step opened, to ease out of
  let kiln: { t: number; fired: boolean } | null = null
  let stir = { wound: 0, turned: 0, speed: 0, doneAt: -1 }
  let playing = false
  let started = false
  let disposed = false
  let pressing = false
  const look = { x: 0, y: 0 } // where the pointer is, -0.5..0.5, for the window light

  const setPlaying = (on: boolean) => {
    if (playing === on) return
    playing = on
    onPlaying(on)
  }

  /** Change the wall to a step's look, from (x, y) in surface px. */
  const show = (i: number, x: number, y: number, instant = false) => wall!.changeTo(lookFor(i), null, null, x, y, { instant })

  /** Go to a step, changing the wall from (x, y) (surface px; the middle of the bar by default). */
  function go(i: number, x = s.cam.x, y = s.cam.y + s.junc * s.cam.tile) {
    i = clamp(i, 0, STEPS.length - 1)
    barWas = begun && !calm ? structuredClone(s.bar) : null
    begun = true
    current = i
    since = 0
    kiln = null
    stir = { wound: 0, turned: 0, speed: 0, doneAt: -1 }
    s.wind = 0
    s.stir = i > STIR ? 1 : 0
    onStep(i)
    // the toast: the glasses clink in front of the old wall, and that fires it
    if (STEPS[i]!.id === 'toast' && !calm) kiln = { t: -CLINK - 0.2, fired: false }
    else show(i, x, y)
  }

  // --- the frame loop ---
  let raf = 0
  let last = 0
  let slow = 0
  let frames = 0
  const tick = (now: number) => {
    const t = now / 1000
    const dt = Math.min(0.05, t - last)
    last = t
    const step = STEPS[current]!
    if (begun) since += dt

    // window light follows the pointer a little, and drifts when left alone
    const drift = calm ? 0 : Math.sin(t * 0.13) * 0.02
    s.light[0] += (look.x * 0.09 + drift - s.light[0]) * Math.min(1, dt * 3)
    s.light[1] += (look.y * 0.06 - s.light[1]) * Math.min(1, dt * 3)
    s.press[2] += ((pressing ? 1 : 0) - s.press[2]) * Math.min(1, dt * 14)

    // the stir runs itself: up to speed, round until the drink runs red
    if (step.id === 'stir' && begun) {
      if (stir.doneAt < 0) stir.speed += (5.2 - stir.speed) * Math.min(1, dt * 3)
      else stir.speed *= Math.exp(-1.7 * dt)
      stir.wound += stir.speed * dt
      stir.turned += Math.abs(stir.speed) * dt
      if (stir.doneAt < 0 && stir.turned >= STIRRED) stir.doneAt = since
      s.wind = stir.wound
      s.stir = calm ? 1 : clamp(stir.turned / STIRRED, 0, 1)
    }

    poseBar(s.bar, step, since, {
      from: barWas,
      edge: wall!.size.w / 2 / s.cam.tile / ZOOM,
      stir: { wind: s.wind, mixed: s.stir, speed: stir.speed },
      calm,
    })

    // the kiln: up to white heat, change the wall while nobody can see, cool down
    if (kiln) {
      kiln.t += dt
      s.kiln = kiln.t < 0.45 ? smooth(kiln.t / 0.45) : 1 - smooth((kiln.t - 0.65) / 1.3)
      if (!kiln.fired && kiln.t >= 0.45) {
        kiln.fired = true
        show(current, s.cam.x, s.cam.y, true)
      }
      if (kiln.t > 2) kiln = null
    } else if (s.kiln > 0) s.kiln = Math.max(0, s.kiln - dt * 2.5)

    if (playing) {
      const done = step.id === 'stir' ? stir.doneAt >= 0 && since - stir.doneAt > step.length : since > step.length
      if (done && current === STEPS.length - 1) setPlaying(false)
      else if (done) go(current + 1)
    }

    // Draw fewer pixels if frames run long.
    slow += dt
    if (++frames === 90) {
      if (slow / frames > 1 / 42 && wall!.quality > 0.4) wall!.setQuality(wall!.quality - 0.2)
      slow = 0
      frames = 0
    }

    wall!.frame(dt, t)
    raf = requestAnimationFrame(tick)
  }
  let onScreen = true
  const run = () => {
    cancelAnimationFrame(raf)
    if (disposed || !started || !onScreen || document.hidden) return
    last = performance.now() / 1000
    raf = requestAnimationFrame(tick)
  }
  const io = new IntersectionObserver(([e]) => {
    onScreen = !!e?.isIntersecting
    run()
  })
  io.observe(surface)
  document.addEventListener('visibilitychange', run)

  // --- pointer: the window light follows it; a tap moves the drink on a step ---
  let down: { x: number; y: number; t: number } | null = null
  const local = (e: PointerEvent) => {
    const r = surface.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }
  }
  const onMove = (e: PointerEvent) => {
    const p = local(e)
    look.x = p.x / p.w - 0.5
    look.y = p.y / p.h - 0.5
  }
  const onDown = (e: PointerEvent) => {
    if ((e.target as Element).closest('a, button')) return
    const p = local(e)
    down = { x: p.x, y: p.y, t: performance.now() }
    pressing = true
    const { x, y, tile } = s.cam
    s.press = [Math.round((p.x - x) / tile), Math.round((p.y - y) / tile), s.press[2]]
  }
  const onUp = (e: PointerEvent) => {
    pressing = false
    if (!down) return
    const p = local(e)
    const tap = Math.hypot(p.x - down.x, p.y - down.y) < 12 && performance.now() - down.t < 500
    down = null
    if (!tap) return
    if (begun && current === STEPS.length - 1) return handle.play()
    setPlaying(false)
    go(begun ? current + 1 : 0, p.x, p.y)
  }
  const onLeave = () => {
    pressing = false
    down = null
  }
  surface.addEventListener('pointermove', onMove)
  surface.addEventListener('pointerdown', onDown)
  surface.addEventListener('pointerup', onUp)
  surface.addEventListener('pointerleave', onLeave)
  surface.addEventListener('pointercancel', onLeave)

  let pending = 0
  const relayout = () => {
    cancelAnimationFrame(pending)
    pending = requestAnimationFrame(() => layout(wall))
  }

  const handle = {
    calm,
    /** Jump to a step by hand (stops the drink playing). */
    pick(step: number) {
      setPlaying(false)
      go(step)
    },
    /** Make the whole drink, from the first pour. */
    play() {
      go(0)
      setPlaying(true)
    },
    /** Lay out, show the bar waiting with an empty glass, and start drawing. */
    start() {
      if (disposed || started) return
      started = true
      s.junc = SHELF
      layout(wall)
      show(0, 0, 0, true)
      addEventListener('resize', relayout)
      run()
    },
    dispose() {
      disposed = true
      cancelAnimationFrame(raf)
      cancelAnimationFrame(pending)
      io.disconnect()
      removeEventListener('resize', relayout)
      document.removeEventListener('visibilitychange', run)
      surface.removeEventListener('pointermove', onMove)
      surface.removeEventListener('pointerdown', onDown)
      surface.removeEventListener('pointerup', onUp)
      surface.removeEventListener('pointerleave', onLeave)
      surface.removeEventListener('pointercancel', onLeave)
    },
  }
  return handle
}
