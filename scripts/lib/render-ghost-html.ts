/**
 * Turn the HTML Ghost's Content API returns into the HTML the site renders.
 * Runs at build time (scripts/sync-ghost.ts), so the app itself never parses HTML.
 */
import { unified } from 'unified'
import rehypeParse from 'rehype-parse'
import rehypeSlug from 'rehype-slug'
import rehypeAutolinkHeadings from 'rehype-autolink-headings'
import rehypeExternalLinks from 'rehype-external-links'
import rehypeStringify from 'rehype-stringify'
import { visit } from 'unist-util-visit'
import { createHighlighter, type Highlighter } from 'shiki'
import type { Element, ElementContent, Root, RootContent } from 'hast'

/** Hosts whose links point back at this site. Rewritten to root-relative paths. */
const SITE_ORIGINS = ['https://jwie.be', 'https://www.jwie.be', 'https://jwww.me', 'https://www.jwww.me']

const LANGS = ['bash', 'shell', 'yaml', 'html', 'typescript', 'javascript', 'tsx', 'jsx', 'php', 'css', 'json', 'markdown', 'liquid']
const THEMES = { light: 'github-light', dark: 'github-dark' } as const

let highlighter: Promise<Highlighter> | undefined
const getHighlighter = () =>
  (highlighter ??= createHighlighter({ themes: Object.values(THEMES), langs: LANGS }))

const fragment = (html: string) => unified().use(rehypeParse, { fragment: true }).parse(html) as Root
const stringify = (nodes: RootContent[]) => unified().use(rehypeStringify).stringify({ type: 'root', children: nodes })

const hasClass = (node: Element, name: string) => {
  const c = node.properties?.className
  return Array.isArray(c) && c.includes(name)
}
const textOf = (node: ElementContent | Root): string =>
  node.type === 'text' ? node.value : 'children' in node ? node.children.map((c) => textOf(c as ElementContent)).join('') : ''
const isElement = (node: unknown, tag?: string): node is Element =>
  typeof node === 'object' && node !== null && (node as Element).type === 'element' && (!tag || (node as Element).tagName === tag)

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Gallery markup shared by Ghost gallery cards and the old `:::image-half` syntax. */
function galleryHtml(items: { media: string; caption: string }[], sharedCaption = '') {
  const figures = items
    .map((i) => `<figure>${i.media}${i.caption ? `<figcaption>${i.caption}</figcaption>` : ''}</figure>`)
    .join('')
  return `<div class="gallery" data-count="${items.length}">${figures}${sharedCaption ? `<p class="gallery-caption">${sharedCaption}</p>` : ''}</div>`
}

/**
 * The old site's `:::image-half` blocks, which Ghost can't express (videos in a gallery),
 * were stored in Ghost as markdown code cards starting `<!-- GHOST_VIDEO_CONTENT -->`.
 */
function legacyGallery(source: string) {
  const body = source.match(/:::image-half\s*\n([\s\S]*?)\n:::/)?.[1]
  if (!body) return null
  const items = [...body.matchAll(/\^\^\^\s*\n([\s\S]*?)\n\^\^\^ ?([^\n]*)/g)].map(([, content = '', caption = '']) => {
    const image = content.trim().match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/)
    const media = image ? `<img src="${escapeHtml(image[2]!)}" alt="${escapeHtml(image[1]!)}" loading="lazy">` : content.trim()
    const captionHtml = escapeHtml(caption.trim()).replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>')
    return { media, caption: captionHtml }
  })
  return items.length ? galleryHtml(items) : null
}

type Options = {
  ghostOrigin: string
  /** Collects Ghost-hosted media to download: remote URL → local path */
  downloads: Map<string, string>
}

/** Map a URL onto the site: our own domains become root-relative, Ghost uploads become /ghost-images/. */
export function localUrl(url: string, { ghostOrigin, downloads }: Options) {
  for (const origin of SITE_ORIGINS) if (url.startsWith(`${origin}/`)) return url.slice(origin.length)
  const uploads = `${ghostOrigin}/content/images/`
  if (url.startsWith(uploads)) {
    const local = `/ghost-images/${url.slice(uploads.length).replace(/^size\/w\d+\//, '')}`
    downloads.set(url, local)
    return local
  }
  // Links between posts: Ghost stores them against its own host, which readers must never visit.
  if (url.startsWith(`${ghostOrigin}/`)) return url.slice(ghostOrigin.length)
  return url
}

/**
 * Ghost's "outbound link tagging" appends ?ref=<ghost host> to external links,
 * which would publish the Ghost server's hostname. Drop it.
 */
function stripGhostRef(url: string, ghostHost: string) {
  if (!/[?&]ref=/.test(url) || !/^https?:/.test(url)) return url
  const parsed = new URL(url)
  if (parsed.searchParams.get('ref') !== ghostHost) return url
  parsed.searchParams.delete('ref')
  return parsed.toString()
}

function rewriteUrls(options: Options) {
  const ghostHost = new URL(options.ghostOrigin).host
  return (tree: Root) =>
    visit(tree, 'element', (node: Element) => {
      for (const attr of ['src', 'href', 'poster'] as const) {
        const value = node.properties?.[attr]
        if (typeof value !== 'string') continue
        const next = localUrl(stripGhostRef(value, ghostHost), options)
        if (next !== value) {
          node.properties[attr] = next
          // Ghost's responsive sizes live on the Pi; we only copy the original.
          delete node.properties.srcSet
          delete node.properties.sizes
        }
      }
    })
}

/** Ghost cards → the site's own figure and gallery markup. */
function cards() {
  return (tree: Root) =>
    visit(tree, 'element', (node: Element, index, parent) => {
      if (!parent || index === undefined) return

      // Old :::image-half blocks hiding in markdown code cards
      if (node.tagName === 'pre') {
        const code = node.children.find((c) => isElement(c, 'code'))
        if (code && hasClass(code, 'language-markdown')) {
          const html = legacyGallery(textOf(code))
          if (html) {
            parent.children.splice(index, 1, ...(fragment(html).children as ElementContent[]))
            return index
          }
        }
      }

      if (node.tagName !== 'figure') return

      if (hasClass(node, 'kg-gallery-card')) {
        const images: Element[] = []
        visit(node, 'element', (n: Element) => {
          if (n.tagName === 'img') images.push(n)
        })
        const figcaption = node.children.find((c) => isElement(c, 'figcaption'))
        const captionHtml = figcaption ? stringify(figcaption.children) : ''
        // Convention from the old site: "first caption | second caption"
        const parts = captionHtml.split('|').map((s) => s.trim())
        const perImage = parts.length === images.length && images.length > 1
        const items = images.map((img, i) => {
          delete img.properties.className
          img.properties.loading = 'lazy'
          return { media: stringify([img]), caption: perImage ? parts[i]! : '' }
        })
        parent.children.splice(index, 1, ...(fragment(galleryHtml(items, perImage ? '' : captionHtml)).children as ElementContent[]))
        return index
      }

      if (hasClass(node, 'kg-image-card')) {
        const wide = hasClass(node, 'kg-width-wide') || hasClass(node, 'kg-width-full')
        node.properties.className = wide ? ['image', 'wide'] : ['image']
        visit(node, 'element', (n: Element) => {
          if (n.tagName === 'img') delete n.properties.className
        })
      }
    })
}

/** Syntax highlighting with light and dark colours as CSS variables (no default colour). */
function highlight(hl: Highlighter) {
  const loaded = new Set<string>(hl.getLoadedLanguages())
  return (tree: Root) =>
    visit(tree, 'element', (node: Element, index, parent) => {
      if (node.tagName !== 'pre' || !parent || index === undefined) return
      const code = node.children.find((c) => isElement(c, 'code'))
      if (!code) return
      const langClass = (code.properties.className as string[] | undefined)?.find((c) => c.startsWith('language-'))
      const requested = langClass?.slice('language-'.length) ?? 'text'
      const lang = loaded.has(requested) ? requested : 'text'
      const out = hl.codeToHast(textOf(code).replace(/\n$/, ''), { lang, themes: THEMES, defaultColor: false })
      const pre = out.children.find((c) => isElement(c, 'pre'))
      if (pre) parent.children[index] = pre
    })
}

/** A post that opens with an entirely italic paragraph uses it as a subtitle. */
function takeDeck(tree: Root) {
  const firstIndex = tree.children.findIndex((c) => c.type === 'element')
  const first = tree.children[firstIndex]
  if (!isElement(first, 'p')) return null
  const meaningful = first.children.filter((c) => !(c.type === 'text' && !c.value.trim()))
  const only = meaningful[0]
  if (meaningful.length !== 1 || !isElement(only, 'em')) return null
  tree.children.splice(firstIndex, 1)
  return stringify(only.children)
}

export async function renderGhostHtml(html: string, options: Options) {
  const hl = await getHighlighter()
  const processor = unified()
    .use(rehypeParse, { fragment: true })
    .use(() => rewriteUrls(options))
    .use(() => cards())
    .use(() => highlight(hl))
    .use(rehypeSlug)
    .use(rehypeAutolinkHeadings, {
      behavior: 'prepend',
      properties: { className: ['heading-permalink'], ariaHidden: true, tabIndex: -1 },
      content: { type: 'text', value: '#' },
    })
    .use(rehypeExternalLinks, { target: '_blank', rel: ['noopener', 'noreferrer'], properties: { className: ['external-link'] } })

  const tree = (await processor.run(processor.parse(html))) as Root
  const deck = takeDeck(tree)
  return { deck, html: unified().use(rehypeStringify).stringify(tree) }
}
