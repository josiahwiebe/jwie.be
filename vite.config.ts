import { reactRouter } from '@react-router/dev/vite'
import { defineConfig } from 'vite'
import path from 'node:path'

export default defineConfig({
  plugins: [reactRouter()],
  resolve: {
    alias: {
      '~': path.resolve(__dirname, './app'),
    },
  },
  build: {
    target: 'ES2022',
  },
  // Dev only: allow the dev server to be opened over Tailscale.
  server: {
    allowedHosts: ['.ts.net'],
  },
  // Experiments are lazy-loaded, so Vite would discover these late and re-bundle mid-session,
  // leaving two copies of React on the page. Bundle them up front.
  optimizeDeps: {
    include: [
      'recharts',
      'nuqs/adapters/react-router/v7',
      'suncalc',
      'leaflet',
      'geomagnetism',
      '@photostructure/tz-lookup',
      'exifreader/core',
      'exifreader/formats',
      'exifreader/groups',
      'exifreader/tags/exif',
    ],
  },
})
