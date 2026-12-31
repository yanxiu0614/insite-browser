// insite-browser start page (new tab) logic.
// Plain classic script: requires /preview/__asset/common.js and a
// window.__DSH_PV__ config ({base, se, sname}) set inline by the proxy.
;(function () {
  'use strict'
  if (typeof window === 'undefined') return
  var U = window.__DSH_PV_UTIL__ || {}
  var BASE = U.base || '/preview'
  var SE = U.se || ''
  var SNAME = U.sname || ''
  var canon = U.canon, isAddr = U.isAddr, inputUrl = U.inputUrl, hue = U.hue, rel = U.rel
  var loadRaw = U.loadList, save = U.saveList, clean = U.cleanList

  function el(t, c, x) { var n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n }
  function go(v) { var u = inputUrl(v); if (u) location.href = u }
  var f = document.getElementById('f'), a = document.getElementById('addr'), rag = document.getElementById('sugg'), mainEl = document.querySelector('main')
  var items = [], active = 0

  function build(v) {
    v = v.trim()
    if (!v) return []
    var out = [], seen = {}
    var isQ = !isAddr(v)
    var u = inputUrl(v)
    if (u) {
      var cu = canon(u)
      out.push({ tag: isQ ? '搜索' : '打开', title: v, sub: isQ ? (SNAME || '搜索') : (cu.slice(BASE.length).replace(/^\/+/, '') || '/'), href: u })
      seen[cu] = 1
    }
    var qv = v.toLowerCase()
    function hit(it) { return (it.p || '').toLowerCase().indexOf(qv) >= 0 || (it.t || '').toLowerCase().indexOf(qv) >= 0 }
    function add(key, tag) {
      clean(key, 50).forEach(function (it) {
        if (out.length >= 8 || !hit(it)) return
        var p = it.p.replace(/\/+$/, '')
        if (seen[p] || seen[p + '/']) return
        seen[p] = 1
        var pp = it.p.replace(/\/+$/, '')
        out.push({ tag: tag, title: it.t || pp.slice(BASE.length).replace(/^\/+/, ''), sub: pp.slice(BASE.length).replace(/^\/+/, ''), href: canon(pp) })
      })
    }
    add('__dsh_preview_home', '首页'); add('__dsh_preview_bookmarks', '书签'); add('__dsh_preview_recent', '最近')
    return out
  }
  function setActive(i) {
    if (!items.length) return
    active = (i + items.length) % items.length
    var els = rag.children
    for (var j = 0; j < els.length; j++) { if (j === active) els[j].classList.add('on'); else els[j].classList.remove('on') }
  }
  function setSearching(on) { if (mainEl) mainEl.classList.toggle('searching', !!on) }
  function renderSugg() {
    var v = a.value.trim()
    items = build(v)
    rag.textContent = ''
    if (!items.length) { rag.hidden = true; setSearching(false); return }
    active = 0
    items.forEach(function (it, idx) {
      var d = el('div', 'si' + (idx === 0 ? ' on' : ''))
      d.setAttribute('data-idx', String(idx))
      d.appendChild(el('span', 'tag', it.tag))
      var tx = el('span', 'stx')
      tx.appendChild(el('b', null, it.title))
      tx.appendChild(el('small', null, it.sub))
      d.appendChild(tx)
      d.appendChild(el('kbd', null, '↵'))
      rag.appendChild(d)
    })
    rag.hidden = false; setSearching(true)
  }
  function accept() { if (!rag.hidden && items[active]) { location.href = items[active].href; return } go(a.value) }
  f.addEventListener('submit', function (e) { e.preventDefault(); accept() })
  a.addEventListener('input', renderSugg)
  a.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown' && !rag.hidden) { e.preventDefault(); setActive(active + 1) }
    else if (e.key === 'ArrowUp' && !rag.hidden) { e.preventDefault(); setActive(active - 1) }
    else if (e.key === 'Escape') { if (!rag.hidden) { e.preventDefault(); rag.hidden = true; setSearching(false) } else { a.value = '' } }
  })
  rag.addEventListener('pointerdown', function (e) {
    var n = e.target.closest ? e.target.closest('.si') : null
    if (!n) return
    e.preventDefault()
    var i = Number(n.getAttribute('data-idx'))
    if (items[i]) location.href = items[i].href
  })
  rag.addEventListener('mousemove', function (e) {
    var n = e.target.closest ? e.target.closest('.si') : null
    if (!n) return
    var i = Number(n.getAttribute('data-idx'))
    if (!isNaN(i) && i !== active) setActive(i)
  })
  document.addEventListener('pointerdown', function (e) {
    if (rag.hidden) return
    if (e.target === a || f.contains(e.target) || rag.contains(e.target)) return
    rag.hidden = true; setSearching(false)
  })
  var guide = document.getElementById('guide')
  function openGuide() { if (!guide) return; guide.hidden = false; try { guide.querySelector('.close').focus() } catch (e) {} }
  function closeGuide() { if (guide) guide.hidden = true }
  var og = document.getElementById('open-guide')
  if (og) og.addEventListener('click', openGuide)
  if (guide) guide.addEventListener('click', function (e) { if (e.target && e.target.closest && e.target.closest('[data-close]')) closeGuide() })
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && guide && !guide.hidden) { e.preventDefault(); closeGuide(); return }
    if (e.key !== '/') return
    if (guide && !guide.hidden) return
    var ae = document.activeElement
    var tag = ae && ae.tagName ? ae.tagName.toLowerCase() : ''
    if (tag === 'input' || tag === 'textarea') return
    e.preventDefault(); a.focus()
  })
  function syncEmpty() {
    var home = document.getElementById('home'), bm = document.getElementById('bookmarks'), rc = document.getElementById('recent'), tip = document.getElementById('empty-tip')
    if (!tip) return
    var any = (home && !home.hidden) || (bm && !bm.hidden) || (rc && !rc.hidden)
    tip.hidden = !!any
  }
  function renderHome() {
    var box = document.getElementById('home')
    box.textContent = ''; box.hidden = true
    var hm = clean('__dsh_preview_home', 9)
    if (!hm.length) return syncEmpty()
    box.hidden = false
    box.appendChild(el('h2', null, '首页导航'))
    var grid = el('div', 'hgrid')
    hm.forEach(function (it) {
      var label = it.p.slice(BASE.length).replace(/^\/+/, '')
      var tile = el('div', 'htile')
      tile.style.setProperty('--h', hue(label))
      var main = el('a', 'hmain')
      main.href = canon(it.p)
      main.appendChild(el('span', 'mono', (label.charAt(0) || '·').toUpperCase()))
      main.appendChild(el('b', null, it.t || label))
      main.appendChild(el('small', null, label))
      tile.appendChild(main)
      var rm = el('button', 'x', '×')
      rm.type = 'button'; rm.title = '从首页移除'
      rm.setAttribute('data-rm', '__dsh_preview_home'); rm.setAttribute('data-p', it.p)
      tile.appendChild(rm)
      grid.appendChild(tile)
    })
    box.appendChild(grid); syncEmpty()
  }
  function renderBookmarks() {
    var box = document.getElementById('bookmarks')
    box.textContent = ''; box.hidden = true
    var bm = clean('__dsh_preview_bookmarks', 6)
    if (!bm.length) return syncEmpty()
    box.hidden = false
    box.appendChild(el('h2', null, '书签'))
    var grid = el('div', 'grid')
    bm.forEach(function (it) {
      var label = it.p.slice(BASE.length).replace(/^\/+/, '')
      var tile = el('div', 'tile')
      var main = el('a', 'tmain')
      main.href = canon(it.p)
      var ic = el('span', 'mono', (label.charAt(0) || '·').toUpperCase())
      ic.style.setProperty('--h', hue(label))
      main.appendChild(ic)
      var tx = el('span', 'tx')
      tx.appendChild(el('b', null, it.t || label))
      tx.appendChild(el('small', null, label))
      main.appendChild(tx)
      tile.appendChild(main)
      var rm = el('button', 'x', '×')
      rm.type = 'button'; rm.title = '移除书签'
      rm.setAttribute('data-rm', '__dsh_preview_bookmarks'); rm.setAttribute('data-p', it.p)
      tile.appendChild(rm)
      grid.appendChild(tile)
    })
    box.appendChild(grid); syncEmpty()
  }
  function renderRecent() {
    var box = document.getElementById('recent')
    box.textContent = ''; box.hidden = true
    var rc = clean('__dsh_preview_recent', 8)
    if (!rc.length) return syncEmpty()
    box.hidden = false
    box.appendChild(el('h2', null, '最近访问'))
    rc.forEach(function (it) {
      var label = it.p.slice(BASE.length).replace(/^\/+/, '')
      var row = el('div', 'row')
      row.style.setProperty('--h', hue(label))
      var link = el('a', 'rlink')
      link.href = canon(it.p)
      link.appendChild(el('span', 'dot'))
      link.appendChild(el('span', 't', it.t || label))
      link.appendChild(el('span', 'p', label))
      var tm = rel(it.ts)
      if (tm) link.appendChild(el('time', null, tm))
      row.appendChild(link)
      var rm = el('button', 'x', '×')
      rm.type = 'button'; rm.title = '移除记录'
      rm.setAttribute('data-rm', '__dsh_preview_recent'); rm.setAttribute('data-p', it.p)
      row.appendChild(rm)
      box.appendChild(row)
    })
    syncEmpty()
  }
  document.addEventListener('click', function (e) {
    var t = e.target
    if (!t || !t.getAttribute) return
    var key = t.getAttribute('data-rm')
    if (!key) return
    var p = t.getAttribute('data-p')
    save(key, loadRaw(key).filter(function (x) { return !x || canon(x.p) !== p }))
    if (key === '__dsh_preview_bookmarks') renderBookmarks()
    else if (key === '__dsh_preview_home') renderHome()
    else renderRecent()
  })
  renderHome(); renderBookmarks(); renderRecent()

  ; (function () {
    var b = document.getElementById('clear-data'), h = document.getElementById('clear-hint')
    if (!b) return
    var armed = false, t = null
    function reset() {
      armed = false; b.classList.remove('danger'); b.textContent = '清除浏览数据'
      if (h) h.textContent = '清空最近访问、书签与首页导航'
    }
    b.addEventListener('click', function () {
      if (!armed) {
        armed = true; b.classList.add('danger'); b.textContent = '再次点击确认清除'
        if (h) h.textContent = '将清空最近访问、书签与首页导航'
        if (t) clearTimeout(t); t = setTimeout(reset, 4000)
        return
      }
      if (t) clearTimeout(t)
      armed = false; b.classList.remove('danger'); b.textContent = '已清除'
      ;['__dsh_preview_recent', '__dsh_preview_bookmarks', '__dsh_preview_home'].forEach(function (k) { try { localStorage.removeItem(k) } catch (e) {} })
      if (typeof renderHome === 'function') renderHome()
      if (typeof renderBookmarks === 'function') renderBookmarks()
      if (typeof renderRecent === 'function') renderRecent()
      setTimeout(reset, 1500)
    })
  })()
})()
