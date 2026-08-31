---
description: "Host HTTP 认证决策与已认证应用启动 URL 的服务定义。"
kind: "package-reference"
---

# @deepseek-ai/dsh-host-authentication

[English](README.md) | 中文

## 概述

`dsh-host-authentication` 定义 `ctx.webAuthentication`，即 webserver 与应用启动器使用的 Host 认证能力。提供方决定受保护请求是放行还是立即响应，并生成应用可打印或打开、用于建立该提供方身份的 URL。此包不包含具体身份机制或传输策略。

## 目录

- [使用此包](#use-this-package)
- [理解 API](#understand-the-api)
- [进一步探索](#further-exploration)
- [开发备注](#dev-note)
- [模型体验](#model-experience)
- [已知限制与延期工作](#known-limitations-and-deferred-work)

-----

<a id="use-this-package"></a>
## 使用此包

在任何插件注册 authenticated webserver 路由前提供一个 `WebAuthentication` 实现。消费者仅在面向操作者发布 URL 时调用 `authenticatedUrl(baseUrl)`；webserver 在 HTTP 与 upgrade 分发时调用 `authenticate(request)`。响应决策提供状态码、响应头和可选 UTF-8 正文，而 Node 响应与 socket 写入归 webserver 所有。

-----

<a id="understand-the-api"></a>
## 理解 API

`WebAuthenticationRequest` 只暴露方法、请求目标与响应头。`WebAuthenticationDecision` 是封闭的 `allow` 或 `respond` 联合。提供方在开始服务请求前完成初始化，因此请求决策保持同步。随附实现是 [`dsh-host-browser-authentication`](../browser-authentication/README.zh.md)。

-----

<a id="further-exploration"></a>
## 进一步探索

- [浏览器认证提供方](../browser-authentication/README.zh.md)——启动 token、cookie、Host 与 Origin 策略。
- [HTTP 服务器](../webserver/README.zh.md)——路由 access 声明与集中执行。
- [认证 seam 决策](../../../.agents/notes/implemented/architecture/2026-08-31-host-authentication-capability.zh.md)——所有权与组合后果。

-----

<a id="dev-note"></a>
## 开发备注

<details>
<summary>维护者的工作上下文——点击展开</summary>

无。

</details>

<a id="model-experience"></a>
## 模型体验

无；此能力控制浏览器传输访问，不增加模型可见输入。

#### KV Cache 影响

无。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

- **每个 context 一个提供方**——组合为该 context 中所有 authenticated 路由选择同一个身份机制。
- **仅 HTTP 响应词汇**——更丰富的交互或 challenge 协议需要后续修订提供方 API。
