import L from 'leaflet'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { normalize, type Place, type Sun } from './sun'
import 'leaflet/dist/leaflet.css'

/** Drawing on the map, in pixels. */
const SIZE = 260
const REACH = 100
const RAD = Math.PI / 180

/** A spot on the map's drawing, a distance along a compass direction. */
const at = (azimuth: number, distance: number) =>
  `${(Math.sin(azimuth * RAD) * distance).toFixed(2)} ${(-Math.cos(azimuth * RAD) * distance).toFixed(2)}`

/** Which way the camera pointed, and how much it took in when the lens is known. */
function CameraWedge({ heading, fov, reach }: { heading: number; fov: number | null; reach: number }) {
  return (
    <g className="sun-camera">
      {fov && (
        <path
          d={`M0 0 L${at(heading - fov / 2, reach)} A${reach} ${reach} 0 ${fov > 180 ? 1 : 0} 1 ${at(heading + fov / 2, reach)} Z`}
        />
      )}
      <path className="sun-axis" d={`M0 0 L${at(heading, reach)}`} />
    </g>
  )
}

/**
 * The place on OpenStreetMap, with the camera, sun and shadow directions drawn over it at a fixed
 * size. A click moves the place and the handle turns the camera.
 *
 * Leaflet reads `window` as it loads, so import this file lazily and only in the browser.
 */
export default function PlaceMap({
  place,
  sun,
  heading,
  fov,
  onPlace,
  onHeading,
}: {
  place: Place | null
  sun: Sun | null
  heading: number | null
  fov: number | null
  onPlace: (place: Place) => void
  onHeading: (heading: number) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const clicked = useRef(false)
  /** Leaflet asks for no tiles until it is given a view. */
  const hasView = useRef(false)
  const [view, setView] = useState<{ map: L.Map; marker: L.Marker; overlay: HTMLElement } | null>(null)

  // The map is made once, so it reaches the current callback through a ref.
  const pick = useRef(onPlace)
  useEffect(() => {
    pick.current = onPlace
  })

  useEffect(() => {
    const map = L.map(box.current!, { scrollWheelZoom: false })
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map)
    map.on('click', (e) => {
      const { lat, lng } = e.latlng.wrap()
      clicked.current = true
      pick.current({ lat: Number(lat.toFixed(5)), lon: Number(lng.toFixed(5)) })
    })

    const overlay = document.createElement('div')
    const icon = L.divIcon({ html: overlay, className: 'sun-overlay', iconSize: [SIZE, SIZE] })
    const marker = L.marker([0, 0], { icon, interactive: false, keyboard: false })
    const resize = new ResizeObserver(() => map.invalidateSize())
    resize.observe(box.current!)
    setView({ map, marker, overlay })
    return () => {
      resize.disconnect()
      map.remove()
    }
  }, [])

  const lat = place?.lat
  const lon = place?.lon
  useEffect(() => {
    if (!view) return
    if (lat === undefined || lon === undefined) {
      view.marker.remove()
      // Only to pick a place from; a place being retyped leaves the map where it is.
      if (!hasView.current) view.map.setView([25, 0], 1)
      hasView.current = true
      return
    }
    if (clicked.current) {
      clicked.current = false
      view.marker.setLatLng([lat, lon]).addTo(view.map)
      return
    }
    // Open on a known place at once, then wait for typing to settle: half-typed coordinates are
    // somewhere else, and shouldn't fetch tiles.
    const timer = setTimeout(() => {
      view.map.setView([lat, lon], 16, { animate: false })
      view.marker.setLatLng([lat, lon]).addTo(view.map)
      hasView.current = true
    }, hasView.current ? 1000 : 0)
    return () => clearTimeout(timer)
  }, [view, lat, lon])

  const rotate = (e: PointerEvent<SVGElement>) => {
    const frame = e.currentTarget.ownerSVGElement!.getBoundingClientRect()
    const x = e.clientX - frame.left - frame.width / 2
    const y = e.clientY - frame.top - frame.height / 2
    onHeading(Math.round(normalize(Math.atan2(x, -y) / RAD)) % 360)
  }

  const end = (azimuth: number) => ({
    x2: Math.sin(azimuth * RAD) * REACH,
    y2: -Math.cos(azimuth * RAD) * REACH,
  })
  const handle = end(heading ?? 0)

  return (
    <>
      <div ref={box} className="sun-map" role="region" aria-label="Map of where the photo was taken" />
      {view &&
        place &&
        createPortal(
          <svg viewBox={`${-SIZE / 2} ${-SIZE / 2} ${SIZE} ${SIZE}`} aria-hidden="true">
            {heading !== null && <CameraWedge heading={heading} fov={fov} reach={REACH} />}
            {sun && sun.altitude > 0 && (
              <>
                <line className="sun-shadow" {...end(sun.azimuth + 180)} />
                <line className="sun-ray" {...end(sun.azimuth)} />
                <circle className="sun-disc" cx={end(sun.azimuth).x2} cy={end(sun.azimuth).y2} r={8} />
              </>
            )}
            <circle className="sun-you" r={4} />
            <circle
              className={heading === null ? 'sun-handle unset' : 'sun-handle'}
              cx={handle.x2}
              cy={handle.y2}
              r={11}
              // Keep the map from panning, and from taking the release as a click on a new place.
              onMouseDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => {
                e.stopPropagation()
                e.currentTarget.setPointerCapture(e.pointerId)
              }}
              onPointerMove={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) rotate(e)
              }}
            >
              <title>Drag to point the camera</title>
            </circle>
          </svg>,
          view.overlay,
        )}
    </>
  )
}
