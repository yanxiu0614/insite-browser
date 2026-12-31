# insite-browser

[![CI](https://github.com/yanxiu0614/insite-browser/actions/workflows/ci.yml/badge.svg)](https://github.com/yanxiu0614/insite-browser/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/insite-browser?logo=npm&logoColor=white)](https://www.npmjs.com/package/insite-browser)
[![npm downloads](https://img.shields.io/npm/dm/insite-browser?logo=npm&logoColor=white)](https://www.npmjs.com/package/insite-browser)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Zero dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](#架构)
[![Node.js >= 22](https://img.shields.io/badge/node-%3E%3D22-339933?logo=node.js&logoColor=white)](package.json)
[![DSH plugin](https://img.shields.io/badge/DSH-plugin-4D6BFE)](https://github.com/deepseek-ai/deepseek-harness)

[English](README.md) | 简体中文

**在一个带认证的网页里，浏览你的内网与自托管应用。**

越来越多人把自建系统跑在家里的机器上——仪表盘、Agent、管理后台，绑定在 `127.0.0.1:<port>` 或局域网 IP。insite-browser 解决的是「在外面怎么真正看到它们」：它把任意目标站点镜像到同一个已认证源下的路径前缀里，远程浏览器无需额外隧道、端口或 VPN 就能使用。

同源路径镜像反向代理 · 按目标隔离的 Cookie 会话 · 桌面/手机设备视图 · SSRF 地址策略加固 · **零 npm 依赖**。

![insite-browser 起始页](docs/screenshots/start.png)

## 为什么还要一个 Web 代理？

现有开源代理大致分两类，都不是为这个场景设计的：

- **翻墙/规避审查类代理**关心的是隐藏*访问了什么*，带着 service worker 传输层和出口会话机制——访问自己的 NAS 并不需要这些。
- **流式远程浏览器**（neko、Kasm、商业 RBI）在服务端运行真实浏览器并回传画面——重、受延迟限制，对「让我看一眼自己的仪表盘」而言是杀鸡用牛刀。

insite-browser 是轻量的第三类：**同源路径镜像反向代理 + 运行时 shim**。它只为一件事而生——通过一个已认证页面，从任何地方访问你部署在自己机器上的 Web UI。

```
https://your-host.example/preview/3000/               ->  http://127.0.0.1:3000/
https://your-host.example/preview/192.168.1.20:8080/  ->  http://192.168.1.20:8080/
https://your-host.example/preview/https/nas.lan/      ->  https://nas.lan/
```

## 亮点

- **路径镜像代理**——`/preview/<目标>/...` 原样镜像目标路径，相对链接、子路径页面和文档内锚点与真实站点解析一致；不注入 `<base>`。
- **覆盖浏览器常见导航行为**——服务端改写 HTML/CSS/响应头，配合运行时 shim 处理 `fetch`/XHR/`history.pushState`/`window.open`、动态插入元素、表单提交与锚点点击，也包括运行时由 API 数据生成的链接；全局 `location.assign`/`replace`/`href=` 在服务下发的 JS 文本中做定向修补。
- **按目标隔离的 Cookie 罐**——目标 Cookie 命名空间化（`__pv<id>_name`），目标登录态可保持，宿主自身 Cookie 不外泄上游，也不暴露给页面 JS。
- **同源隔离**——代理页运行在宿主源上：`localStorage`/`sessionStorage` 替换为按目标分区的视图；命名空间 Cookie 对宿主不可见；指向宿主自身源的绝对 URL 会被重新锚定到代理空间。
- **设备视图**——底部工具条里的桌面/手机切换（类似 Chrome 设备模拟）。视图偏好存于 Cookie，不改变 URL；手机模式在手机外框 iframe 中使用移动 UA 与移动视口。
- **起始页**——支持搜索与联想的地址栏、首页导航、书签、最近访问、清除浏览数据，全部本地保存。
- **SSRF 加固**——目标的每一个解析地址都必须通过策略：默认允许回环、内网与公网，拒绝链路本地（含云元数据地址）与保留地址；连接固定到已校验的地址（防 DNS rebinding）。可用 `allowedHosts` / `allowedPorts` / `allowPrivate` / `allowLinkLocal` / `allowPublic` 收紧。
- **字符集与压缩**——GBK/Big5/Shift_JIS 等页面自动转码为 UTF-8；上游按 gzip/deflate/br 协商；无需改写的响应原样透传。
- **零 npm 依赖**——纯 Node 内置模块的小型代码库，纯 ESM、无构建步骤；测试套件包含 185 项断言。

## 快速开始

### 作为 DSH 插件

如果你使用 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)，把 bundle 安装到你的 profile（npm 安装，或直接从 GitHub 安装）：

```sh
dsh plugin --profile web add insite-browser
# 或直接安装 GitHub 仓库
dsh plugin --profile web add github:yanxiu0614/insite-browser
```

重新加载 DSH 后，从左侧栏打开浏览器面板（或访问 DSH 源下的 `/preview/`）。插件在 DSH Web 服务上注册 `/preview` 前缀路由（`auth: required`），直接继承 DSH 自身的登录与远程通道，无需另开端口或隧道；侧边栏面板会在切换会话后恢复上次浏览的页面。

本包是标准 DSH bundle：`dsh.bundle.patch` 注册 `preview-proxy` 路由，`locale/{en,zh}.json` 与 `icon.svg` 提供插件标识与元数据。

### 用 npx 独立运行（无需全局安装）

环境要求：**Node.js >= 22**。`npx` 会把包下载到 npm 缓存并按需运行——不需要全局安装，不向项目写入依赖，也没有构建步骤。

```sh
npx --yes insite-browser --port 8080
```

`--yes` 用于非交互地确认首次下载提示（手动确认时可省略）。如需固定版本：`npx --yes insite-browser@0.9.0 --port 8080`。

打开 `http://localhost:8080/preview/`，输入目标（`3000`、`192.168.1.20:8080`、`nas.lan`…）。常用的 npx 参数：

```sh
npx --yes insite-browser --port 8080 --token s3cret      # 启用令牌门控；?token=... 换取 HttpOnly 会话 Cookie
npx --yes insite-browser --port 8080 --base /browse      # 修改挂载路径
npx --yes insite-browser --port 8080 --deny-public       # 只允许回环/内网目标
npx --yes insite-browser --help                          # 查看全部独立运行参数
```

如果 npm registry 不可用，也可以直接从 GitHub 运行同一个包：

```sh
npx --yes github:yanxiu0614/insite-browser --port 8080
```

或从源码运行：

```sh
git clone https://github.com/yanxiu0614/insite-browser.git
cd insite-browser
node bin/serve.mjs --port 8080
```

独立服务默认只绑定 `127.0.0.1`。**对外暴露前请加 `--token` 或带认证的反向代理**——本工具设计上可以访问内网。

### 作为库使用

核心是与框架无关的 Node 模块：

```js
import http from 'node:http'
import { createWebProxy } from './core/index.js'

const proxy = createWebProxy({ basePath: '/browse' })
http.createServer((req, res) => proxy.handler(req, res)).listen(8080)

// http://localhost:8080/browse/3000/ -> 本机 127.0.0.1:3000 的应用
```

代理挂在哪个源上，就由那个宿主负责访问控制。请把它放在认证之后（反向代理 Basic Auth、SSO 或任何基于会话的登录）。详见[安全模型](#安全模型)。

## 截图

| 浏览中（底部工具条） | 手机外壳 | 错误页 |
|---|---|---|
| ![工具条](docs/screenshots/toolbar.png) | ![手机版](docs/screenshots/mobile.png) | ![错误页](docs/screenshots/error.png) |

## 用法

入口是 `https://<host>/preview/`（独立运行为 `http://localhost:8080/preview/`）。地址栏里可输入目标或搜索关键词，也可以直接拼地址：

| 地址 | 转发到 |
|---|---|
| `/preview/3000/` | `http://127.0.0.1:3000/`（端口简写，目标主机由 `targetHost` 指定） |
| `/preview/192.168.1.20:8080/` | `http://192.168.1.20:8080/`（局域网 IP） |
| `/preview/example.com/` | `http://example.com/`（内网或公网域名） |
| `/preview/https/example.com/` | `https://example.com/` |
| `/preview/http/localhost:3000/` | 显式指定 scheme |

- 域名由运行 insite-browser 的机器使用系统解析器解析（DNS、`/etc/hosts`、mDNS `.local`、内网 DNS）。
- 设备视图保存在 Cookie（`__dsh_browser_mode`）中而不是 URL 里。可在底部 Dock 或按 `Alt+Shift+M` 切换，地址保持不变。
- 键盘：`/` 聚焦地址栏，`↑`/`↓` 选择联想项，`Enter` 打开，`Esc` 关闭；`Alt+Shift+P` 唤出底部工具条。
- 起始页的首页导航、书签与最近访问保存在浏览器本地。

## 配置

DSH 插件配置位于 profile 的 `cordis.patch.yml` 中 `preview-proxy` 行下。全部可选，默认值如下：

```yaml
config:
  basePath: /preview        # 挂载前缀
  targetHost: 127.0.0.1     # <端口> 简写使用的主机
  timeoutMs: 60000          # 等待上游响应头的超时（毫秒）
  allowedPorts: []          # 非空时：所有目标形式只允许这些端口
  allowedHosts: []          # 非空时作为显式白名单：['host', '*.suffix', '1.2.3.4', '10.0.0.0/8']
  allowLoopback: true
  allowPrivate: true
  allowLinkLocal: false
  allowPublic: true         # 设为 false 则只允许回环/内网目标
  tlsVerify: auto           # auto = 公网校验证书、内网自签放行；true/false 强制覆盖
  searchUrl: "https://cn.bing.com/search?q=%s"  # %s 为关键词；空字符串关闭搜索
  maxRewriteBytes: 5242880  # 超过该大小的 HTML/CSS 原样流式透传，不改写
  proxyExternal: navigation # navigation = 导航与外部 http 资源走代理，外部 https 资源直连
                            # all = 全部走代理；off = 只处理同目标 URL
  rewrite: true             # 改写 HTML/CSS/重定向
  injectShim: true          # 注入运行时导航/存储 shim
  injectImportMap: true     # 注入 import map，修正根绝对模块导入
  locationPatch: true       # 对下发的 JS 中全局 location.assign/replace/href= 做文本修补
  toolbar: true             # 注入浮动浏览工具条
  upstreamKeepAlive: true   # 复用上游连接
  log: true                 # 输出上游失败日志
  auth: required            # DSH 路由鉴权
```

## 安全模型

- **目标地址策略**：连接前校验目标的每一个解析地址，并把连接固定到已校验地址；默认拒绝链路本地（含云元数据 `169.254.169.254`）与保留地址。`allowedHosts` 非空时作为显式白名单覆盖范围策略。
- **凭据隔离**：目标 Cookie 按目标命名空间化，只有该命名空间内的 Cookie 会转发给上游；DSH 应用自身 Cookie 绝不会发往目标。Web Storage 按目标分区。
- **同源逃逸守卫**：指向宿主源的绝对 URL 会在 fetch/XHR/EventSource/Worker/sendBeacon/window.open、动态元素与点击拦截中被重新锚定到代理空间。
- **目标响应头**：仅从**目标**响应中剥离 CSP、`X-Frame-Options`、COOP/COEP/CORP、Permissions-Policy，以便注入脚本和在宿主内嵌；宿主自身的路由不受影响。
- **部署责任**：本工具设计上可访问内网。在 DSH 中依赖 DSH 登录态（`auth: required`）；独立运行时默认只绑定回环地址，`--token` 只是轻量门控。对外暴露时应像 frp/Rathole 这类软件一样谨慎：配合 HTTPS 与真正的认证。

## 架构

```
core/
  index.js    createWebProxy()：路由、上游转发管线（keep-alive 连接池、流式透传）
  policy.js   目标解析、SSRF 地址策略、DNS 校验 + 连接 pinning
  rewrite.js  URL/HTML/CSS/JS 改写、字符集转码、location.* JS 文本修补
  cookies.js  按目标命名空间的 Cookie 罐
  pages.js    起始页 / 手机外壳 / 错误页 HTML 构建器
ui/           客户端脚本，经版本化不可变缓存提供：common、shim（运行时）、toolbar、start、shell
index.js      DSH 宿主适配器：把前缀路由注册到 ctx.webServer
client.js     DSH 侧边栏面板（iframe + 恢复上次页面）
bin/serve.mjs 独立 HTTP 启动器（--port / --base / --token / --help …）
test/         行为测试：真实 HTTP 服务 + vm 沙箱中的运行时 shim
```

架构刻意拆成**与框架无关的核心**与轻量**宿主适配器**：`core/` 不依赖 DSH；`index.js` 只有约 30 行，把 `createWebProxy()` 接到 `ctx.webServer.register`；`bin/serve.mjs` 把同一个 handler 挂到普通 Node HTTP 服务上。运行时 shim、工具条、起始页和手机外壳是 `ui/` 下各自独立的源文件，以版本化 immutable 缓存下发。没有转译或打包步骤：发布包就是源码，只使用 Node 内置模块。

## 已知限制

- **不代理 WebSocket 升级**（DSH 路由基于 HTTP 前缀）。开发服务器 HMR 与实时 WebSocket 推送不可用；shim 会给出一次提示而不是静默失败。HTTP 流式响应与 SSE 正常。
- **Worker 内的模块导入**看不到注入的 import map；Worker 脚本 URL 会被修正，但 Worker 内部的根绝对导入不会。
- 外部 JavaScript 中硬编码的绝对 URL（除上述运行时 API 之外）不会被改写。
- **同源 iframe 残余风险**：代理页与 DSH 同源，在侧边栏面板中可访问 `window.parent` DOM。它读不到宿主 HttpOnly Cookie（存储已分区、Cookie 已命名空间化），但彻底修复需要宿主把面板放到独立源，或增加 Origin/CSRF 校验。
- 内网 HTTPS 目标在 `tlsVerify: auto` 下默认允许自签证书，公网目标正常校验证书；可用 `tlsVerify: true/false` 覆盖。
- 手机版是「窄 iframe + 移动 UA」：依赖 `pointer: coarse` 或高熵 UA Client Hints 的站点仍可能按桌面版渲染。
- 内网域名必须能被运行 insite-browser 的机器解析。本工具不提供公网中继或端口转发，只暴露宿主自己可达的目标。

## 测试

```sh
npm test
```

测试启动真实 HTTP 目标服务，并通过模拟的 DSH Web 服务驱动代理，覆盖 URL/CSS/JS 改写、Cookie、字符集转码、压缩、import map、设备视图、SSRF 策略、错误页、流式透传，以及 Node `vm` 沙箱中的运行时 shim。当前结果：**185 passed, 0 failed**。

CI（`.github/workflows/ci.yml`）在 Node 22 与 24 上执行语法检查、插件元数据冒烟测试和完整测试套件。

## 状态与路线图

当前版本：**0.9.0**，首个公开预览版，已发布为 npm 包 [`insite-browser`](https://www.npmjs.com/package/insite-browser)，同时发布在 GitHub。当前可用：HTTP(S) 浏览与较完整的导航覆盖、设备视图、按目标隔离的会话、起始页/书签、SSRF 策略、DSH bundle 插件与侧边栏面板、独立启动器。

计划（大致按顺序）：

- 界面英文本地化（当前界面文案为中文）
- 为独立部署提供 WebSocket 支持（开发服务器 HMR）
- 核心内置的可选认证
- 起始页的 favicon 代理
- 公网中继（低优先级——本工具的目标是你自己的机器）

## 贡献

欢迎提交 Issue 与 Pull Request，请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md)。安全报告请按 [SECURITY.md](SECURITY.md) 私下反馈，不要开公开 Issue。

## 许可证

[MIT](LICENSE) © 2026 yanxiu
