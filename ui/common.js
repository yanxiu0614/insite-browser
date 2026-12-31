// insite-browser shared client utilities.
// Plain classic script (no module system): reads window.__DSH_PV__ config and
// exposes window.__DSH_PV_UTIL__ for the start page and the injected toolbar.
;(function () {
  'use strict'
  if (typeof window === 'undefined') return
  var CFG = window.__DSH_PV__ || {}
  var U = {}
  U.cfg = CFG
  U.base = CFG.base || '/preview'
  U.se = typeof CFG.se === 'string' ? CFG.se : ''
  U.sname = CFG.sname || ''

  // Fold legacy /m/ and internal /mf/ frame paths back onto the plain prefix
  U.canon = function (p) {
    if (typeof p !== 'string') return p
    var B = U.base
    if (p === B || p.indexOf(B + '/') !== 0) return p
    var r = p.slice(B.length)
    if (r.indexOf('/mf/') === 0) r = r.slice(3)
    else if (r.indexOf('/m/') === 0) r = r.slice(2)
    return B + r
  }

  U.isAddr = function (v) {
    v = String(v)
    if (v.indexOf('://') >= 0 || v.indexOf('/') === 0) return true
    if (/\s/.test(v)) return false
    if (/^localhost([:/?#]|$)/i.test(v)) return true
    if (/^\[.*\]/.test(v)) return true
    if (/^\d{1,5}$/.test(v)) return true
    if (/^\d{1,3}(\.\d{1,3}){3}(:\d+)?([/?#]|$)/.test(v)) return true
    if (/^[^/?#:]+:\d+([/?#]|$)/.test(v)) return true
    if (/^[^/?#:.]+\.[^/?#:]+([/?#:]|$)/.test(v)) return true
    if (/^[^/?#:]+[/?#]/.test(v)) return true
    return false
  }

  U.toUrl = function (v) {
    v = String(v || '').trim()
    if (!v) return ''
    var B = U.base
    if (v === B || v.indexOf(B + '/') === 0) return v
    var m = v.match(/^(https?):\/\/(.*)$/i)
    var s = m ? m[1].toLowerCase() : ''
    var rest = (m ? m[2] : v).replace(/^\/+/, '')
    if (!rest) return ''
    return B + '/' + (s ? s + '/' : '') + rest
  }

  U.inputUrl = function (v) {
    v = String(v || '').trim()
    if (!v) return ''
    if (!U.isAddr(v) && U.se) return U.toUrl(U.se.replace('%s', encodeURIComponent(v)))
    return U.toUrl(v)
  }

  U.loadList = function (k) {
    try {
      var a = JSON.parse(localStorage.getItem(k) || '[]')
      return Array.isArray(a) ? a : []
    } catch (e) { return [] }
  }
  U.saveList = function (k, a) {
    try { localStorage.setItem(k, JSON.stringify(a)) } catch (e) {}
  }
  U.normList = function (a) {
    return (Array.isArray(a) ? a : []).map(function (x) {
      return x && typeof x.p === 'string' ? Object.assign({}, x, { p: U.canon(x.p) }) : x
    })
  }
  // Dedupe + canonicalize + cap, shared by the start page sections
  U.cleanList = function (key, max) {
    try {
      var seen = {}, out = []
      U.loadList(key).forEach(function (it) {
        if (!it || typeof it.p !== 'string') return
        var cp = U.canon(it.p)
        if (cp !== U.base && cp.indexOf(U.base + '/') !== 0) return
        if (seen[cp]) return
        seen[cp] = 1
        out.push({ p: cp, t: it.t, ts: it.ts })
      })
      return out.slice(0, max)
    } catch (e) { return [] }
  }

  U.hue = function (s) {
    var h = 0
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
    return h % 360
  }

  U.rel = function (ts) {
    if (!ts) return ''
    var m = Math.floor((Date.now() - ts) / 60000)
    if (m < 1) return '刚刚'
    if (m < 60) return m + ' 分钟前'
    var h = Math.floor(m / 60)
    if (h < 24) return h + ' 小时前'
    var d = Math.floor(h / 24)
    if (d < 30) return d + ' 天前'
    return ''
  }

  window.__DSH_PV_UTIL__ = U
})()
