import { getPage } from '~/lib/content.server'
import { isoDay, longDate } from '~/lib/format'
import { seo } from '~/lib/meta'
import { Prose } from '~/components/Prose'
import type { Route } from './+types/page'

/** Ghost pages: /uses, /online. */
export function loader({ params }: Route.LoaderArgs) {
  const page = getPage(params.slug)
  if (!page) throw new Response('Not Found', { status: 404 })
  return {
    title: page.title,
    excerpt: page.excerpt,
    ogImage: page.ogImage,
    deck: page.deck,
    html: page.html,
    updated: longDate(page.updatedAt),
    updatedIso: isoDay(page.updatedAt),
  }
}

export const meta: Route.MetaFunction = ({ data }) =>
  seo({ title: data?.title, description: data?.excerpt, image: data?.ogImage })

export default function Page({ loaderData: page }: Route.ComponentProps) {
  return (
    <article className="post">
      <header className="m-row post-head">
        <div className="m-main">
          <h1>{page.title}</h1>
          {page.deck && <p className="deck" dangerouslySetInnerHTML={{ __html: page.deck }} />}
        </div>
        <aside className="m-note post-meta">
          <span>Updated</span>
          <time dateTime={page.updatedIso}>{page.updated}</time>
        </aside>
      </header>
      <Prose html={page.html} />
    </article>
  )
}
