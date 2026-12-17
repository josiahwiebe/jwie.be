/**
 * RSS feed of everything that reads as writing (blog, logbook, archive), from the content
 * scripts/sync-ghost.ts wrote. Run after `react-router build`: writes build/client/feed.xml.
 */
import fs from 'node:fs'
import path from 'node:path'
import { entryPath, type Content } from '../app/lib/content'

const SITE_URL = 'https://jwww.me'
const SITE_TITLE = 'Josiah Wiebe'
const SITE_DESCRIPTION = 'Writing from Josiah Wiebe: the tools I use, the things I build, and the places I go.'

const escapeXml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
const cdata = (s: string) => `<![CDATA[${s.replaceAll(']]>', ']]]]><![CDATA[>')}]]>`
/** Feed readers fetch from elsewhere, so root-relative links and media need the full URL. */
const absolute = (html: string) => html.replace(/(src|href|poster)="\/(?!\/)/g, `$1="${SITE_URL}/`)

const content: Content = JSON.parse(fs.readFileSync('.ghost/content.json', 'utf8'))
const posts = content.posts.filter((p) => p.section !== 'playground')
const now = new Date().toUTCString()

const items = posts
  .map((p) => {
    const link = `${SITE_URL}${entryPath(p)}`
    const body = (p.deck ? `<p><em>${p.deck}</em></p>` : '') + p.html
    return `    <item>
      <title>${escapeXml(p.title)}</title>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>
      <pubDate>${new Date(p.publishedAt).toUTCString()}</pubDate>
      <content:encoded>${cdata(absolute(body))}</content:encoded>
    </item>`
  })
  .join('\n')

const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>${escapeXml(SITE_TITLE)}</title>
    <link>${SITE_URL}/blog</link>
    <atom:link href="${SITE_URL}/feed.xml" rel="self" type="application/rss+xml"/>
    <description>${escapeXml(SITE_DESCRIPTION)}</description>
    <lastBuildDate>${now}</lastBuildDate>
    <copyright>2011–${new Date().getFullYear()} Josiah Wiebe</copyright>
    <language>en-CA</language>
${items}
  </channel>
</rss>
`

const out = path.join('build', 'client', 'feed.xml')
fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(out, feed)
console.log(`✓ rss: ${posts.length} posts → ${out}`)
