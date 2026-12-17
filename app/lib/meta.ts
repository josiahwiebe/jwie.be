/** Social cards are fetched by other services, so the image URL has to be absolute. */
const SITE_URL = 'https://jwww.me'

const DESCRIPTION = 'Marketing lead at Leisure Travel Vans, building software at Black Spruce. Writing from the Canadian Prairies.'

/** Title, description and Open Graph tags for a route. */
export function seo({ title, description }: { title?: string; description?: string | null } = {}) {
  const fullTitle = title ? `${title} · Josiah Wiebe` : 'Josiah Wiebe'
  const desc = description || DESCRIPTION
  return [
    { title: fullTitle },
    { name: 'description', content: desc },
    { property: 'og:title', content: title ?? 'Josiah Wiebe' },
    { property: 'og:description', content: desc },
    { property: 'og:image', content: `${SITE_URL}/api/og?title=${encodeURIComponent(title ?? 'Josiah Wiebe')}` },
    { property: 'og:image:width', content: '1200' },
    { property: 'og:image:height', content: '630' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ]
}
