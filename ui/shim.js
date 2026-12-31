// insite-browser runtime shim, injected into every proxied HTML page.
// Plain classic script: reads window.__DSH_PV__ ({pf: full proxy prefix, th/tp: target
// host/port, ns: cookie namespace, mobile: bool}) set inline by the proxy.
// Fixes runtime URL resolution (fetch/XHR/history/beacon/EventSource/Worker/open/
// submit/document.cookie), dynamically created element URLs, and reports the
// WebSocket limitation instead of failing silently.
;(function () {
  'use strict'
  if (typeof window === 'undefined') return
  var C = window.__DSH_PV__ || {}
  var P = C.pf || C.base || '/preview'
  var TH = String(C.th || '')
  var TP = Number(C.tp || 0)
  var NS = String(C.ns || '')
  // External-link policy from the server ('navigation' | 'all' | 'off'): dynamically
  // generated external navigation links follow the same rule as server-rewritten ones.
  var EXT = String(C.ext || 'navigation')
  var BASE0 = String(C.base || '/preview')

  // Mobile view: spoof navigator identity so responsive sites serve phone layouts
  if (C.mobile) {
    try {
      var _ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
      Object.defineProperty(Navigator.prototype, 'userAgent', { configurable: true, get: function () { return _ua } })
      Object.defineProperty(Navigator.prototype, 'platform', { configurable: true, get: function () { return 'iPhone' } })
      try { Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { configurable: true, get: function () { return 5 } }) } catch (e) {}
    } catch (e) {}
  }

  function matchHost(u) {
    var hn = (u.hostname || '').toLowerCase().replace(/^\[|\]$/g, '')
    var h = TH.replace(/^\[|\]$/g, '')
    if (hn !== h) return false
    var p = u.port ? Number(u.port) : (u.protocol === 'https:' ? 443 : 80)
    return p === TP
  }
  // Same-origin (dsh) guard: a proxied page runs on the dsh origin, so an absolute
  // URL pointing back at that origin would otherwise reach dsh's own routes WITH
  // the user's dsh cookies attached. A page that means "its own origin" (e.g.
  // fetch(location.origin + '/api')) should land on the TARGET, so such URLs are
  // re-anchored into the proxy space; already-proxied paths stay untouched.
  function isSelfHost(u) {
    try { return String(u.host || '').toLowerCase() === String(location.host || '').toLowerCase() } catch (e) { return false }
  }
  function selfToFold(url) {
    try {
      var p = url.pathname || '/'
      if (p === P || p.indexOf(P + '/') === 0 || p === BASE0 || p.indexOf(BASE0 + '/') === 0) return null
      return P + p + (url.search || '') + (url.hash || '')
    } catch (e) { return null }
  }
  // Current document path in TARGET space (proxy prefix stripped), e.g. '/files/docs/x.md'
  function tPath() {
    var p = location.pathname
    return (p.indexOf(P) === 0 ? p.slice(P.length) : p) || '/'
  }
  // Resolve a relative reference in target space. The proxied document directory mirrors
  // the target directory, so plain relative URLs resolve identically either way — but
  // references that climb above the site root (e.g. '../../x.md' rendered at the site
  // root) would otherwise escape the proxy prefix into dsh's own path space, while a
  // real browser clamps them at the site root. Resolving here reproduces that clamp.
  function resolveRelative(u) {
    try {
      var base = 'http://dsh-pv-target' + (tPath().charAt(0) === '/' ? tPath() : '/' + tPath())
      var tu = new URL(u, base)
      return P + tu.pathname + (tu.search || '') + (tu.hash || '')
    } catch (e) { return u }
  }
  function fix(u) {
    if (typeof u !== 'string' || !u) return u
    if (u.charAt(0) === '#') return u
    if (u.slice(0, 2) === '//') {
      try {
        var pu = new URL(u, location.href)
        if (matchHost(pu)) return P + (pu.pathname || '/') + pu.search + pu.hash
        if (isSelfHost(pu)) { var sf = selfToFold(pu); if (sf) return sf }
      } catch (e) {}
      return u
    }
    if (u.charAt(0) === '/') return (u === P || u.indexOf(P + '/') === 0) ? u : P + u
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(u)) {
      if (!/^https?:\/\//i.test(u)) return u
      try {
        var url = new URL(u, location.href)
        if (matchHost(url)) return P + (url.pathname || '/') + url.search + url.hash
        if (isSelfHost(url)) { var s2 = selfToFold(url); if (s2) return s2 }
      } catch (e) {}
      return u
    }
    return resolveRelative(u)
  }

  // Unified URL mapping for a raw attribute/href value:
  //  - relative            -> target-space resolution (clamped at the site root)
  //  - root-absolute       -> prefixed onto the current proxy path
  //  - same-target abs     -> folded into the current prefix
  //  - external http(s)    -> routed through the proxy per policy: navigations (a/area/
  //                           form/window.open/location.assign) always; sub-resources only
  //                           when http (mixed content) or proxyExternal='all'
  //  - '#x', '//host/x', javascript:/mailto:/blob:/data: -> untouched (null)
  function mapRaw(raw, isNav) {
    if (typeof raw !== 'string' || !raw) return null
    if (raw.charAt(0) === '#') return null
    if (raw.slice(0, 2) === '//') return null
    var hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw)
    var isHttp = /^https?:\/\//i.test(raw)
    if (hasScheme && !isHttp) return null
    if (raw.charAt(0) === '/') {
      if (raw === P || raw.indexOf(P + '/') === 0 || raw === BASE0 || raw.indexOf(BASE0 + '/') === 0) return null
      return P + raw
    }
    if (hasScheme) {
      var folded = fix(raw) // folds same-target and same-origin absolute URLs
      if (folded !== raw) return folded
      try {
        var su = new URL(raw, location.href)
        if (isSelfHost(su)) return selfToFold(su) // null when the path is already proxied
      } catch (e) {}
      if (EXT === 'off') return null
      var m = raw.match(/^(https?):\/\/([^\/?#]+)((?:\/[^?#]*)?)(\?[^#]*)?(#.*)?$/i)
      if (!m) return null
      var sch = m[1].toLowerCase()
      if (sch === 'https' && !isNav) return null // external https sub-resource loads directly
      return BASE0 + '/' + sch + '/' + m[2] + (m[3] || '/') + (m[4] || '') + (m[5] || '')
    }
    return isNav ? resolveRelative(raw) : fix(raw)
  }

  // Navigation-grade mapping used by location.assign/replace, window.open and anchor
  // clicks: identical to mapRaw(raw, true), falling back to the input when untouched.
  function navFix(u) {
    var r = mapRaw(u, true)
    return r === null ? u : r
  }

  var f = window.fetch
  if (f) window.fetch = function (a, b) {
    try {
      if (typeof a === 'string') a = fix(a)
      else if (a && a.url) { var fh = fix(a.url); if (fh !== a.url) a = new Request(fh, a) }
    } catch (e) {}
    return f.call(this, a, b)
  }
  var o = XMLHttpRequest.prototype.open
  XMLHttpRequest.prototype.open = function (m, u) { try { arguments[1] = fix(u) } catch (e) {} return o.apply(this, arguments) }
  // history.pushState/replaceState (and window.open) accept URL objects. A URL built
  // by the page as `new URL('/spa', location.href)` resolves to a same-origin (dsh)
  // absolute URL — treat its path as root-absolute in target space and re-map it.
  function fixHist(u) {
    if (typeof u === 'string') return fix(u)
    if (u && typeof u.href === 'string') {
      var h = u.href
      var o = String(location.origin || '')
      if (o && h.indexOf(o) === 0) {
        var path = h.slice(o.length) || '/'
        var mapped = mapRaw(path, true)
        return mapped === null ? path : mapped
      }
      return fix(h)
    }
    return u
  }
  var ps = history.pushState, rs = history.replaceState
  history.pushState = function (s, t, u) { try { u = fixHist(u) } catch (e) {} var r = ps.call(this, s, t, u); try { nav() } catch (e) {} return r }
  history.replaceState = function (s, t, u) { try { u = fixHist(u) } catch (e) {} var r = rs.call(this, s, t, u); try { nav() } catch (e) {} return r }
  // Programmatic form.submit() does not fire a submit event — fix the action here
  try {
    if (window.HTMLFormElement && HTMLFormElement.prototype.submit) {
      var fsub = HTMLFormElement.prototype.submit
      HTMLFormElement.prototype.submit = function () {
        try {
          var a = this.getAttribute('action')
          if (a) { var x = fix(a); if (x !== a) this.setAttribute('action', x) }
        } catch (e) {}
        return fsub.apply(this, arguments)
      }
    }
  } catch (e) {}
  // location.assign/replace: the location object itself is unforgeable, but the
  // prototype methods can be wrapped — this covers location.assign('/x') which
  // would otherwise escape to dsh's own origin. (location.href = '/x' assignment
  // remains unhookable; that is a documented limit.)
  try {
    var lp = window.Location && window.Location.prototype
    if (lp) {
      ;['assign', 'replace'].forEach(function (m) {
        var d = Object.getOwnPropertyDescriptor(lp, m)
        if (d && d.writable && typeof d.value === 'function') {
          var orig = d.value
          lp[m] = function (u) { try { u = navFix(u) } catch (e) {} return orig.call(this, u) }
        }
      })
    }
  } catch (e) {}
  try { if (navigator.sendBeacon) { var sb = navigator.sendBeacon.bind(navigator); navigator.sendBeacon = function (u, d) { return sb(fix(typeof u === 'object' && u.href ? u.href : u), d) } } } catch (e) {}
  try { if (window.EventSource) { var ES = window.EventSource; window.EventSource = function (u, c) { return new ES(fix(typeof u === 'object' && u.href ? u.href : u), c) }; window.EventSource.prototype = ES.prototype } } catch (e) {}
  try { if (window.Worker) { var W = window.Worker; window.Worker = function (u, wo) { return new W(fix(typeof u === 'object' && u.href ? u.href : u), wo) }; window.Worker.prototype = W.prototype } } catch (e) {}
  try {
    var wo2 = window.open
    if (wo2) window.open = function () {
      var a = Array.prototype.slice.call(arguments)
      if (a.length) {
        if (typeof a[0] === 'string') a[0] = navFix(a[0])
        else if (a[0] && typeof a[0].href === 'string') a[0] = fixHist(a[0])
      }
      return wo2.apply(window, a)
    }
  } catch (e) {}
  // Service Worker registration under the proxied scope
  try {
    if (navigator.serviceWorker && navigator.serviceWorker.register) {
      var swr = navigator.serviceWorker.register.bind(navigator.serviceWorker)
      navigator.serviceWorker.register = function (u, o) {
        try {
          if (typeof u === 'string') u = fix(u)
          else if (u && typeof u.href === 'string') u = fix(u.href)
          if (o && typeof o.scope === 'string') o.scope = fix(o.scope)
        } catch (e) {}
        return swr(u, o)
      }
    }
  } catch (e) {}
  try {
    document.addEventListener('submit', function (e) {
      var fm = e.target
      if (fm && fm.tagName === 'FORM') {
        var a = fm.getAttribute('action')
        if (a) { var x = fix(a); if (x !== a) fm.setAttribute('action', x) }
      }
    }, true)
  } catch (e) {}

  // document.cookie maps to the per-target namespaced jar
  try {
    var dc = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie')
    if (dc && dc.get && dc.set) {
      Object.defineProperty(document, 'cookie', {
        configurable: true,
        get: function () {
          try {
            var raw = dc.get.call(document)
            if (!raw) return ''
            var out = []
            raw.split(';').forEach(function (p) {
              var t = p.trim()
              var i = t.indexOf('=')
              if (i < 0) return
              var n = t.slice(0, i)
              if (n.indexOf(NS) !== 0) return
              out.push(n.slice(NS.length) + t.slice(i))
            })
            return out.join('; ')
          } catch (e) { return '' }
        },
        set: function (v) {
          try {
            var s = String(v)
            var semi = s.indexOf(';')
            var nv = semi < 0 ? s : s.slice(0, semi)
            var rest = semi < 0 ? '' : s.slice(semi)
            var eq = nv.indexOf('=')
            if (eq > 0) { var name = nv.slice(0, eq).trim(); if (name && name.indexOf(NS) !== 0) nv = NS + nv }
            dc.set.call(document, nv + rest)
          } catch (e) {}
        }
      })
    }
  } catch (e) {}

  // Per-target partitioned Web Storage. Proxied pages run on the dsh origin, so the
  // raw localStorage/sessionStorage would let any page read the dsh app's own keys
  // (session data, tokens). Pages get a namespaced view instead; dsh-preview
  // internals (__dsh_preview*) stay pass-through so bookmarks / recent list /
  // panel-restore keep working across targets.
  try {
    var NSID = NS.replace(/^__pv/, '').replace(/_$/, '') || 'default'
    function makePartitioned(raw, prefix) {
      var PFX = prefix + NSID + '_'
      function isInternal(k) { return String(k).indexOf('__dsh_preview') === 0 }
      function mapKey(k) { k = String(k); return isInternal(k) ? k : PFX + k }
      function rawKeys() {
        var out = []
        try { var n = Number(raw.length) || 0; for (var i = 0; i < n; i++) { var k = raw.key(i); if (k) out.push(k) } } catch (e) {}
        return out
      }
      function viewKeys() {
        return rawKeys().filter(function (k) { return k.indexOf(PFX) === 0 || isInternal(k) })
      }
      var view = {
        getItem: function (k) { return raw.getItem(mapKey(k)) },
        setItem: function (k, v) { raw.setItem(mapKey(k), String(v)) },
        removeItem: function (k) { raw.removeItem(mapKey(k)) },
        // clear() wipes only this target's keys — not dsh internals, not other targets
        clear: function () { rawKeys().forEach(function (k) { if (k.indexOf(PFX) === 0) raw.removeItem(k) }) },
        key: function (i) {
          var ks = viewKeys()
          if (i < 0 || i >= ks.length) return null
          var k = ks[i]
          return k.indexOf(PFX) === 0 ? k.slice(PFX.length) : k
        }
      }
      Object.defineProperty(view, 'length', { configurable: true, get: function () { return viewKeys().length } })
      return view
    }
    var REAL_LS = window.localStorage
    var REAL_SS = window.sessionStorage
    if (REAL_LS) {
      var pvLS = makePartitioned(REAL_LS, '__pvLS')
      try { Object.defineProperty(window, 'localStorage', { configurable: true, get: function () { return pvLS } }) } catch (e) {}
    }
    if (REAL_SS) {
      var pvSS = makePartitioned(REAL_SS, '__pvSS')
      try { Object.defineProperty(window, 'sessionStorage', { configurable: true, get: function () { return pvSS } }) } catch (e) {}
    }
  } catch (e) {}

  // Anchor click fix-ups for links created at runtime (innerHTML etc. bypass every
  // setter/attribute hook):
  //  - relative references are re-anchored via target-space resolution;
  //  - root-absolute references are routed to the target origin;
  //  - absolute external http(s) links follow the proxyExternal policy (navFix).
  // The href attribute is rewritten in place (no preventDefault) so target=_blank,
  // modifier-key clicks and rel semantics all keep working. SVG anchors use a
  // lowercase 'a' tagName, hence the case-insensitive check.
  try {
    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
      var el = e.target
      while (el && el !== document && !(String(el.tagName || '').toLowerCase() === 'a' && el.hasAttribute && el.hasAttribute('href'))) el = el.parentElement
      if (!el || el === document) return
      var raw = el.getAttribute('href') || el.getAttribute('xlink:href')
      var mapped = mapRaw(raw, true)
      if (mapped && mapped !== el.href && mapped !== raw) { try { el.setAttribute('href', mapped) } catch (e2) {} }
    }, true)
  } catch (e) {}

  // innerHTML / document.write insertions bypass every setter and setAttribute hook,
  // so a MutationObserver rewrites URL-bearing attributes on inserted subtrees. Only
  // childList mutations are observed (attribute writes here cannot re-trigger it).
  try {
    function fixAttrs(el) {
      var tag = String(el.tagName || '').toLowerCase()
      var isNav = tag === 'a' || tag === 'area' || tag === 'form'
      var attrs = isNav ? ['href', 'action', 'formaction'] : ['src', 'href', 'action', 'formaction', 'poster', 'data', 'background']
      for (var i = 0; i < attrs.length; i++) {
        if (!el.hasAttribute || !el.hasAttribute(attrs[i])) continue
        var mapped = mapRaw(el.getAttribute(attrs[i]), isNav)
        if (mapped) { try { el.setAttribute(attrs[i], mapped) } catch (e2) {} }
      }
    }
    function fixTree(root) {
      if (root && root.nodeType === 1) {
        fixAttrs(root)
        if (root.querySelectorAll) {
          var list = root.querySelectorAll('a,area,form,iframe,frame,script,img,source,track,embed,object,input,link,video,audio')
          for (var k = 0; k < list.length; k++) fixAttrs(list[k])
        }
      }
    }
    if (window.MutationObserver) {
      var mo = new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++) {
          var nodes = muts[i] && muts[i].addedNodes
          if (!nodes) continue
          for (var j = 0; j < nodes.length; j++) {
            try { fixTree(nodes[j]) } catch (e) {}
          }
        }
      })
      try { mo.observe(document.documentElement || document, { childList: true, subtree: true }) } catch (e) {}
    }
  } catch (e) {}

  // Dynamically created/updated element URLs are routed through the proxy too.
  try {
    function patchProp(ctor, prop) {
      if (!ctor) return
      var d = Object.getOwnPropertyDescriptor(ctor.prototype, prop)
      if (!d || !d.set || !d.get) return
      Object.defineProperty(ctor.prototype, prop, {
        configurable: true,
        get: d.get,
        set: function (v) { try { if (typeof v === 'string') v = fix(v) } catch (e) {} d.set.call(this, v) }
      })
    }
    patchProp(window.HTMLScriptElement, 'src')
    patchProp(window.HTMLImageElement, 'src')
    patchProp(window.HTMLMediaElement, 'src')
    patchProp(window.HTMLSourceElement, 'src')
    patchProp(window.HTMLIFrameElement, 'src')
    patchProp(window.HTMLLinkElement, 'href')
    patchProp(window.HTMLFormElement, 'action')
    var sa = Element.prototype.setAttribute
    Element.prototype.setAttribute = function (n, v) {
      try {
        var nl = String(n).toLowerCase()
        if ((nl === 'src' || nl === 'href' || nl === 'action' || nl === 'formaction') && typeof v === 'string') v = fix(v)
      } catch (e) {}
      return sa.call(this, n, v)
    }
  } catch (e) {}

  // WebSocket upgrades are not proxied: tell the user instead of failing silently
  try {
    if (window.WebSocket) {
      var WS = window.WebSocket
      var PvWS = function (u, p) {
        try { window.dispatchEvent(new CustomEvent('__dsh_pv_toast', { detail: '该站点的实时连接（WebSocket）暂不支持，内容可能不实时更新' })) } catch (e) {}
        try {
          if (typeof u === 'string') u = fix(u) // never let a page open dsh's own WS routes
          else if (u && typeof u.href === 'string') u = fix(u.href)
        } catch (e) {}
        return p === undefined ? new WS(u) : new WS(u, p)
      }
      PvWS.prototype = WS.prototype
      PvWS.CONNECTING = 0; PvWS.OPEN = 1; PvWS.CLOSING = 2; PvWS.CLOSED = 3
      window.WebSocket = PvWS
    }
  } catch (e) {}

  // Safe navigation wrapper used by JS-text patches (see index.js patchJsLocation):
  // server-side rewriting turns location.assign/replace/href= into calls on this
  // object, so runtime navigations land inside the proxy. Falls back to the native
  // location when the wrapper is absent (e.g. inside workers).
  try {
    var LocWrap = {
      assign: function (u) { try { u = navFix(u) } catch (e) {} return location.assign(u) },
      replace: function (u) { try { u = navFix(u) } catch (e) {} return location.replace(u) }
    }
    Object.defineProperty(LocWrap, 'href', {
      configurable: true,
      get: function () { return location.href },
      set: function (u) { try { u = navFix(u) } catch (e) {} location.href = u }
    })
    window.__dshPvLoc = LocWrap
  } catch (e) {}

  // Tell the phone-frame shell (if any) about SPA navigations so its address bar
  // stays in sync without polling.
  function nav() {
    try { window.dispatchEvent(new Event('__dsh_pv_nav')) } catch (e) {}
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ __dsh_pv: 1, p: location.pathname + location.search, t: document.title || '' }, '*')
      }
    } catch (e) {}
  }

  // Keep the start page's "recently visited" list up to date, and remember the last
  // browsed page so the dsh browser panel can restore it after a remount (switching
  // dsh sessions unmounts the panel iframe). Only top-level documents record —
  // sub-iframes and the mobile frame content would otherwise overwrite the address
  // with their own (the phone shell records the mapped address instead).
  try {
    var RK = '__dsh_preview_recent'
    var isTopLevel = false
    try { isTopLevel = window.parent === window.top } catch (e) { isTopLevel = false }
    var record = function () {
      try {
        var a = JSON.parse(localStorage.getItem(RK) || '[]')
        if (!Array.isArray(a)) a = []
        var p = location.pathname
        var t = (document.title || '').slice(0, 90)
        a = a.filter(function (x) { return x && x.p !== p })
        a.unshift({ p: p, t: t, ts: Date.now() })
        localStorage.setItem(RK, JSON.stringify(a.slice(0, 12)))
        if (isTopLevel) {
          localStorage.setItem('__dsh_preview_last', JSON.stringify({
            p: location.pathname + location.search + location.hash,
            t: (document.title || '').slice(0, 90),
            ts: Date.now()
          }))
        }
      } catch (e) {}
      nav()
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(record, 400) })
    else setTimeout(record, 400)
  } catch (e) {}

  // Exposed for tests / debugging only
  try { window.__dshPvFix = fix } catch (e) {}
})()
