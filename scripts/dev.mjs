// Local dev server: serves public/ and routes /api/* like Vercel does.
import http from 'node:http'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import action from '../api/[action].js'
import config from '../api/config.js'
import pdf from '../api/pdf.js'

const root = fileURLToPath(new URL('../public/', import.meta.url))
const port = Number(process.env.PORT || 4178)
const types = {html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2'}

http.createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname
  if (path === '/api/config') return config(req, res)
  if (path === '/api/pdf') return pdf(req, res)
  if (path.startsWith('/api/')) { req.query = {action: path.slice(5)}; return action(req, res) }
  const file = path === '/' ? 'index.html' : path.slice(1)
  if (file.includes('..') || !types[file.split('.').pop()]) { res.statusCode = 404; return res.end() }
  try {
    const data = await readFile(root + file)
    res.writeHead(200, {'Content-Type': types[file.split('.').pop()], 'Cache-Control': 'no-store'}); res.end(data)
  } catch { res.statusCode = 404; res.end() }
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}`))
