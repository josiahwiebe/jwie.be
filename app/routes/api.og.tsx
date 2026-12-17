import type { LoaderFunctionArgs } from 'react-router'
import { ImageResponse } from '@vercel/og'

/**
 * Open Graph image: the title in Tiempos on white, matching the site.
 * Tiempos is fetched from the site's own /fonts/licensed (downloaded at build time,
 * never in the repo); @vercel/og reads WOFF but not WOFF2.
 */
export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url)
  const title = url.searchParams.get('title')?.slice(0, 100) || 'Josiah Wiebe'
  const font = await fetch(new URL('/fonts/licensed/TiemposTextWeb-Regular.woff', url)).then((r) =>
    r.ok ? r.arrayBuffer() : null,
  )

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '72px 80px',
          background: '#fff',
          color: '#1b1b1f',
          fontFamily: font ? 'Tiempos' : 'serif',
        }}
      >
        <div style={{ display: 'flex', fontSize: 26, letterSpacing: 4, textTransform: 'uppercase', color: '#6b6b74' }}>
          Josiah Wiebe
        </div>
        <div style={{ display: 'flex', fontSize: title.length > 40 ? 76 : 96, lineHeight: 1.05, letterSpacing: -2 }}>
          {title}
        </div>
        <div style={{ display: 'flex', borderTop: '2px solid #ebebef', paddingTop: 24, fontSize: 26, color: '#2442a8' }}>
          jwww.me
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: font ? [{ data: font, name: 'Tiempos', style: 'normal', weight: 400 }] : [],
      headers: { 'Cache-Control': 'public, max-age=31536000, immutable' },
    },
  )
}
