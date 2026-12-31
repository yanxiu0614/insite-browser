# Changelog

All notable changes to this project are documented in this file. The format follows
[Keep a Changelog](https://keepachangelog.com/) and the project adheres to
[Semantic Versioning](https://semver.org/). Public versioning starts with the 0.9 preview.

## [0.9.0] - 2026-12-31

First public release — a pre-1.0 preview of insite-browser.

### Added

- **Same-origin path-mirroring proxy**: mirrors any target site under `/preview/<target>/...`, so
  relative links, sub-path pages and in-document anchors resolve as on the real site.
- **Navigation coverage**: HTML/CSS/header rewriting plus a runtime shim for `fetch`, XHR,
  `history.pushState`/`replaceState`, programmatic form submits, `window.open` and dynamic elements
  (including `MutationObserver` fallback for `innerHTML` insertions and SVG anchors); global
  `location.assign`/`replace`/`href=` are patched in served JavaScript, and an import map fixes
  root-absolute module imports.
- **Per-target cookie jars and storage isolation**: namespaced cookies (`__pv<id>_name`), partitioned
  `localStorage`/`sessionStorage`, and a same-origin escape guard that re-anchors absolute URLs
  pointing back at the host origin.
- **Desktop/mobile device views**: cookie-persisted view preference with the same URL, a phone-frame
  shell with mobile UA/viewport, and a Shadow DOM toolbar dock (back/forward/reload/home/address,
  bookmarks, add-to-home, device switch).
- **Start page**: omnibox with suggestions and configurable search, home links, bookmarks, recent
  visits and two-step clear-browsing-data, all stored locally.
- **SSRF-hardened address policy**: every resolved address is checked before connecting, connections
  are pinned to the validated address (DNS-rebinding safe), link-local/cloud-metadata and reserved
  ranges are denied by default, with `allowedHosts` (exact, wildcard suffix, IP, CIDR),
  `allowedPorts`, `allowPrivate`/`allowLinkLocal`/`allowPublic` and `tlsVerify: auto`.
- **Encoding and performance**: GBK/Big5/Shift_JIS transcoding, gzip/deflate/br upstream negotiation,
  streaming passthrough for untouched/large responses, upstream keep-alive pooling and versioned
  immutable client assets.
- **Framework-agnostic core**: `core/index.js` exports `createWebProxy(config)` returning a standard
  `handler(req, res)`; `index.js` is a thin DSH host adapter that registers the authenticated
  `/preview` prefix route, and `client.js` adds a sidebar panel with last-page restore.
- **DSH bundle identity**: `dsh.bundle.patch` (`cordis.patch.yml`), `icon.svg`,
  `locale/{en,zh}.json` with localized plugin detail documents, and GitHub Actions CI on Node 22/24.
- **Standalone launcher**: `bin/serve.mjs` runs the same core on plain Node HTTP with `--port`,
  `--bind`, `--base`, `--token` gating, `--search`, `--deny-public`, `--allow-link-local` and
  `--help` / `-h`.
- **npm distribution**: published as the public package [`insite-browser`](https://www.npmjs.com/package/insite-browser)
  with the `insite-browser` binary, so `npx insite-browser --port 8080` and
  `dsh plugin --profile web add insite-browser` work as zero-install/direct install paths.
- **Documentation and tests**: bilingual READMEs with screenshots, configuration, security model,
  architecture and known limitations; `CONTRIBUTING.md`, `SECURITY.md`, and a 185-assertion behavior
  test suite using real HTTP servers and a Node `vm` sandbox.

### Security

- Target CSP/frame headers are stripped so proxied pages can render inside the host app; the host's
  own routes are untouched.
- The proxy intentionally reaches private networks for authenticated users. Deployments must keep
  DSH `auth: required`, or gate standalone mode with `--token` / an authenticating reverse proxy.

[0.9.0]: https://github.com/yanxiu0614/insite-browser/releases/tag/v0.9.0
