import fs from 'node:fs'
import type { Config } from '@react-router/dev/config'
import { vercelPreset } from '@vercel/react-router/vite'
import { entryPath, HOME_SLUG, type Content } from './app/lib/content'

export default {
  ssr: true,
  presets: [vercelPreset()],
  /** Every page is static. Content comes from .ghost/content.json, written by scripts/sync-ghost.ts. */
  async prerender() {
    const content: Content = JSON.parse(fs.readFileSync('.ghost/content.json', 'utf8'))
    const pages = content.pages.filter((p) => p.slug !== HOME_SLUG)
    return ['/', '/blog', '/playground', ...content.posts.map(entryPath), ...pages.map(entryPath)]
  },
} satisfies Config
