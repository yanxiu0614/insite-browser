import http from 'node:http'
import os from 'node:os'
import zlib from 'node:zlib'
import fs from 'node:fs'
import { apply, name, inject, policyFromConfig, resolveTarget } from '../index.js'

let pass = 0, fail = 0
const check = (n, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${extra ? '  | ' + extra : ''}`); ok ? pass++ : fail++ }

// ---- target "running site" on 127.0.0.1 ----
let extPort = 0
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c6300010000050001', 'hex')
const GBK_BODY = Buffer.concat([
  Buffer.from('<html><head><meta charset="gbk"><title>gbk</title></head><body><p>', 'latin1'),
  Buffer.from([0xC4, 0xE3, 0xBA, 0xC3]),
  Buffer.from('</p><img src="/logo.png"></body></html>', 'latin1'),
])
const target = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x')
  if (u.pathname === '/') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(`<!doctype html><html><head><title>Site</title><link rel="stylesheet" href="/style.css"><script src="/app.js"></script></head><body><img src="/logo.png"><img src="rel.png"><a href="/redirect">go</a><div id="out"></div></body></html>`)
  } else if (u.pathname === '/app.js') {
    res.writeHead(200, { 'content-type': 'text/javascript' }); res.end(`fetch('/api/data').then(r=>r.json()).then(d=>{document.getElementById('out').textContent=d.msg});`)
  } else if (u.pathname === '/style.css') {
    res.writeHead(200, { 'content-type': 'text/css' }); res.end(`body{background:url(/bg.png)} .x{background:url("/quote.png")}`)
  } else if (u.pathname === '/api/data') {
    res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ msg: 'hello-from-loopback', path: u.pathname }))
  } else if (u.pathname === '/logo.png' || u.pathname === '/rel.png' || u.pathname === '/bg.png' || u.pathname === '/quote.png') {
    res.writeHead(200, { 'content-type': 'image/png' }); res.end(PNG)
  } else if (u.pathname === '/redirect') {
    res.writeHead(302, { location: '/final' }); res.end()
  } else if (u.pathname === '/abs') {
    const h = req.headers.host
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(`<a href="http://${h}/final">a</a><img src="//${h}/logo.png"><style>.q{background:url("http://${h}/bg.png")}</style><div style="background:url(/bg.png)"></div>`)
  } else if (u.pathname === '/absredir') {
    res.writeHead(302, { location: `http://${req.headers.host}/final` }); res.end()
  } else if (u.pathname === '/final') {
    res.writeHead(200, { 'content-type': 'text/html' }); res.end('<h1>final</h1>')
  } else if (u.pathname === '/ua') {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ua: req.headers['user-agent'] || '', mobile: req.headers['sec-ch-ua-mobile'] || '', platform: req.headers['sec-ch-ua-platform'] || '' }))
  } else if (u.pathname === '/viewport') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end('<html><head><meta name="viewport" content="width=1024"></head><body><p id="vp">vp</p></body></html>')
  } else if (u.pathname === '/ext') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(`<a id="e" href="http://127.0.0.1:${extPort}/hello">ext</a><img src="//127.0.0.1:${extPort}/x.png"><img id="cdn" src="https://cdn.example/x.png"><a id="exts" href="https://external.example/page">exts</a><style>.e{background:url(https://external.example/a.png)}.h{background:url(http://127.0.0.1:${extPort}/x.png)}</style><a href="mailto:a@b.c">m</a><a href="#top">h</a><a href="javascript:void(0)">j</a>`)
  } else if (u.pathname === '/extredir') {
    res.writeHead(302, { location: `http://127.0.0.1:${extPort}/hello` }); res.end()
  } else if (u.pathname === '/frameblock') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'x-frame-options': 'DENY', 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp', 'cross-origin-resource-policy': 'same-origin', 'permissions-policy': 'geolocation=()' })
    res.end('<html><head><title>fb</title></head><body>framed ok</body></html>')
  } else if (u.pathname === '/big') {
    const filler = '<p>big-marker ' + 'x'.repeat(400) + '</p>'
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(`<html><head><title>big</title></head><body><img src="/logo.png">${filler.repeat(700)}</body></html>`)
  } else if (u.pathname === '/ae') {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ae: req.headers['accept-encoding'] || '' }))
  } else if (u.pathname === '/jsgz') {
    const js = 'window.__gz = "' + 'x'.repeat(4000) + '"'
    res.writeHead(200, { 'content-type': 'text/javascript', 'content-encoding': 'gzip' })
    res.end(zlib.gzipSync(Buffer.from(js)))
  } else if (u.pathname === '/host') {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ host: req.headers.host || '', origin: req.headers.origin || '', referer: req.headers.referer || '' }))
  } else if (u.pathname === '/echo' && req.method === 'POST') {
    const c = []; req.on('data', d => c.push(d)); req.on('end', () => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ got: Buffer.concat(c).toString(), host: req.headers.host })) })
  } else if (u.pathname === '/setcookie') {
    res.writeHead(200, { 'content-type': 'text/plain', 'set-cookie': 'sid=abc; Path=/; Domain=localhost' }); res.end('ok')
  } else if (u.pathname === '/setcookie2') {
    res.writeHead(200, { 'content-type': 'text/plain', 'set-cookie': 'tok=z; Path=/api; HttpOnly' }); res.end('ok')
  } else if (u.pathname === '/cookiecheck') {
    res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ cookie: req.headers.cookie || '' }))
  } else if (u.pathname === '/hdr') {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ referer: req.headers.referer || '', origin: req.headers.origin || '', authorization: req.headers.authorization || '', cookie: req.headers.cookie || '' }))
  } else if (u.pathname === '/gz') {
    const body = `<html><head><link rel="stylesheet" href="/style.css"></head><body><a href="/final">g</a></body></html>`
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-encoding': 'gzip' })
    res.end(zlib.gzipSync(Buffer.from(body)))
  } else if (u.pathname === '/gadgets') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(`<html><head><meta http-equiv="refresh" content="5; url=/next"><style>@import "/a.css";</style></head><body><svg><use xlink:href="/sprite.svg#i"/></svg></body></html>`)
  } else if (u.pathname === '/refreshhdr') {
    res.writeHead(200, { 'content-type': 'text/plain', refresh: '3; url=/next' }); res.end('ok')
  } else if (u.pathname === '/slow') {
    setTimeout(() => { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('late') }, 700)
  } else if (u.pathname === '/gbk') {
    res.writeHead(200, { 'content-type': 'text/html; charset=gbk' }); res.end(GBK_BODY)
  } else if (u.pathname === '/gbk2') {
    res.writeHead(200, { 'content-type': 'text/html' }); res.end(GBK_BODY)
  } else if (u.pathname === '/hasmap') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(`<html><head><script type="importmap">{"imports":{"/custom.js":"/custom.js"}}</script></head><body>hm</body></html>`)
  } else if (u.pathname === '/scpt') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(`<html><head><title>s</title></head><body><script>var h='<a href="/in-js">x</a>';</script><a href="/out">o</a><button formaction="/fb">go</button><img srcset="/s1.png 1x, /s2.png 2x"></body></html>`)
  } else if (u.pathname === '/pvpath') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end('<html><body><a href="/preview/admin">pa</a></body></html>')
  } else if (u.pathname === '/proto') {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ xfp: req.headers['x-forwarded-proto'] || '' }))
  } else if (u.pathname === '/app/page') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end('<html><head><title>sub</title></head><body><a href="next.html">next</a><a href="#sec">anchor</a><img src="img.png"></body></html>')
  } else if (u.pathname === '/app/next.html') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end('<html><body>NEXT-OK</body></html>')
  } else if (u.pathname === '/appselfbase') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end('<html><head><base href="/app/"></head><body><a href="x.html">x</a></body></html>')
  } else if (u.pathname === '/jsloc.js') {
    res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' })
    res.end(`location.href="/x";location.assign("/y");window.location.replace("/z");a.location.href="/keep";if(location.href=="/cmp"){}document.location.href="/doc"`)
  } else if (u.pathname === '/gzjsloc.js') {
    res.writeHead(200, { 'content-type': 'text/javascript', 'content-encoding': 'gzip' })
    res.end(zlib.gzipSync(Buffer.from('location.assign("/gzy")')))
  } else if (u.pathname === '/scpt2') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end('<html><head><title>s2</title></head><body><script>location.href="/inline"</script></body></html>')
  } else { res.writeHead(404); res.end('nf') }
})
await new Promise(r => target.listen(0, '127.0.0.1', r))
const tport = target.address().port
const extTarget = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x')
  if (u.pathname === '/hello') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end('<h1>external-hello</h1>') }
  else if (u.pathname === '/x.png') { res.writeHead(200, { 'content-type': 'image/png' }); res.end(PNG) }
  else { res.writeHead(404); res.end('nf') }
})
await new Promise(r => extTarget.listen(0, '127.0.0.1', r))
extPort = extTarget.address().port

// ---- fake dsh webserver hosting the plugin route ----
let route = null
const fakeCtx = {
  effect: (fn) => { fn() },
  webServer: { register: (r) => { route = r; return () => { route = null } } },
}
apply(fakeCtx, { basePath: '/preview', allowedPorts: [] })
check('插件元数据', name === 'preview-proxy' && inject.includes('webServer'))
check('注册了 prefix 路由', route && route.kind === 'prefix' && route.path === '/preview' && route.auth === 'required')

const proxy = http.createServer((req, res) => {
  const p = new URL(req.url, 'http://x').pathname
  if (route && (p === route.path || p.startsWith(route.path + '/'))) route.handler(req, res)
  else { res.writeHead(404); res.end('no-route') }
})
await new Promise(r => proxy.listen(0, '127.0.0.1', r))
const pport = proxy.address().port
const base = `http://127.0.0.1:${pport}`
const P = `/preview/${tport}`

const request = (baseUrl, path, opts = {}) => new Promise((resolve, reject) => {
  const req = http.request(baseUrl + path, { method: opts.method || 'GET', headers: opts.headers || {} }, (res) => {
    const c = []; res.on('data', d => c.push(d)); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(c) }))
  })
  req.on('error', reject); if (opts.body) req.write(opts.body); req.end()
})
const get = (path, opts) => request(base, path, opts)

async function mount(config, basePath) {
  let r = null
  apply({ effect: (fn) => fn(), webServer: { register: (reg) => { r = reg; return () => { r = null } } } }, { basePath, ...config })
  const srv = http.createServer((req, res) => {
    const p = new URL(req.url, 'http://x').pathname
    if (r && (p === r.path || p.startsWith(r.path + '/'))) r.handler(req, res)
    else { res.writeHead(404); res.end('no-route') }
  })
  await new Promise(res => srv.listen(0, '127.0.0.1', res))
  return { base: `http://127.0.0.1:${srv.address().port}`, close: () => new Promise(res => srv.close(res)) }
}

// client-side script assets (fetched once, asserted across the suite)
const assetCommon = await get('/preview/__asset/common.js')
const assetStart = await get('/preview/__asset/start.js')
const assetShim = await get('/preview/__asset/shim.js')
const assetToolbar = await get('/preview/__asset/toolbar.js')
const assetShell = await get('/preview/__asset/shell.js')
const commonJs = assetCommon.body.toString()
const startJs = assetStart.body.toString()
const shimJs = assetShim.body.toString()
const toolbarJs = assetToolbar.body.toString()
const shellJs = assetShell.body.toString()

// 1. help page
const help = await get('/preview/')
const helpHtml = help.body.toString()
check('新标签页', help.status === 200 && helpHtml.includes('新标签页') && helpHtml.includes('>浏览器<') && helpHtml.includes('公网'))
check('帮助页含地址栏表单', helpHtml.includes('id="addr"') && helpHtml.includes('<form'))
check('起始页含最近访问区域', helpHtml.includes('id="recent"') && helpHtml.includes('__asset/start.js'))
check('起始页脚本外置且含书签/首页/最近键名', helpHtml.includes('id="bookmarks"') && helpHtml.includes('__asset/common.js'))
check('起始页含联想面板与键盘导航（在 start.js 资产中）', helpHtml.includes('id="sugg"') && helpHtml.includes('__asset/start.js'))
check('起始页含首页导航与使用说明弹层', helpHtml.includes('id="home"') && startJs.includes('__dsh_preview_home') && helpHtml.includes('id="guide"') && helpHtml.includes('使用说明'))
check('新标签页支持搜索提示与清除浏览数据', helpHtml.includes('搜索或输入网址') && helpHtml.includes('id="clear-data"') && helpHtml.includes('清除浏览数据') && helpHtml.includes('cn.bing.com/search?q=%s'))
check('首页不放置电压切换（模式切换只在浏览工具条 Dock）', !helpHtml.includes('mode-switch') && !helpHtml.includes('seg-item') && helpHtml.includes('工具条 Dock'))

// 2. no-slash redirect
const ns = await get(P)
check('无斜杠 308 补斜杠', ns.status === 308 && ns.headers.location === P + '/', ns.headers.location)

// 3. HTML rewriting
const page = await get(P + '/')
const html = page.body.toString()
check('不注入 base（相对路径按文档 URL 解析，子路径页面相对链接不错位）', !html.includes('<base href='))
check('HTML 注入运行时配置与 shim 资产', html.includes('window.__DSH_PV__') && html.includes('__asset/shim.js'))
check('根绝对 script 被重写', html.includes(`src="${P}/app.js"`), '')
check('根绝对 link 被重写', html.includes(`href="${P}/style.css"`))
check('根绝对 img 被重写', html.includes(`src="${P}/logo.png"`))
check('相对 img 保持相对', html.includes('src="rel.png"'))
check('根绝对 a 被重写', html.includes(`href="${P}/redirect"`))
check('未双重前缀', !html.includes(`${P}${P}`))

// 4. rewritten asset URLs actually resolve through proxy
const js = await get(P + '/app.js')
check('重写后的 JS 可取回', js.status === 200 && js.body.toString().includes("fetch('/api/data')"))
const css = await get(P + '/style.css')
const csstext = css.body.toString()
check('CSS url(/) 被重写', csstext.includes(`url(${P}/bg.png)`) && csstext.includes(`url("${P}/quote.png")`), csstext)
const img = await get(P + '/logo.png')
check('二进制图片原样转发', img.status === 200 && Buffer.compare(img.body, PNG) === 0 && img.headers['content-type'] === 'image/png')
const rel = await get(P + '/rel.png')
check('相对资源经前缀可达', rel.status === 200 && Buffer.compare(rel.body, PNG) === 0)

// 5. API JSON forwarded intact
const api = await get(P + '/api/data')
check('API JSON 原样转发', api.status === 200 && JSON.parse(api.body.toString()).msg === 'hello-from-loopback')

// 6. redirect Location rewritten
const rd = await get(P + '/redirect')
check('重定向 Location 重写', rd.status === 302 && rd.headers.location === P + '/final', rd.headers.location)
const fin = await get(P + '/final')
check('重定向目标可达', fin.status === 200 && fin.body.toString().includes('final'))

// 7. POST body forwarded + Host rewritten to target
const echo = await get(P + '/echo', { method: 'POST', body: 'payload-123', headers: { 'content-type': 'text/plain' } })
const ej = JSON.parse(echo.body.toString())
check('POST body 转发', ej.got === 'payload-123')
check('Host 改写为目标', ej.host === `127.0.0.1:${tport}`, ej.host)

// 8. cookies: namespaced per target, dsh cookies stripped, target cookies restored and forwarded
const sc = await get(P + '/setcookie')
const setc = String(sc.headers['set-cookie'])
const scName = setc.split('=')[0]
const nsPrefix = scName.slice(0, -3) // strip "sid"
check('Set-Cookie Path 统一到基前缀（跨入口写法共享登录态）', setc.includes('Path=/preview') && !/Domain=/i.test(setc), setc)
check('Set-Cookie 名称按目标命名空间化', /^__pv[0-9a-f]{8}_sid=abc/.test(setc), setc)
const sc2 = await get(P + '/setcookie2')
const setc2 = String(sc2.headers['set-cookie'])
check('Set-Cookie 子路径同样归一到基前缀并命名空间化', setc2.includes('Path=/preview') && setc2.includes(`${nsPrefix}tok=z`) && /HttpOnly/i.test(setc2), setc2)
const ck = await get(P + '/cookiecheck', { headers: { cookie: `dsh_auth=SECRET; ${scName}=abc; __pvother_zzz=1` } })
check('转发仅带目标 Cookie 并还原名称', JSON.parse(ck.body.toString()).cookie === 'sid=abc', ck.body.toString())
const cookieEcho = await get(P + '/api/data', { headers: { cookie: 'dsh_session=SECRET' } })
check('转发剥离 dsh Cookie(防泄漏凭据)', JSON.parse(cookieEcho.body.toString()).path === '/api/data')
const noCookie = await get(P + '/cookiecheck', { headers: { cookie: 'dsh_session=SECRET' } })
check('无目标 Cookie 时不发送 Cookie 头', JSON.parse(noCookie.body.toString()).cookie === '', noCookie.body.toString())

// 8b. browser-like runtime shim & cookie mapping (externalized to ui/*.js assets)
check('资产路由提供客户端脚本且不可变缓存', assetCommon.status === 200 && String(assetCommon.headers['content-type']).includes('text/javascript') && /immutable/.test(String(assetCommon.headers['cache-control'])), String(assetCommon.headers['cache-control']))
check('起始页脚本含联想/键名/渲染逻辑', startJs.includes('ArrowDown') && startJs.includes('setActive') && startJs.includes('__dsh_preview_recent') && startJs.includes('__dsh_preview_home') && startJs.includes('__dsh_preview_bookmarks'))
check('shim 含 fetch/XHR/cookie 映射与 EventSource/Worker', shimJs.includes('window.fetch') && shimJs.includes('XMLHttpRequest.prototype.open') && shimJs.includes("getOwnPropertyDescriptor(Document.prototype, 'cookie')") && shimJs.includes('window.EventSource') && shimJs.includes('window.Worker'))
check('shim 含动态元素 URL 修正（src/href/action + setAttribute）', shimJs.includes('HTMLScriptElement') && shimJs.includes('HTMLImageElement') && shimJs.includes('Element.prototype.setAttribute') && shimJs.includes("nl === 'formaction'"))
check('shim 记录最近访问并同步手机外壳', shimJs.includes('__dsh_preview_recent') && shimJs.includes('postMessage'))
check('shim 提示 WebSocket 不可用而非静默失败', shimJs.includes('__dsh_pv_toast') && shimJs.includes('WebSocket'))
check('注入浏览器工具条资产（后退/前进/刷新/书签）', html.includes('__asset/common.js') && html.includes('__asset/toolbar.js') && toolbarJs.includes('__dsh_pv_bar') && toolbarJs.includes('data-a="back"') && toolbarJs.includes('data-a="fwd"') && toolbarJs.includes('data-a="reload"') && toolbarJs.includes('data-a="star"') && toolbarJs.includes('__dsh_preview_bookmarks'))
check('工具条含联想/最近/快捷键/Toast', toolbarJs.includes('class="sugg"') && toolbarJs.includes('__dsh_preview_recent') && toolbarJs.includes('KeyP') && toolbarJs.includes('class="toast"'))
check('工具条含添加到首页按钮', toolbarJs.includes('data-a="pin"') && toolbarJs.includes('__dsh_preview_home') && toolbarJs.includes('已添加到首页'))
check('Dock 内含手机版切换按钮并提示重新加载（无单独悬浮按钮）', toolbarJs.includes('<div class="dock">') && toolbarJs.includes('data-a="mode"') && toolbarJs.includes('切换到手机版（重新加载）') && toolbarJs.includes('切换到桌面版（重新加载）') && !toolbarJs.includes('class="float"'))
check('工具条注入判定防嵌套（frameElement 而非可伪造 name）', toolbarJs.includes('frameElement') && toolbarJs.includes("window.frameElement.name === '__dsh_preview_embed'"))
check('工具条含搜索解析', toolbarJs.includes('搜索或输入网址') && commonJs.includes('inputUrl'))
check('注入 import map 修正模块绝对导入', html.includes('<script type="importmap">') && html.includes(`"/":"${P}/"`) && html.includes(`"${P}/":"${P}/"`), (html.match(/<script type="importmap">[^<]*<\/script>/) || [''])[0].slice(0, 160))
const hm = await get(P + '/hasmap')
const hmHtml = hm.body.toString()
check('已有 import map 时不重复注入', (hmHtml.match(/type="importmap"/g) || []).length === 1 && hmHtml.includes('"/custom.js":"/custom.js"'), hmHtml.slice(0, 180))

// 9. allowedPorts restriction (applies to all target forms)
const mPort = await mount({ allowedPorts: [1] }, '/p2')
const blocked = await request(mPort.base, `/p2/${tport}/`)
check('allowedPorts 拦截未授权端口', blocked.status === 403, String(blocked.status))
const blockedH = await request(mPort.base, `/p2/localhost:${tport}/`)
check('allowedPorts 对主机形式同样生效', blockedH.status === 403, String(blockedH.status))
await mPort.close()

// 10. intranet host:port form (hostname resolving to loopback)
const PH = `/preview/localhost:${tport}`
const nsH = await get(PH)
check('host:port 无斜杠 308', nsH.status === 308 && nsH.headers.location === `${PH}/`, nsH.headers.location)
const pageH = await get(PH + '/')
check('host:port 形式同样不注入 base', pageH.status === 200 && !pageH.body.toString().includes('<base href='))
const echoH = await get(PH + '/echo', { method: 'POST', body: 'p2', headers: { 'content-type': 'text/plain' } })
check('host:port Host 改写为 localhost:port', JSON.parse(echoH.body.toString()).host === `localhost:${tport}`, JSON.parse(echoH.body.toString()).host)
const apiH = await get(PH + '/api/data')
check('host:port 形式 API 转发', apiH.status === 200 && JSON.parse(apiH.body.toString()).msg === 'hello-from-loopback')
const absPage = await get(PH + '/abs')
const absHtml = absPage.body.toString()
check('HTML 绝对目标 URL 重写', absHtml.includes(`href="${PH}/final"`) && absHtml.includes(`src="${PH}/logo.png"`) && absHtml.includes(`url("${PH}/bg.png")`), absHtml.slice(0, 220))
const absRd = await get(PH + '/absredir')
check('绝对 Location 重写', absRd.status === 302 && absRd.headers.location === PH + '/final', absRd.headers.location)
const sm = await get(`/preview/http/localhost:${tport}/api/data`)
check('显式 http 方案段解析', sm.status === 200 && JSON.parse(sm.body.toString()).msg === 'hello-from-loopback')

// 11. explicit IP:port form
const ipForm = await get(`/preview/127.0.0.1:${tport}/api/data`)
check('IP:port 形式可达', ipForm.status === 200 && JSON.parse(ipForm.body.toString()).msg === 'hello-from-loopback')

// 12. real private LAN address (non-loopback) when available
const lan = Object.values(os.networkInterfaces()).flat().find((i) => i && (i.family === 'IPv4' || i.family === 4) && !i.internal)?.address
const isPrivate = (ip) => /^10\./.test(ip) || /^192\.168\./.test(ip) || /^172\.(1[6-9]|2\d|3[01])\./.test(ip) || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip)
let lanServer = null
if (lan && isPrivate(lan)) {
  lanServer = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json', 'x-seen-host': req.headers.host || '' })
    res.end(JSON.stringify({ host: req.headers.host, via: 'lan' }))
  })
  await new Promise(r => lanServer.listen(0, '0.0.0.0', r))
  const lp = lanServer.address().port
  const lr = await get(`/preview/${lan}:${lp}/test`)
  check(`内网地址 ${lan} 代理可达`, lr.status === 200 && JSON.parse(lr.body.toString()).host === `${lan}:${lp}`, `status=${lr.status}`)
} else {
  console.log(`SKIP  内网非回环地址代理（本机无非私有 IPv4 网卡，lan=${lan || '无'}）`)
}

// 13. default policy: loopback + private + public allowed; link-local/blocked denied
const defPolicy = policyFromConfig({})
for (const [label, host, ok] of [
  ['默认策略允许公网地址', '8.8.8.8', true],
  ['默认策略允许内网地址', '192.168.1.10', true],
  ['默认策略允许回环地址', '127.0.0.1', true],
  ['默认策略拒绝链路本地/云元数据', '169.254.169.254', false],
  ['默认策略拒绝未指定地址', '0.0.0.0', false],
]) {
  const rr = await resolveTarget({ scheme: 'http', host, port: 80 }, defPolicy)
  check(label, rr.allowed === ok, `allowed=${rr.allowed}`)
}
const strictPolicy = policyFromConfig({ allowPublic: false })
const strictPub = await resolveTarget({ scheme: 'http', host: '8.8.8.8', port: 80 }, strictPolicy)
check('allowPublic:false 可收紧为仅内网', strictPub.allowed === false)
const mStrict = await mount({ allowPublic: false }, '/ps')
const spRes = await request(mStrict.base, '/ps/8.8.8.8:80/')
check('allowPublic:false 时公网目标 403 错误页', spRes.status === 403 && spRes.body.toString().includes('拒绝访问'), `status=${spRes.status}`)
await mStrict.close()
for (const [label, path] of [
  ['链路本地/云元数据默认拒绝', '/preview/169.254.169.254/'],
  ['未指定地址拒绝', '/preview/0.0.0.0:80/'],
  ['https 链路本地目标默认拒绝', '/preview/https/169.254.169.254/'],
]) {
  const r = await get(path)
  check(label, r.status === 403, `status=${r.status}`)
}
const nx = await get('/preview/no-such-host-preview.invalid/')
check('未知域名解析失败返回 502', nx.status === 502, `status=${nx.status}`)
const closedTmp = http.createServer()
await new Promise(r => closedTmp.listen(0, '127.0.0.1', r))
const closedPort = closedTmp.address().port
await new Promise(r => closedTmp.close(r))
const refused = await get(`/preview/${closedPort}/`)
check('目标端口不可达返回 502', refused.status === 502, `status=${refused.status}`)
const badTarget = await get('/preview/127.0.0.1:70000/')
check('非法端口返回 400', badTarget.status === 400, `status=${badTarget.status}`)

// 14. allowedHosts explicit allowlist (overrides default policy)
const mAllow = await mount({ allowedHosts: ['localhost'] }, '/pa')
const a1 = await request(mAllow.base, `/pa/localhost:${tport}/api/data`)
check('allowedHosts 列表内主机通过', a1.status === 200, `status=${a1.status}`)
const a2 = await request(mAllow.base, `/pa/127.0.0.1:${tport}/api/data`)
check('allowedHosts 列表外主机拒绝', a2.status === 403, `status=${a2.status}`)
await mAllow.close()

const mCidr = await mount({ allowedHosts: ['127.0.0.0/8'] }, '/pc')
const c1 = await request(mCidr.base, `/pc/127.0.0.1:${tport}/api/data`)
check('allowedHosts CIDR 匹配', c1.status === 200, `status=${c1.status}`)
const c2 = await request(mCidr.base, `/pc/10.9.9.9:80/`)
check('allowedHosts 非 CIDR 地址拒绝', c2.status === 403, `status=${c2.status}`)
await mCidr.close()

// 15. gzip response decoded then rewritten
const gz = await get(P + '/gz')
const gzBody = gz.body.toString()
check('gzip 响应解压并重写', gz.status === 200 && !gz.headers['content-encoding'] && gzBody.includes(`href="${P}/final"`), `enc=${gz.headers['content-encoding']}`)

// 16. HTML/CSS gadgets: meta refresh, @import, SVG xlink:href
const gd = await get(P + '/gadgets')
const gb = gd.body.toString()
check('meta refresh URL 重写', gb.includes(`content="5; url=${P}/next"`), gb.slice(0, 220))
check('CSS @import 重写', gb.includes(`@import "${P}/a.css"`))
check('SVG xlink:href 重写', gb.includes(`xlink:href="${P}/sprite.svg#i"`))
const rh = await get(P + '/refreshhdr')
check('Refresh 响应头重写', String(rh.headers.refresh).includes(`${P}/next`), String(rh.headers.refresh))

// 16b. non-UTF-8 charset transcoding (GBK -> UTF-8)
const gbk = await get(P + '/gbk')
const gbkHtml = gbk.body.toString('utf8')
check('GBK 页面转码为 UTF-8(头部声明)', gbk.status === 200 && String(gbk.headers['content-type']).includes('charset=utf-8') && gbkHtml.includes('你好') && gbkHtml.includes('<meta charset="utf-8">') && gbkHtml.includes(`src="${P}/logo.png"`), String(gbk.headers['content-type']))
const gbk2 = await get(P + '/gbk2')
const gbk2Html = gbk2.body.toString('utf8')
check('meta 嗅探 GBK 并转码', gbk2.status === 200 && gbk2Html.includes('你好') && String(gbk2.headers['content-type']).includes('charset=utf-8') && gbk2Html.includes('<meta charset="utf-8">'))

// 17. Referer / Origin rewritten, Authorization forwarded
const hdr = await get(`${PH}/hdr`, { headers: { referer: `https://dsh.example.com:8443${PH}/page?q=1`, origin: `http://127.0.0.1:${pport}`, authorization: 'Bearer token123' } })
const hj = JSON.parse(hdr.body.toString())
check('Referer 重写为目标地址', hj.referer === `http://localhost:${tport}/page?q=1`, hj.referer)
check('Origin 重写为目标源', hj.origin === `http://localhost:${tport}`, hj.origin)
check('Authorization 转发', hj.authorization === 'Bearer token123', hj.authorization)

// 17b. loopback alias host normalized so strict local-only apps accept Host
const aliasHost = await get(`/preview/127.0.01:${tport}/host`, { headers: { origin: `http://127.0.0.1:${pport}` } })
const ali = aliasHost.status === 200 ? JSON.parse(aliasHost.body.toString()) : {}
check('回环别名 Host 归一化为 127.0.0.1', aliasHost.status === 200 && ali.host === `127.0.0.1:${tport}`, ali.host)
check('回环别名 Origin 同步归一化', ali.origin === `http://127.0.0.1:${tport}`, ali.origin)

// 18. browser-style error pages
const err502 = await get(`/preview/${closedPort}/`)
const errHtml = err502.body.toString()
check('502 浏览器风格错误页', err502.status === 502 && errHtml.includes('无法访问此网站') && errHtml.includes('重试') && errHtml.includes('返回入口'), errHtml.slice(0, 120))
const err403 = await get('/preview/169.254.169.254/')
check('403 浏览器风格错误页', err403.status === 403 && err403.body.toString().includes('拒绝访问') && err403.body.toString().includes('allowedHosts'))

// 19. upstream timeout -> 504 browser style page
const mSlow = await mount({ timeoutMs: 200 }, '/pt')
const slow = await request(mSlow.base, `/pt/${tport}/slow`)
check('上游超时返回 504 错误页', slow.status === 504 && slow.body.toString().includes('连接超时'), `status=${slow.status}`)
await mSlow.close()

// 20. toolbar can be disabled by config
const mNoTb = await mount({ toolbar: false }, '/nt')
const noTb = await request(mNoTb.base, `/nt/${tport}/`)
check('toolbar:false 时不注入工具条资产', noTb.status === 200 && !noTb.body.toString().includes('__asset/toolbar.js') && noTb.body.toString().includes('__asset/shim.js'))
await mNoTb.close()

// 21. device view: cookie-backed switch + phone-frame shell + mobile frame content
const uaD = JSON.parse((await get(P + '/ua')).body.toString())
check('桌面模式发送桌面 UA 与 client hints', /Macintosh/.test(uaD.ua) && uaD.mobile === '?0' && uaD.platform === '"macOS"', JSON.stringify(uaD))

const modeR = await get('/preview/__mode/mobile?next=%2Fpreview%2F')
check('模式切换端点写 cookie 并 302 回原页', modeR.status === 302 && /__dsh_browser_mode=mobile/.test(String(modeR.headers['set-cookie'])) && modeR.headers.location === '/preview/', `${modeR.status} ${modeR.headers.location}`)
const modeR2 = await get('/preview/__mode/desktop?next=https%3A%2F%2Fevil.example%2F')
check('模式切换 next 非站内路径时回退到入口', modeR2.status === 302 && modeR2.headers.location === '/preview/', modeR2.headers.location)
const legacyM = await get(`/preview/m/${tport}/x?q=1`)
check('旧 /m/ 链接重定向到等价地址并设手机 cookie', legacyM.status === 302 && legacyM.headers.location === `/preview/${tport}/x?q=1` && /__dsh_browser_mode=mobile/.test(String(legacyM.headers['set-cookie'])), legacyM.headers.location)
const legacyStart = await get('/preview/m/')
check('旧手机起始页重定向到普通起始页', legacyStart.status === 302 && legacyStart.headers.location === '/preview/' && /__dsh_browser_mode=mobile/.test(String(legacyStart.headers['set-cookie'])), legacyStart.headers.location)

const MC = { cookie: '__dsh_browser_mode=mobile' }
const desktopNav = await get(`/preview/${tport}/`, { headers: { accept: 'text/html' } })
check('默认视图直接返回桌面页面（非手机外壳）', desktopNav.status === 200 && desktopNav.body.toString().includes('__asset/shim.js') && !desktopNav.body.toString().includes('__dsh_pv_phone'))

const shellM = await get(`/preview/${tport}/?a=1`, { headers: { accept: 'text/html', ...MC } })
const shellHtml = shellM.body.toString()
check('手机模式下同一地址返回手机外壳', shellM.status === 200 && shellHtml.includes('__dsh_pv_frame') && shellHtml.includes(`/preview/mf/${tport}/?a=1`) && shellHtml.includes('id="__dsh_pv_phone"'), shellHtml.slice(0, 140))
check('手机外壳含工具条资产与切回桌面配置（无单独悬浮按钮）', shellHtml.includes('__asset/toolbar.js') && shellHtml.includes('"mode":"m"') && !shellHtml.includes('__asset/shim.js'))

const frameRes = await get(`/preview/mf/${tport}/`, { headers: { accept: 'text/html' } })
const frameHtml = frameRes.body.toString()
check('手机帧内容注入 viewport 并以 mf 前缀重写', frameRes.status === 200 && !frameHtml.includes('<base href=') && frameHtml.includes('name="viewport" content="width=device-width, initial-scale=1"') && frameHtml.includes(`src="/preview/mf/${tport}/logo.png"`), frameHtml.slice(0, 200))
check('手机帧内容不重复注入工具条', !frameHtml.includes('__asset/toolbar.js') && frameHtml.includes('__asset/shim.js') && frameHtml.includes('"mobile":true'))
const uaM = JSON.parse((await get(`/preview/mf/${tport}/ua`)).body.toString())
check('手机帧发送 iPhone UA 与 client hints', /iPhone/.test(uaM.ua) && uaM.mobile === '?1' && uaM.platform === '"iOS"', JSON.stringify(uaM))
const uaCM = JSON.parse((await get(`/preview/${tport}/ua`, { headers: MC })).body.toString())
check('手机 cookie 下普通路径请求同样带手机 UA', /iPhone/.test(uaCM.ua) && uaCM.mobile === '?1', JSON.stringify(uaCM))
const vpM = (await get(`/preview/mf/${tport}/viewport`)).body.toString()
check('手机帧覆盖已有 viewport 为 device-width', vpM.includes('width=device-width, initial-scale=1') && !vpM.includes('width=1024'))
const vpD = (await get(P + '/viewport')).body.toString()
check('桌面模式不改写 viewport', vpD.includes('width=1024'))

const startM = await get('/preview/', { headers: MC })
const startMHtml = startM.body.toString()
check('起始页不再包含模式切换且无实现路径', startM.status === 200 && !startMHtml.includes('mode-switch') && !startMHtml.includes('seg-item') && !startMHtml.includes('/preview/m/'))
const lib = await get('/preview/')
const libHtml = lib.body.toString()
check('界面文案不再出现「预览」实现字样', !/预览/.test(libHtml) && !/preview/i.test(libHtml.replace(/%2Fpreview/gi, '').replace(/\/preview/g, '').replace(/__dsh_preview_[a-z]+/g, '')), '')

// 22. product: headers stripped, external links proxied, rewrite size cap, search config
const fb = await get(P + '/frameblock')
const fbHtml = fb.body.toString()
check('剥离 X-Frame-Options/COOP/COEP/CORP/Permissions-Policy', fb.status === 200 && !fb.headers['x-frame-options'] && !fb.headers['cross-origin-opener-policy'] && !fb.headers['cross-origin-embedder-policy'] && !fb.headers['cross-origin-resource-policy'] && !fb.headers['permissions-policy'] && fbHtml.includes('framed ok'))

const extPage = await get(P + '/ext')
const extHtml = extPage.body.toString()
check('外部链接改写为经代理访问', extHtml.includes(`href="/preview/http/127.0.0.1:${extPort}/hello"`), (extHtml.match(/href="[^"]*hello[^"]*"/) || [''])[0])
check('协议相对外部资源改写', extHtml.includes(`src="/preview/http/127.0.0.1:${extPort}/x.png"`))
check('外部 https 子资源直连（CDN 图片/字体不走代理）', extHtml.includes('src="https://cdn.example/x.png"') && extHtml.includes('url(https://external.example/a.png)'))
check('外部 http 子资源仍走代理（避免混合内容）', extHtml.includes(`url(/preview/http/127.0.0.1:${extPort}/x.png)`))
check('外部 https 导航链接仍走代理', extHtml.includes('href="/preview/https/external.example/page"'))
check('mailto/javascript/锚点保持原样', extHtml.includes('href="mailto:a@b.c"') && extHtml.includes('href="javascript:void(0)"') && extHtml.includes('href="#top"'))
const extVia = await get(`/preview/http/127.0.0.1:${extPort}/hello`)
check('改写后的外部地址经代理可达', extVia.status === 200 && extVia.body.toString().includes('external-hello'), `status=${extVia.status}`)
const extRedir = await get(P + '/extredir')
check('外部跳转 Location 改写为代理地址', extRedir.status === 302 && extRedir.headers.location === `/preview/http/127.0.0.1:${extPort}/hello`, extRedir.headers.location)
const extFrame = await get(`/preview/mf/${tport}/ext`)
check('手机帧内外部链接改写为 mf 前缀', extFrame.body.toString().includes(`href="/preview/mf/http/127.0.0.1:${extPort}/hello"`), (extFrame.body.toString().match(/href="[^"]*hello[^"]*"/) || [''])[0])

const mBig = await mount({ maxRewriteBytes: 256 * 1024 }, '/pb')
const big = await request(mBig.base, `/pb/${tport}/big`)
const bigBody = big.body.toString()
check('超出重写上限的页面原样透传（不注入/不改写）', big.status === 200 && bigBody.includes('big-marker') && !bigBody.includes('<base href=') && !bigBody.includes('__dsh_pv_bar') && bigBody.length > 250000, `len=${bigBody.length}`)
await mBig.close()

const mNoSe = await mount({ searchUrl: '' }, '/ns')
const nsStart = await request(mNoSe.base, '/ns/')
check('searchUrl 置空时关闭搜索并隐藏说明行', nsStart.status === 200 && nsStart.body.toString().includes('"se":""') && !nsStart.body.toString().includes('cn.bing.com'), nsStart.body.toString().slice(-400)) 
await mNoSe.close()
check('默认 TLS 策略为 auto（公网校验、内网宽松）', policyFromConfig({}).tlsVerify === 'auto' && policyFromConfig({ tlsVerify: false }).tlsVerify === false && policyFromConfig({ tlsVerify: true }).tlsVerify === true)

// 23. performance: compression negotiation & proxyExternal modes
const ae1 = JSON.parse((await get(P + '/ae', { headers: { 'accept-encoding': 'gzip, deflate, br, zstd' } })).body.toString())
check('浏览器请求压缩时上游也请求压缩（丢弃 zstd）', ae1.ae === 'gzip, deflate, br', ae1.ae)
const ae2 = JSON.parse((await get(P + '/ae')).body.toString())
check('无 Accept-Encoding 时上游用 identity', ae2.ae === 'identity', ae2.ae)
const jgz = await get(P + '/jsgz', { headers: { 'accept-encoding': 'gzip' } })
check('非重写 JS 的 gzip 原样透传（不二次解压/重压缩）', jgz.status === 200 && jgz.headers['content-encoding'] === 'gzip' && Buffer.compare(jgz.body, zlib.gzipSync(Buffer.from('window.__gz = "' + 'x'.repeat(4000) + '"'))) === 0, `enc=${jgz.headers['content-encoding']} len=${jgz.body.length}`)
const gzHtml2 = await get(P + '/gz', { headers: { 'accept-encoding': 'gzip' } })
check('HTML 即使上游 gzip 也能解压重写', gzHtml2.status === 200 && gzHtml2.body.toString().includes(`href="${P}/final"`) && !gzHtml2.headers['content-encoding'])

const mAll = await mount({ proxyExternal: 'all' }, '/pe')
const allHtml = (await request(mAll.base, `/pe/${tport}/ext`)).body.toString()
check("proxyExternal:'all' 时外部 https 资源也走代理", allHtml.includes(`src="/pe/https/cdn.example/x.png"`) && allHtml.includes('url(/pe/https/external.example/a.png)'))
await mAll.close()
const mOff = await mount({ proxyExternal: 'off' }, '/po')
const offHtml = (await request(mOff.base, `/po/${tport}/ext`)).body.toString()
check("proxyExternal:'off' 时外部导航也不改写", offHtml.includes('href="https://external.example/page"') && offHtml.includes('href="http://127.0.0.1:'))
await mOff.close()

// 24. single-pass rewrite: script content untouched, target paths starting with the
// proxy prefix, formaction navigation, srcset candidates
const scpt = await get(P + '/scpt')
const scptHtml = scpt.body.toString()
check('script 内容不被改写（JS 字符串里的标记保持原样）', scptHtml.includes(`'<a href="/in-js">x</a>'`), scptHtml.slice(0, 240))
check('script 外标签正常改写', scptHtml.includes(`href="${P}/out"`))
check('formaction 按导航改写', scptHtml.includes(`formaction="${P}/fb"`))
check('srcset 候选改写', scptHtml.includes(`srcset="${P}/s1.png 1x, ${P}/s2.png 2x"`))
const pvPath = await get(P + '/pvpath')
check('目标路径以代理前缀开头时仍正确改写', pvPath.body.toString().includes(`href="${P}/preview/admin"`), pvPath.body.toString())

// 25. cookie Path unified across entry spellings
const scAlias = await get(`/preview/127.0.0.1:${tport}/setcookie`)
const setcAlias = String(scAlias.headers['set-cookie'])
check('不同入口写法的 cookie Path 一致', setcAlias.includes('Path=/preview') && setcAlias.split(';')[0] === setc.split(';')[0], setcAlias)
const ckAlias = await get(`/preview/127.0.0.1:${tport}/cookiecheck`, { headers: { cookie: `${scName}=abc` } })
check('cookie 跨入口写法互通', JSON.parse(ckAlias.body.toString()).cookie === 'sid=abc', ckAlias.body.toString())

// 26. x-forwarded-proto passthrough (default https, honors inbound header)
const p1 = JSON.parse((await get(P + '/proto')).body.toString())
check('默认 x-forwarded-proto 为 https', p1.xfp === 'https', p1.xfp)
const p2 = JSON.parse((await get(P + '/proto', { headers: { 'x-forwarded-proto': 'http' } })).body.toString())
check('透传入站 x-forwarded-proto', p2.xfp === 'http', p2.xfp)

// 27. phone-frame shell syncs via postMessage (load + slow polling fallback)
check('外壳含 postMessage 同步与降速轮询', shellJs.includes('__dsh_pv') && shellJs.includes('postMessage') ? shellJs.includes("message") && shellJs.includes('setInterval(sync, 1200)') : shellJs.includes('setInterval(sync, 1200)'), '')

// 28. relative URL resolution: no injected base; document URL mirrors target path
const subPage = await get(P + '/app/page')
const subHtml = subPage.body.toString()
check('子路径页面的相对链接保持原样（由浏览器按文档 URL 解析）', subPage.status === 200 && subHtml.includes('href="next.html"') && subHtml.includes('href="#sec"') && subHtml.includes('src="img.png"') && !subHtml.includes('<base href='), subHtml.slice(0, 200))
const nextViaProxy = await get(P + '/app/next.html')
check('相对链接解析后的镜像路径经代理可达（等价真实浏览器行为）', nextViaProxy.status === 200 && nextViaProxy.body.toString().includes('NEXT-OK'), `status=${nextViaProxy.status}`)
const selfBase = await get(P + '/appselfbase')
check('页面自带 base 的 href 被改写为代理前缀', selfBase.status === 200 && selfBase.body.toString().includes(`<base href="${P}/app/">`), selfBase.body.toString().slice(0, 200))

// 29. shim URL resolution in target space (relative paths & root-climbing links)
import vm from 'node:vm'
{
  const clickHandlers = []
  const mkSandbox = (pathname, opts = {}) => {
    const sb = {
      console,
      URL,
      __DSH_PV__: Object.assign({ pf: '/preview/http/127.0.0.1:3000', th: '127.0.0.1', tp: 3000, ns: '__pvtest_', mobile: false, base: '/preview', ext: 'navigation' }, opts.cfg || {}),
      location: { pathname, search: '', hash: '', host: 'dsh.test', origin: 'https://dsh.test', href: 'https://dsh.test' + pathname },
      document: { addEventListener: (t, fn) => { if (t === 'click') clickHandlers.push(fn) }, readyState: 'complete', title: '测试页', documentElement: {} },
      localStorage: {
        _writes: {},
        getItem(k) { return this._writes[k] || null },
        setItem(k, v) { this._writes[k] = String(v) },
        removeItem(k) { delete this._writes[k] },
      },
      history: { pushState: function (s, t, u) { sb._ps = u }, replaceState: function (s, t, u) { sb._rs = u }, state: null },
      navigator: {},
      XMLHttpRequest: function () {},
      CustomEvent: function (t, o) { this.type = t; this.detail = o && o.detail },
      Event: function (t) { this.type = t },
      MutationObserver: undefined,
      setTimeout: (fn) => { try { fn() } catch {} return 0 },
    }
    sb.window = sb
    sb.self = sb
    sb.__rawLS = sb.localStorage // host-side raw store (shim shadows window.localStorage in-context)
    if (opts.subframe) { sb.parent = { postMessage: () => {} }; sb.top = { postMessage: () => {} } }
    else { sb.parent = sb; sb.top = sb }
    sb.XMLHttpRequest.prototype = { open: () => {} }
    return sb
  }
  const runShim = (pathname) => { const sb = mkSandbox(pathname); vm.createContext(sb); vm.runInContext(shimJs, sb, { filename: 'shim.js' }); return sb }
  const sandbox = runShim('/preview/http/127.0.0.1:3000/')
  const fix = sandbox.__dshPvFix
  const P2 = '/preview/http/127.0.0.1:3000'
  const fireClick = (raw, resolvedHref) => {
    const el = { tagName: 'A', hasAttribute: () => true, getAttribute: (k) => (k === 'href' ? raw : null), href: resolvedHref, setAttribute(k, v) { this._rewritten = v }, parentElement: null }
    for (const fn of clickHandlers) fn({ defaultPrevented: false, button: 0, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, target: el })
    return el._rewritten
  }
  check('shim fix：根绝对改写', fix('/api/x') === `${P2}/api/x`, fix('/api/x'))
  check('shim fix：普通相对按目标空间解析', fix('next.html') === `${P2}/next.html`, fix('next.html'))
  const deepSandbox = runShim(`${P2}/files/docs/a.md`)
  const fix2 = deepSandbox.__dshPvFix
  check('shim fix：子路径文档的相对链接解析到镜像目录', fix2('research-tracks.md') === `${P2}/files/docs/research-tracks.md`, fix2('research-tracks.md'))
  check('shim fix：向上爬出站点根时按真实浏览器语义钳制在目标根', fix2('../../主线.md') === `${P2}/${encodeURIComponent('主线.md')}`, fix2('../../主线.md'))
  check('shim fix：深目录上爬一级落在上级目录', fix2('../b.md') === `${P2}/files/b.md`, fix2('../b.md'))
  check('shim fix：同目标绝对 URL 折叠进前缀', fix('http://127.0.0.1:3000/y') === `${P2}/y`, fix('http://127.0.0.1:3000/y'))
  check('shim fix：外部 https 保持直连不变', fix('https://cdn.example/a.js') === 'https://cdn.example/a.js', fix('https://cdn.example/a.js'))
  check('shim fix：锚点与协议相对不重写', fix('#sec') === '#sec' && fix('//cdn.example/b.js') === '//cdn.example/b.js')
  check('shim fix：非 http scheme（mailto 等）原样保留', fix('mailto:a@b.c') === 'mailto:a@b.c')
  // 29b. same-origin escape guard: absolute URLs pointing back at the dsh origin are
  // re-anchored into the proxy space (with dsh cookies they would reach dsh's own routes)
  check('shim fix：同源绝对 URL 归入代理空间（防携带 dsh cookie 逃逸）', fix('https://dsh.test/api/tokens') === `${P2}/api/tokens`, fix('https://dsh.test/api/tokens'))
  check('shim fix：同源已代理路径保持不变', fix(`https://dsh.test${P2}/x`) === `https://dsh.test${P2}/x`, fix(`https://dsh.test${P2}/x`))
  check('shim fix：协议相对同源 URL 归入代理空间', fix('//dsh.test/api/x') === `${P2}/api/x`, fix('//dsh.test/api/x'))
  check('点击拦截：innerHTML 生成的根绝对链接改写到目标（复盘版场景）', fireClick('/reports/2026-12-30-reviewed.html', 'https://dsh.test/reports/2026-12-30-reviewed.html') === `${P2}/reports/2026-12-30-reviewed.html`)
  check('点击拦截：已代理/其他目标的根绝对路径不动', fireClick(`${P2}/x`, `${P2}/x`) === undefined && fireClick('/preview/other:1/x', '/preview/other:1/x') === undefined)
  check('点击拦截：向上爬根的相对链接改写为钳制路径', fireClick('../../主线.md', 'https://dsh.test/主线.md') === `${P2}/${encodeURIComponent('主线.md')}`)
  check('点击拦截：普通相对链接点击时解析为镜像路径', fireClick('research-tracks.md', 'https://dsh.test/files/docs/research-tracks.md') === `${P2}/files/docs/research-tracks.md`)
  check('点击拦截：同源绝对链接（location.origin 拼接）同样归入代理空间', fireClick('https://dsh.test/reports/x.html', 'https://dsh.test/reports/x.html') === `${P2}/reports/x.html`)
  // 29c. per-target partitioned Web Storage (page JS must not see dsh app keys)
  {
    const stSb = mkSandbox(`${P2}/`)
    const rawLS = stSb.localStorage // host-side raw store (the shim shadows window.localStorage in-context)
    const rawSS = stSb.sessionStorage = { _w: {}, getItem(k) { return this._w[k] || null }, setItem(k, v) { this._w[k] = String(v) }, removeItem(k) { delete this._w[k] } }
    rawLS._writes['dsh_secret'] = 'token' // pre-existing dsh app key
    vm.createContext(stSb)
    vm.runInContext(shimJs, stSb, { filename: 'shim.js' })
    vm.runInContext('localStorage.setItem("pageKey","v1"); sessionStorage.setItem("ssKey","v2"); try { localStorage.setItem("__dsh_preview_bookmarks","[]") } catch (e) {}', stSb)
    check('存储分区：页面键写入带目标命名空间前缀', rawLS._writes['__pvLStest_pageKey'] === 'v1', JSON.stringify(Object.keys(rawLS._writes)))
    check('存储分区：dsh 浏览器内部键（书签/最近）保持原名直写', rawLS._writes['__dsh_preview_bookmarks'] === '[]' && rawLS._writes['__dsh_preview_recent'] !== undefined)
    check('存储分区：sessionStorage 同样分区', rawSS._w['__pvSStest_ssKey'] === 'v2', JSON.stringify(Object.keys(rawSS._w)))
    const rd = vm.runInContext('localStorage.getItem("pageKey") + "|" + String(localStorage.getItem("dsh_secret")) + "|" + String(localStorage.getItem("__dsh_preview_recent") !== null)', stSb)
    check('存储分区：页面读回自己的键、看不到 dsh 应用的键', rd === 'v1|null|true', rd)
  }
  // 30. panel remount restore: last-page recording + client.js restore source
  const lastRec = JSON.parse(sandbox.__rawLS._writes['__dsh_preview_last'] || 'null')
  check('shim 顶层页记录最后浏览地址（含 hash）', lastRec && lastRec.p === `${P2}/` && lastRec.t === '测试页', JSON.stringify(lastRec))
  const frameSb = mkSandbox(`${P2}/inner/frame.html`, { subframe: true })
  vm.createContext(frameSb)
  vm.runInContext(shimJs, frameSb, { filename: 'shim.js' })
  check('shim 子 iframe 不覆盖最后浏览地址', frameSb.__rawLS._writes['__dsh_preview_last'] === undefined && Array.isArray(JSON.parse(frameSb.__rawLS._writes['__dsh_preview_recent'] || '[]')))
  const clientJs = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  check('面板重挂恢复：client.js 从 localStorage 恢复最后页面', clientJs.includes('__dsh_preview_last') && clientJs.includes('lastSrc()'))
  check('面板重挂恢复：手机外壳同步时记录映射地址', shellJs.includes('__dsh_preview_last') && shellJs.includes('mapped'))

  // 31. navigation mechanisms: URL objects, location.assign/replace, programmatic
  // form.submit(), ServiceWorker.register, external-link policy, MutationObserver
  function FakeLoc() {}
  FakeLoc.prototype.assign = function (u) { this._a = u }
  FakeLoc.prototype.replace = function (u) { this._r = u }
  function MO(cb) { MO.all.push(this); this.cb = cb }
  MO.all = []
  MO.prototype.observe = function () {}
  function FakeForm() {}
  FakeForm.prototype.submit = function () { this._submitted = true }
  {
    const navSb = mkSandbox(`${P2}/app/page`)
    navSb.Location = FakeLoc
    navSb.MutationObserver = MO
    navSb.HTMLFormElement = FakeForm
    navSb.navigator.serviceWorker = { register: function (u, o) { navSb._sw = [u, o] } }
    vm.createContext(navSb)
    vm.runInContext(shimJs, navSb, { filename: 'shim.js' })

    const loc = new FakeLoc()
    loc.assign('/dest')
    check('location.assign 根绝对改写', loc._a === `${P2}/dest`, loc._a)
    loc.replace('https://example.com/page?q=1')
    check('location.replace 外部导航纳入代理', loc._r === '/preview/https/example.com/page?q=1', loc._r)
    navSb.history.pushState({}, '', new URL('/spa', 'https://dsh.test/'))
    check('history.pushState 接受 URL 对象', navSb._ps === `${P2}/spa`, navSb._ps)
    navSb.history.replaceState({}, '', new URL('/spa2', 'https://dsh.test/'))
    check('history.replaceState 接受 URL 对象', navSb._rs === `${P2}/spa2`, navSb._rs)
    const form = new FakeForm()
    form.getAttribute = (k) => (k === 'action' ? '/api' : null)
    form.setAttribute = function (k, v) { this._act = v }
    form.submit()
    check('form.submit() 编程式提交同样改写 action', form._submitted === true && form._act === `${P2}/api`, form._act)
    navSb.navigator.serviceWorker.register('/sw.js', { scope: '/app/' })
    check('serviceWorker.register 修正脚本与 scope', navSb._sw[0] === `${P2}/sw.js` && navSb._sw[1].scope === `${P2}/app/`, JSON.stringify(navSb._sw))
    const moInst = MO.all[MO.all.length - 1]
    const insImg = { nodeType: 1, tagName: 'IMG', hasAttribute: (k) => k === 'src', getAttribute: (k) => (k === 'src' ? '/img.png' : null), setAttribute(k, v) { this._s = v }, querySelectorAll: null }
    const insA = { nodeType: 1, tagName: 'A', hasAttribute: (k) => k === 'href', getAttribute: (k) => (k === 'href' ? 'https://example.com/page' : null), setAttribute(k, v) { this._h = v }, querySelectorAll: null }
    const insCdn = { nodeType: 1, tagName: 'IMG', hasAttribute: (k) => k === 'src', getAttribute: (k) => (k === 'src' ? 'https://cdn.example/x.png' : null), setAttribute(k, v) { this._s = v }, querySelectorAll: null }
    moInst.cb([{ addedNodes: [insImg, insA, insCdn] }])
    check('MutationObserver：innerHTML 插入的 img 根绝对改写', insImg._s === `${P2}/img.png`, insImg._s)
    check('MutationObserver：插入的外部导航链接纳入代理', insA._h === '/preview/https/example.com/page', insA._h)
    check('MutationObserver：外部 https 子资源保持直连', insCdn._s === undefined, String(insCdn._s))
    const svgA = { tagName: 'a', hasAttribute: () => true, getAttribute: (k) => (k === 'href' ? '/svg-target' : null), href: 'https://dsh.test/svg-target', setAttribute(k, v) { this._h = v }, parentElement: null }
    for (const fn of clickHandlers) fn({ defaultPrevented: false, button: 0, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, target: svgA })
    check('SVG 锚点（小写 a）点击同样改写', svgA._h === `${P2}/svg-target`, svgA._h)
  }
  {
    const OffLoc = function () {}
    OffLoc.prototype.assign = function (u) { this._a = u }
    const offSb = mkSandbox(`${P2}/`, { cfg: { ext: 'off' } })
    offSb.Location = OffLoc
    vm.createContext(offSb)
    vm.runInContext(shimJs, offSb, { filename: 'shim.js' })
    const offLoc = new OffLoc()
    offLoc.assign('https://example.com/page')
    check("proxyExternal:'off' 时动态外部导航不改写", offLoc._a === 'https://example.com/page', offLoc._a)
  }
}

// 32. global location navigation patched into served JS (location.* is unforgeable)
const jsloc = await get(P + '/jsloc.js')
const jl = jsloc.body.toString()
check('JS 文本：location.href= 改写为安全包装', jl.includes(`(self.__dshPvLoc||location).href="/x"`), jl)
check('JS 文本：location.assign/replace 改写（含 window./document. 前缀）', jl.includes(`(self.__dshPvLoc||location).assign("/y")`) && jl.includes(`(self.__dshPvLoc||location).replace("/z")`) && jl.includes(`(self.__dshPvLoc||location).href="/doc"`), jl)
check('JS 文本：对象属性 location 与 == 比较不被误改', jl.includes(`a.location.href="/keep"`) && jl.includes(`location.href=="/cmp"`), jl)
const gzjl = await get(P + '/gzjsloc.js')
check('JS 文本：gzip JS 解压改写后明文返回', gzjl.status === 200 && !gzjl.headers['content-encoding'] && gzjl.body.toString().includes(`(self.__dshPvLoc||location).assign("/gzy")`), gzjl.body.toString())
const scpt2 = await get(P + '/scpt2')
check('HTML 内联脚本同样改写 location 跳转', scpt2.body.toString().includes(`(self.__dshPvLoc||location).href="/inline"`), scpt2.body.toString().slice(-220))

// 33. core decoupling: createWebProxy is a standalone http handler library
{
  const { createWebProxy } = await import('../core/index.js')
  check('core 独立导入：createWebProxy 可用', typeof createWebProxy === 'function')
  const cp = createWebProxy({ basePath: '/pvx' })
  check('core 独立实例：basePath 可配置且返回 handler', cp.basePath === '/pvx' && typeof cp.handler === 'function')
  const coreServer = http.createServer((req, res) => cp.handler(req, res))
  await new Promise((r) => coreServer.listen(0, '127.0.0.1', r))
  const cport = coreServer.address().port
  const cget = (p) => request(`http://127.0.0.1:${cport}`, p)
  const cstart = await cget('/pvx/')
  check('core 独立服务：/pvx/ 返回起始页', cstart.status === 200 && cstart.body.toString().includes('新标签页'), cstart.status)
  const casset = await cget('/pvx/__asset/shim.js')
  check('core 独立服务：资产路由与不可变缓存正常', casset.status === 200 && /immutable/.test(String(casset.headers['cache-control'])))
  coreServer.close()
}

console.log(`\n=== ${pass} passed, ${fail} failed ===`)

if (lanServer) lanServer.close()
extTarget.close()
target.close(); proxy.close()
process.exit(fail ? 1 : 0)
