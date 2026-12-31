// URL / HTML / CSS / JS rewriting, charset transcoding and body decoding.
// Pure Node — no dsh-specific imports. Part of the framework-agnostic core.

import zlib from 'node:zlib'

export function decodeBody(buf, enc) {
  if (!enc || enc === 'identity') return buf
  if (enc === 'gzip' || enc === 'x-gzip') return zlib.gunzipSync(buf)
  if (enc === 'deflate') {
    try { return zlib.inflateSync(buf) } catch { return zlib.inflateRawSync(buf) }
  }
  if (enc === 'br') return zlib.brotliDecompressSync(buf)
  if (enc === 'zstd' && typeof zlib.zstdDecompressSync === 'function') return zlib.zstdDecompressSync(buf)
  throw new Error('unsupported content-encoding: ' + enc)
}

// ---- charset handling (GBK/Big5/Shift_JIS/... -> UTF-8 transcoding) ----

export function resolveCharset(contentType, buf, isHtml) {
  const headerMatch = String(contentType || '').match(/charset\s*=\s*["']?([^;"'\s]+)/i)
  let label = headerMatch ? headerMatch[1] : ''
  if (!label && isHtml && buf) {
    const head = buf.slice(0, 8192).toString('latin1')
    const m1 = head.match(/<meta\b[^>]*charset\s*=\s*["']?([^"'\s/>;]+)/i)
    if (m1) label = m1[1]
    else {
      const m2 = head.match(/<meta\b[^>]*content\s*=\s*["'][^"']*charset\s*=\s*([^"'\s;]+)/i)
      if (m2) label = m2[1]
    }
  }
  if (!label) return { encoding: 'utf-8', transcoded: false }
  try {
    const enc = new TextDecoder(String(label).trim().toLowerCase()).encoding
    const transcoded = enc !== 'utf-8' && enc !== 'us-ascii'
    return { encoding: enc, transcoded }
  } catch {
    return { encoding: 'utf-8', transcoded: false }
  }
}

export function decodeCharset(buf, encoding) {
  try {
    return new TextDecoder(encoding, { fatal: false }).decode(buf)
  } catch {
    return buf.toString('utf8')
  }
}

// Targeted JS-text patch: `location.assign/replace/href=` on the global location
// cannot be hooked from page JS (unforgeable own accessors), so served JavaScript is
// rewritten to call the shim's safe wrapper instead. Only the global location is
// touched (window./document. prefixes allowed; `x.location...` and `==` comparisons
// are excluded by the lookbehind/negative lookahead). Returns null when nothing
// matches (caller passes the original bytes through, byte-identical).
const LOC_SKIP_RE = /(?<![.\w$])(window\s*\.\s*|document\s*\.\s*)?location\s*\.\s*(href\s*=|assign\s*\(|replace\s*\()/
const LOC_ASSIGN_RE = /(?<![.\w$])(window\s*\.\s*|document\s*\.\s*)?location\s*\.\s*(assign|replace)(\s*\()/g
const LOC_HREF_RE = /(?<![.\w$])(window\s*\.\s*|document\s*\.\s*)?location\s*\.\s*href(\s*=(?!=))/g

export function patchJsLocation(src) {
  if (typeof src !== 'string' || !LOC_SKIP_RE.test(src)) return null
  if (src.includes('__dshPvLoc')) return null // never touch the shim itself
  return src.replace(LOC_ASSIGN_RE, '(self.__dshPvLoc||location).$2$3').replace(LOC_HREF_RE, '(self.__dshPvLoc||location).href$2')
}

export function utf8ContentType(ct, fallback) {
  const s = String(ct || fallback || 'text/html; charset=utf-8')
  if (/charset\s*=\s*[^;]+/i.test(s)) return s.replace(/charset\s*=\s*[^;]+/i, 'charset=utf-8')
  return `${s}; charset=utf-8`
}

export function rewriteReferer(ref, prefix, target) {
  try {
    const r = new URL(ref)
    if (r.pathname === prefix || r.pathname.startsWith(prefix + '/')) {
      const p = r.pathname.slice(prefix.length) || '/'
      return `${target.scheme}://${target.authority}${p}${r.search}`
    }
  } catch {}
  return ref
}

export function rewriteOrigin(origin, reqHost, target) {
  const o = String(origin)
  if (o === `https://${reqHost}` || o === `http://${reqHost}`) return `${target.scheme}://${target.authority}`
  return o
}

export function rewriteRefresh(val, prefix, target, root, ext) {
  return String(val).replace(/(url\s*=\s*)(['"]?)([^;'"]*)/i, (m, pre, q, u) => `${pre}${q}${rewriteUrl(u.trim(), prefix, target, root, ext, 'nav')}${q}`)
}

// ---- URL rewriting ----

export function rewriteUrl(val, prefix, target, root, ext = 'navigation', kind = 'res') {
  if (typeof val !== 'string' || !val) return val
  // NOTE: no "already proxied" guard here on purpose — HTML/CSS/headers are always
  // rewritten exactly once from raw upstream values (single-pass), and a guard would
  // misclassify target paths that genuinely start with the proxy prefix.
  if (val.startsWith('//')) return rewriteAbsUrl(val, prefix, target, root, ext, kind)
  if (val.startsWith('/')) return prefix + val
  if (/^https?:\/\//i.test(val)) return rewriteAbsUrl(val, prefix, target, root, ext, kind)
  return val
}

// Same-target URLs are folded into the current prefix. Any other http(s) URL is
// routed through the browser too (clicking an external link / loading a CDN asset
// keeps working inside the proxied browsing session).
export function rewriteAbsUrl(val, prefix, target, root, ext = 'navigation', kind = 'res') {
  const m = val.match(/^(?:(https?:))?\/\/([^/?#]+)([^?#]*)(\?[^#]*)?(#.*)?$/i)
  if (!m) return val
  if (authorityMatchesTarget(m[2], target)) return prefix + (m[3] || '/') + (m[4] || '') + (m[5] || '')
  if (!root || m[2].includes('@') || ext === 'off') return val
  const scheme = m[1] ? m[1].slice(0, -1).toLowerCase() : (target.scheme || 'https')
  // 'navigation': navigations/redirects + external http sub-resources are proxied; external
  // https sub-resources (CDN assets) load directly from the user's browser for speed.
  if (ext !== 'all' && kind !== 'nav' && scheme !== 'http') return val
  return root + '/' + scheme + '/' + m[2] + (m[3] || '/') + (m[4] || '') + (m[5] || '')
}

function authorityMatchesTarget(authority, target) {
  let a = String(authority).toLowerCase()
  const at = a.lastIndexOf('@')
  if (at >= 0) a = a.slice(at + 1)
  let host
  let portStr
  if (a.startsWith('[')) {
    const end = a.indexOf(']')
    if (end < 0) return false
    host = a.slice(0, end + 1)
    const tail = a.slice(end + 1)
    if (tail) {
      const pm = tail.match(/^:(\d+)$/)
      if (!pm) return false
      portStr = pm[1]
    }
  } else {
    const i = a.lastIndexOf(':')
    if (i >= 0 && /^\d+$/.test(a.slice(i + 1))) {
      host = a.slice(0, i)
      portStr = a.slice(i + 1)
    } else {
      host = a
    }
  }
  if (host !== target.urlHost.toLowerCase()) return false
  const p = portStr ? Number(portStr) : target.defaultPort
  return p === target.port
}

export function rewriteCssUrls(css, prefix, target, root, ext) {
  let out = css.replace(/url\(\s*(['"]?)([^)'"]+?)\1\s*\)/gi, (m, q, raw) => {
    const val = raw.trim()
    const nv = rewriteUrl(val, prefix, target, root, ext, 'res')
    return nv === val ? m : `url(${q || ''}${nv}${q || ''})`
  })
  out = out.replace(/(@import\s+)(["'])([^"']+)\2/gi, (m, pre, q, raw) => {
    const val = raw.trim()
    const nv = rewriteUrl(val, prefix, target, root, ext, 'res')
    return nv === val ? m : `${pre}${q}${nv}${q}`
  })
  return out
}

export function transformCss(css, prefix, target, transcoded = false, root, ext) {
  let out = rewriteCssUrls(css, prefix, target, root, ext)
  if (transcoded) out = out.replace(/^(\s*@charset\s+["'])([^"']+)(["']\s*;?)/i, '$1utf-8$3')
  return out
}

export function transformHtml(html, prefix, target, opts = {}) {
  const { injectShim = true, ns = '', transcoded = false, injectImportMap = true, injectToolbar = true, basePath = '/preview', mobile = false, root, searchUrl = '', searchName = '', assets, proxyExternal: ext = 'navigation' } = opts
  // drop CSP meta so the shim can run
  html = html.replace(/<meta\b[^>]*http-equiv\s*=\s*["']?content-security-policy["']?[^>]*>/gi, '')
  // page was transcoded to UTF-8: update declared charset so the browser agrees
  if (transcoded) {
    html = html.replace(/(<meta\b[^>]*charset\s*=\s*["']?)([^"'\s/>;]+)/gi, '$1utf-8')
    html = html.replace(/(<meta\b[^>]*content\s*=\s*["'][^"']*charset\s*=\s*)([^"'\s;]+)/gi, '$1utf-8')
    html = html.replace(/(<\?xml\b[^>]*encoding\s*=\s*["'])([^"']+)(["'])/gi, '$1utf-8$3')
  }
  // mobile frame: force a device-width viewport so responsive layouts match the phone frame
  let vpTag = ''
  if (mobile) {
    const vpContent = 'width=device-width, initial-scale=1'
    if (/<meta\b[^>]*name\s*=\s*["']?viewport["']?[^>]*>/i.test(html)) {
      html = html.replace(/<meta\b[^>]*name\s*=\s*["']?viewport["']?[^>]*>/i, (m) => (
        /\bcontent\s*=/i.test(m) ? m.replace(/(\bcontent\s*=\s*)(["'])[^"']*\2/i, `$1$2${vpContent}$2`) : `<meta name="viewport" content="${vpContent}">`
      ))
    } else {
      vpTag = `<meta name="viewport" content="${vpContent}">`
    }
  }
  // rewrite meta refresh url
  html = html.replace(/(<meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*content\s*=\s*["'])([^"']*)(["'])/gi, (m, pre, val, post) => {
    const nv = val.replace(/(url\s*=\s*)(['"]?)([^;'"]+)\2/i, (mm, p2, q, u) => `${p2}${q}${rewriteUrl(u.trim(), prefix, target, root, ext, 'nav')}${q}`)
    return nv === val ? m : pre + nv + post
  })
  // single attribute pass over tags (a/area/form href|action are navigations; the rest are
  // sub-resources), and inline <style>/style url() rewriting — <script> contents are left
  // untouched so JS strings that merely look like markup are never mangled
  html = mapHtmlSegments(html, (seg) => rewriteHtmlAttrs(seg, prefix, target, root, ext))
  html = mapHtmlSegments(html, (seg) => rewriteCssUrls(seg, prefix, target, root, ext))
  // inline <script> bodies: patch global location.assign/replace/href= to the shim's
  // safe wrapper (the shim script itself is excluded inside patchJsLocation)
  if (injectShim) {
    html = html.replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script\s*>)/gi, (m, open, body, close) => {
      if (/type\s*=\s*["']?importmap/i.test(open)) return m
      const patched = patchJsLocation(body)
      return patched === null ? m : open + patched + close
    })
  }
  // NOTE: no <base> injection on purpose. The proxied URL mirrors the target path
  // exactly (basePath + modeSeg + [scheme/]target + sub), so relative URLs resolve
  // correctly against the document URL — injecting <base href="<root>/"> would
  // re-anchor every relative link and in-document #fragment to the site root and
  // break pages served from sub-paths (e.g. markdown docs with relative links).
  // A <base> that the page itself provides is still rewritten by the attr pass.
  const hasImportMap = /<script\b[^>]*type\s*=\s*["']?importmap/i.test(html)
  const mapTag = injectImportMap && injectShim && !hasImportMap ? importMapTag(prefix, target) : ''
  const cfgTag = injectShim ? `<script>window.__DSH_PV__=${JSON.stringify({ base: basePath, pf: prefix, th: target.host, tp: target.port, ns, mobile: !!mobile, mode: mobile ? 'm' : 'd', se: searchUrl || '', sname: searchName || '', ext })}</script>` : ''
  const shim = injectShim && assets ? `<script src="${assets.shim}"></script>` : ''
  const toolbar = injectShim && injectToolbar && assets ? `<script src="${assets.common}"></script><script src="${assets.toolbar}"></script>` : ''
  const inject = vpTag + mapTag + cfgTag + shim + toolbar
  if (inject) {
    if (/<head(?:\s[^>]*)?>/i.test(html)) html = html.replace(/<head(?:\s[^>]*)?>/i, (open) => open + inject)
    else if (/<html(?:\s[^>]*)?>/i.test(html)) html = html.replace(/<html(?:\s[^>]*)?>/i, (open) => open + '<head>' + inject + '</head>')
    else html = inject + html
  }
  return html
}

// Apply a rewrite function to HTML while leaving inline <script> contents untouched
// (the <script src=...> opening tag itself is still rewritten)
export function mapHtmlSegments(html, fn) {
  if (!/<script/i.test(html)) return fn(html)
  return html.split(/(<script\b[^>]*>[\s\S]*?<\/script\s*>)/i).map((seg, i) => {
    if (i % 2 === 0) return fn(seg)
    const m = seg.match(/^<script\b[^>]*>/i)
    if (!m) return seg
    return fn(m[0]) + seg.slice(m[0].length)
  }).join('')
}

const NAV_TAGS = new Set(['a', 'area', 'form'])
const RES_ATTRS = new Set(['src', 'href', 'action', 'poster', 'data', 'background', 'manifest', 'xlink:href'])
const ATTR_RE = /(\s([a-zA-Z]+(?::[a-zA-Z]+)?)\s*=\s*)(["'])([^"']*)\3/g
const TAG_RE = /<(\/)?([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g

// One pass over each tag: navigation attributes (a/area/form href|action, formaction
// anywhere) are rewritten with kind='nav', sub-resource attributes with kind='res'.
export function rewriteHtmlAttrs(seg, prefix, target, root, ext) {
  return seg.replace(TAG_RE, (full, slash, tagName, attrs) => {
    if (slash || !attrs || !attrs.includes('=')) return full
    const name = tagName.toLowerCase()
    const navEl = NAV_TAGS.has(name)
    let changed = false
    const na = attrs.replace(ATTR_RE, (m, pre, attr, q, val) => {
      const a = attr.toLowerCase()
      if (a === 'srcset') {
        const fixed = val.split(',').map((part) => {
          const t = part.trim()
          if (!t) return part
          const sp = t.indexOf(' ')
          const url = sp < 0 ? t : t.slice(0, sp)
          const desc = sp < 0 ? '' : t.slice(sp)
          const nv = rewriteUrl(url, prefix, target, root, ext, 'res')
          return nv === url ? part : nv + desc
        }).join(', ')
        if (fixed !== val) { changed = true; return pre + q + fixed + q }
        return m
      }
      let kind = null
      if (navEl && (a === 'href' || a === 'action')) kind = 'nav'
      else if (a === 'formaction') kind = 'nav'
      else if (RES_ATTRS.has(a)) kind = 'res'
      if (!kind) return m
      const nv = rewriteUrl(val, prefix, target, root, ext, kind)
      if (nv === val) return m
      changed = true
      return pre + q + nv + q
    })
    return changed ? `<${slash || ''}${tagName}${na}>` : full
  })
}

export function importMapTag(prefix, target) {
  const P = `${prefix}/`
  const imports = { [P]: P, '/': P }
  for (const scheme of ['http', 'https']) imports[`${scheme}://${target.authority}/`] = P
  return `<script type="importmap">${JSON.stringify({ imports })}</script>`
}
