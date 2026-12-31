# Contributing to insite-browser

Thanks for your interest in improving insite-browser. Issues and pull requests are welcome.

## Reporting issues

- Use [GitHub Issues](https://github.com/yanxiu0614/insite-browser/issues) for bugs and feature requests.
- Include the insite-browser version, Node.js version, whether you run it as a DSH plugin or standalone, and the smallest reproduction you can share (target URL shape, expected behavior, actual behavior, relevant log lines).
- Sanitize logs and screenshots: never paste tokens, session cookies, private hostnames/IPs or internal screenshots into a public issue.
- Report security vulnerabilities privately as described in [SECURITY.md](SECURITY.md), not in a public issue.

## Development

Requirements: Node.js 22 or newer (CI runs Node 22 and 24) and npm. There are **no runtime dependencies and no build step** — `npm install` is not needed.

```sh
git clone https://github.com/yanxiu0614/insite-browser.git
cd insite-browser
npm test                                   # 185 assertions against real local HTTP servers
node --check index.js && node --check client.js
node bin/serve.mjs --port 8080 --token dev # manual smoke test at http://localhost:8080/preview/
```

The tests cover the proxy core and the runtime shim in a Node `vm` sandbox. When changing UI behavior, also smoke-test the start page, toolbar dock and mobile view in a real browser, and note what you verified in the pull request.

## Pull requests

- Keep each pull request focused on one change; add or update tests for behavior changes.
- Preserve the zero-dependency, no-build design and the framework-agnostic `core/` boundary (host wiring belongs in `index.js` or `bin/serve.mjs`).
- When behavior, flags or configuration change, update both `README.md` and `README.zh-CN.md`, plus `CHANGELOG.md` for user-visible changes.
- Do not commit local identifiers, credentials, DSH profile state, generated screenshots containing private data or the ignored `*.miora` files.
- By contributing, you agree that your contribution is licensed under the project's MIT license.
