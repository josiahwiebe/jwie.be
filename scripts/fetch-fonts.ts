#!/usr/bin/env bun
/**
 * Download licensed web fonts (Tiempos) from the private Vercel Blob store `jwie-fonts`
 * into public/fonts/licensed/, which is git-ignored. The repo is public, so these files
 * must never be committed.
 *
 * Credentials: BLOB_READ_WRITE_TOKEN. Vercel builds have it (the store is linked to the
 * project). Locally it comes from `.vercel/.env.development.local` (`vercel env pull`).
 */
import fs from 'node:fs'
import path from 'node:path'
import { get, list } from '@vercel/blob'

const OUT = path.join(process.cwd(), 'public', 'fonts', 'licensed')
const PREFIX = 'fonts/'

function loadLocalToken() {
  if (process.env.BLOB_READ_WRITE_TOKEN) return
  const file = path.join(process.cwd(), '.vercel', '.env.development.local')
  if (!fs.existsSync(file)) return
  const line = fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .find((l) => l.startsWith('BLOB_READ_WRITE_TOKEN='))
  if (line) process.env.BLOB_READ_WRITE_TOKEN = line.slice(line.indexOf('=') + 1).replace(/^"|"$/g, '')
}

async function main() {
  loadLocalToken()
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    const message = 'fetch-fonts: no BLOB_READ_WRITE_TOKEN; Tiempos will fall back to Georgia.'
    if (process.env.VERCEL) throw new Error(message)
    console.warn(`⚠ ${message} Run \`vercel env pull .vercel/.env.development.local\` to fix.`)
    return
  }

  fs.mkdirSync(OUT, { recursive: true })
  const { blobs } = await list({ prefix: PREFIX })
  if (!blobs.length) throw new Error(`fetch-fonts: nothing under ${PREFIX} in the Blob store`)

  for (const blob of blobs) {
    const target = path.join(OUT, path.basename(blob.pathname))
    if (fs.existsSync(target) && fs.statSync(target).size === blob.size) continue
    const result = await get(blob.pathname, { access: 'private' })
    if (!result || result.statusCode !== 200) throw new Error(`fetch-fonts: could not read ${blob.pathname}`)
    fs.writeFileSync(target, Buffer.from(await new Response(result.stream).arrayBuffer()))
  }
  console.log(`✓ fonts: ${blobs.length} licensed files in public/fonts/licensed`)
}

await main()
