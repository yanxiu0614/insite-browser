// dsh host-plugin adapter for the same-origin web proxy core (./core).
// The whole proxy capability lives in core/ as a framework-agnostic Node module;
// this file only wires it into dsh's plugin API (webServer prefix route).
//
// What users get: a remote browser on the dsh web origin. A browser can view
// loopback services on this machine (127.0.0.1:<port>), intranet hosts
// (192.168.x.x / 10.x.x.x / 172.16.x.x / LAN HTTPS) AND public internet sites,
// with per-target cookie jars, URL rewriting and desktop/mobile device views.
//
// Mount point: registers a prefix route on ctx.webServer (default /preview). The
// dsh web app is already reachable remotely via its public tunnel, so any route
// here is reachable remotely with NO extra tunnel/port.
//
// Target forms (browser-like address, typed after /preview/):
//   /preview/<port>/                     -> http://127.0.0.1:<port>
//   /preview/<host>[:<port>]/            -> http://<host>[:<port>]
//   /preview/https/<host>[:<port>]/      -> https://<host>[:<port>]
//   /preview/[http|https]/<host[:port]>/ -> explicit scheme
//
// Config: see core/index.js createWebProxy() plus this adapter's `auth`.
//
// Known limits:
//  - WebSocket / dev-server HMR upgrades are NOT proxied (dsh upgrade routes are
//    exact-path only). Pages still render; HTTP streaming/SSE works.
//  - Worker scripts inherit the rewritten URL but not the shim inside the worker.
import { createWebProxy } from './core/index.js'

export { policyFromConfig, resolveTarget, ipScope } from './core/policy.js'

export const name = 'preview-proxy'
export const inject = ['webServer']

export function apply(ctx, config = {}) {
  const proxy = createWebProxy(config)
  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: proxy.basePath,
    auth: config.auth || 'required',
    handler: proxy.handler,
  }), 'preview-proxy: route')
}
