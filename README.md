# jwww.me

Josiah Wiebe's site. React Router on Vercel, every page prerendered. Ghost is the source of truth.

## How publishing works

1. Publish in Ghost.
2. Ghost's webhook calls the Vercel deploy hook `ghost-publish` (Vercel → Settings → Git → Deploy Hooks).
3. The build runs `scripts/sync-ghost.ts`, which pulls every published post and page from Ghost's
   Content API, renders the HTML (galleries, code highlighting, heading anchors) and writes
   `.ghost/content.json`. Images uploaded to Ghost are copied into `public/ghost-images/`.
   Images linked as `jwie.be/img/…` are served from `public/img/` in this repo.

The Ghost server only has to be online while a build runs. The live site never contacts it.

A nightly GitHub Action (`.github/workflows/sync-blog.yml`) also exports published posts to
markdown in `content/` as a backup. Nothing reads those files.

## In Ghost

- Primary tag `playground` → experiment (`/playground/…`). `logbook` and `archive` keep their old
  URLs and appear under Writing. Anything else is a blog post (`/blog/…`).
- Internal tag `#selected` → listed under "Selected writing" on the home page.
- The page with the slug `home` holds the homepage intro (its body) and the margin note beside it
  (its custom excerpt). It isn't shown as a page of its own. Keep it published; the build fails
  without it.
- Ghost's outbound link tagging (`?ref=…`) is stripped at build time so the Ghost hostname never
  appears in links.
- An opening paragraph that is entirely italic becomes the subtitle under the title.
- Embed an experiment with an HTML card: `<div data-experiment="lastfm"></div>`. Add
  `data-width="full"` to run it the full width of the browser. Experiments are registered in
  `app/experiments.tsx`.
- A playground post whose slug is in `stages` (also `app/experiments.tsx`) is laid out by that piece
  instead: `negroni` pours its drink on a band of tiles between the header and the write-up. The post needs no
  placeholder, just the slug.

## Fonts

- Tiempos Text (Klim, licensed): stored in the private Vercel Blob store `jwie-fonts` and
  downloaded at build time by `scripts/fetch-fonts.ts` into `public/fonts/licensed/`. **Never commit
  these files: this repo is public.**
- OpenMono Kinky (OFL): `public/fonts/openmono/`, subset to Latin.

## Development

```bash
vercel env pull .vercel/.env.development.local   # once: Blob token for the fonts
varlock run -- bun run dev                        # Ghost keys come from 1Password via .env
```
