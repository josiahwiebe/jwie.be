import { Suspense } from 'react'
import { Link } from 'react-router'
import { getPost, morePosts } from '~/lib/content.server'
import { entryPath } from '~/lib/content'
import { isoDay, longDate, year } from '~/lib/format'
import { seo } from '~/lib/meta'
import { isExperiment, isStage, placeholder, stages } from '~/experiments'
import { Prose } from '~/components/Prose'
import type { Route } from './+types/post'

export function loader({ params }: Route.LoaderArgs) {
  const post = getPost(params.section, params.slug)
  if (!post) throw new Response('Not Found', { status: 404 })

  const isExp = post.section === 'playground'
  // A playground post whose slug is a stage piece opens on that piece.
  const stage = isExp && isStage(post.slug) ? post.slug : null
  // A playground post whose slug is a registered experiment gets it, even without a placeholder.
  const html =
    isExp && isExperiment(post.slug) && !post.html.includes('data-experiment')
      ? post.html + placeholder(post.slug)
      : post.html

  return {
    isExp,
    stage,
    title: post.title,
    excerpt: post.excerpt,
    ogImage: post.ogImage,
    deck: post.deck,
    html,
    date: longDate(post.publishedAt),
    datetime: isoDay(post.publishedAt),
    readingTime: post.readingTime,
    more: morePosts(post).map((p) => ({ path: entryPath(p), title: p.title, year: year(p.publishedAt) })),
  }
}

export const meta: Route.MetaFunction = ({ data }) =>
  seo({ title: data?.title, description: data?.excerpt, image: data?.ogImage })

export default function Post({ loaderData: post }: Route.ComponentProps) {
  const back = post.isExp ? { to: '/playground', label: 'Experiments' } : { to: '/blog', label: 'Writing' }

  const more = post.more.length > 0 && (
    <footer className="more-block">
      <h2 className="m-row label">
        <span className="m-main">{post.isExp ? 'More experiments' : 'Continue reading'}</span>
      </h2>
      <ul className="list">
        {post.more.map((p) => (
          <li key={p.path} className="m-row">
            <Link className="m-main" to={p.path}>
              {p.title}
            </Link>
            <span className="m-note">{p.year}</span>
          </li>
        ))}
      </ul>
      <p className="m-row more">
        <Link className="m-main" to={back.to}>
          All {back.label.toLowerCase()} →
        </Link>
      </p>
    </footer>
  )

  // A stage piece takes over the post, and places the post's header and body itself.
  if (post.stage) {
    const Stage = stages[post.stage]
    const head = (
      <header>
        <h1>{post.title}</h1>
        {post.deck && <p className="deck" dangerouslySetInnerHTML={{ __html: post.deck }} />}
        <p className="x-meta">
          <Link className="back" to={back.to}>
            ← {back.label}
          </Link>
          <time dateTime={post.datetime}>{post.date}</time>
        </p>
      </header>
    )
    const body = (
      <>
        <Prose html={post.html} className="prose x-prose" />
        {more}
      </>
    )
    return (
      <article className="post is-exp is-stage">
        <Suspense
          fallback={
            <>
              <div className="x-head">{head}</div>
              {body}
            </>
          }
        >
          <Stage head={head} body={body} />
        </Suspense>
      </article>
    )
  }

  // Experiments flip the layout: the margin becomes a meta bar above the body,
  // so the experiment can use the full width.
  if (post.isExp) {
    return (
      <article className="post is-exp">
        <header className="x-head">
          <h1>{post.title}</h1>
          {post.deck && <p className="deck" dangerouslySetInnerHTML={{ __html: post.deck }} />}
          <p className="x-meta">
            <Link className="back" to={back.to}>
              ← {back.label}
            </Link>
            <time dateTime={post.datetime}>{post.date}</time>
            <span>Interactive</span>
          </p>
        </header>
        <Prose html={post.html} className="prose x-prose" />
        {more}
      </article>
    )
  }

  return (
    <article className="post">
      <header className="m-row post-head">
        <div className="m-main">
          <h1>{post.title}</h1>
          {post.deck && <p className="deck" dangerouslySetInnerHTML={{ __html: post.deck }} />}
        </div>
        <aside className="m-note post-meta">
          <Link className="back" to={back.to}>
            ← {back.label}
          </Link>
          <time dateTime={post.datetime}>{post.date}</time>
          <span>{post.readingTime} min read</span>
        </aside>
      </header>
      <Prose html={post.html} />
      {more}
    </article>
  )
}
