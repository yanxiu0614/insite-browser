// insite-browser injected browser toolbar (Shadow DOM dock).
// Plain classic script: requires /preview/__asset/common.js and a
// window.__DSH_PV__ config ({base, mode:'d'|'m', se, sname}) set inline by the proxy.
;(function () {
  'use strict'
  if (typeof window === 'undefined') return
  var U = window.__DSH_PV_UTIL__ || {}
  var C = window.__DSH_PV__ || {}
  // top-level document, or the dsh sidebar panel's embed iframe (named frame);
  // frameElement access throws for cross-origin parents -> treated as nested
  var isEmbeddable = false
  try { isEmbeddable = window.top === window.self } catch (e) { isEmbeddable = false }
  if (!isEmbeddable) {
    try { if (window.frameElement && window.frameElement.name === '__dsh_preview_embed') isEmbeddable = true } catch (e) {}
  }
  if (!isEmbeddable) return
  try { if (document.getElementById('__dsh_pv_bar')) return } catch (e) {}

  var B = U.base || C.base || '/preview'
  var MODE = C.mode || 'd'
  var SE = U.se || ''
  var SNAME = U.sname || ''
  var BM = '__dsh_preview_bookmarks'
  var RK = '__dsh_preview_recent'
  var HK = '__dsh_preview_home'
  var modeTitle = MODE === 'm' ? '切换到桌面版（重新加载）' : '切换到手机版（重新加载）'
  var modeIcon = MODE === 'm'
    ? '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8 20h8M12 16.5V20"/>'
    : '<rect x="7" y="2.5" width="10" height="19" rx="2.6"/><path d="M11 18.3h2"/>'

  function canon(p) { return U.canon(p) }
  function norm(a) { return U.normList ? U.normList(a) : (Array.isArray(a) ? a : []) }
  function load() { try { return norm(JSON.parse(localStorage.getItem(BM) || '[]')) } catch (e) { return [] } }
  function loadR() { try { return norm(JSON.parse(localStorage.getItem(RK) || '[]')) } catch (e) { return [] } }
  function loadH() { try { return norm(JSON.parse(localStorage.getItem(HK) || '[]')) } catch (e) { return [] } }
  function save(a) { U.saveList(BM, a) }
  function saveH(a) { U.saveList(HK, a) }
  function toUrl(v) { return U.toUrl(v) }
  function isAddr(v) { return U.isAddr(v) }
  function inputUrl(v) { return U.inputUrl(v) }

  function modeUrl(to) { return B + '/__mode/' + to + '?next=' + encodeURIComponent(curPath()) }
  function cur() {
    var p = canon(location.pathname)
    if (p.indexOf(B) === 0) p = p.slice(B.length).replace(/^\/+/, '')
    p = p.replace(/\/+$/, '')
    return p ? p + location.search : '首页'
  }
  function curPath() { return canon(location.pathname) + location.search }

  var host = document.createElement('div')
  host.id = '__dsh_pv_bar'
  host.style.cssText = 'all:initial;position:fixed;left:0;right:0;bottom:0;height:0;z-index:2147483647;pointer-events:none;'
  var sh = host.attachShadow ? host.attachShadow({ mode: 'open' }) : null
  if (!sh) return

  var icoG = '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>'
  sh.innerHTML = '<style>' +
    ':host{all:initial;--glass:rgba(255,255,255,.84);--line:rgba(15,23,42,.1);--text:#0f172a;--muted:#64748b;--hover:rgba(15,23,42,.06);--field:rgba(255,255,255,.55);--field-line:rgba(15,23,42,.12);--accent:#0a84ff;--accent2:#0071e3;--shadow:0 20px 55px -18px rgba(15,23,42,.32),0 2px 8px rgba(15,23,42,.07)}' +
    '@media(prefers-color-scheme:dark){:host{--glass:rgba(22,26,35,.86);--line:rgba(255,255,255,.1);--text:#e8ebf1;--muted:#8b94a5;--hover:rgba(255,255,255,.08);--field:rgba(255,255,255,.05);--field-line:rgba(255,255,255,.14);--shadow:0 24px 65px -18px rgba(0,0,0,.85),0 2px 8px rgba(0,0,0,.4)}}' +
    '*{box-sizing:border-box}[hidden]{display:none!important}' +
    '.handle{position:fixed;left:50%;bottom:0;transform:translateX(-50%);width:76px;height:20px;display:flex;align-items:flex-end;justify-content:center;pointer-events:auto;cursor:pointer;transition:opacity .2s}' +
    '.handle i{display:block;width:44px;height:4px;border-radius:999px;background:rgba(120,130,145,.42);transition:width .2s,background .2s}' +
    '.handle:hover i{width:58px;background:rgba(120,130,145,.65)}' +
    '.handle.hide{opacity:0;pointer-events:none}' +
    '@media(prefers-color-scheme:dark){.handle i{background:rgba(255,255,255,.26)}.handle:hover i{background:rgba(255,255,255,.45)}}' +
    '.wrap{position:fixed;left:50%;bottom:14px;transform:translateX(-50%) translateY(10px);display:flex;flex-direction:column;align-items:center;gap:8px;opacity:0;pointer-events:none;transition:opacity .18s ease,transform .22s cubic-bezier(.2,.8,.2,1);font-family:system-ui,-apple-system,"SF Pro Text","PingFang SC","Microsoft YaHei",sans-serif;font-size:13px;line-height:1.35;color:var(--text)}' +
    '.wrap.show{opacity:1;pointer-events:auto;transform:translateX(-50%) translateY(0)}' +
    '.panel{width:500px;max-width:92vw;padding:10px;border-radius:18px;background:var(--glass);border:1px solid var(--line);box-shadow:var(--shadow);backdrop-filter:blur(24px) saturate(1.4);-webkit-backdrop-filter:blur(24px) saturate(1.4);animation:pop .22s cubic-bezier(.2,.8,.2,1) both}' +
    '@keyframes pop{from{opacity:0;transform:translateY(6px) scale(.985)}to{opacity:1;transform:none}}' +
    '.addrRow{display:flex;align-items:center;gap:4px;padding:4px 4px 4px 12px;border-radius:12px;background:var(--field);border:1px solid var(--field-line);transition:border-color .15s,box-shadow .15s}' +
    '.addrRow:focus-within{border-color:color-mix(in srgb,var(--accent) 55%,transparent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 14%,transparent)}' +
    '.ai{flex:none;width:16px;height:16px;color:var(--muted);stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}' +
    '.addr{flex:1;min-width:0;height:38px;border:0;outline:0;background:transparent;font:inherit;font-size:13.5px;color:inherit}' +
    '.addr::placeholder{color:var(--muted);opacity:.7}' +
    'button{font:inherit;color:inherit;border:0;background:transparent;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;transition:background .15s,transform .1s}' +
    'button:active{transform:scale(.94)}' +
    '.go{height:32px;padding:0 14px;border-radius:9px;background:var(--accent);color:#fff;font-size:12.5px;font-weight:540}' +
    '.go:hover{background:var(--accent2)}' +
    '.ghost{width:32px;height:32px;border-radius:9px;color:var(--muted)}' +
    '.ghost:hover{background:var(--hover);color:var(--text)}' +
    '.ghost svg{width:15px;height:15px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}' +
    '.sugg{display:flex;flex-direction:column;gap:1px;max-height:190px;overflow:auto;margin-top:6px}' +
    '.si{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:9px;cursor:pointer}' +
    '.si.on{background:var(--hover)}' +
    '.si .tag{flex:none;font-size:10px;color:var(--muted);border:1px solid var(--line);border-radius:5px;padding:1px 5px;min-width:30px;text-align:center}' +
    '.si .stx{min-width:0;flex:1;display:flex;flex-direction:column;gap:1px}' +
    '.si .stx b{font-size:12.5px;font-weight:520;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.si .stx small{font-size:10.5px;color:var(--muted);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.bmh{margin:12px 6px 4px;font-size:10.5px;font-weight:600;letter-spacing:.09em;text-transform:uppercase;color:var(--muted)}' +
    '.bmlist{max-height:186px;overflow:auto;display:flex;flex-direction:column;gap:1px}' +
    '.bmi{display:flex;align-items:center;border-radius:10px}' +
    '.bmi:hover{background:var(--hover)}' +
    '.bmi a{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px;padding:7px 8px;border-radius:10px;text-decoration:none;color:inherit}' +
    '.bt{font-size:12.5px;font-weight:520;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.bp{font-size:11px;color:var(--muted);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.rm{width:26px;height:26px;margin-right:4px;border-radius:8px;color:var(--muted);opacity:0;flex:none}' +
    '.bmi:hover .rm,.rm:focus-visible{opacity:.75}' +
    '.rm:hover{background:var(--hover);opacity:1;color:var(--text)}' +
    '.rm svg{width:13px;height:13px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round}' +
    '.empty{padding:12px 6px 6px;text-align:center;font-size:12px;color:var(--muted);opacity:.8}' +
    '.hint{display:flex;justify-content:space-between;padding:9px 6px 1px;font-size:10.5px;color:var(--muted);opacity:.7}' +
    '.dock{display:flex;align-items:center;gap:2px;padding:5px;border-radius:15px;background:var(--glass);border:1px solid var(--line);box-shadow:var(--shadow);backdrop-filter:blur(24px) saturate(1.4);-webkit-backdrop-filter:blur(24px) saturate(1.4)}' +
    '.dock button{width:34px;height:34px;border-radius:10px;color:var(--muted)}' +
    '.dock button:hover{background:var(--hover);color:var(--text)}' +
    '.dock svg{width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}' +
    '.sep{width:1px;height:18px;background:var(--line);margin:0 4px}' +
    '.dock .loc{width:auto;min-width:0;max-width:270px;padding:0 10px;gap:6px;color:var(--text)}' +
    '.dock .loc svg{flex:none;width:14px;height:14px;color:var(--muted)}' +
    '.loc .lt{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;font-weight:500}' +
    '.dock .star{color:var(--muted)}' +
    '.dock .star svg{width:16px;height:16px}' +
    '.dock .star.on{color:#f5b301}' +
    '.dock .pin.on{color:var(--accent)}' +
    '.dock .star.on svg{fill:#f5b301;stroke:#f5b301}' +
    '.toast{position:fixed;left:50%;bottom:72px;transform:translateX(-50%) translateY(4px);padding:7px 12px;border-radius:10px;background:rgba(28,32,40,.92);color:#fff;font:12px/1.2 system-ui,-apple-system,"PingFang SC",sans-serif;opacity:0;pointer-events:none;transition:opacity .18s,transform .18s;white-space:nowrap}' +
    '.toast.on{opacity:1;transform:translateX(-50%) translateY(0)}' +
    '</style>' +
    '<div class="handle" title="显示工具条"><i></i></div>' +
    '<div class="wrap"><div class="panel" hidden>' +
    '<div class="addrRow"><svg class="ai" viewBox="0 0 24 24">' + icoG + '</svg><input class="addr" spellcheck="false" autocomplete="off" placeholder="搜索或输入网址，如 example.com、192.168.1.20:8080、3000"><button class="go" data-a="go">打开</button><button class="ghost" data-a="open" title="在新标签打开" aria-label="在新标签打开"><svg viewBox="0 0 24 24"><path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 13v5a2 2 0 01-2 2H6a2 2 0 01-2-2V8a2 2 0 012-2h5"/></svg></button></div>' +
    '<div class="sugg" hidden></div>' +
    '<div class="bmh">书签</div><div class="bmlist"></div>' +
    '<div class="hint"><span>Alt+Shift+P 唤起 · Enter 打开</span><span>Esc 收起</span></div>' +
    '</div>' +
    '<div class="dock">' +
    '<button data-a="back" title="后退" aria-label="后退"><svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg></button>' +
    '<button data-a="fwd" title="前进" aria-label="前进"><svg viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg></button>' +
    '<button data-a="reload" title="刷新" aria-label="刷新"><svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 11-2.64-6.36"/><path d="M21 3v6h-6"/></svg></button>' +
    '<button data-a="home" title="起始页" aria-label="起始页"><svg viewBox="0 0 24 24"><path d="M3 10.5L12 3l9 7.5"/><path d="M5.5 9.5V21h13V9.5"/></svg></button>' +
    '<span class="sep"></span>' +
    '<button data-a="toggle" class="loc" title="地址与书签" aria-label="地址与书签"><svg viewBox="0 0 24 24">' + icoG + '</svg><span class="lt"></span></button>' +
    '<button data-a="star" class="star" title="收藏 / 取消收藏" aria-label="收藏"><svg viewBox="0 0 24 24"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9 6.8 19.6l1-5.8L3.6 9.7l5.8-.8L12 3.6z"/></svg></button>' +
    '<button data-a="pin" class="pin" title="添加到首页" aria-label="添加到首页"><svg viewBox="0 0 24 24"><path d="M3 10.5L12 3l9 7.5"/><path d="M5.5 9.5V21h7"/><path d="M17.5 14.5v6M14.5 17.5h6"/></svg></button>' +
    '<button data-a="mode" class="mode" title="' + modeTitle + '" aria-label="' + modeTitle + '"><svg viewBox="0 0 24 24">' + modeIcon + '</svg></button>' +
    '</div></div>' +
    '<div class="toast"></div>'

  function q(s) { return sh.querySelector(s) }
  var wrap = q('.wrap'), panel = q('.panel'), loc = q('.lt'), locBtn = q('.loc'), input = q('.addr'), list = q('.bmlist'), star = q('.star'), pin = q('.pin'), handle = q('.handle'), sugg = q('.sugg'), toastEl = q('.toast'), bmh = q('.bmh')
  var hideTimer = null, toastTimer = null, panelOpen = false
  function show() { if (hideTimer) { clearTimeout(hideTimer); hideTimer = null } wrap.classList.add('show'); handle.classList.add('hide') }
  function hideNow() { if (panelOpen) return; wrap.classList.remove('show'); handle.classList.remove('hide') }
  function later() { if (hideTimer) clearTimeout(hideTimer); hideTimer = setTimeout(function () { hideTimer = null; if (panelOpen) return; wrap.classList.remove('show'); handle.classList.remove('hide') }, 520) }
  function toast(msg) { toastEl.textContent = msg; toastEl.classList.add('on'); if (toastTimer) clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastEl.classList.remove('on'); toastTimer = null }, 1300) }
  function isBm(p) { return load().some(function (x) { return x && x.p === p }) }
  function isHm(p) { return loadH().some(function (x) { return x && x.p === p }) }
  function refresh() {
    var c = cur(); loc.textContent = c; locBtn.title = c
    var cp = curPath()
    if (isBm(cp)) star.classList.add('on'); else star.classList.remove('on')
    if (isHm(cp)) { pin.classList.add('on'); pin.title = '从首页移除' } else { pin.classList.remove('on'); pin.title = '添加到首页' }
  }
  var sItems = [], sActive = 0
  function buildS(v) {
    v = String(v || '').trim()
    if (!v) return []
    var out = [], seen = {}
    var isQ = !isAddr(v)
    var u = inputUrl(v)
    if (u) {
      var cu = canon(u)
      out.push({ tag: isQ ? '搜索' : '打开', title: v, sub: isQ ? (SNAME || '搜索') : (cu.slice(B.length).replace(/^\/+/, '') || '/'), href: u })
      seen[cu] = 1
    }
    var qv = v.toLowerCase()
    function hit(it) { return (it.p || '').toLowerCase().indexOf(qv) >= 0 || (it.t || '').toLowerCase().indexOf(qv) >= 0 }
    load().forEach(function (it) {
      if (out.length >= 8 || !hit(it)) return
      var p = it.p.replace(/\/+$/, '')
      if (seen[p] || seen[p + '/']) return
      seen[p] = 1
      out.push({ tag: '书签', title: it.t || (it.p || '').slice(B.length).replace(/^\/+/, ''), sub: (it.p || '').slice(B.length).replace(/^\/+/, ''), href: it.p })
    })
    loadH().forEach(function (it) {
      if (out.length >= 8 || !hit(it)) return
      var p = (it.p || '').replace(/\/+$/, '')
      if (seen[p] || seen[p + '/']) return
      seen[p] = 1
      out.push({ tag: '首页', title: it.t || (it.p || '').slice(B.length).replace(/^\/+/, ''), sub: (it.p || '').slice(B.length).replace(/^\/+/, ''), href: it.p })
    })
    loadR().forEach(function (it) {
      if (out.length >= 8 || !hit(it)) return
      var p = (it.p || '').replace(/\/+$/, '')
      if (seen[p] || seen[p + '/']) return
      seen[p] = 1
      out.push({ tag: '最近', title: it.t || (it.p || '').slice(B.length).replace(/^\/+/, ''), sub: (it.p || '').slice(B.length).replace(/^\/+/, ''), href: it.p })
    })
    return out
  }
  function setSActive(i) {
    if (!sItems.length) return
    sActive = (i + sItems.length) % sItems.length
    var els = sugg.children
    for (var j = 0; j < els.length; j++) { if (j === sActive) els[j].classList.add('on'); else els[j].classList.remove('on') }
  }
  function renderSugg() {
    var v = input.value.trim()
    sItems = buildS(v)
    sugg.textContent = ''
    if (!sItems.length) { sugg.hidden = true; bmh.hidden = false; list.hidden = false; return }
    sActive = 0
    sItems.forEach(function (it, idx) {
      var d = document.createElement('div'); d.className = 'si' + (idx === 0 ? ' on' : ''); d.setAttribute('data-idx', String(idx))
      var tg = document.createElement('span'); tg.className = 'tag'; tg.textContent = it.tag
      var tx = document.createElement('span'); tx.className = 'stx'
      var b = document.createElement('b'); b.textContent = it.title
      var sm = document.createElement('small'); sm.textContent = it.sub
      tx.appendChild(b); tx.appendChild(sm); d.appendChild(tg); d.appendChild(tx); sugg.appendChild(d)
    })
    sugg.hidden = false; bmh.hidden = true; list.hidden = true
  }
  function hideSugg() { if (!sugg.hidden) { sugg.hidden = true; sItems = []; bmh.hidden = false; list.hidden = false } }
  function acceptInput() {
    if (!sugg.hidden && sItems[sActive]) { location.href = sItems[sActive].href; return }
    var u = inputUrl(input.value)
    if (u) location.href = u
  }
  function renderBm() {
    list.textContent = ''
    var a = load()
    if (!a.length) { var d = document.createElement('div'); d.className = 'empty'; d.textContent = '暂无书签 · 悬停时点 ☆ 收藏当前页'; list.appendChild(d); return }
    a.forEach(function (it, idx) {
      if (!it || typeof it.p !== 'string') return
      var row = document.createElement('div'); row.className = 'bmi'
      var lk = document.createElement('a'); lk.href = it.p
      var bt = document.createElement('span'); bt.className = 'bt'; bt.textContent = it.t || it.p
      var bp = document.createElement('span'); bp.className = 'bp'; bp.textContent = it.p.slice(B.length).replace(/^\/+/, '')
      lk.appendChild(bt); lk.appendChild(bp); row.appendChild(lk)
      var rm = document.createElement('button'); rm.className = 'rm'; rm.setAttribute('data-rm', String(idx)); rm.title = '删除书签'
      rm.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>'
      row.appendChild(rm); list.appendChild(row)
    })
  }
  function openPanel(force) {
    var open = force !== undefined ? force : !panelOpen
    panelOpen = open
    panel.hidden = !open
    if (open) { input.value = cur() === '首页' ? '' : cur(); renderBm(); hideSugg(); show(); setTimeout(function () { try { input.focus({ preventScroll: true }) } catch (e) {} }, 20) } else hideSugg()
  }
  function closeAll() { if (panelOpen) { panelOpen = false; panel.hidden = true; hideSugg() } wrap.classList.remove('show'); handle.classList.remove('hide') }
  handle.addEventListener('mouseenter', show)
  handle.addEventListener('click', show)
  document.addEventListener('mousemove', function (e) { if (e.clientY > window.innerHeight - 26 && Math.abs(e.clientX - window.innerWidth / 2) < 150) show() }, { passive: true })
  wrap.addEventListener('mouseenter', show)
  wrap.addEventListener('mouseleave', later)
  sh.addEventListener('click', function (ev) {
    var path = ev.composedPath ? ev.composedPath() : [ev.target]
    var t = null
    for (var i = 0; i < path.length; i++) {
      var elp = path[i]
      if (!elp || !elp.getAttribute) continue
      var rm = elp.getAttribute('data-rm')
      if (rm !== null && rm !== undefined) {
        var idx = parseInt(rm, 10)
        var a = load()
        if (!isNaN(idx) && idx >= 0 && idx < a.length) { a.splice(idx, 1); save(a); renderBm(); refresh(); toast('已移除书签') }
        ev.preventDefault(); return
      }
      var si = elp.getAttribute('data-idx')
      if (si !== null && si !== undefined && !sugg.hidden) {
        var n = parseInt(si, 10)
        if (sItems[n]) location.href = sItems[n].href
        ev.preventDefault(); return
      }
      if (elp.getAttribute('data-a')) { t = elp; break }
    }
    if (!t) return
    var act = t.getAttribute('data-a')
    if (act === 'back') history.back()
    else if (act === 'fwd') history.forward()
    else if (act === 'reload') location.reload()
    else if (act === 'home') location.href = B + '/'
    else if (act === 'toggle') openPanel()
    else if (act === 'go') acceptInput()
    else if (act === 'open') { var u2 = inputUrl(input.value); if (u2) window.open(u2, '_blank', 'noopener') }
    else if (act === 'mode') location.href = modeUrl(MODE === 'm' ? 'desktop' : 'mobile')
    else if (act === 'star') {
      var cp = curPath(); var a = load(); var i2 = -1
      for (var k = 0; k < a.length; k++) { if (a[k] && a[k].p === cp) { i2 = k; break } }
      if (i2 >= 0) { a.splice(i2, 1); toast('已取消收藏') } else { a.unshift({ p: cp, t: (document.title || '').slice(0, 90), ts: Date.now() }); toast('已收藏当前页') }
      save(a); if (!panel.hidden) renderBm(); refresh()
    } else if (act === 'pin') {
      var cp2 = curPath(); var h = loadH(); var j = -1
      for (var m = 0; m < h.length; m++) { if (h[m] && h[m].p === cp2) { j = m; break } }
      if (j >= 0) { h.splice(j, 1); toast('已从首页移除') } else { h.unshift({ p: cp2, t: (document.title || '').slice(0, 90), ts: Date.now() }); toast('已添加到首页') }
      saveH(h); refresh()
    }
  })
  sugg.addEventListener('mousemove', function (e) { var n = e.target.closest ? e.target.closest('.si') : null; if (!n) return; var i = Number(n.getAttribute('data-idx')); if (!isNaN(i) && i !== sActive) setSActive(i) })
  input.addEventListener('input', renderSugg)
  input.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') { if (!sugg.hidden) { e.preventDefault(); setSActive(sActive + 1) } }
    else if (e.key === 'ArrowUp') { if (!sugg.hidden) { e.preventDefault(); setSActive(sActive - 1) } }
    else if (e.key === 'Enter') { e.preventDefault(); acceptInput() }
    else if (e.key === 'Escape') { if (!sugg.hidden) { e.preventDefault(); e.stopPropagation(); hideSugg() } }
  })
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (!sugg.hidden) { hideSugg(); return } closeAll() }
    else if (e.altKey && e.shiftKey && e.code === 'KeyP') { e.preventDefault(); if (panelOpen) closeAll(); else { show(); openPanel(true) } }
    else if (e.altKey && e.shiftKey && e.code === 'KeyM') { e.preventDefault(); location.href = modeUrl(MODE === 'm' ? 'desktop' : 'mobile') }
  }, true)
  document.addEventListener('pointerdown', function (e) {
    if (panelOpen) {
      var pth = e.composedPath ? e.composedPath() : []
      if (pth.indexOf(host) < 0) { panelOpen = false; panel.hidden = true; hideSugg(); later() }
    }
  }, true)
  window.addEventListener('__dsh_pv_nav', refresh)
  window.addEventListener('popstate', refresh)
  window.addEventListener('hashchange', refresh)
  // messages from the runtime shim (e.g. WebSocket unsupported in this browser view)
  window.addEventListener('__dsh_pv_toast', function (e) { if (e && e.detail) toast(String(e.detail).slice(0, 80)) })
  function mount() {
    try {
      if (!host.isConnected) document.documentElement.appendChild(host)
      document.documentElement.setAttribute('data-dsh-pv-bar', '1')
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount)
  else mount()
  refresh(); renderBm()
  void hideNow
})()
