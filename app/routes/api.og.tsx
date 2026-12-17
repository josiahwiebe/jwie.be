import type { LoaderFunctionArgs } from 'react-router'
import { ImageResponse } from '@vercel/og'

/**
 * Open Graph image: the title in Tiempos, the wordmark and URL in OpenMono Kinky, on white.
 * Fonts are fetched from the site itself: Tiempos is downloaded to /fonts/licensed at build
 * time (never in the repo), and @vercel/og reads TTF/WOFF but not WOFF2, hence the TTF cut of Kinky.
 */
export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url)
  const title = url.searchParams.get('title')?.slice(0, 100) || 'Josiah Wiebe'
  const load = (path: string) => fetch(new URL(path, url)).then((r) => (r.ok ? r.arrayBuffer() : null))
  const [serif, mono] = await Promise.all([
    load('/fonts/licensed/TiemposTextWeb-Regular.woff'),
    load('/fonts/openmono/OpenMonoKinky-Medium-og.ttf'),
  ])
  const monoFamily = mono ? 'OpenMono Kinky' : 'monospace'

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
          fontFamily: serif ? 'Tiempos' : 'serif',
        }}
      >
        <div style={{ display: 'flex', fontFamily: monoFamily, fontSize: 28, letterSpacing: 2, textTransform: 'uppercase' }}>
          Josiah Wiebe
        </div>
        <div style={{ display: 'flex', fontSize: title.length > 40 ? 76 : 96, lineHeight: 1.05, letterSpacing: -2 }}>
          {title}
        </div>
        <div
          style={{
            display: 'flex',
            borderTop: '2px solid #ebebef',
            paddingTop: 24,
            fontFamily: monoFamily,
            fontSize: 24,
            color: '#2442a8',
          }}
        >
          jwww.me
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [
        ...(serif ? [{ data: serif, name: 'Tiempos', style: 'normal' as const, weight: 400 as const }] : []),
        ...(mono ? [{ data: mono, name: 'OpenMono Kinky', style: 'normal' as const, weight: 500 as const }] : []),
      ],
      headers: { 'Cache-Control': 'public, max-age=31536000, immutable' },
    },
  )
}
