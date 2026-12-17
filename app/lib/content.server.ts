import data from '../../.ghost/content.json'
import { HOME_SLUG, type Content, type Entry, type Section } from './content'

// Written by scripts/sync-ghost.ts before every dev and build run.
const content = data as Content

/** Posts newest first. */
export const posts = content.posts

/** Everything that reads as writing: blog, logbook and archive. Experiments are separate. */
export const writing = posts.filter((p) => p.section !== 'playground')
export const experiments = posts.filter((p) => p.section === 'playground')

/**
 * "Selected writing" on the home page: posts tagged #selected in Ghost.
 * Until any are tagged, the six newest posts stand in.
 */
export const selected = (() => {
  const tagged = writing.filter((p) => p.featured)
  return tagged.length ? tagged : writing.slice(0, 6)
})()

export const getPost = (section: string, slug: string): Entry | undefined =>
  posts.find((p) => p.section === (section as Section) && p.slug === slug)

/** Pages on the site (/uses, /online). The homepage's Ghost page is not one of them. */
export const pages = content.pages.filter((p) => p.slug !== HOME_SLUG)

export const getPage = (slug: string): Entry | undefined => pages.find((p) => p.slug === slug)

/** Homepage intro (HTML) and margin note, edited in Ghost as the page with the slug "home". */
export const home = (() => {
  const page = content.pages.find((p) => p.slug === HOME_SLUG)
  if (!page) throw new Error(`No Ghost page with the slug "${HOME_SLUG}"; run scripts/sync-ghost.ts`)
  return { intro: page.html, note: page.excerpt }
})()

/** Up to three other posts from the same list, older ones first, for "Continue reading". */
export function morePosts(entry: Entry, count = 3) {
  const list = entry.section === 'playground' ? experiments : writing
  const i = list.findIndex((p) => p.slug === entry.slug && p.section === entry.section)
  if (i === -1) return []
  return [...list.slice(i + 1), ...list.slice(0, i)].slice(0, count)
}
