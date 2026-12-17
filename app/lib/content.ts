/** Where a post lives. Comes from its primary Ghost tag; untagged posts are blog posts. */
export type Section = 'blog' | 'playground' | 'logbook' | 'archive'

/** A Ghost post or page, rendered to the site's HTML by scripts/sync-ghost.ts. */
export type Entry = {
  kind: 'post' | 'page'
  /** null for pages */
  section: Section | null
  slug: string
  title: string
  /** Ghost's custom excerpt, if one was written */
  excerpt: string | null
  /** A post's opening line when it is entirely italic, shown under the title (HTML) */
  deck: string | null
  html: string
  publishedAt: string
  updatedAt: string
  readingTime: number
  featureImage: string | null
  /** The image set under "Facebook card" in Ghost's social settings, if any; replaces the generated card */
  ogImage: string | null
  /** Tagged #selected in Ghost: shown under "Selected writing" on the home page */
  featured: boolean
}

export type Content = {
  syncedAt: string
  posts: Entry[]
  pages: Entry[]
}

/**
 * The Ghost page holding the homepage intro (its body) and margin note (its custom excerpt).
 * It is not a page on the site itself.
 */
export const HOME_SLUG = 'home'

export const SECTIONS = ['blog', 'playground', 'logbook', 'archive'] as const satisfies readonly Section[]

/** Path of a post or page on the site. Keeps the URLs the old site used. */
export const entryPath = (entry: Pick<Entry, 'kind' | 'section' | 'slug'>) =>
  entry.kind === 'page' ? `/${entry.slug}` : `/${entry.section}/${entry.slug}`
