# Agent Note: Host authentication capability

Status: implemented

English | [中文](2026-08-31-host-authentication-capability.zh.md)

## Problem

Browser identity, Host/Origin trust, launch URLs, and cookie persistence lived inside `dsh-client-connection`. Other protected HTTP and upgrade routes had to call Connection-specific rejection helpers, while public route ownership remained implicit. Authentication plugins therefore could not replace the identity mechanism without wrapping Connection and reproducing policy across route handlers.

## Decision

Host authentication is a capability seam. `dsh-host-authentication` defines `ctx.webAuthentication.authenticate(request)` and `authenticatedUrl(baseUrl)`. `dsh-host-browser-authentication` provides the shipped launch-token, signed-cookie, Host, Origin, and Fetch-Metadata policy. Connection is only a consumer: it declares its transport routes authenticated and owns no browser credential code.

Every webserver HTTP, upgrade, and fallback registration requires `access: 'public' | 'authenticated'`. Authenticated registration fails when no provider is active. The webserver calls the provider before the handler and writes rejection decisions for both ordinary responses and upgrade sockets. If hot reload removes the provider after registration, dispatch fails closed with 503. Public registration bypasses the provider.

The shipped composition marks root and configured index paths, `/api`, generic RPC channels, and the Remote multiplexed WebSocket authenticated. Static assets, plugin bundles, HMR, and GitHub webhook ingress remain public. `frontend-static` therefore owns authenticated exact index routes plus a public fallback instead of authenticating inside its file handler.

The browser provider owns the credential record at `host-browser-authentication/browser-session`. This intentionally replaces `client-connection/browser-session`: the old cookie-signing secret is not migrated, so the first launch after upgrade requires a fresh startup-URL exchange. Subsequent cookies retain the existing restart and expiry behavior.

## Verification

Provider tests cover trust validation, token exchange, signed-cookie checks, expiry, activation-time secret loading, and invalid durable records. Webserver tests prove authenticated registration requires a provider and a rejection prevents handler dispatch. Connection and Gateway tests assert authenticated route declarations; real WebSocket and frontend compositions prove protected upgrades and index routes while public assets remain reachable.

## Alternatives considered

**Keep authentication helpers on Connection.** This preserves the dependency that forces unrelated route owners to understand the RPC transport and prevents a replacement provider from controlling every protected route.

**Let every route call the provider itself.** Handler-local calls can be omitted, differ between HTTP and upgrade paths, or run after body parsing. Central dispatch gives one fail-closed enforcement point while route owners still choose public versus authenticated access.

**Make authenticated the default.** An omitted field would hide security intent and make public plugin assets depend on default behavior. A required discriminant makes every registration auditable and lets typechecking reject incomplete plugins.

## Consequences

Authentication providers can now be replaced at composition time without modifying Connection, Gateway, or frontend serving. Route authors must make access policy explicit, and protected routes cannot activate before a provider. The webserver now depends on the authentication Service Definition but remains independent of browser credential semantics.

Existing browser sessions are invalidated once because credential ownership changes. The old Connection record may remain unused in the credential store; no compatibility shim reads or migrates it under the pre-release foundation policy.

This note supersedes the package-ownership, helper-call, and credential-key statements in [Browser launch-token authentication](2026-08-24-browser-token-authentication.md), while retaining that note as active authority for the identity and cookie security decisions. It also retains [Browser request trust](2026-07-28-api-browser-trust-boundary.md) as authority for Host, Origin, Fetch-Metadata, and configured-authority semantics. No Agent Note is archived because both earlier records retain future decision value.
