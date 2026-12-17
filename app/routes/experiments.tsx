import { Link } from 'react-router'
import { experiments } from '~/lib/content.server'
import { entryPath } from '~/lib/content'
import { year } from '~/lib/format'
import { seo } from '~/lib/meta'
import type { Route } from './+types/experiments'

export function loader() {
  return {
    experiments: experiments.map((p) => ({
      path: entryPath(p),
      title: p.title,
      excerpt: p.excerpt,
      year: year(p.publishedAt),
    })),
  }
}

export const meta: Route.MetaFunction = () => seo({ title: 'Experiments' })

export default function Experiments({ loaderData }: Route.ComponentProps) {
  return (
    <section className="list-page">
      <h1 className="m-row label">
        <span className="m-main">Experiments</span>
      </h1>
      <ul className="list">
        {loaderData.experiments.map((p) => (
          <li key={p.path} className="m-row">
            <span className="m-main">
              <Link to={p.path}>{p.title}</Link>
              {p.excerpt && <span className="excerpt">{p.excerpt}</span>}
            </span>
            <span className="m-note">{p.year}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
