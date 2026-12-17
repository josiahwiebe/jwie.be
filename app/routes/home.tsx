import { Link } from 'react-router'
import { experiments, home, selected } from '~/lib/content.server'
import { entryPath, type Entry } from '~/lib/content'
import { year } from '~/lib/format'
import { seo } from '~/lib/meta'
import type { Route } from './+types/home'

export function loader() {
  const item = (p: Entry) => ({
    path: entryPath(p),
    title: p.title,
    year: year(p.publishedAt),
    excerpt: p.excerpt,
  })
  return {
    selected: selected.map(item),
    experiments: experiments.map(item),
    intro: home.intro,
    note: home.note,
  }
}

export const meta: Route.MetaFunction = () => seo()

export default function Home({ loaderData }: Route.ComponentProps) {
  const { selected, experiments, intro, note } = loaderData
  return (
    <>
      {/* Edited in Ghost: the page with the slug "home" (body = intro, custom excerpt = note) */}
      <section className="m-row intro">
        <div className="m-main" dangerouslySetInnerHTML={{ __html: intro }} />
        {note && <aside className="m-note">{note}</aside>}
      </section>

      <section className="list-block">
        <h2 className="m-row label">
          <span className="m-main">Selected writing</span>
        </h2>
        <ul className="list">
          {selected.map((p) => (
            <li key={p.path} className="m-row">
              <Link className="m-main" to={p.path}>
                {p.title}
              </Link>
              <span className="m-note">{p.year}</span>
            </li>
          ))}
        </ul>
        <p className="m-row more">
          <Link className="m-main" to="/blog">
            All posts →
          </Link>
        </p>
      </section>

      <section className="list-block">
        <h2 className="m-row label">
          <span className="m-main">Experiments</span>
        </h2>
        <ul className="list">
          {experiments.map((p) => (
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
    </>
  )
}
