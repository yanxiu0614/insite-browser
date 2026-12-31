// Same-origin web proxy core: a framework-agnostic HTTP handler that mirrors any
// target site under a path prefix on the host origin, with URL rewriting, per-target
// cookie jars, device views and an SSRF-hardened address policy.
//
// Pure Node. The host application (e.g. the dsh plugin adapter in ../index.js)
// creates it with createWebProxy(config) and routes matching requests to
// `handler(req, res)` — no host API is required beyond that.
//
// Route shapes under basePath (see ../index.js header comment for the full table):
//   <basePath>/                          start page
//   <basePath>/__asset/<name>.js         versioned client scripts (immutable cache)
//   <basePath>/__mode/<mobile|desktop>   device-view switch (cookie + 302)
//   <basePath>/m/...                     legacy mobile links -> 302 with mobile cookie
//   <basePath>/mf/...                    internal frame content of the mobile shell
//   <basePath>/[http|https/]<target>/... proxied target
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import fs from 'node:fs'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'

import { policyFromConfig, parseTargetPart, makeTarget, resolveTarget, ipScope } from './policy.js'
import { makeNamespace, filterCookies, rewriteCookie } from './cookies.js'
import {
  decodeBody, resolveCharset, decodeCharset, patchJsLocation, utf8ContentType,
  rewriteReferer, rewriteOrigin, rewriteRefresh, rewriteUrl, transformCss, transformHtml,
} from './rewrite.js'
import { labelOf, errorPage, startPageHtml, shellPageHtml } from './pages.js'

const HOP = new Set(['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade'])

const UA_DESKTOP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const UA_MOBILE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'

// Client-side scripts live as real .js files under ui/ and are served as immutable
// static assets (<basePath>/__asset/<name>.js?v=<version>). Pages only embed a small
// inline config object (window.__DSH_PV__) plus <script src> tags — no giant
// template-string JS blobs, so client code is lintable and testable.
const ASSETS = {}
for (const f of ['common', 'shim', 'toolbar', 'start', 'shell']) {
  ASSETS[f] = fs.readFileSync(fileURLToPath(new URL(`../ui/${f}.js`, import.meta.url)), 'utf8')
}
const ASSET_VERSION = (() => {
  try { return String(JSON.parse(fs.readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8')).version || '0') } catch { return '0' }
})()

export function createWebProxy(config = {}) {
  const basePath = String(config.basePath || '/preview').replace(/\/+$/, '') || '/preview'
  const localHost = String(config.targetHost || '127.0.0.1').trim().toLowerCase()
  const allowedPorts = Array.isArray(config.allowedPorts) ? config.allowedPorts.map(Number) : []
  const rewrite = config.rewrite !== false
  // JS-text patch for global location.assign/replace/href= (see patchJsLocation)
  const locationPatch = config.locationPatch !== false
  const injectShim = config.injectShim !== false
  const injectImportMap = config.injectImportMap !== false
  const injectToolbar = config.toolbar !== false
  const searchUrl = typeof config.searchUrl === 'string' ? config.searchUrl.trim() : 'https://cn.bing.com/search?q=%s'
  const searchName = (String(searchUrl).match(/^https?:\/\/([^/]+)/i) || [])[1] || ''
  const maxRewriteBytes = Math.max(256 * 1024, Number(config.maxRewriteBytes) > 0 ? Number(config.maxRewriteBytes) : 5 * 1024 * 1024)
  const logEnabled = config.log !== false
  // External URL routing: 'navigation' (default, fast): navigation links/redirects go through
  // the proxy, external https sub-resources (CDN images/scripts/fonts) load directly from the
  // user's browser, external http sub-resources go through the proxy to avoid mixed content.
  // 'all': everything through the proxy; 'off': only same-target URLs are rewritten.
  const proxyExternal = ['all', 'off'].includes(config.proxyExternal) ? config.proxyExternal : 'navigation'
  // Device view preference (desktop / mobile) is a browser-level setting stored in a
  // cookie, just like Chrome's device toolbar: it survives navigation and is not part
  // of the page URL. /preview/mf/... is the internal frame-content path of the mobile shell.
  const readMode = (req) => {
    const mm = String(req.headers.cookie || '').match(/(?:^|;\s*)__dsh_browser_mode=(mobile|desktop)(?:;|$)/)
    return mm ? mm[1] : 'desktop'
  }
  const modeSetCookie = (mode) => `__dsh_browser_mode=${mode}; Path=${basePath}; Max-Age=31536000; SameSite=Lax`
  const timeoutMs = Number(config.timeoutMs) > 0 ? Number(config.timeoutMs) : 60000
  const policy = policyFromConfig(config)
  // Upstream connection pooling: reuse TCP/TLS connections across requests instead of
  // a fresh handshake per request (noticeable for public-internet targets).
  const keepAlive = config.upstreamKeepAlive !== false
  const httpAgent = new http.Agent({ keepAlive, maxSockets: 64 })
  const httpsAgent = new https.Agent({ keepAlive, maxSockets: 64 })
  const assetUrl = (n) => `${basePath}/__asset/${n}.js?v=${ASSET_VERSION}`
  const assetUrls = { common: assetUrl('common'), shim: assetUrl('shim'), toolbar: assetUrl('toolbar'), start: assetUrl('start'), shell: assetUrl('shell') }
  const ui = { basePath, localHost, searchUrl, searchName, assetUrls }

  let startHtmlCache = null

  function failReq(res, e, extra = {}) {
    if (res.headersSent) { try { res.destroy() } catch {} return }
    const status = e && e.statusCode ? e.statusCode : 502
    const title = status === 504 ? '连接超时' : status === 403 ? '拒绝访问' : status === 400 ? '地址格式不正确' : '无法访问此网站'
    const detail = e && e.message ? e.message : String(e)
    if (logEnabled) {
      try { console.warn(`[browser] ${status} ${extra && extra.targetLabel ? extra.targetLabel : '-'} ${detail}`) } catch {}
    }
    errorPage(res, { status, title, detail, basePath, retry: status !== 400, ...extra })
  }

  function startPage(res) {
    if (!startHtmlCache) startHtmlCache = startPageHtml(ui)
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
    res.end(startHtmlCache)
  }

  function mobileShell(res, { frameSrc }) {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
    res.end(shellPageHtml(ui, frameSrc))
  }

  async function handle(req, res) {
    const u = new URL(req.url, 'http://placeholder')
    const rest = u.pathname.slice(basePath.length)
    // Versioned client-script assets, immutable-cacheable
    const am = rest.match(/^\/__asset\/([a-z]+)\.js$/)
    if (am && ASSETS[am[1]]) {
      res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'public, max-age=31536000, immutable' })
      res.end(ASSETS[am[1]])
      return
    }
    // <basePath> or <basePath>/ -> start page (new tab); device view comes from the mode cookie
    if (rest === '' || rest === '/') return startPage(res)

    // Device-view switch endpoint: set cookie, 302 back to the same page URL
    const mm = rest.match(/^\/__mode\/(mobile|desktop)$/)
    if (mm) {
      const nextRaw = u.searchParams.get('next') || ''
      const next = (nextRaw === basePath || nextRaw.startsWith(basePath + '/')) ? nextRaw : basePath + '/'
      res.writeHead(302, { location: next, 'set-cookie': modeSetCookie(mm[1]), 'cache-control': 'no-store' })
      res.end(); return
    }
    // Backward compatibility: old <basePath>/m/... links -> same URL with mobile cookie
    if (rest === '/m' || rest === '/m/' || rest.startsWith('/m/')) {
      const to = basePath + (rest.slice(2) || '/') + u.search
      res.writeHead(302, { location: to, 'set-cookie': modeSetCookie('mobile'), 'cache-control': 'no-store' })
      res.end(); return
    }

    // /mf/... is the internal content path rendered inside the mobile shell's phone frame
    let isFrame = false
    let r = rest
    if (rest.startsWith('/mf/')) { isFrame = true; r = rest.slice(3) }
    const cookieMode = readMode(req)
    const mobile = isFrame || cookieMode === 'mobile'
    const modeSeg = isFrame ? '/mf' : ''

    let m = r.match(/^\/(https?)\/([^/]+)(\/.*)?$/i)
    let scheme
    let targetPart
    let sub
    if (m) {
      scheme = m[1].toLowerCase()
      targetPart = m[2]
      sub = m[3] || ''
    } else {
      m = r.match(/^\/([^/]+)(\/.*)?$/)
      if (!m) return failReq(res, Object.assign(new Error(`expected ${basePath}/<port>/path or ${basePath}/<host>[:<port>]/path`), { statusCode: 400 }))
      scheme = undefined
      targetPart = m[1]
      sub = m[2] || ''
    }
    const parsed = parseTargetPart(targetPart, scheme, localHost)
    if (!parsed) {
      return failReq(res, Object.assign(new Error(`目标地址格式无效: '${targetPart}'`), { statusCode: 400 }))
    }
    const target = makeTarget(parsed)
    const prefix = basePath + modeSeg + r.slice(0, r.length - sub.length)
    const rootPrefix = basePath + modeSeg // basePath (+ /mf inside the mobile phone frame)
    const info = { targetLabel: labelOf(target, sub, u.search) }

    if (allowedPorts.length && !allowedPorts.includes(target.port)) {
      return failReq(res, Object.assign(new Error(`端口 ${target.port} 不在 allowedPorts 允许列表中`), { statusCode: 403 }), info)
    }
    if (!sub) {
      res.writeHead(308, { location: `${prefix}/${u.search}`, 'cache-control': 'no-store' })
      res.end()
      return
    }

    let resolved
    try {
      resolved = await resolveTarget(target, policy)
    } catch (e) {
      return failReq(res, e, info)
    }
    if (!resolved.allowed) {
      return failReq(res, Object.assign(new Error(resolved.reason), { statusCode: 403 }), info)
    }

    // In mobile view, HTML navigations to the normal URL render the phone-frame shell,
    // which embeds <basePath>/mf/... (mobile UA, no nested toolbar). The visible URL stays
    // the normal page URL, so reload / back / forward / bookmarks behave like a browser.
    if (!isFrame && cookieMode === 'mobile' && (req.method === 'GET' || req.method === 'HEAD') && String(req.headers.accept || '').toLowerCase().includes('text/html')) {
      return mobileShell(res, { frameSrc: `${basePath}/mf${r}${u.search}` })
    }

    const ns = makeNamespace(target)
    let upstreamHost = target.authority
    // Loopback aliases (e.g. 127.0.01 / 127.1 / 127.0.0.2) resolve to 127.x but
    // strict local-only services whitelist Host as 127.0.0.1:<port> or localhost:<port>.
    if (net.isIPv4(resolved.address) && ipScope(resolved.address) === 'loopback' && target.host !== '127.0.0.1' && target.host !== 'localhost') {
      const portPart = target.port === (target.scheme === 'https' ? 443 : 80) ? '' : `:${target.port}`
      upstreamHost = `127.0.0.1${portPart}`
    }
    const upstreamTarget = upstreamHost === target.authority ? target : { ...target, authority: upstreamHost }
    const headers = {}
    for (const [k, v] of Object.entries(req.headers)) {
      const lk = k.toLowerCase()
      if (HOP.has(lk) || lk === 'host' || lk === 'accept-encoding') continue
      if (lk === 'user-agent' || lk.startsWith('sec-ch-ua')) continue // replaced per device mode
      if (lk === 'cookie') {
        const c = filterCookies(v, ns)
        if (c) headers.cookie = c
        continue
      }
      headers[lk] = v
    }
    headers['host'] = upstreamHost
    // Ask upstream for compressed bytes (browser usually supports these); the proxy decodes
    // only HTML/CSS before rewriting and passes other encoded payloads straight through.
    const clientAE = String(req.headers['accept-encoding'] || '').toLowerCase()
    const ae = ['gzip', 'deflate', 'br'].filter((t) => clientAE.includes(t))
    headers['accept-encoding'] = ae.length ? ae.join(', ') : 'identity'
    headers['user-agent'] = mobile ? UA_MOBILE : UA_DESKTOP
    headers['sec-ch-ua-mobile'] = mobile ? '?1' : '?0'
    headers['sec-ch-ua-platform'] = mobile ? '"iOS"' : '"macOS"'
    if (headers.referer) headers.referer = rewriteReferer(headers.referer, prefix, upstreamTarget)
    if (headers.origin) headers.origin = rewriteOrigin(headers.origin, req.headers.host || '', upstreamTarget)
    headers['x-forwarded-host'] = upstreamHost
    headers['x-forwarded-proto'] = String(req.headers['x-forwarded-proto'] || 'https')
    headers['x-forwarded-prefix'] = prefix

    const transport = target.scheme === 'https' ? https : http
    const options = {
      host: resolved.address, // pinned to the validated address (DNS rebinding safe)
      port: target.port,
      method: req.method,
      path: sub + u.search,
      headers,
      timeout: timeoutMs,
      agent: target.scheme === 'https' ? httpsAgent : httpAgent,
    }
    if (target.scheme === 'https') {
      options.rejectUnauthorized = policy.tlsVerify === 'auto' ? (ipScope(resolved.address) === 'public') : policy.tlsVerify
      if (!net.isIP(target.host)) options.servername = target.host
    }

    const upstream = transport.request(options, (ur) => {
      upstream.setTimeout(0) // response headers arrived: don't cut long streams/SSE/tunnels
      const h = {}
      for (const [k, v] of Object.entries(ur.headers)) {
        const lk = k.toLowerCase()
        if (HOP.has(lk)) continue
        h[lk] = v
      }
      if (h.location) h.location = rewriteUrl(h.location, prefix, target, rootPrefix, proxyExternal, 'nav')
      if (h.refresh) h.refresh = rewriteRefresh(h.refresh, prefix, target, rootPrefix, proxyExternal)
      if (h['set-cookie']) h['set-cookie'] = (Array.isArray(h['set-cookie']) ? h['set-cookie'] : [h['set-cookie']]).map((c) => rewriteCookie(c, rootPrefix, ns))
      // allow the injected shim / toolbar to run and the page to be framed in the host app
      delete h['content-security-policy']
      delete h['content-security-policy-report-only']
      delete h['x-content-security-policy']
      delete h['x-frame-options']
      delete h['cross-origin-opener-policy']
      delete h['cross-origin-embedder-policy']
      delete h['cross-origin-resource-policy']
      delete h['permissions-policy']

      const ct = String(h['content-type'] || '').toLowerCase()
      const enc = String(h['content-encoding'] || '').trim().toLowerCase()
      const encKind = enc === 'identity' ? '' : enc
      const decodable = !encKind || encKind === 'gzip' || encKind === 'x-gzip' || encKind === 'deflate' || encKind === 'br' || (encKind === 'zstd' && typeof zlib.zstdDecompressSync === 'function')
      const isHtml = ct.includes('text/html')
      const isCss = ct.includes('text/css')
      const isJs = ct.includes('javascript') || ct.includes('ecmascript')
      const status = ur.statusCode || 502
      const noBody = status === 204 || status === 304 || req.method === 'HEAD'
      const wantRewrite = rewrite && !noBody && decodable && (isHtml || isCss || (isJs && locationPatch))

      const tooBig = wantRewrite && Number(h['content-length']) > maxRewriteBytes
      if (wantRewrite && !tooBig) {
        const chunks = []
        let total = 0
        let passthrough = false
        ur.on('data', (c) => {
          if (passthrough) return
          total += c.length
          if (total > maxRewriteBytes) {
            // Very large document: stop rewriting, stream the original bytes untouched.
            passthrough = true
            try { res.writeHead(status, h) } catch {}
            for (const x of chunks) res.write(x)
            chunks.length = 0
            res.write(c)
            ur.on('data', (d) => { try { res.write(d) } catch {} })
            return
          }
          chunks.push(c)
        })
        ur.on('error', (e) => failReq(res, e, info))
        ur.on('end', () => {
          if (passthrough) { try { res.end() } catch {} return }
          try {
            const compressed = Buffer.concat(chunks)
            const raw = decodeBody(compressed, encKind)
            const cs = resolveCharset(h['content-type'], raw, isHtml)
            let body = decodeCharset(raw, cs.encoding)
            if (isHtml) {
              body = transformHtml(body, prefix, target, { injectShim, ns, transcoded: cs.transcoded, injectImportMap, injectToolbar: injectToolbar && !isFrame, basePath, mobile, root: rootPrefix, searchUrl, searchName, assets: assetUrls, proxyExternal })
            } else if (isCss) {
              body = transformCss(body, prefix, target, cs.transcoded, rootPrefix, proxyExternal)
            } else {
              // JavaScript: patch only when global-location calls are present; when
              // nothing matches, replay the ORIGINAL (possibly compressed) bytes so
              // the response stays byte-identical.
              const patched = patchJsLocation(body)
              if (patched === null) {
                res.writeHead(status, h)
                res.end(req.method === 'HEAD' ? undefined : compressed)
                return
              }
              body = patched
            }
            const buf = Buffer.from(body, 'utf8')
            h['content-type'] = utf8ContentType(h['content-type'], isHtml ? 'text/html' : (isCss ? 'text/css' : 'text/javascript'))
            h['content-length'] = String(buf.length)
            delete h['content-encoding']
            res.writeHead(status, h)
            res.end(req.method === 'HEAD' ? undefined : buf)
          } catch (e) { failReq(res, e, info) }
        })
      } else {
        res.writeHead(status, h)
        if (noBody) { res.end(); ur.resume() } else { ur.pipe(res); ur.on('error', (e) => { try { res.destroy(e) } catch {} }) }
      }
    })
    upstream.on('timeout', () => {
      const e = new Error(`请求目标超时（${timeoutMs}ms）`)
      e.statusCode = 504
      upstream.destroy(e)
    })
    upstream.on('error', (e) => failReq(res, e, info))
    req.on('aborted', () => upstream.destroy())
    res.on('close', () => { if (!res.writableEnded) upstream.destroy() })
    req.pipe(upstream)
  }

  return {
    handler: (req, res) => { handle(req, res).catch((e) => failReq(res, e)) },
    basePath,
    version: ASSET_VERSION,
  }
}
