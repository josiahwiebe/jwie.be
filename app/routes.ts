import { type RouteConfig, index, route } from '@react-router/dev/routes'

export default [
  index('routes/home.tsx'),
  route('api/og', 'routes/api.og.tsx'),
  route('blog', 'routes/writing.tsx'),
  route('playground', 'routes/experiments.tsx'),
  // /blog/…, /logbook/…, /archive/… and /playground/… posts; the loader checks the section.
  route(':section/:slug', 'routes/post.tsx'),
  // Ghost pages: /uses, /online
  route(':slug', 'routes/page.tsx'),
] satisfies RouteConfig
