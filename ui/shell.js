// insite-browser phone-frame shell logic (mobile view).
// Plain classic script: reads window.__DSH_PV__ ({base, src: frame source path}).
// The frame content posts {__dsh_pv:1,p,t} messages on SPA navigations (see shim.js);
// the shell keeps a load-event sync and a slow polling fallback for safety.
;(function () {
  'use strict'
  if (typeof window === 'undefined') return
  var C = window.__DSH_PV__ || {}
  var B = C.base || '/preview'
  var SRC = C.src || B + '/'
  var frame = document.getElementById('__dsh_pv_frame')
  var phone = document.getElementById('__dsh_pv_phone')

  function fit() {
    try {
      var s = Math.min(1, (innerHeight - 64) / 860, (innerWidth - 36) / 406)
      if (s < 0.3) s = 0.3
      phone.style.transform = 'translate(-50%,-50%) scale(' + s.toFixed(4) + ')'
    } catch (e) {}
  }
  addEventListener('resize', fit); fit()

  function mapPath(p) {
    var MF = B + '/mf'
    if (p === MF) return B + '/'
    if (p.indexOf(MF + '/') === 0) return B + p.slice(MF.length)
    return p
  }
  function sync() {
    try {
      var w = frame.contentWindow
      if (!w) return
      var p = w.location.pathname + w.location.search
      applyPath(p, w.document && w.document.title)
    } catch (e) {}
  }
  function applyPath(p, title) {
    try {
      var mapped = mapPath(String(p || ''))
      var now = location.pathname + location.search
      if (mapped !== now && mapped.indexOf(B + '/') === 0) {
        history.replaceState(history.state, '', mapped + location.hash)
        try { window.dispatchEvent(new Event('__dsh_pv_nav')) } catch (e) {}
      }
      if (title && document.title !== title) document.title = title
      // remember the mapped (shell-visible) address so the panel restores the page
      // after a remount — the frame content itself does not record (sub-frame)
      try {
        localStorage.setItem('__dsh_preview_last', JSON.stringify({
          p: mapped + (location.hash || ''),
          t: String(title || '').slice(0, 90),
          ts: Date.now()
        }))
      } catch (e) {}
    } catch (e) {}
  }
  frame.addEventListener('load', function () {
    sync()
    try {
      var t = frame.contentWindow.document.title
      if (t) document.title = t
    } catch (e) {}
  })
  window.addEventListener('message', function (e) {
    var d = e && e.data
    if (d && d.__dsh_pv === 1) applyPath(d.p, d.t)
  })
  setInterval(sync, 1200)
  try { frame.src = SRC + location.hash } catch (e) {}
})()
