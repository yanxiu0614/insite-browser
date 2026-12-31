# Security policy

insite-browser is a proxy that is intentionally able to reach loopback, private-network and public targets for an authenticated user. Security reports are taken seriously, especially anything that breaks the boundaries described below.

## Supported versions

Security fixes are provided for the latest released `0.9.x` version. Please reproduce on the latest commit on `main` when possible.

## Reporting a vulnerability

**Do not open a public issue for a vulnerability.** Use GitHub's private vulnerability reporting:

https://github.com/yanxiu0614/insite-browser/security/advisories/new

Include the affected version and component, the impact, a minimal reproduction and any suggested fix. Do not include real credentials, session cookies or private production data. Maintainers will acknowledge the report and coordinate disclosure through the advisory.

## In scope

- Bypassing the target address policy (SSRF), including reserved/link-local ranges, DNS rebinding or redirect handling.
- Leaking the host application's cookies, Web Storage or same-origin credentials to a proxied target, or proxied pages escaping their target namespace.
- Cross-site scripting in the start page, error page, shell or injected runtime assets.
- Authentication or token-gate bypasses in the standalone launcher (`--token`).
- Path traversal or unintended file access through the asset/route handlers.

## Out of scope / known design properties

- The proxy's core capability: an authenticated user can browse targets reachable by the host machine. Restrict this with DSH authentication, an authenticating reverse proxy, `--token`, `allowedHosts`, `allowedPorts`, `allowPublic: false` or network policy as appropriate.
- Deliberately enabling `--allow-link-local`, `allowLinkLocal: true`, `tlsVerify: false` or a broad `allowedHosts` list weakens the defaults; report only if the documented control itself fails to apply.
- Vulnerabilities in DeepSeek Harness itself, third-party target applications or the user's reverse proxy — report those to their maintainers.
- The documented limitation that WebSocket upgrades are not proxied, and the residual `window.parent` DOM access from a same-origin iframe described in the README's security model.

## Deployment guidance

- In DSH, keep `auth: required` and restrict who can access the DSH origin.
- When running standalone, keep the default `127.0.0.1` bind; if exposing it, put it behind HTTPS and real authentication. `--token` is a lightweight shared-secret gate, not a user management system.
- Set `allowPublic: false` or `allowedHosts` if you only need a fixed set of intranet services.
