// User-facing HTML pages served by the proxy itself: start page (new tab),
// mobile phone-frame shell, and browser-style error pages.
// Pure builders — config comes in via `ui` ({ basePath, localHost, searchUrl,
// searchName, assetUrls }). No dsh-specific imports.

export function labelOf(target, sub, search) {
  return `${target.scheme}://${target.authority}${sub || '/'}${search || ''}`
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

export function errorPage(res, opts) {
  if (res.headersSent) { try { res.destroy() } catch {} return }
  const { status, title, detail, targetLabel, basePath, retry } = opts
  const esc = escapeHtml
  const icon = status === 504
    ? '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
    : status === 403
      ? '<path d="M12 3l7 3v5c0 4.4-2.9 7.6-7 9-4.1-1.4-7-4.6-7-9V6l7-3z"/><path d="M9.5 12.5l1.8 1.8 3.2-3.6"/>'
      : '<circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><path d="M12 16.5h.01"/>'
  const target = targetLabel ? `<div class="target">${esc(targetLabel)}</div>` : ''
  const buttons = `<div class="actions">${retry ? '<button onclick="location.reload()">重试</button>' : ''}${basePath ? `<a href="${esc(basePath)}/">返回入口</a>` : ''}</div>`
  const hint = status === 502
    ? '<p class="hint">请确认目标服务已启动、地址与端口正确，且当前设备能访问该地址。</p>'
    : status === 403
      ? '<p class="hint">该地址被浏览器的访问策略拒绝（如链接本地 / 保留地址）。</p>'
      : status === 400
        ? '<p class="hint">请在地址栏输入网址、IP 或端口，例如 example.com、192.168.1.20:8080 或 3000。</p>'
        : status === 504
          ? '<p class="hint">目标在限定时间内没有响应，请稍后重试。</p>'
          : ''
  const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>
:root{color-scheme:light dark;--bg:#f6f8fb;--bg2:#e9eff8;--line:rgba(15,23,42,.08);--text:#0f172a;--muted:#64748b;--accent:#0a84ff;--accent2:#0071e3;--soft:rgba(10,132,255,.1)}
@media(prefers-color-scheme:dark){:root{--bg:#0b0d12;--bg2:#131a26;--line:rgba(255,255,255,.09);--text:#e8ebf1;--muted:#8b94a5;--accent:#3b9bff;--accent2:#2b86e8;--soft:rgba(59,155,255,.14)}}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;padding:24px;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,"SF Pro Text","PingFang SC","Microsoft YaHei",sans-serif;color:var(--text);background-color:var(--bg);background-image:radial-gradient(760px 420px at 50% 0,var(--bg2),transparent 70%);background-repeat:no-repeat;-webkit-font-smoothing:antialiased}
main{width:100%;max-width:430px;text-align:center;animation:rise .32s cubic-bezier(.2,.8,.2,1) both}
@keyframes rise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.badge{display:inline-flex;align-items:center;justify-content:center;width:58px;height:58px;border-radius:18px;background:var(--soft);color:var(--accent);margin-bottom:18px}
.badge svg{width:27px;height:27px;stroke:currentColor;fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.code{font-size:11px;font-weight:600;letter-spacing:.12em;color:var(--muted);text-transform:uppercase;margin-bottom:6px}
h1{margin:0 0 12px;font-size:21px;font-weight:600;letter-spacing:-.01em}
.target{display:inline-block;max-width:100%;margin:0 0 14px;padding:6px 11px;border-radius:9px;border:1px solid var(--line);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;color:var(--muted);word-break:break-all}
.detail{margin:0 0 8px;font-size:13px;line-height:1.65;color:var(--muted);word-break:break-word}
.hint{margin:0;font-size:11.5px;line-height:1.7;color:var(--muted);opacity:.78}
.actions{display:flex;justify-content:center;gap:10px;margin-top:24px}
.actions button,.actions a{font:inherit;font-size:13px;font-weight:520;padding:9px 18px;border-radius:11px;text-decoration:none;cursor:pointer;transition:background .15s,transform .1s}
.actions button{border:0;background:var(--accent);color:#fff}
.actions button:hover{background:var(--accent2)}
.actions a{border:1px solid var(--line);color:var(--text);background:transparent}
.actions a:hover{background:rgba(127,127,127,.1)}
.actions button:active,.actions a:active{transform:scale(.97)}
</style>
<main>
<div class="badge"><svg viewBox="0 0 24 24">${icon}</svg></div>
<div class="code">${esc(status)}</div>
<h1>${esc(title)}</h1>
${target}
<p class="detail">${esc(detail)}</p>
${hint}
${buttons}
</main></html>`
  res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
  res.end(html)
}

export function startPageHtml(ui) {
  const { basePath, localHost, searchUrl, searchName, assetUrls } = ui
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>新标签页</title>
<style>
:root{color-scheme:light dark;--bg:#f5f7fb;--bg2:#e8eef8;--card:rgba(255,255,255,.78);--pop:#fbfcfe;--line:rgba(15,23,42,.08);--line2:rgba(15,23,42,.14);--text:#0f172a;--muted:#64748b;--accent:#0a84ff;--accent2:#0071e3;--hover:rgba(15,23,42,.05);--shadow:0 24px 60px -24px rgba(15,23,42,.25),0 2px 6px rgba(15,23,42,.04);--shadow2:0 32px 80px -28px rgba(15,23,42,.45)}
@media(prefers-color-scheme:dark){:root{--bg:#0b0d12;--bg2:#131a26;--card:rgba(22,26,35,.78);--pop:#141922;--line:rgba(255,255,255,.08);--line2:rgba(255,255,255,.14);--text:#e8ebf1;--muted:#8b94a5;--accent:#3b9bff;--accent2:#2b86e8;--hover:rgba(255,255,255,.065);--shadow:0 28px 70px -28px rgba(0,0,0,.75),0 2px 6px rgba(0,0,0,.3);--shadow2:0 36px 90px -30px rgba(0,0,0,.85)}}
*{box-sizing:border-box}
html,body{min-height:100%}
body{margin:0;padding:10vh 24px 56px;display:flex;justify-content:center;font-family:system-ui,-apple-system,"SF Pro Text","PingFang SC","Microsoft YaHei",sans-serif;color:var(--text);background-color:var(--bg);background-image:radial-gradient(980px 520px at 50% -160px,var(--bg2),transparent 70%);background-repeat:no-repeat;background-attachment:fixed;-webkit-font-smoothing:antialiased}
main{width:100%;max-width:700px;animation:rise .42s cubic-bezier(.2,.8,.2,1) both}
@keyframes rise{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.topbar{display:flex;align-items:center;justify-content:space-between;margin:0 2px 20px}
.brand{display:flex;align-items:center;gap:9px;color:var(--muted);font-size:12.5px;letter-spacing:.02em}
.mark{display:inline-flex;align-items:center;justify-content:center;width:23px;height:23px;border-radius:7px;background:linear-gradient(135deg,var(--accent),#7c5cff);color:#fff;font-size:12px;font-weight:700;box-shadow:0 6px 16px -6px rgba(10,132,255,.55)}
.help-btn{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 11px;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--muted);font:inherit;font-size:12px;cursor:pointer;transition:color .15s,border-color .15s,background .15s}
.help-btn:hover{color:var(--text);border-color:var(--line2);background:var(--pop)}
.help-btn svg{width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.omni{position:relative}
form{position:relative;display:flex;align-items:center;background:var(--card);border:1px solid var(--line);border-radius:17px;box-shadow:var(--shadow);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);transition:border-color .18s,box-shadow .18s}
form:focus-within{border-color:color-mix(in srgb,var(--accent) 55%,transparent);box-shadow:0 0 0 4px color-mix(in srgb,var(--accent) 12%,transparent),var(--shadow)}
.ico{position:absolute;left:17px;width:18px;height:18px;color:var(--muted);pointer-events:none}
input{flex:1;min-width:0;height:58px;padding:0 98px 0 47px;border:0;outline:0;background:transparent;font:inherit;font-size:15px;color:inherit}
input::placeholder{color:var(--muted);opacity:.7}
form button{position:absolute;right:8px;height:42px;padding:0 19px;border:0;border-radius:12px;background:var(--accent);color:#fff;font:inherit;font-size:13px;font-weight:560;cursor:pointer;transition:background .15s,transform .1s}
form button:hover{background:var(--accent2)}
form button:active{transform:scale(.97)}
.sugg{position:absolute;top:calc(100% + 8px);left:0;right:0;z-index:30;padding:6px;border-radius:15px;background:var(--pop);border:1px solid var(--line);box-shadow:var(--shadow);animation:drop .16s ease both;overflow:hidden}
@keyframes drop{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
.si{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;cursor:pointer}
.si.on{background:var(--hover)}
.si .tag{flex:none;font-size:10px;font-weight:600;letter-spacing:.04em;color:var(--muted);border:1px solid var(--line);border-radius:6px;padding:2px 6px;min-width:36px;text-align:center}
.si .stx{min-width:0;flex:1;display:flex;flex-direction:column;gap:1px}
.si .stx b{font-size:13px;font-weight:540;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.si .stx small{font-size:11px;color:var(--muted);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.si kbd{font:inherit;font-size:10px;color:var(--muted);opacity:.65}
.sec{margin-top:30px;transition:opacity .18s}
main.searching .sec,main.searching footer,main.searching .empty-tip{opacity:0;pointer-events:none}
.sec h2{margin:0 0 11px 4px;font-size:10.5px;font-weight:600;letter-spacing:.1em;color:var(--muted);text-transform:uppercase}
.hgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.htile{position:relative;border-radius:15px;border:1px solid transparent;transition:background .16s,border-color .16s,transform .16s}
.htile:hover{background:var(--hover);border-color:var(--line);transform:translateY(-1px)}
.hmain{display:flex;flex-direction:column;gap:9px;padding:14px 14px 12px;text-decoration:none;color:inherit;min-width:0}
.hmain .mono{width:38px;height:38px;border-radius:12px;font-size:14px}
.hmain b{font-size:13px;font-weight:560;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hmain small{font-size:10.5px;color:var(--muted);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mono{flex:none;display:inline-flex;align-items:center;justify-content:center;width:33px;height:33px;border-radius:10px;font-size:12.5px;font-weight:650;background:hsl(var(--h,212) 72% 95%);color:hsl(var(--h,212) 55% 42%)}
@media(prefers-color-scheme:dark){.mono{background:hsl(var(--h,212) 34% 20%);color:hsl(var(--h,212) 72% 74%)}}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.tile{display:flex;align-items:center;border-radius:14px;border:1px solid transparent;transition:background .15s,border-color .15s}
.tile:hover{background:var(--hover);border-color:var(--line)}
.tmain{flex:1;min-width:0;display:flex;align-items:center;gap:11px;padding:10px 6px 10px 12px;text-decoration:none;color:inherit}
.tx{min-width:0;display:flex;flex-direction:column;gap:2px}
.tx b{font-weight:550;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tx small{font-size:11px;color:var(--muted);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.x{flex:none;width:24px;height:24px;border-radius:7px;border:0;background:transparent;color:var(--muted);cursor:pointer;opacity:0;font-size:15px;line-height:1;display:inline-flex;align-items:center;justify-content:center;transition:opacity .15s,background .15s}
.htile .x{position:absolute;top:8px;right:8px}
.tile:hover .x,.row:hover .x,.htile:hover .x,.x:focus-visible{opacity:.72}
.x:hover{background:var(--hover);opacity:1;color:var(--text)}
.row{display:flex;align-items:center;border-radius:10px;transition:background .15s}
.row:hover{background:var(--hover)}
.rlink{flex:1;min-width:0;display:flex;align-items:center;gap:9px;padding:7px 6px 7px 10px;text-decoration:none;color:inherit}
.dot{flex:none;width:6px;height:6px;border-radius:50%;background:hsl(var(--h,212) 68% 55%);opacity:.75;margin:0 4px}
.row .t{flex:1;min-width:0;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.row .p{font-size:11px;color:var(--muted);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;max-width:42%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.row time{flex:none;font-size:11px;color:var(--muted);opacity:.8}
.empty-tip{margin-top:30px;text-align:center;font-size:12px;color:var(--muted);opacity:.8;line-height:1.7;transition:opacity .18s}
.empty-tip kbd{font:inherit;font-family:ui-monospace,Menlo,monospace;font-size:11px;border:1px solid var(--line);border-bottom-width:2px;border-radius:5px;padding:1px 5px;background:var(--card)}
.modal{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;padding:24px}
.modal[hidden]{display:none!important}
.backdrop{position:absolute;inset:0;background:rgba(15,23,42,.32);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);animation:fade .18s ease both}
@keyframes fade{from{opacity:0}to{opacity:1}}
.sheet{position:relative;width:100%;max-width:560px;max-height:min(84vh,720px);overflow:auto;padding:22px 24px 20px;border-radius:20px;background:var(--pop);border:1px solid var(--line);box-shadow:var(--shadow2);animation:pop .22s cubic-bezier(.2,.8,.2,1) both}
@keyframes pop{from{opacity:0;transform:translateY(10px) scale(.98)}to{opacity:1;transform:none}}
.sheet header{display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:16px}
.eyebrow{font-size:10.5px;font-weight:600;letter-spacing:.12em;color:var(--muted);text-transform:uppercase}
.sheet h2{margin:3px 0 0;font-size:19px;font-weight:620;letter-spacing:-.01em}
.close{width:30px;height:30px;border-radius:9px;border:0;background:transparent;color:var(--muted);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;transition:background .15s,color .15s}
.close:hover{background:var(--hover);color:var(--text)}
.close svg{width:15px;height:15px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round}
.gsec{padding:14px 0;border-top:1px solid var(--line)}
.gsec:first-of-type{border-top:0;padding-top:0}
.gsec h3{margin:0 0 10px;font-size:11px;font-weight:600;letter-spacing:.08em;color:var(--muted);text-transform:uppercase}
.grow{display:flex;align-items:center;gap:10px;padding:7px 9px;border-radius:10px;font-size:12.5px;flex-wrap:wrap}
.grow:hover{background:var(--hover)}
.grow code,.gmuted code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;background:var(--hover);border:1px solid var(--line);padding:2px 7px;border-radius:6px;color:var(--text)}
.grow span{color:var(--muted)}
.grow strong{color:var(--text);font-weight:540;font-family:ui-monospace,Menlo,monospace;font-size:11.5px}
.keys{display:flex;flex-wrap:wrap;gap:9px 16px;font-size:12px;color:var(--muted)}
.keys span{display:inline-flex;align-items:center;gap:6px}
kbd{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10.5px;color:var(--text);background:var(--card);border:1px solid var(--line2);border-bottom-width:2px;border-radius:6px;padding:1px 6px;line-height:1.55}
.pills{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:9px}
.pill{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;padding:4px 11px;border-radius:999px;border:1px solid var(--line)}
.pill::before{content:"";width:5px;height:5px;border-radius:50%;background:currentColor}
.pill.ok{color:#047857;background:rgba(16,185,129,.09);border-color:rgba(16,185,129,.25)}
.pill.no{color:#b42318;background:rgba(239,68,68,.07);border-color:rgba(239,68,68,.22)}
@media(prefers-color-scheme:dark){.pill.ok{color:#34d399}.pill.no{color:#f87171}}
.gmuted{margin:0;font-size:12px;line-height:1.8;color:var(--muted)}
.gfoot{margin:4px 0 0;padding-top:13px;border-top:1px solid var(--line);font-size:11px;color:var(--muted);opacity:.85}
.gclear{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.clear-btn{display:inline-flex;align-items:center;height:30px;padding:0 13px;border-radius:9px;border:1px solid var(--line);background:var(--card);color:var(--text);font:inherit;font-size:12px;cursor:pointer;transition:border-color .15s,color .15s,background .15s}
.clear-btn:hover{border-color:var(--line2)}
.clear-btn.danger{border-color:rgba(239,68,68,.5);color:#e5484d;background:rgba(239,68,68,.08)}
.gclear .gmuted{font-size:11.5px}
.top-actions{display:flex;align-items:center;gap:8px}
@media(max-width:560px){.hgrid{grid-template-columns:repeat(2,minmax(0,1fr))}.grid{grid-template-columns:1fr}body{padding:7vh 16px 48px}}
[hidden]{display:none!important}
</style>
<main>
<div class="topbar">
<div class="brand"><span class="mark">d</span>浏览器</div>
<div class="top-actions">
<button class="help-btn" id="open-guide" type="button"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.5a2.5 2.5 0 014.8.9c0 1.6-2.4 2-2.4 3.6"/><path d="M12 17.2h.01"/></svg>使用说明</button>
</div></div>
<div class="omni">
<form id="f"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/></svg><input id="addr" autofocus autocomplete="off" spellcheck="false" placeholder="搜索或输入网址、IP 或端口，例如 example.com、192.168.1.20:8080、3000"><button type="submit">打开</button></form>
<div id="sugg" class="sugg" hidden></div>
</div>
<div id="home" class="sec" hidden></div>
<div id="bookmarks" class="sec" hidden></div>
<div id="recent" class="sec" hidden></div>
<p id="empty-tip" class="empty-tip" hidden>在任意页面点底部工具条的 <kbd>⌂+</kbd>，即可把当前网页加入首页导航</p>
</main>
<div id="guide" class="modal" hidden>
<div class="backdrop" data-close></div>
<section class="sheet" role="dialog" aria-modal="true" aria-labelledby="gtitle">
<header><div><div class="eyebrow">帮助 · Help</div><h2 id="gtitle">使用说明</h2></div><button class="close" type="button" data-close aria-label="关闭"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>
<section class="gsec"><h3>地址写法</h3>
<div class="grow"><code>3000</code><span>→</span><strong>http://${localHost}:3000</strong></div>
<div class="grow"><code>192.168.1.20:8080</code><span>→</span><strong>http://192.168.1.20:8080</strong></div>
<div class="grow"><code>example.com</code><span>→</span><strong>http://example.com</strong></div>
<div class="grow"><code>https://example.com</code><span>→</span><strong>https://example.com</strong></div>
<div class="grow"><code>https://10.0.0.5:8443</code><span>→</span><strong>https://10.0.0.5:8443</strong></div>
${searchUrl ? `<div class="grow"><code>关键词</code><span>→</span><strong>使用 ${escapeHtml(searchName || '搜索引擎')} 搜索</strong></div>` : ''}
</section>
<section class="gsec"><h3>快捷键与操作</h3>
<div class="keys"><span><kbd>/</kbd>聚焦输入</span><span><kbd>↑</kbd><kbd>↓</kbd>选择联想</span><span><kbd>Enter</kbd>打开</span><span><kbd>Esc</kbd>关闭</span><span><kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd>唤起命令栏</span><span><kbd>☆</kbd>收藏书签</span><span><kbd>⌂+</kbd>添加到首页</span><span><kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd>切换手机版 / 桌面版</span><span>工具条 Dock 的 <kbd>▯</kbd> 按钮切换视图（重新加载）</span></div>
</section>
<section class="gsec"><h3>访问策略</h3>
<div class="pills"><span class="pill ok">允许 · 本机 / 内网 / 公网</span><span class="pill no">拒绝 · 链路本地 / 保留地址</span></div>
<p class="gmuted">本机、内网与公网地址均可访问；为安全起见，链路本地（169.254.x.x）与保留地址不会被访问。</p>
</section>
<section class="gsec"><h3>数据</h3>
<div class="gclear"><button id="clear-data" class="clear-btn" type="button">清除浏览数据</button><span id="clear-hint" class="gmuted">清空最近访问、书签与首页导航</span></div>
</section>
<p class="gfoot">书签与首页仅保存在本机浏览器 · 部分依赖 WebSocket 实时更新的站点可能无法实时刷新</p>
</section>
</div>
<script>window.__DSH_PV__=${JSON.stringify({ base: basePath, se: searchUrl || '', sname: searchName })}</script>
<script src="${assetUrls.common}"></script>
<script src="${assetUrls.start}"></script>`
}

// Mobile view: phone-frame shell page. It embeds the proxied page in a 390x844
// iframe (served from /preview/mf/... with mobile UA) and keeps the address bar
// in sync with the frame's location (history.replaceState), so reload/back/forward
// and the floating toolbar all keep working.
export function shellPageHtml(ui, frameSrc) {
  const { basePath, searchUrl, searchName, assetUrls } = ui
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>浏览器</title>
<style>
:root{color-scheme:light dark;--bg:#eef2f8;--bg2:#dbe5f4;--bezel:#0c0f15;--bezel2:#1a2029;--edge:rgba(15,23,42,.14);--shadow:0 44px 90px -32px rgba(15,23,42,.5),0 12px 28px -14px rgba(15,23,42,.3),inset 0 1px 0 rgba(255,255,255,.07)}
@media(prefers-color-scheme:dark){:root{--bg:#0a0c11;--bg2:#111927;--bezel:#05070a;--bezel2:#121821;--edge:rgba(255,255,255,.08);--shadow:0 52px 100px -32px rgba(0,0,0,.9),0 14px 30px -14px rgba(0,0,0,.65),inset 0 1px 0 rgba(255,255,255,.05)}}
*{box-sizing:border-box}
html,body{height:100%;margin:0;overflow:hidden}
body{font-family:system-ui,-apple-system,"SF Pro Text","PingFang SC","Microsoft YaHei",sans-serif;background-color:var(--bg);background-image:radial-gradient(900px 560px at 50% -10%,var(--bg2),transparent 68%),radial-gradient(620px 440px at 88% 102%,color-mix(in srgb,var(--bg2) 72%,transparent),transparent 70%);background-repeat:no-repeat;-webkit-font-smoothing:antialiased}
.desk{position:fixed;inset:0}
.phone{position:absolute;left:50%;top:calc(50% - 13px);width:406px;height:860px;padding:8px;border-radius:52px;background:linear-gradient(155deg,var(--bezel2),var(--bezel) 40%,var(--bezel));border:1px solid var(--edge);box-shadow:var(--shadow);transform-origin:50% 50%}
.screen{width:100%;height:100%;border-radius:44px;overflow:hidden;background:#fff}
iframe{display:block;width:390px;height:844px;border:0;background:#fff}
</style>
<div class="desk"><div class="phone" id="__dsh_pv_phone"><div class="screen"><iframe id="__dsh_pv_frame" name="__dsh_pv_frame" title="手机版页面" allow="fullscreen; clipboard-read; clipboard-write"></iframe></div></div></div>
<script>window.__DSH_PV__=${JSON.stringify({ base: basePath, mode: 'm', se: searchUrl || '', sname: searchName, src: frameSrc })}</script>
<script src="${assetUrls.common}"></script>
<script src="${assetUrls.toolbar}"></script>
<script src="${assetUrls.shell}"></script>`
}
