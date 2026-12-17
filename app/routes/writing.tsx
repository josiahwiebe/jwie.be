import { Link } from 'react-router'
import { writing } from '~/lib/content.server'
import { entryPath } from '~/lib/content'
import { isoDay, shortDate, year } from '~/lib/format'
import { seo } from '~/lib/meta'
import type { Route } from './+types/writing'

export function loader() {
  const years = new Map<number, { path: string; title: string; date: string; datetime: string }[]>()
  for (const p of writing) {
    const y = year(p.publishedAt)
    years.set(y, [
      ...(years.get(y) ?? []),
      { path: entryPath(p), title: p.title, date: shortDate(p.publishedAt), datetime: isoDay(p.publishedAt) },
    ])
  }
  return { years: [...years.entries()] }
}

export const meta: Route.MetaFunction = () => seo({ title: 'Writing' })

/** Every post, one line each, grouped by year. The year sits on its own line in the margin. */
export default function Writing({ loaderData }: Route.ComponentProps) {
  return (
    <section className="list-page">
      <h1 className="m-row label">
        <span className="m-main">Writing</span>
      </h1>
      {loaderData.years.map(([y, posts]) => (
        <section key={y} className="year-group" aria-labelledby={`y${y}`}>
          <h2 className="m-row year" id={`y${y}`}>
            <span className="m-note">{y}</span>
          </h2>
          <ul className="list dated">
            {posts.map((p) => (
              <li key={p.path} className="m-row">
                <Link className="m-main" to={p.path}>
                  {p.title}
                </Link>
                <span className="m-note">
                  <time dateTime={p.datetime}>{p.date}</time>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  )
}
