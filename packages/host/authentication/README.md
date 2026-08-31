---
description: "Service Definition for Host HTTP authentication decisions and authenticated application launch URLs."
kind: "package-reference"
---

# @deepseek-ai/dsh-host-authentication

English | [中文](README.zh.md)

## Summary

`dsh-host-authentication` defines `ctx.webAuthentication`, the Host authentication capability used by the webserver and application launchers. A provider decides whether a protected request is admitted or answered immediately, and produces the URL an application may print or open to establish the provider's identity. The package contains no identity mechanism or transport policy.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the API](#understand-the-api)
- [Further Exploration](#further-exploration)
- [Dev Note](#dev-note)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

-----

<a id="use-this-package"></a>
## Use this package

Provide one `WebAuthentication` implementation before any plugin registers an authenticated webserver route. Consumers call `authenticatedUrl(baseUrl)` only for operator-facing URL publication; the webserver calls `authenticate(request)` for HTTP and upgrade dispatch. A response decision supplies status, headers, and an optional UTF-8 body while the webserver owns Node response and socket writes.

-----

<a id="understand-the-api"></a>
## Understand the API

`WebAuthenticationRequest` exposes only method, request target, and headers. `WebAuthenticationDecision` is a closed `allow` or `respond` union. Providers finish initialization before serving requests, so request decisions remain synchronous. The shipped implementation is [`dsh-host-browser-authentication`](../browser-authentication/README.md).

-----

<a id="further-exploration"></a>
## Further Exploration

- [Browser authentication provider](../browser-authentication/README.md) — launch-token, cookie, Host, and Origin policy.
- [HTTP server](../webserver/README.md) — route access declarations and centralized enforcement.
- [Authentication seam decision](../../../.agents/notes/implemented/architecture/2026-08-31-host-authentication-capability.md) — ownership and composition consequences.

-----

<a id="dev-note"></a>
## Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>

<a id="model-experience"></a>
## Model Experience

None, as this capability controls browser transport access and adds no model-visible input.

#### KV Cache effect

None.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- **One provider per context** — compositions select one identity mechanism for all authenticated routes in that context.
- **HTTP response vocabulary only** — richer interaction or challenge protocols require another provider API revision.
