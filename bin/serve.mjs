#!/usr/bin/env node
// Standalone launcher: run the same-origin web proxy as a plain HTTP server.
//
//   npx insite-browser --port 8080                    # http://localhost:8080/preview/
//   npx insite-browser --port 8080 --token s3cret     # gate access with a token
//   node bin/serve.mjs --base /browse --port 8080
//
// The proxy serves whatever origin it is mounted on — put it behind TLS and an
// authenticating reverse proxy, or pass --token for built-in gating.
import http from 'node:http'
import { createWebProxy } from '../core/index.js'

const argv = process.argv.slice(2)
const flag = (name) => {
  const i = argv.indexOf('--' + name)
  if (i < 0) return undefined
  const v = argv[i + 1]
  if (v === undefined || v.startsWith('--')) return true
  argv.splice(i, 2)
  return v
}
const wantsHelp = flag('help') === true || argv.includes('-h')
if (wantsHelp) {
  console.log(`insite-browser — same-origin browser for local and intranet web apps

Usage:
  insite-browser [options]
  node bin/serve.mjs [options]

Options:
  --port <port>        Port to listen on (default: 8080, or $PORT)
  --bind <addr>        Address to bind (default: 127.0.0.1)
  --base <path>        Mount path (default: /preview)
  --token <secret>     Require a token before browsing; the entry URL exchanges it for an
                       HttpOnly session cookie (use HTTPS when exposing this beyond localhost)
  --search <url|"">    Search URL template with %s placeholder; "" disables search
                       (default: https://cn.bing.com/search?q=%s)
  --deny-public        Only allow loopback and private targets
  --allow-link-local   Allow link-local targets such as cloud metadata endpoints (default: denied)
  -h, --help           Show this help and exit

Open http://127.0.0.1:<port><base>/ and type a target such as 3000,
192.168.1.20:8080 or nas.lan. See README.md for configuration and the security model.
This tool reaches private networks by design — gate it with --token or an authenticating
reverse proxy.`)
  process.exit(0)
}

const port = Number(flag('port') || process.env.PORT || 8080)
const bind = String(flag('bind') || '127.0.0.1')
const base = String(flag('base') || '/preview')
// flag() consumes argv — read each flag exactly once
const tokenArg = flag('token')
const token = tokenArg === true || tokenArg === undefined ? undefined : String(tokenArg)
const searchArg = flag('search')
const proxy = createWebProxy({
  basePath: base,
  allowLinkLocal: flag('allow-link-local') === true,
  allowPublic: flag('deny-public') !== true,
  searchUrl: searchArg === true ? undefined : searchArg,
})

const server = http.createServer((req, res) => {
  if (token) {
    const u = new URL(req.url, 'http://placeholder')
    const provided = u.searchParams.get('token')
    const cm = String(req.headers.cookie || '').match(/(?:^|;\s*)__pv_session=([A-Za-z0-9_-]+)(?:;|$)/)
    const sessionOk = !!(cm && cm[1] === token)
    if (provided !== token && !sessionOk) {
      const onEntry = u.pathname === base || u.pathname === base + '/'
      res.writeHead(401, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
      res.end(onEntry
        ? `<!doctype html><html><meta charset="utf-8"><title>401</title><body style="font-family:system-ui;display:flex;align-items:center;justify-content:center;min-height:80vh"><p>请访问 <code>${base}/?token=...</code> 进入（服务配置了 <code>--token</code>）</p></body></html>`
        : 'unauthorized')
      return
    }
    if (!sessionOk && (u.pathname === base || u.pathname === base + '/')) {
      // exchange ?token= for an HttpOnly session cookie so it stops appearing in URLs/logs
      res.writeHead(302, { location: base + '/', 'set-cookie': `__pv_session=${token}; Path=${base}; Max-Age=31536000; SameSite=Lax; HttpOnly`, 'cache-control': 'no-store' })
      res.end()
      return
    }
  }
  proxy.handler(req, res)
})

server.listen(port, bind, () => {
  const url = `http://${bind === '0.0.0.0' ? 'localhost' : bind}:${port}${base}/`
  console.log(`insite-browser serving on ${url}`)
  if (!token && bind === '0.0.0.0') console.log('WARNING: no --token set and bound to 0.0.0.0 — anyone on your network can browse through this server. Use --token or a reverse proxy with auth.')
  if (!token) console.log('tip: pass --token <secret> to require a token before browsing.')
})
