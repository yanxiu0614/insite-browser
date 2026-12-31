// Per-target cookie namespacing: each target gets its own virtual cookie jar
// (`__pv<id>_name`), so target login sessions survive while dsh's own cookies are
// never forwarded upstream. Pure Node — no dsh-specific imports.

import crypto from 'node:crypto'

export function makeNamespace(target) {
  const id = crypto.createHash('sha1').update(`${target.scheme}://${target.authority}`).digest('hex').slice(0, 8)
  return `__pv${id}_`
}

export function filterCookies(header, ns) {
  const raw = Array.isArray(header) ? header.join('; ') : String(header || '')
  if (!raw) return ''
  const out = []
  for (const seg of raw.split(';')) {
    const t = seg.trim()
    if (!t) continue
    const eq = t.indexOf('=')
    const name = (eq < 0 ? t : t.slice(0, eq)).trim()
    if (!name.startsWith(ns)) continue
    out.push(eq < 0 ? name.slice(ns.length) : name.slice(ns.length) + t.slice(eq))
  }
  return out.join('; ')
}

// Cookie Path is scoped to the base prefix (basePath + mode segment), NOT the current
// entry spelling: the same target reached as /preview/3000/ and /preview/127.0.0.1:3000/
// shares one jar (requests are filtered per-target by namespace anyway), so login
// sessions survive regardless of how the address was typed.
export function rewriteCookie(c, cookiePath, ns) {
  const segs = String(c).split(';')
  let nv = (segs.shift() || '').trim()
  const eq = nv.indexOf('=')
  if (eq > 0) {
    const cname = nv.slice(0, eq).trim()
    if (cname && !cname.startsWith(ns)) nv = ns + nv
  }
  const attrs = []
  let hasPath = false
  for (const rawSeg of segs) {
    const a = rawSeg.trim()
    if (!a) continue
    const eq2 = a.indexOf('=')
    const key = (eq2 < 0 ? a : a.slice(0, eq2)).trim().toLowerCase()
    if (key === 'domain') continue
    if (key === 'path') {
      hasPath = true
      attrs.push(`Path=${cookiePath}`)
      continue
    }
    attrs.push(a)
  }
  if (!hasPath) attrs.push(`Path=${cookiePath}`)
  return [nv, ...attrs].join('; ')
}
