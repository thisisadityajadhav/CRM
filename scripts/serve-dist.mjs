/** Serves ./dist exactly as Netlify would, applying the headers in dist/_headers. */
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json' }
const rules = []
for (const line of (await readFile('dist/_headers', 'utf8')).split('\n')) {
  if (/^\S/.test(line)) rules.push({ path: line.trim(), headers: [] })
  else if (line.trim()) { const i = line.indexOf(':'); rules.at(-1).headers.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]) }
}
const port = Number(process.env.PORT ?? 4173)
createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  for (const r of rules) {
    if (!(r.path.endsWith('*') ? path.startsWith(r.path.slice(0, -1)) : path === r.path)) continue
    // Upgrading to https only makes sense on the real, https host.
    for (const [k, v] of r.headers) if (k !== 'Strict-Transport-Security') res.setHeader(k, v.replace(/;\s*upgrade-insecure-requests/, ''))
  }
  try {
    const file = join('dist', normalize(path === '/' ? '/index.html' : path))
    const body = await readFile(file)
    res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream')
    res.end(body)
  } catch { res.statusCode = 404; res.end('Not found') }
}).listen(port, () => console.log(`dist on http://localhost:${port}`))
