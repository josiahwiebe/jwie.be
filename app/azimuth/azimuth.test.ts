/**
 * Run with `bun test`. Expected values come from outside this code: positions from JPL Horizons
 * (ssd.jpl.nasa.gov/horizons), rise, set and civil twilight from the US Naval Observatory
 * (aa.usno.navy.mil/data).
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { localOffset, parseOffset } from './offset'
import { bestPosition, bestStarts, rateLight, suggest } from './best'
import { shadowFalls } from './format'
import { bump, cutCorner, hits, slabOf, type Block, areaOf, crossed, freeSpot, freshBooth, lengthen, moveCorner, tidy, type Corner, doorSun, doorSunThroughDay, fromLink, overlap, parked, readBooth, SAMPLE, sideToward, sticksOut, sunOnPlan, toLink, type Vehicle } from './booth'
import { above, coachShape } from './coach-shape'
import { paintOrder, shadeBands, slab, arrange, directions, intoSun, positionText, contains, reach, shade, shadeHeight, shadeOnSide, shadowPerFoot, stand, squarely, STILL, verdicts, type Mode } from './setup'
import { acrossFrame, dayAt, fieldOfView, parseWallTime, shadowRatio, sunAt, turn } from './sun'

const WINNIPEG = { lat: 49.8951, lon: -97.1384 }
const SYDNEY = { lat: -33.8688, lon: 151.2093 }
const TAMPA = { lat: 27.9486, lon: -82.4616 }
const TROMSO = { lat: 69.6492, lon: 18.9553 }

const near = (actual: number, expected: number, within: number, what: string) =>
  assert.ok(Math.abs(actual - expected) <= within, `${what}: got ${actual}, expected ${expected}`)

const clock = (minute: number | undefined) => {
  assert.ok(minute !== undefined)
  const m = Math.round(minute)
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** Horizons gives daytime positions as seen through the air, and night ones without it. */
const HORIZONS = [
  ['Winnipeg, summer afternoon', WINNIPEG, '2025-06-21T20:30Z', 232.376477, 54.766408],
  ['Winnipeg, winter morning', WINNIPEG, '2025-12-21T17:00Z', 159.509777, 14.237129],
  ['Sydney, summer morning', SYDNEY, '2025-12-21T23:00Z', 86.252537, 50.838578],
  ['Sydney, winter noon, sun in the north', SYDNEY, '2025-06-21T02:00Z', 359.16293, 32.71244],
  ['Cape Town, equinox afternoon', { lat: -33.9249, lon: 18.4241 }, '2024-03-20T15:00Z', 286.957264, 23.157715],
  ['Quito, on the equator', { lat: -0.1807, lon: -78.4678 }, '2024-09-22T14:00Z', 89.857255, 43.424187],
  ['Tampa, winter morning', TAMPA, '2027-01-15T14:30Z', 131.862462, 23.00664],
  ['Tampa, winter afternoon', TAMPA, '2027-01-15T21:00Z', 230.193953, 21.12583],
  ['Tromsø, midnight sun', TROMSO, '2025-06-21T23:00Z', 3.184802, 3.338761],
  ['London, midnight', { lat: 51.5074, lon: -0.1278 }, '2025-03-01T00:30Z', 6.114463, -45.918077],
  ['Sydney, night', SYDNEY, '2025-06-21T12:00Z', 255.514603, -62.414134],
  ['Tromsø, noon in the polar night', TROMSO, '2025-12-21T11:00Z', 184.056212, -3.144133],
] as const

for (const [name, place, instant, azimuth, altitude] of HORIZONS) {
  test(`position: ${name}`, () => {
    const sun = sunAt(new Date(instant), place)
    near(turn(azimuth, sun.azimuth), 0, 0.02, 'azimuth')
    near(altitude > 0 ? sun.altitude : sun.trueAltitude, altitude, 0.02, 'altitude')
    assert.equal(shadowRatio(sun) === null, altitude < 0)
  })
}

const USNO = [
  ['Winnipeg', WINNIPEG, '2025-06-21', -5, ['04:35', '05:20', '21:41', '22:26']],
  ['Sydney in summer', SYDNEY, '2025-12-21', 11, ['05:12', '05:41', '20:06', '20:35']],
  ['Sydney in winter', SYDNEY, '2025-06-21', 10, ['06:32', '07:00', '16:54', '17:22']],
  ['Auckland', { lat: -36.8485, lon: 174.7633 }, '2025-01-10', 13, ['05:43', '06:13', '20:43', '21:13']],
] as const

for (const [name, place, date, hours, expected] of USNO) {
  test(`rise and set: ${name}`, () => {
    const day = dayAt(date, hours * 60, place)
    const blue = day.spans.filter((s) => s.phase === 'blue')
    // Blue hour starts and ends with civil twilight, at 6° below the horizon.
    const got = [blue[0]?.from, day.sunrises[0], day.sunsets[0], blue.at(-1)?.to].map(clock)
    assert.deepEqual(got, [...expected])
  })
}

test('polar night has twilight but no sunrise', () => {
  const day = dayAt('2025-12-21', 60, TROMSO)
  assert.deepEqual([day.sunrises, day.sunsets], [[], []])
  // USNO: civil twilight 09:31 to 13:53.
  const light = day.spans.filter((s) => s.phase !== 'night')
  assert.deepEqual([clock(light[0]?.from), clock(light.at(-1)?.to)], ['09:31', '13:53'])
})

test('phases cover the whole day without gaps', () => {
  for (const place of [WINNIPEG, SYDNEY, TROMSO]) {
    const { spans } = dayAt('2025-06-21', 0, place)
    assert.equal(spans[0]?.from, 0)
    assert.equal(spans.at(-1)?.to, 1440)
    spans.slice(1).forEach((span, i) => assert.equal(span.from, spans[i]?.to))
  }
})

test('blank and malformed values are missing, not zero', () => {
  for (const bad of [undefined, '', '   ', ':', '+5', 'null', '+99:00']) assert.equal(parseOffset(bad), null)
  for (const bad of ['', '0000-00-00T00:00', '2025-02-31T10:00', '2025-06-21T25:00']) {
    assert.equal(parseWallTime(bad), null)
  }
  assert.equal(parseOffset('+00:00'), 0)
  assert.equal(parseOffset('-03:30'), -210)
  assert.equal(parseOffset('+05:45'), 345)
})

test('the offset from the place follows daylight time', () => {
  const at = (text: string, place = WINNIPEG) => localOffset(place, parseWallTime(text)!)
  assert.deepEqual(at('2025-06-21T12:00'), { zone: 'America/Winnipeg', minutes: -300 })
  assert.deepEqual(at('2025-12-21T12:00'), { zone: 'America/Winnipeg', minutes: -360 })
  // Clocks went forward at 2:00 on 9 March 2025.
  assert.equal(at('2025-03-09T01:30')?.minutes, -360)
  assert.equal(at('2025-03-09T03:30')?.minutes, -300)
  assert.equal(at('2025-12-21T12:00', SYDNEY)?.minutes, 660)
  assert.equal(at('2025-01-10T12:00', { lat: 51.5074, lon: -0.1278 })?.minutes, 0)
})

test('lens and frame', () => {
  // A 36 × 24 mm frame at 50 mm covers 39.6° across; on its side, 27.0°.
  near(fieldOfView(50, 3, 2), 39.6, 0.05, 'landscape')
  near(fieldOfView(50, 2, 3), 27, 0.05, 'portrait')
  assert.equal(acrossFrame(0, 60), 0.5)
  near(acrossFrame(30, 60)!, 1, 1e-9, 'right edge')
  assert.equal(acrossFrame(-31, 60), null)
  assert.equal(turn(350, 10), 20)
  assert.equal(turn(10, 350), -20)
})

test('a half-typed year still has an offset, so the page keeps its shape', () => {
  assert.deepEqual(localOffset(WINNIPEG, parseWallTime('0002-12-21T12:00')!), { zone: 'America/Winnipeg', minutes: -388 })
})

const tampa = dayAt('2027-01-15', -300, TAMPA)
const SIZES = { long: 25, deep: 8, tall: 10, person: 4, camera: 20 }

test('facing the afternoon sun means starting in the morning, and the reverse', () => {
  const noon = 12.5 * 60
  for (const facing of [false, true]) {
    const starts = (heading: number) => bestStarts(tampa, heading, facing ? (heading + 180) % 360 : null, 60)
    assert.equal(starts(230).length, 1)
    assert.ok(starts(230)[0]!.latest + 60 < noon + 60, 'southwest')
    assert.equal(starts(130).length, 1)
    assert.ok(starts(130)[0]!.earliest > noon - 60, 'southeast')
  }
})

test('recommended starts keep good light to the end, at any heading and length', () => {
  for (const place of [TAMPA, WINNIPEG, SYDNEY, TROMSO]) {
    for (const date of ['2025-06-21', '2025-12-21']) {
      const day = dayAt(date, Math.round(place.lon / 15) * 60, place)
      for (let heading = 0; heading < 360; heading += 45) {
        for (const facing of [null, (heading + 180) % 360, (heading + 230) % 360]) {
          for (const length of [1, 60, 240]) {
            for (const start of bestStarts(day, heading, facing, length)) {
              assert.ok(start.earliest >= 0 && start.latest + length <= 1440)
              for (const from of [start.earliest, start.latest]) {
                for (const sun of day.suns.slice(from, from + length + 1)) {
                  assert.ok(rateLight(sun, heading, facing) >= start.rating - 0.0501)
                  assert.ok(sun.altitude > 0 && !intoSun(sun, heading))
                  if (facing !== null) assert.ok(squarely(sun, facing) > 0, 'the filmed side is in the sun')
                }
              }
            }
          }
        }
      }
    }
  }
})

test('no recommendation when there is none to make', () => {
  assert.deepEqual(bestStarts(dayAt('2025-12-21', 60, TROMSO), 0, null, 60), [])
  assert.deepEqual(bestStarts(tampa, 180, null, 720), [])
  // A side facing north gets no winter sun in Tampa, whatever the camera does on that side.
  assert.deepEqual(bestStarts(tampa, 180, 0, 60), [])
})

const near2 = (a: { x: number; y: number }, b: { x: number; y: number }, what: string) => {
  near(a.x, b.x, 1e-6, `${what} east`)
  near(a.y, b.y, 1e-6, `${what} north`)
}

test('moving the camera leaves the motorhome parked', () => {
  const before = arrange(0, STILL, SIZES, true)
  // Looking north, the camera stands south of the person, who stands south of the motorhome.
  near2(before.person, { x: 0, y: -8 }, 'person')
  near2(before.camera, { x: 0, y: -28 }, 'camera')
  const after = arrange(0, { ...STILL, camera: 40 }, SIZES, true)
  after.motorhome!.corners.forEach((c, i) => near2(c, before.motorhome!.corners[i]!, 'corner'))
  near2(after.person, before.person, 'person')
  assert.ok(after.camera.x > 10, 'its own right is east when it looks north')
  near(Math.hypot(after.camera.x - after.person.x, after.camera.y - after.person.y), 20, 1e-6, 'distance')
  assert.equal(after.heading, 320)
})

test('moving the motorhome leaves the camera looking the same way', () => {
  const after = arrange(0, { ...STILL, motorhome: 30 }, SIZES, true)
  assert.equal(after.heading, 0)
  assert.equal(after.motorhome!.facing, 210)
  near2({ x: after.camera.x - after.person.x, y: after.camera.y - after.person.y }, { x: 0, y: -20 }, 'camera from person')
})

test('moving both keeps the framing, and the other side keeps the motorhome parked', () => {
  const both = directions(200, { ...STILL, both: 50 }, true)
  assert.deepEqual(both, { heading: 250, facing: 70 })
  const first = arrange(200, STILL, SIZES, true)
  const other = arrange(200, { ...STILL, flipped: true }, SIZES, true)
  assert.equal(other.heading, 20)
  near(turn(first.motorhome!.nose, other.motorhome!.nose), 0, 1e-9, 'nose')
  near2(other.person, { x: -first.person.x, y: -first.person.y }, 'person on the other side')
  const places = (setup: typeof first) => setup.motorhome!.corners.map((c) => `${c.x.toFixed(6)},${c.y.toFixed(6)}`).sort()
  assert.deepEqual(places(other), places(first))
})

test('suggestions move only what they may, and light the face and the filmed side throughout', () => {
  let found = 0
  for (const day of [tampa, dayAt('2025-06-21', -300, WINNIPEG), dayAt('2025-06-21', 600, SYDNEY)]) {
    for (const photo of [0, 100, 200, 315]) {
      for (const mode of ['camera', 'motorhome', 'both'] as const satisfies Mode[]) {
        const moves = { ...STILL, camera: mode === 'camera' ? 0 : 20, both: mode === 'both' ? 0 : 10 }
        const choice = { photo, mode, moves, motorhome: true }
        const still = directions(photo, moves, true)
        const stay = bestStarts(day, still.heading, still.facing, 60)[0]?.rating ?? 0
        const all = suggest(day, 60, choice)
        assert.ok((all[0]?.rating ?? 0) >= stay - 0.15, 'no worse than staying put, beyond the price of moving')
        for (const s of all) {
          found++
          const [least, most] = reach(mode, moves, true)
          assert.ok(s.moves[mode] >= least && s.moves[mode] <= most)
          assert.deepEqual({ ...s.moves, [mode]: 0, flipped: false }, { ...moves, [mode]: 0 })
          if (mode !== 'camera') assert.equal(s.moves.flipped, false)
          const { heading, facing } = directions(photo, s.moves, true)
          for (const sun of day.suns.slice(s.minute, s.minute + 61)) {
            assert.ok(!intoSun(sun, heading) && squarely(sun, facing!) > 0)
            assert.ok(rateLight(sun, heading, facing) >= s.rating - 0.02)
          }
          // Offered again for the same moment, it's the same answer.
          assert.deepEqual(bestPosition(day, s.minute, 60, choice), s)
        }
      }
    }
  }
  assert.ok(found > 40, String(found))
})

test('shadows fall away from the sun', () => {
  assert.equal(shadowFalls(0, 0), 'toward you')
  assert.equal(shadowFalls(0, 180), 'away from you')
  assert.equal(shadowFalls(0, 90), 'to the left')
  assert.equal(shadowFalls(350, 280), 'to the right')
})

test('shade on a person drops a foot for each foot they step out, with the sun 45° up', () => {
  const ahead = { azimuth: 0, altitude: 45, trueAltitude: 45 }
  const setup = arrange(0, STILL, SIZES, true)
  near(shadeHeight(setup, ahead, setup.person), 6, 1e-3, '4 ft out')
  near(shadeHeight(setup, ahead, { x: 0, y: -13 }), 1, 1e-3, '9 ft out')
  assert.equal(shadeHeight(setup, ahead, { x: 0, y: -15 }), 0)
  assert.equal(shadeHeight(setup, ahead, { x: 14, y: -8 }), 0)
  assert.equal(shadeHeight(setup, { ...ahead, azimuth: 180 }, setup.person), 0)
})

test('verdicts', () => {
  const sun = { azimuth: 0, altitude: 45, trueAltitude: 45 }
  const say = (heading: number, at = sun, sizes = SIZES, withMotorhome = true) => {
    const { face, side, lens } = verdicts(arrange(heading, STILL, sizes, withMotorhome), at)
    return [face.text, side?.text, lens.text]
  }
  assert.deepEqual(say(0), ['In shade', 'In shade', 'Into the sun'])
  assert.deepEqual(say(0, sun, { ...SIZES, person: 9 }), ['In shadow, sun behind', 'In shade', 'Into the sun'])
  assert.deepEqual(say(0, sun, { ...SIZES, tall: 40 }), ['In shade', 'In shade', 'Shaded from the sun'])
  assert.deepEqual(say(180), ['Lit straight on', 'In the sun', 'Clear'])
  // Facing south with the sun in the northeast: behind the camera, on its left.
  assert.deepEqual(say(180, { ...sun, azimuth: 45 }), ['Lit, from the left', 'In the sun', 'Clear'])
  assert.deepEqual(say(0, { ...sun, azimuth: 92 }, SIZES, false), ['Half lit, from the right', undefined, 'Clear'])
  assert.deepEqual(say(0, { ...sun, altitude: -3 }), ['No sun', 'No sun', 'Clear'])
})

test('positions in words', () => {
  assert.equal(positionText(STILL, 'As in the photo'), 'As in the photo')
  assert.equal(positionText({ ...STILL, camera: -40 }, ''), 'Camera 40° to the left')
  assert.equal(
    positionText({ camera: 5, motorhome: -30, both: 0, flipped: true }, ''),
    'Other side, camera 5° to the right, motorhome 30° counterclockwise',
  )
})

test('the motorhome casts the shadow of its own shape, lower at the hood', () => {
  // Seen from the side with the sun 45° up behind it: shade reaches as far out as whatever's above is tall.
  const ahead = { azimuth: 0, altitude: 45, trueAltitude: 45 }
  const setup = arrange(0, STILL, SIZES, true)
  const reachAt = (x: number) => {
    let out = 0
    while (shadeHeight(setup, ahead, { x, y: -4 - out - 0.05 }) > 0) out += 0.05
    return out
  }
  near(reachAt(-5), 10, 0.11, 'behind the body')
  const hood = reachAt(11.5)
  assert.ok(hood > 3 && hood < 5.5, `behind the hood: ${hood}`)

  // Every piece is convex and fits the size given, whatever that is, and only the wheels touch the ground.
  for (const [long, tall] of [[25, 10.5], [19, 9], [40, 13]] as const) {
    for (const piece of coachShape(long, tall).pieces) {
      piece.forEach((b, i) => {
        const [a, c] = [piece.at(i - 1)!, piece[(i + 1) % piece.length]!]
        const bend = (b.along - a.along) * (c.up - b.up) - (b.up - a.up) * (c.along - b.along)
        assert.ok(bend <= 1e-9, `convex ${long} ${i}`)
        assert.ok(b.along >= 0 && b.along <= long + 1e-9 && b.up >= 0 && b.up <= tall + 1e-9)
      })
      assert.ok(above(piece, 2).every((s) => s.up >= 2))
    }
    const onGround = coachShape(long, tall).pieces.filter((piece) => piece.some((s) => s.up === 0))
    assert.equal(onGround.length, 2)
  }
})

test('the shadow matches a real one: light gets under the body, and the nose is narrower than the rest', () => {
  // Both were measured from a photo of a parked motorhome with the sun behind it.
  const sun = { azimuth: 322, altitude: 35.5, trueAltitude: 35.5 }
  const { motorhome } = arrange(0, STILL, { ...SIZES, tall: 9.9 }, true)
  const perFoot = shadowPerFoot(sun)!
  const corners = shade(motorhome!, perFoot).flat()
  // Off the tail, the shadow starts a foot or two out instead of at the body.
  const fromTail = Math.max(...shade(motorhome!, perFoot)[0]!.filter((p) => p.x < -8).map((p) => p.y))
  assert.ok(fromTail < 4 && fromTail > 1, String(fromTail))
  // Square to the way shadows run, the far corner of the nose comes in from a square block's.
  const across = (p: { x: number; y: number }) => (p.x * -perFoot.y + p.y * perFoot.x) / Math.hypot(perFoot.x, perFoot.y)
  const square = across({ x: 12.5, y: 4 })
  const nose = Math.max(...corners.map(across))
  assert.ok(square - nose > 0.8 && square - nose < 2, String(square - nose))
})

test('shade on a neighbour, two ways: thrown onto its side, and looked up spot by spot', () => {
  // One way lands the caster's corners on the side. The other asks, for spots on that side, whether the
  // caster's shade reaches them at that height. They share no working.
  let [checked, shaded] = [0, 0]
  const target = parked({ id: 't', name: '', x: 0, y: 0, turn: 0, long: 25, tall: 10 })
  for (const turn of [0, 35, 90, 160, 230, 310]) {
    for (const [x, y] of [[14, 0], [20, 10], [16, -14], [24, 4], [13, 18]] as const) {
      const other = parked({ id: 'o', name: '', x, y, turn, long: 25, tall: 10 })
      for (const azimuth of [20, 60, 90, 120, 155]) {
        for (const altitude of [12, 30, 50]) {
          const sun = { azimuth, altitude, trueAltitude: altitude }
          const shapes = shadeOnSide(target, [other], sun).map((shape) => shape.map((s) => ({ x: s.along, y: s.up })))
          for (const along of [2, 8, 14, 20]) {
            for (const up of [2, 5, 8.5]) {
              const thrown = shapes.some((shape) => contains(shape, { x: along, y: up }))
              // Two looks a little apart, to skip spots right on an edge.
              const looks = [-0.15, 0.15].flatMap((by) =>
                [-0.15, 0.15].map((rise) =>
                  shade(other, shadowPerFoot(sun)!, up + rise).some((shape) => contains(shape, stand(target, along + by, -0.001))),
                ),
              )
              if (new Set(looks).size > 1) continue
              checked++
              if (thrown) shaded++
              assert.equal(thrown, looks[0], JSON.stringify({ turn, x, y, azimuth, altitude, along, up }))
            }
          }
        }
      }
    }
  }
  assert.ok(checked > 3000 && shaded > 300, `${shaded} shaded of ${checked}`)
})

test('a booth: light on door sides, with neighbours in the way', () => {
  const at = (x: number, y: number, turn: number): Vehicle => ({ id: '', name: '', x, y, turn, long: 25, tall: 10 })
  // Nose up, so the door side faces right.
  const one = parked(at(0, 0, 0))
  const sun = { azimuth: 90, altitude: 20, trueAltitude: 20 }
  assert.equal(doorSun(one, [], sun), 1)
  assert.equal(doorSun(one, [], { ...sun, azimuth: 270 }), 0)
  assert.ok(doorSun(one, [parked(at(12, 0, 0))], sun) < 0.1, 'a neighbour 4 ft away blocks low sun, but for a gap over its hood')
  assert.equal(doorSun(one, [parked(at(60, 0, 0))], sun), 1, 'one 52 ft away does not')
  assert.equal(doorSun(one, [parked(at(-12, 0, 0))], sun), 1, 'nor does one behind it')
  const half = doorSun(one, [parked(at(14, 14, 0))], sun)
  assert.ok(half > 0 && half < 1, String(half))

  // Turning the whole plan changes nothing as long as its compass turns too.
  const [plain, turned] = [0, 70].map((up) => SAMPLE.layouts[0]!.vehicles.map((_, i) => doorSunThroughDay(SAMPLE.layouts[0]!, i, up, tampa)))
  assert.notDeepEqual(plain, turned)
  assert.equal(sunOnPlan({ ...sun, azimuth: 30 }, 50).azimuth, 340)

  // The side that's filmed is the one the camera is on.
  assert.equal(sideToward(at(0, 0, 0), { x: 20, y: 0 }).doorSide, true)
  assert.equal(sideToward(at(0, 0, 0), { x: -20, y: 0 }).doorSide, false)
  assert.equal(sideToward(at(0, 0, 130), { x: 0, y: 30 }).doorSide, false)
})

test('parking: overlaps and walls', () => {
  const at = (x: number, y: number, turn: number): Vehicle => ({ id: '', name: '', x, y, turn, long: 25, tall: 10 })
  assert.equal(overlap(at(20, 20, 0), at(28, 20, 0)), false, 'side by side, touching')
  assert.equal(overlap(at(20, 20, 0), at(27, 20, 0)), true)
  assert.equal(overlap(at(20, 20, 0), at(20, 45, 0)), false, 'nose to tail')
  assert.equal(overlap(at(20, 20, 45), at(32.5, 32.5, 135)), false)
  assert.equal(overlap(at(20, 20, 45), at(29, 29, 135)), true)
  const ell: [number, number][] = [[0, 0], [60, 0], [60, 30], [30, 30], [30, 60], [0, 60]]
  assert.equal(sticksOut(at(15, 40, 0), ell), false)
  assert.equal(sticksOut(at(45, 25, 0), ell), true)
})

test('booths survive a link, and anything else is turned away', () => {
  const at = { taken: '2026-01-12T11:15', lat: '27.9', lon: '-82.3', heading: '194' }
  const booth = { ...SAMPLE, name: 'Été – 1' }
  const back = fromLink(toLink({ booth, at }))!
  assert.deepEqual(back.at, at)
  assert.equal(back.booth.name, 'Été – 1')
  assert.deepEqual(back.booth.layouts[0]!.vehicles.map(({ id: _, ...v }) => v), SAMPLE.layouts[0]!.vehicles.map(({ id: _, ...v }) => v))
  const layout = SAMPLE.layouts[0]!
  for (const bad of [null, 5, {}, { ...SAMPLE, outline: [] }, { ...SAMPLE, up: 'x' }, { ...SAMPLE, layouts: [] }, { ...SAMPLE, up: null },
    { ...SAMPLE, layouts: [{ ...layout, camera: { x: 1 } }] }, { ...SAMPLE, layouts: [{ ...layout, vehicles: Array(99).fill(layout.vehicles[0]) }] },
    { ...SAMPLE, layouts: [{ ...layout, vehicles: [{ ...layout.vehicles[0], long: 1e9 }] }] }]) {
    assert.equal(readBooth(bad), null, JSON.stringify(bad)?.slice(0, 60))
  }
  for (const text of ['', '!!!', 'e30', toLink({ booth: 1, at } as never)]) assert.equal(fromLink(text), null)
})

test('leaving out far-off motorhomes never changes what is in shade', () => {
  let [inShade, checked] = [0, 0]
  for (const turn of [0, 40, 110, 250]) {
    const others = [parked({ id: '', name: '', x: 0, y: 0, turn, long: 25, tall: 10 }), parked({ id: '', name: '', x: 40, y: 6, turn: turn + 70, long: 25, tall: 10 })]
    for (const azimuth of [15, 100, 200, 320]) {
      for (const altitude of [6, 25, 60]) {
        const sun = { azimuth, altitude, trueAltitude: altitude }
        const setup = { heading: 0, camera: { x: 0, y: 0 }, person: { x: 0, y: 0 }, motorhome: null, others }
        for (let x = -60; x <= 100; x += 8) {
          for (let y = -60; y <= 60; y += 8) {
            const top = shadeHeight(setup, sun, { x, y })
            checked++
            if (top > 0) inShade++
            for (const height of [0.5, 3, 6, 9]) {
              const shaded = others.some((one) => shade(one, shadowPerFoot(sun)!, height).some((shape) => contains(shape, { x, y })))
              assert.ok(!shaded || top >= height - 0.01, JSON.stringify({ turn, azimuth, altitude, x, y, height, top }))
            }
          }
        }
      }
    }
  }
  assert.ok(inShade > 500 && inShade < checked, `${inShade} of ${checked}`)
})

test('booth shapes: lengths and corners change without losing their square corners', () => {
  const box: Corner[] = [[0, 0], [60, 0], [60, 40], [0, 40]]
  assert.deepEqual(lengthen(box, 0, 80), [[0, 0], [80, 0], [80, 40], [0, 40]])
  assert.deepEqual(lengthen(box, 3, 50), [[0, -0], [60, -0], [60, 40], [0, 40]].map(([x, y], i) => (i < 2 ? [x, -10] : [x, y])))
  // Typing 8 on the way to 80 goes through a smaller booth, and has to come back exactly.
  assert.deepEqual(lengthen(lengthen(box, 0, 8), 0, 80), lengthen(box, 0, 80))
  assert.deepEqual(lengthen([[0, 0], [10, 0], [10, 10], [30, 10]], 0, 15, false), [[0, 0], [15, 0], [15, 10], [35, 10]])
  assert.deepEqual(moveCorner(box, 2, [70, 45]), [[0, 0], [70, 0], [70, 45], [0, 45]])
  assert.deepEqual(moveCorner([[0, 0], [20, 10], [40, 0]], 1, [20, 15]), [[0, 0], [20, 15], [40, 0]], 'slanted walls just follow')
  assert.deepEqual(tidy([[0, 0], [30, 0], [60, 0], [60, 40], [0, 40]]), box)
  assert.equal(areaOf(box), 2400)
  assert.equal(areaOf([...box].reverse()), -2400)
})

test('booth shapes: walls that cross or double back are caught, and odd shapes are not', () => {
  const tee: Corner[] = [[0, 0], [80, 0], [80, 50], [60, 50], [60, 60], [50, 60], [50, 90], [25, 90], [25, 45], [0, 45]]
  for (const fine of [SAMPLE.outline, tee, [...tee].reverse(), [[0, 0], [40, 0], [20, 30]] satisfies Corner[]]) assert.equal(crossed(fine), false)
  assert.equal(crossed([[0, 0], [40, 40], [40, 0], [0, 40]]), true, 'a bow tie')
  assert.equal(crossed([[0, 0], [40, 0], [40, 30], [20, 30], [20, -10], [0, -10]]), true, 'a wall through another')
  assert.equal(crossed([[0, 0], [40, 0], [20, 0], [20, 30]]), true, 'doubling back')
  assert.equal(crossed([[0, 0], [40, 0], [40, 30], [20, 0], [0, 30]]), true, 'a corner on another wall')
})

test('a drawn booth fills up without anything overlapping', () => {
  const booth = freshBooth({ name: 'L', up: 0, outline: [[0, 0], [70, 0], [70, 30], [30, 30], [30, 70], [0, 70]] })
  assert.deepEqual(fromLink(toLink({ booth, at: null }))?.booth, booth)
  const all: Vehicle[] = []
  for (let i = 0; i < 6; i++) {
    const one = { id: String(i), name: '', long: 25, tall: 10, ...freeSpot(booth.outline, { vehicles: all, blocks: [] }, 25) }
    assert.ok(!sticksOut(one, booth.outline) && !all.some((v) => overlap(v, one)), JSON.stringify(one))
    all.push(one)
  }
  const { camera, person } = booth.layouts[0]!
  assert.ok(camera.y > person.y, 'the camera looks at the person')
})

test('tents and displays: shade at a spot, worked out and looked up', () => {
  // shadeBands follows the light up from the spot. The other way asks if the shadow at a height covers it.
  let [checked, inShade, underneath] = [0, 0, 0]
  for (const under of [0, 8]) {
    for (const turned of [0, 25, 100]) {
      const one = slab({ x: 0, y: 0 }, turned, { wide: 20, deep: 10, tall: 11, under })
      const setup = { heading: 0, camera: { x: 0, y: 0 }, person: { x: 0, y: 0 }, motorhome: null, blocks: [one] }
      for (const azimuth of [10, 95, 200, 290]) {
        for (const altitude of [8, 30, 65]) {
          const sun = { azimuth, altitude, trueAltitude: altitude }
          for (let x = -40; x <= 40; x += 5.3) {
            for (let y = -40; y <= 40; y += 5.3) {
              const bands = shadeBands(setup, sun, { x, y })
              for (const height of [0.2, 3, 5, 7.5, 9.5]) {
                const near = [-0.1, 0.1].map((by) => bands.some(([low, high]) => low <= height + by && height + by <= high))
                if (near[0] !== near[1]) continue
                const looked = shade(one, shadowPerFoot(sun)!, height).some((shape) => contains(shape, { x, y }))
                const edge = [[0.1, 0], [-0.1, 0], [0, 0.1], [0, -0.1]].some(([dx, dy]) => shade(one, shadowPerFoot(sun)!, height).some((shape) => contains(shape, { x: x + dx!, y: y + dy! })) !== looked)
                if (edge) continue
                checked++
                if (looked) inShade++
                if (looked && bands[0]![0] > 0) underneath++
                assert.equal(near[0], looked, JSON.stringify({ under, turned, azimuth, altitude, x, y, height, bands }))
              }
            }
          }
        }
      }
    }
  }
  assert.ok(checked > 8000 && inShade > 500 && underneath > 50, `${checked} ${inShade} ${underneath}`)

  // Someone in the middle of a tent: shaded at noon, lit under the edge when the sun is low.
  const tent = { heading: 0, camera: { x: 0, y: -20 }, person: { x: 0, y: 0 }, motorhome: null, blocks: [slab({ x: 0, y: 0 }, 0, { wide: 20, deep: 10, tall: 11, under: 8 })] }
  assert.equal(verdicts(tent, { azimuth: 180, altitude: 60, trueAltitude: 60 }).face.text, 'In shade')
  assert.equal(verdicts(tent, { azimuth: 180, altitude: 15, trueAltitude: 15 }).face.text, 'Lit straight on')
})

test('a wall in front of a motorhome keeps the sun off its door side', () => {
  const one = parked({ id: '', name: '', x: 0, y: 0, turn: 0, long: 25, tall: 10 })
  const wall: Block = { id: '', name: '', x: 10, y: 0, turn: 90, wide: 40, deep: 1, tall: 12, under: 0 }
  const sun = { azimuth: 90, altitude: 20, trueAltitude: 20 }
  assert.equal(doorSun(one, [slabOf(wall)], sun), 0)
  assert.equal(doorSun(one, [slabOf({ ...wall, x: -10 })], sun), 1, 'not from behind')
  assert.equal(doorSun(one, [slabOf({ ...wall, x: 60 })], sun), 1, 'nor from far off')
  const tent: Block = { ...wall, x: 0, turn: 0, wide: 40, deep: 40, tall: 14, under: 12 }
  assert.equal(hits({ id: '', name: '', x: 0, y: 0, turn: 0, long: 25, tall: 10 }, tent), false, 'fits under')
  assert.equal(hits({ id: '', name: '', x: 0, y: 0, turn: 0, long: 25, tall: 13 }, tent), true, 'too tall')
})

test('things are drawn from the back, even beside something long', () => {
  const at = (x: number, y: number, wide: number, deep: number) => slab({ x, y }, 0, { wide, deep, tall: 10, under: 0 }).corners
  const camera = { x: 0, y: 0 }
  assert.deepEqual(paintOrder(camera, [at(0, 10, 4, 4), at(0, 30, 4, 4), at(0, 20, 4, 4)]), [1, 2, 0])
  // The long wall's middle is further off than the box behind its near end.
  assert.deepEqual(paintOrder(camera, [at(60, 10, 130, 2), at(0, 20, 6, 6)]), [1, 0])
  assert.deepEqual(paintOrder(camera, [at(60, 30, 130, 2), [{ x: 0, y: 26 }], at(0, 40, 6, 6)]), [2, 0, 1])
})

test('bumps, cut corners, and links from before either', () => {
  const box: Corner[] = [[0, 0], [60, 0], [60, 40], [0, 40]]
  assert.deepEqual(bump(box, 0, 10), [[0, 0], [20, 0], [20, -10], [40, -10], [40, 0], [60, 0], [60, 40], [0, 40]])
  assert.equal(areaOf(bump(box, 1, 10)) > 2400 && areaOf(bump(box, 1, -10)) < 2400, true)
  assert.equal(Math.abs(areaOf(bump([...box].reverse(), 2, 10))) > 2400, true, 'out is out, whichever way round it was drawn')
  assert.deepEqual(cutCorner(box, 1, 8), [[0, 0], [52, 0], [60, 8], [60, 40], [0, 40]])
  assert.deepEqual(cutCorner(box, 0, 100), [[0, 20], [30, 0], [60, 0], [60, 40], [0, 40]])
  const old = JSON.parse(JSON.stringify(SAMPLE))
  for (const layout of old.layouts) { delete layout.blocks; for (const v of layout.vehicles) delete v.tall }
  const read = readBooth(old)!
  assert.deepEqual(read.layouts[0]!.blocks, [])
  assert.equal(read.layouts[0]!.vehicles[0]!.tall, 10)
  const block = { id: '', name: 'Tent', x: 1, y: 2, turn: 0, wide: 20, deep: 10, tall: 11, under: 8 }
  const using = (b: object) => readBooth({ ...SAMPLE, layouts: [{ ...SAMPLE.layouts[0], blocks: [b] }] })
  assert.ok(using(block))
  for (const bad of [{ wide: 0 }, { tall: 1e6 }, { under: 11 }, { under: -1 }, { deep: '5' }]) assert.equal(using({ ...block, ...bad }), null)
})
