# insite-browser

[![CI](https://github.com/yanxiu0614/insite-browser/actions/workflows/ci.yml/badge.svg)](https://github.com/yanxiu0614/insite-browser/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/insite-browser?logo=npm&logoColor=white)](https://www.npmjs.com/package/insite-browser)
[![npm downloads](https://img.shields.io/npm/dm/insite-browser?logo=npm&logoColor=white)](https://www.npmjs.com/package/insite-browser)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Zero dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](#architecture)
[![Node.js >= 22](https://img.shields.io/badge/node-%3E%3D22-339933?logo=node.js&logoColor=white)](package.json)
[![DSH plugin](https://img.shields.io/badge/DSH-plugin-4D6BFE)](https://github.com/deepseek-ai/deepseek-harness)

English | [简体中文](README.zh-CN.md)

**Browse your intranet and self-hosted apps through a single authenticated web page.**

With vibe coding, more and more people run self-built systems on home machines — dashboards, agents, admin panels bound to `127.0.0.1:<port>` or a LAN IP. insite-browser solves the "how do I actually *look at* them from outside" problem: it mirrors any target site under a path prefix of one authenticated origin, so a remote browser can use them with **no extra tunnel, no extra port, no VPN**.

Same-origin path-mirroring proxy · per-target cookie jars · desktop/mobile device views · SSRF-hardened address policy · **zero npm dependencies**.

![insite-browser start page](docs/screenshots/start.png)

## Why another web proxy?

Existing open-source proxies mostly fall into two camps, and neither targets this use case:

- **Censorship-evasion proxies** optimize for hiding *what* you visit. They come with service-worker transports and session-exit plumbing you don't need to reach your own NAS.
- **Streaming browsers** (neko, Kasm, commercial RBI) run a real browser server-side and stream pixels — heavy, latency-bound, and overkill for "let me see my dashboard".

insite-browser is the lightweight third option: a **same-origin path-mirroring reverse proxy** with a runtime shim. It was built for one job — reach the web UIs you deployed on your own machine, from anywhere, through one authenticated page.

```
https://your-host.example/preview/3000/               ->  http://127.0.0.1:3000/
https://your-host.example/preview/192.168.1.20:8080/  ->  http://192.168.1.20:8080/
https://your-host.example/preview/https/nas.lan/      ->  https://nas.lan/
```

## Features

- **Path-mirroring proxy** — `/preview/<target>/...` mirrors the target path exactly, so relative links, sub-path pages and in-document anchors resolve like the real site. No `<base>` injection.
- **Browser-like navigation coverage** — server-side rewriting of HTML/CSS/headers plus a runtime shim covering `fetch`/XHR/`history.pushState`/`window.open`, dynamically inserted elements, form submissions and anchor clicks — including links generated at runtime from API data. Global `location.assign`/`replace`/`href=` are patched in served JavaScript.
- **Per-target cookie jars** — target cookies are namespaced (`__pv<id>_name`); target login sessions survive while the host's own cookies never leak upstream or into page JS.
- **Same-origin isolation** — proxied pages run on the host origin, so `localStorage`/`sessionStorage` are replaced with per-target partitioned views, namespaced cookies are invisible to the host, and absolute URLs pointing back at the host origin are re-anchored into the proxy space.
- **Device views** — a desktop/mobile toggle in the bottom toolbar (like Chrome device emulation). The view is cookie-persisted, keeps the same URL, and the mobile shell sends a mobile UA in a phone-frame viewport.
- **Start page** — omnibox with suggestions, bookmarks, "add to home", recent visits and clear-browsing-data, all persisted locally.
- **SSRF hardening** — every resolved address of a target must pass the address policy. Loopback, private and public addresses are allowed by default; link-local (including cloud-metadata endpoints) and reserved ranges are denied, and the connection is pinned to the validated address (DNS-rebinding safe). Tighten with `allowedHosts` / `allowedPorts` / `allowPrivate` / `allowLinkLocal` / `allowPublic`.
- **Charset & compression** — GBK/Big5/Shift_JIS pages are transcoded to UTF-8; gzip/deflate/br are negotiated upstream; untouched responses pass through byte-identical.
- **Zero npm dependencies** — a small codebase on Node built-ins with a plain ESM entry point and no build step. The test suite runs 185 assertions.

## Quick start

### As a DSH plugin

If you use [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness), install the bundle into your profile from npm (or directly from GitHub):

```sh
dsh plugin --profile web add insite-browser
# or install the repository directly
dsh plugin --profile web add github:yanxiu0614/insite-browser
```

Then reload DSH and open the browser panel from the sidebar (or visit `/preview/` on your DSH origin). The plugin registers a `/preview` prefix route on the DSH web server with `auth: required`, inheriting DSH's own login and remote access — no extra tunnel or port. It also ships a sidebar panel that restores your last browsed page across session switches.

The package is a regular DSH bundle: `dsh.bundle.patch` registers the `preview-proxy` route, and `locale/{en,zh}.json` plus `icon.svg` provide the plugin identity.

### Run standalone with npx (no global install)

Requirements: **Node.js >= 22**. `npx` downloads the package into the npm cache and runs it on demand — no global install, no project dependencies, no build step.

```sh
npx --yes insite-browser --port 8080
```

`--yes` accepts the first-run download prompt non-interactively (omit it to confirm manually). To pin the release, use `npx --yes insite-browser@0.9.0 --port 8080`.

Open `http://localhost:8080/preview/` and type a target (`3000`, `192.168.1.20:8080`, `nas.lan`...). Common npx options:

```sh
npx --yes insite-browser --port 8080 --token s3cret      # require a token; ?token=... sets an HttpOnly session cookie
npx --yes insite-browser --port 8080 --base /browse      # change the mount path
npx --yes insite-browser --port 8080 --deny-public       # only allow loopback/private targets
npx --yes insite-browser --help                          # all standalone flags
```

If the npm registry is unavailable, run the same package straight from GitHub:

```sh
npx --yes github:yanxiu0614/insite-browser --port 8080
```

Or from a checkout:

```sh
git clone https://github.com/yanxiu0614/insite-browser.git
cd insite-browser
node bin/serve.mjs --port 8080
```

The standalone server binds `127.0.0.1` by default. **Gate it with `--token` or an authenticating reverse proxy before exposing it** — the proxy reaches private networks by design.

### As a library

The core is a framework-agnostic Node module:

```js
import http from 'node:http'
import { createWebProxy } from './core/index.js'

const proxy = createWebProxy({ basePath: '/browse' })
http.createServer((req, res) => proxy.handler(req, res)).listen(8080)

// http://localhost:8080/browse/3000/ -> your app on 127.0.0.1:3000
```

The proxy serves whatever origin it is mounted on and relies on the host to gate access. Put it behind authentication (reverse-proxy basic auth, SSO, anything session-based). See [Security model](#security-model).

## Screenshots

| Browsing (toolbar dock) | Mobile shell | Error page |
|---|---|---|
| ![Toolbar dock](docs/screenshots/toolbar.png) | ![Mobile shell](docs/screenshots/mobile.png) | ![Error page](docs/screenshots/error.png) |

## Usage

The entry is `https://<host>/preview/` (or `http://localhost:8080/preview/` standalone). Type a target or a search query in the omnibox. Targets can also be entered directly:

| Address | Proxies to |
|---|---|
| `/preview/3000/` | `http://127.0.0.1:3000/` (port shorthand, default `targetHost`) |
| `/preview/192.168.1.20:8080/` | `http://192.168.1.20:8080/` (LAN IP) |
| `/preview/example.com/` | `http://example.com/` (domain on LAN or public internet) |
| `/preview/https/example.com/` | `https://example.com/` |
| `/preview/http/localhost:3000/` | explicit scheme |

- Domain names resolve through the host's system resolver (DNS, `/etc/hosts`, mDNS `.local`, intranet DNS).
- The device view lives in a cookie (`__dsh_browser_mode`), not in the URL. Toggle it from the bottom dock or with `Alt+Shift+M`; the address stays the same.
- Keyboard: `/` focuses the omnibox, `↑`/`↓` select suggestions, `Enter` opens, `Esc` closes; `Alt+Shift+P` reveals the browsing dock.
- The start page's bookmarks, home links and recent visits are stored locally in the browser.

## Configuration

DSH plugin configuration lives in the profile's `cordis.patch.yml` under the `preview-proxy` row. All options are optional; defaults are shown:

```yaml
config:
  basePath: /preview        # mount prefix
  targetHost: 127.0.0.1     # host used by <port> shorthand
  timeoutMs: 60000          # wait for upstream response headers (ms)
  allowedPorts: []          # non-empty: only these ports for every target form
  allowedHosts: []          # non-empty: explicit allowlist ['host', '*.suffix', '1.2.3.4', '10.0.0.0/8']
  allowLoopback: true
  allowPrivate: true
  allowLinkLocal: false
  allowPublic: true         # set false to restrict to loopback/private targets
  tlsVerify: auto           # auto = verify public targets, allow private self-signed; true/false override
  searchUrl: "https://cn.bing.com/search?q=%s"  # %s is the query; empty string disables search
  maxRewriteBytes: 5242880  # larger HTML/CSS streams through untouched
  proxyExternal: navigation # navigation = proxy navigations + external http resources, external https resources direct
                            # all = proxy everything, off = only same-target URLs
  rewrite: true             # rewrite HTML/CSS/redirects
  injectShim: true          # inject runtime navigation/storage shim
  injectImportMap: true     # inject import map fix for absolute module imports
  locationPatch: true       # patch global location.assign/replace/href= in served JS
  toolbar: true             # inject floating browsing dock
  upstreamKeepAlive: true   # reuse upstream connections
  log: true                 # log upstream failures
  auth: required            # DSH route authentication
```

## Security model

- **Target address policy**: every resolved address of a target is validated before connecting, and the connection is pinned to the validated address. Link-local ranges (including cloud metadata `169.254.169.254`) and reserved ranges are denied by default. `allowedHosts` overrides the range policy as an explicit allowlist.
- **Credential isolation**: target cookies are namespaced and only cookies in the target's namespace are forwarded upstream; the DSH app's own cookies are never sent to targets. Web Storage is partitioned per target.
- **Same-origin escape guard**: absolute URLs pointing at the host origin are re-anchored into the proxy space across fetch/XHR/EventSource/Worker/sendBeacon/window.open, dynamic elements and click interception.
- **Target response headers**: CSP, `X-Frame-Options`, COOP/COEP/CORP and Permissions-Policy are stripped from **target** responses so injected scripts and embedding in the host app work. The host origin's own routes are untouched.
- **Deployment responsibility**: the proxy reaches private networks by design. In DSH it relies on DSH authentication (`auth: required`); standalone it defaults to loopback and offers only a lightweight `--token` gate. Treat it like frp/Rathole-class software: powerful, and meant to be gated with HTTPS and real authentication when exposed.

## Architecture

```
core/
  index.js    createWebProxy(): routes, upstream pipeline (keep-alive pool, streaming passthrough)
  policy.js   target parsing, SSRF address policy, DNS validation + connection pinning
  rewrite.js  URL/HTML/CSS/JS rewriting, charset transcoding, location.* JS patching
  cookies.js  per-target namespaced cookie jars
  pages.js    start page / mobile shell / error page builders
ui/           client scripts, served as versioned immutable assets:
              common, shim (runtime), toolbar, start, shell
index.js      DSH host adapter: registers the prefix route on ctx.webServer
client.js     DSH sidebar panel (iframe + last-page restore)
bin/serve.mjs standalone HTTP launcher (--port / --base / --token / --help ...)
test/         behavior tests: real HTTP servers + runtime shim in a vm sandbox
```

The architecture is deliberately split into a **framework-agnostic core** and thin **host adapters**. `core/` has no dependency on DSH; `index.js` is only about 30 lines wiring `createWebProxy()` into `ctx.webServer.register`, and `bin/serve.mjs` mounts the same handler on a plain Node HTTP server. The browser runtime shim, toolbar, start page and mobile shell are separate source files under `ui/`, served with versioned immutable caching. There is no transpile or bundling step: the published package is the source, on Node built-ins only.

## Known limitations

- **WebSocket upgrades are not proxied** (the DSH route is prefix-based over HTTP). Dev-server HMR and live WebSocket feeds are unavailable; the shim shows a one-time notice instead of failing silently. HTTP streaming and SSE work.
- **Worker module imports** do not see the injected import map; worker script URLs are fixed, but root-absolute imports inside a worker are not.
- Absolute URLs hard-coded in external JavaScript beyond the runtime APIs above are not rewritten.
- **Same-origin iframe residual risk**: a proxied page shares the DSH origin and can access `window.parent` DOM in the sidebar panel. It cannot read the host's HttpOnly cookies (storage is partitioned and cookies namespaced), but a complete fix needs a separate origin or host-side Origin/CSRF checks.
- Private HTTPS targets use `tlsVerify: auto` and allow self-signed certificates by default; public targets are verified. Use `tlsVerify: true/false` to override.
- The mobile view is a narrow iframe with a mobile UA; sites that require `pointer: coarse` or high-entropy UA Client Hints may still render the desktop variant.
- Intranet DNS names must be resolvable by the machine running insite-browser. The proxy does not provide a public relay or port forwarding; it exposes targets that the host itself can reach.

## Testing

```sh
npm test
```

The suite starts real HTTP target servers and exercises the proxy through a mock DSH web server: URL/CSS/JS rewriting, cookies, charset transcoding, compression, import maps, device views, SSRF policy, error pages, streaming passthrough and the runtime shim in a Node `vm` sandbox. Current result: **185 passed, 0 failed**.

CI (`.github/workflows/ci.yml`) runs syntax checks, a plugin metadata smoke test and the full suite on Node 22 and 24.

## Status & roadmap

Current release: **0.9.0**, the first public preview, available as the npm package [`insite-browser`](https://www.npmjs.com/package/insite-browser) and on GitHub. Working today: HTTP(S) browsing with broad navigation coverage, device views, per-target sessions, start page/bookmarks, SSRF policy, DSH bundle plugin and sidebar panel, standalone launcher.

Planned, roughly in order:

- English interface localization (the UI copy is currently Chinese)
- WebSocket support for standalone deployments (dev-server HMR)
- optional built-in authentication for the core
- favicon proxying for the start page
- public-internet relay (low priority — the job here is your own machines)

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). For security reports, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## License

[MIT](LICENSE) © 2026 yanxiu
