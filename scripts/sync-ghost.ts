#!/usr/bin/env bun
/**
 * Pull every published post and page from Ghost (the source of truth) and render it for the site.
 *
 * Writes .ghost/content.json (git-ignored), read by the app at build time, and copies media
 * uploaded to Ghost into public/ghost-images/ (git-ignored) so the site never loads from the Pi.
 *
 * Env: GHOST_URL, GHOST_CONTENT_API_KEY.
 */
import fs from 'node:fs'
import path from 'node:path'
import { HOME_SLUG, type Content, type Entry, type Section } from '../app/lib/content'
import { localUrl, renderGhostHtml } from './lib/render-ghost-html'

type GhostTag = { slug: string }
type GhostItem = {
  slug: string
  title: string
  html: string | null
  custom_excerpt: string | null
  published_at: string
  updated_at: string
  reading_time?: number
  feature_image: string | null
  og_image: string | null
  tags?: GhostTag[]
  primary_tag?: GhostTag | null
}

const GHOST_URL = process.env.GHOST_URL?.replace(/\/$/, '')
const KEY = process.env.GHOST_CONTENT_API_KEY
const OUT_FILE = path.join(process.cwd(), '.ghost', 'content.json')
const MEDIA_DIR = path.join(process.cwd(), 'public')

/** Internal Ghost tag (#selected) for the home page's "Selected writing". */
const SELECTED_TAG = 'hash-selected'
const SECTION_TAGS: readonly Section[] = ['playground', 'logbook', 'archive']

async function browse(resource: 'posts' | 'pages'): Promise<GhostItem[]> {
  const url = `${GHOST_URL}/ghost/api/content/${resource}/?key=${KEY}&limit=all&include=tags&formats=html`
  const res = await fetch(url, { headers: { 'Accept-Version': 'v5.0' } })
  if (!res.ok) throw new Error(`Ghost ${resource}: HTTP ${res.status}`)
  return ((await res.json()) as Record<string, GhostItem[]>)[resource] ?? []
}

const sectionOf = (item: GhostItem): Section => {
  const tag = item.primary_tag?.slug as Section | undefined
  return tag && SECTION_TAGS.includes(tag) ? tag : 'blog'
}

async function download(downloads: Map<string, string>) {
  for (const [remote, local] of downloads) {
    const target = path.join(MEDIA_DIR, local)
    if (fs.existsSync(target)) continue
    const res = await fetch(remote)
    if (!res.ok) throw new Error(`Ghost media ${local}: HTTP ${res.status}`)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, Buffer.from(await res.arrayBuffer()))
  }
}

async function main() {
  if (!GHOST_URL || !KEY) {
    throw new Error('sync-ghost: set GHOST_URL and GHOST_CONTENT_API_KEY (locally: `varlock run -- bun run dev`)')
  }

  const downloads = new Map<string, string>()
  const options = { ghostOrigin: GHOST_URL, downloads }

  const toEntry = async (item: GhostItem, kind: Entry['kind']): Promise<Entry> => {
    const rendered = await renderGhostHtml(item.html ?? '', options)
    // Pages show their updated date in the margin, so a hand-written "Last updated" line goes.
    const deck = kind === 'page' && /^last updated/i.test(rendered.deck ?? '') ? null : rendered.deck
    return {
      kind,
      section: kind === 'post' ? sectionOf(item) : null,
      slug: item.slug,
      title: item.title,
      excerpt: item.custom_excerpt?.trim() || null,
      deck,
      html: rendered.html,
      publishedAt: item.published_at,
      updatedAt: item.updated_at,
      readingTime: Math.max(1, item.reading_time ?? 1),
      featureImage: item.feature_image ? localUrl(item.feature_image, options) : null,
      ogImage: item.og_image ? localUrl(item.og_image, options) : null,
      featured: (item.tags ?? []).some((t) => t.slug === SELECTED_TAG),
    }
  }

  const [posts, pages] = await Promise.all([browse('posts'), browse('pages')])
  // The homepage intro and margin note live in a Ghost page with the slug "home".
  if (!pages.some((p) => p.slug === HOME_SLUG)) {
    throw new Error(`sync-ghost: Ghost has no published page with the slug "${HOME_SLUG}" (homepage intro)`)
  }
  const content: Content = {
    syncedAt: new Date().toISOString(),
    posts: (await Promise.all(posts.map((p) => toEntry(p, 'post')))).sort(
      (a, b) => +new Date(b.publishedAt) - +new Date(a.publishedAt),
    ),
    pages: await Promise.all(pages.map((p) => toEntry(p, 'page'))),
  }

  await download(downloads)
  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true })
  fs.writeFileSync(OUT_FILE, JSON.stringify(content))
  console.log(
    `✓ ghost: ${content.posts.length} posts, ${content.pages.length} pages, ${downloads.size} media files → .ghost/content.json`,
  )
}

await main()
