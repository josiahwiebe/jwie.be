import { Links, Meta, Outlet, Scripts, ScrollRestoration, isRouteErrorResponse, Link, useLocation } from 'react-router'
import { Analytics } from '@vercel/analytics/react'
import { ThemeSwitch, themeScript } from '~/components/ThemeSwitch'
import type { Route } from './+types/root'

import './styles/app.css'

const NAV = [
  { label: 'Writing', to: '/blog', match: ['blog', 'logbook', 'archive'] },
  { label: 'Experiments', to: '/playground', match: ['playground'] },
  { label: 'Uses', to: '/uses', match: ['uses'] },
] as const

/** Footer links. `me` marks profiles that are you, for rel="me" verification. */
const FOOTER_LINKS = [
  { label: 'RSS', href: '/feed.xml' },
  { label: 'Black Spruce', href: 'https://blackspruce.dev/' },
  { label: 'GitHub', href: 'https://github.com/josiahwiebe', me: true },
  { label: 'X', href: 'https://x.com/josiahwiebe', me: true },
] as const

export const links: Route.LinksFunction = () => [
  { rel: 'preload', href: '/fonts/licensed/TiemposTextWeb-Regular.woff', as: 'font', type: 'font/woff', crossOrigin: 'anonymous' },
  { rel: 'preload', href: '/fonts/openmono/OpenMonoKinky-Regular-latin.woff2', as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' },
  { rel: 'alternate', type: 'application/rss+xml', title: 'Josiah Wiebe', href: '/feed.xml' },
  { rel: 'icon', href: '/favicon.ico', sizes: '48x48' },
  { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
  { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32x32.png' },
  { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
  { rel: 'me', href: 'https://mastodon.social/@josiahwiebe' },
  { rel: 'me', href: 'https://bsky.app/profile/jwie.be' },
  { rel: 'me', href: 'https://x.com/josiahwiebe' },
  { rel: 'me authn', href: 'https://github.com/josiahwiebe' },
]

export function Layout({ children }: { children: React.ReactNode }) {
  // Writing is current on /blog, /logbook and /archive posts alike.
  const section = useLocation().pathname.split('/')[1] ?? ''
  return (
    <html lang="en-CA">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <Meta />
        <Links />
      </head>
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <header className="top">
          <Link className="mark" to="/">
            Josiah Wiebe
          </Link>
          <nav aria-label="Main">
            {NAV.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                aria-current={(item.match as readonly string[]).includes(section) ? 'page' : undefined}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </header>
        <main id="main">{children}</main>
        <footer className="foot">
          <span className="links">
            {FOOTER_LINKS.map((link) => (
              <a key={link.label} href={link.href} rel={'me' in link ? 'me' : undefined}>
                {link.label}
              </a>
            ))}
          </span>
          <ThemeSwitch />
        </footer>
        <ScrollRestoration />
        <Scripts />
        {/* Whatever follows # stays with the visitor: shared booths keep a place and a floor plan there. */}
        <Analytics beforeSend={(event) => ({ ...event, url: event.url.split('#')[0]! })} />
      </body>
    </html>
  )
}

export default function App() {
  return <Outlet />
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const notFound = isRouteErrorResponse(error) && error.status === 404
  return (
    <section className="h-block">
      <h1 className="m-row label">
        <span className="m-main">{notFound ? 'Not found' : 'Something went wrong'}</span>
      </h1>
      <p className="m-row">
        <span className="m-main">
          {notFound ? 'There’s nothing at this address. ' : 'This page failed to load. '}
          <Link to="/">Go to the home page</Link>.
        </span>
      </p>
    </section>
  )
}
