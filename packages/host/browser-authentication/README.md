---
description: "Browser Host authentication provider using a launch-token exchange, signed cookies, and Host/Origin trust checks."
kind: "package-reference"
---

# @deepseek-ai/dsh-host-browser-authentication

English | [中文](README.zh.md)

## Summary

`dsh-host-browser-authentication` provides `ctx.webAuthentication` for the shipped Web application. It checks Host, Origin, and Fetch Metadata, exchanges a per-process launch token on `GET /` for an authority-bound signed cookie, and requires that cookie on every protected HTTP or upgrade route. Static assets and other routes remain public only when their owners declare `access: 'public'`.

## Table of Contents

- [Use this package](#use-this-package)
- [Authentication behavior](#authentication-behavior)
- [Further Exploration](#further-exploration)
- [Dev Note](#dev-note)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

-----

<a id="use-this-package"></a>
## Use this package

Compose the credentials provider first, then this provider before authenticated routes become active.

```yaml
- name: '@deepseek-ai/dsh-host-browser-authentication'
  config:
    trustedHosts: []
    cookieMaxAgeDays: 30
```

`trustedHosts` adds canonical `host` or `host:port` authorities beside loopback. Malformed entries fail activation. Port-less entries accept any port; entries with a port match exactly.

-----

<a id="authentication-behavior"></a>
## Authentication behavior

The provider first rejects untrusted Host/Origin evidence with 403. `authenticatedUrl()` adds the process token to the root URL. A valid `GET /?token=...` receives a 303 response, a host-only `HttpOnly; SameSite=Strict` cookie, and a clean `/` location. Other protected requests require a valid cookie and receive 401 when it is absent, malformed, expired, or bound to another authority.

The HMAC secret is the versioned `host-browser-authentication/browser-session` grant in `ctx.credentials`. It is loaded once per activation so request checks are synchronous. This key replaces the former Connection-owned key; upgrading invalidates existing browser cookies once, after which cookies survive ordinary restarts until expiry or secret deletion.

-----

<a id="further-exploration"></a>
## Further Exploration

- [Authentication Service Definition](../authentication/README.md) — provider API.
- [HTTP server](../webserver/README.md) — access declarations and enforcement.
- [Browser token authentication](../../../.agents/notes/implemented/architecture/2026-08-24-browser-token-authentication.md) — identity and cookie security decision.

-----

<a id="dev-note"></a>
## Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>

<a id="model-experience"></a>
## Model Experience

None, as browser authentication adds no model-visible input.

#### KV Cache effect

None.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- **No `Secure` cookie attribute** — the shipped server uses loopback HTTP; plaintext network exposure can disclose the bearer cookie.
- **No logout operation** — clearing site data revokes one browser; deleting the signing record and restarting revokes all browsers.
