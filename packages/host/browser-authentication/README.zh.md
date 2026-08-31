---
description: "使用启动 token 交换、签名 cookie 与 Host/Origin 信任检查的浏览器 Host 认证提供方。"
kind: "package-reference"
---

# @deepseek-ai/dsh-host-browser-authentication

[English](README.md) | 中文

## 概述

`dsh-host-browser-authentication` 为随附 Web 应用提供 `ctx.webAuthentication`。它检查 Host、Origin 与 Fetch Metadata，在 `GET /` 上把每进程启动 token 交换为绑定 authority 的签名 cookie，并要求每条受保护 HTTP 或 upgrade 路由携带该 cookie。静态资源与其他路由只有在所有者声明 `access: 'public'` 时才保持公开。

## 目录

- [使用此包](#use-this-package)
- [认证行为](#authentication-behavior)
- [进一步探索](#further-exploration)
- [开发备注](#dev-note)
- [模型体验](#model-experience)
- [已知限制与延期工作](#known-limitations-and-deferred-work)

-----

<a id="use-this-package"></a>
## 使用此包

先组合 credentials 提供方，再在 authenticated 路由激活前组合此提供方。

```yaml
- name: '@deepseek-ai/dsh-host-browser-authentication'
  config:
    trustedHosts: []
    cookieMaxAgeDays: 30
```

`trustedHosts` 在 loopback 之外增加规范的 `host` 或 `host:port` authority。畸形条目会让激活失败。不带端口的条目接受任意端口；带端口条目精确匹配。

-----

<a id="authentication-behavior"></a>
## 认证行为

提供方先以 403 拒绝不可信 Host/Origin 证据。`authenticatedUrl()` 把进程 token 加到根 URL。有效的 `GET /?token=...` 得到 303 响应、host-only 的 `HttpOnly; SameSite=Strict` cookie，以及干净的 `/` location。其他受保护请求必须携带有效 cookie；缺失、畸形、过期或绑定到其他 authority 时得到 401。

HMAC 密钥是 `ctx.credentials` 中带版本的 `host-browser-authentication/browser-session` grant。每次激活只加载一次，因此请求检查保持同步。此键取代原 Connection 所有的键；升级会一次性使现有浏览器 cookie 失效，之后 cookie 会跨普通重启存续，直到过期或密钥被删除。

-----

<a id="further-exploration"></a>
## 进一步探索

- [认证服务定义](../authentication/README.zh.md)——提供方 API。
- [HTTP 服务器](../webserver/README.zh.md)——access 声明与执行。
- [浏览器 token 认证](../../../.agents/notes/implemented/architecture/2026-08-24-browser-token-authentication.zh.md)——身份与 cookie 安全决策。

-----

<a id="dev-note"></a>
## 开发备注

<details>
<summary>维护者的工作上下文——点击展开</summary>

无。

</details>

<a id="model-experience"></a>
## 模型体验

无；浏览器认证不增加模型可见输入。

#### KV Cache 影响

无。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

- **没有 `Secure` cookie 属性**——随附服务器使用 loopback HTTP；明文网络暴露可能泄露 bearer cookie。
- **没有 logout 操作**——清除站点数据撤销一个浏览器；删除签名记录并重启会撤销所有浏览器。
