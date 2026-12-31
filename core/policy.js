// Target parsing, address policy (SSRF hardening) and DNS resolution.
// Pure Node — no dsh-specific imports. Part of the framework-agnostic core.

import net from 'node:net'
import dns from 'node:dns'

export function policyFromConfig(config = {}) {
  return {
    allowedHosts: (Array.isArray(config.allowedHosts) ? config.allowedHosts : []).map((s) => String(s).trim().toLowerCase()).filter(Boolean),
    allowLoopback: config.allowLoopback !== false,
    allowPrivate: config.allowPrivate !== false,
    allowLinkLocal: config.allowLinkLocal === true,
    allowPublic: config.allowPublic !== false, // browser-like: public internet allowed by default
    tlsVerify: config.tlsVerify === true ? true : config.tlsVerify === false ? false : 'auto',
  }
}

// /preview target segment -> { scheme, host, port }.
//   <port>                 -> http://<localHost>:<port>
//   <host>[:<port>]        -> http(s)://host[:port]
export function parseTargetPart(raw, explicitScheme, localHost) {
  const s = String(raw)
  const scheme = explicitScheme || 'http'
  if (/^\d{1,5}$/.test(s)) {
    const port = Number(s)
    if (port < 1 || port > 65535) return null
    return { scheme, host: localHost, port }
  }
  let host
  let portStr
  if (s.startsWith('[')) {
    const m = s.match(/^\[([0-9A-Fa-f:.]+)\](?::(\d{1,5}))?$/)
    if (!m) return null
    host = m[1].toLowerCase()
    if (!net.isIPv6(host)) return null
    portStr = m[2]
  } else {
    const parts = s.split(':')
    if (parts.length > 2) return null
    host = parts[0].toLowerCase().replace(/\.$/, '')
    portStr = parts[1]
    if (!host || !/^[a-z0-9]([a-z0-9._-]{0,251}[a-z0-9])?$/i.test(host)) return null
    if (portStr !== undefined && !/^\d{1,5}$/.test(portStr)) return null
  }
  const port = portStr ? Number(portStr) : (scheme === 'https' ? 443 : 80)
  if (port < 1 || port > 65535) return null
  return { scheme, host, port }
}

export function makeTarget({ scheme, host, port }) {
  const urlHost = host.includes(':') ? `[${host}]` : host
  const defaultPort = scheme === 'https' ? 443 : 80
  return {
    scheme,
    host,
    urlHost,
    port,
    defaultPort,
    authority: port === defaultPort ? urlHost : `${urlHost}:${port}`,
  }
}

const DNS_CACHE = new Map()
const DNS_TTL_MS = 60_000

// Resolve every address of a host, validate each against the policy, and pin the
// connection to the validated address (DNS-rebinding safe).
export async function resolveTarget(target, cfg) {
  const host = target.host
  const literal = net.isIP(host)
  let addrs
  if (literal) {
    addrs = [{ address: host, family: literal }]
  } else {
    const cached = DNS_CACHE.get(host)
    if (cached && cached.expires > Date.now()) {
      addrs = cached.addrs
    } else {
      try {
        addrs = await dns.promises.lookup(host, { all: true, verbatim: true })
      } catch (err) {
        const e = new Error(`无法解析主机 ${host} (${err.code || err.message})`)
        e.statusCode = 502
        throw e
      }
      if (addrs && addrs.length) {
        // FIFO eviction (oldest insert) instead of clearing the whole cache
        if (DNS_CACHE.size > 1000) {
          const oldest = DNS_CACHE.keys().next().value
          if (oldest !== undefined) DNS_CACHE.delete(oldest)
        }
        DNS_CACHE.set(host, { expires: Date.now() + DNS_TTL_MS, addrs })
      }
    }
    if (!addrs || !addrs.length) {
      const e = new Error(`无法解析主机 ${host}`)
      e.statusCode = 502
      throw e
    }
  }

  if (cfg.allowedHosts.length) {
    if (!hostInAllowlist(host, addrs, cfg.allowedHosts)) {
      return { allowed: false, reason: `目标 ${host} 不在 allowedHosts 允许列表中` }
    }
  } else {
    for (const a of addrs) {
      const scope = ipScope(a.address)
      if (!scopeAllowed(scope, cfg)) {
        return { allowed: false, reason: `目标地址 ${a.address} 属于 ${scope} 范围，被访问策略拒绝（可配置 allowedHosts / allowPublic / allowLinkLocal）` }
      }
    }
  }
  const pick = addrs.find((a) => a.family === 4) || addrs[0]
  return { allowed: true, address: pick.address, family: pick.family }
}

export function ipScope(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number)
    if (a === 127) return 'loopback'
    if (a === 10) return 'private'
    if (a === 172 && b >= 16 && b <= 31) return 'private'
    if (a === 192 && b === 168) return 'private'
    if (a === 100 && b >= 64 && b <= 127) return 'private' // CGNAT / Tailscale
    if (a === 169 && b === 254) return 'linklocal'
    if (a === 0 || a >= 224) return 'blocked'
    return 'public'
  }
  if (net.isIPv6(ip)) {
    const s = ip.toLowerCase()
    const mapped = s.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
    if (mapped) return ipScope(mapped[1])
    if (s === '::1') return 'loopback'
    if (s === '::' || /^0(:0){7}$/.test(s)) return 'blocked'
    const first = parseInt(s.split(':')[0] || '0', 16)
    if ((first & 0xfe00) === 0xfc00) return 'private' // fc00::/7 ULA
    if ((first & 0xffc0) === 0xfe80) return 'linklocal' // fe80::/10
    return 'public'
  }
  return 'blocked'
}

function scopeAllowed(scope, cfg) {
  switch (scope) {
    case 'loopback': return cfg.allowLoopback
    case 'private': return cfg.allowPrivate
    case 'linklocal': return cfg.allowLinkLocal
    case 'public': return cfg.allowPublic
    default: return false
  }
}

function hostInAllowlist(host, addrs, entries) {
  for (const e of entries) {
    if (e === host) return true
    if (e.startsWith('*.')) {
      const suffix = e.slice(1) // ".example.com"
      if (host.endsWith(suffix) && host.length > suffix.length) return true
    }
    if (e.includes('/') && addrs.some((a) => cidrContains(e, a.address))) return true
    if (net.isIP(e) && addrs.some((a) => a.address.toLowerCase() === e)) return true
  }
  return false
}

function cidrContains(cidr, ip) {
  if (!net.isIPv4(ip)) return false
  const parts = cidr.split('/')
  if (parts.length !== 2 || !net.isIPv4(parts[0])) return false
  const bits = Number(parts[1])
  if (!Number.isInteger(bits) || bits < 0 || bits > 32) return false
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0
  return ((ipv4ToInt(ip) & mask) >>> 0) === ((ipv4ToInt(parts[0]) & mask) >>> 0)
}

function ipv4ToInt(ip) {
  return ip.split('.').reduce((acc, n) => ((acc << 8) + Number(n)) >>> 0, 0)
}
