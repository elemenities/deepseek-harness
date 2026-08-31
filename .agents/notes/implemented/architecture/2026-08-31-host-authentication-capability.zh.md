# Agent Note: Host 认证能力

Status: implemented

[English](2026-08-31-host-authentication-capability.md) | 中文

## 问题

浏览器身份、Host/Origin 信任、启动 URL 与 cookie 持久化都位于 `dsh-client-connection` 内。其他受保护 HTTP 与 upgrade route 必须调用 Connection 专用拒绝 helper，而公开 route 所有权保持隐式。认证插件因此无法在不包装 Connection、也不在各 route handler 重复策略的情况下替换身份机制。

## 决策

Host 认证是一个能力 seam。`dsh-host-authentication` 定义 `ctx.webAuthentication.authenticate(request)` 与 `authenticatedUrl(baseUrl)`。`dsh-host-browser-authentication` 提供随附的启动 token、签名 cookie、Host、Origin 与 Fetch-Metadata 策略。Connection 只是消费者：它把传输 route 声明为 authenticated，不拥有浏览器凭据代码。

每条 webserver HTTP、upgrade 与 fallback 注册都必须携带 `access: 'public' | 'authenticated'`。没有活跃提供方时 authenticated 注册失败。webserver 在 handler 前调用提供方，并为普通响应与 upgrade socket 写入拒绝决策。若热重载在注册后移除提供方，分发以 503 关闭。公开注册绕过提供方。

随附组合把根路径与配置 index 路径、`/api`、通用 RPC channel，以及 Remote 多路复用 WebSocket 标记为 authenticated。静态资源、插件 bundle、HMR 与 GitHub webhook ingress 保持 public。因此 `frontend-static` 拥有 authenticated 精确 index route 与公开 fallback，而不是在文件 handler 内认证。

浏览器提供方拥有 `host-browser-authentication/browser-session` 凭据记录。它有意取代 `client-connection/browser-session`：旧 cookie 签名密钥不会迁移，因此升级后的首次启动要求重新交换启动 URL。之后 cookie 保留既有的跨重启与过期行为。

## 验证

提供方测试覆盖信任校验、token 交换、签名 cookie 检查、过期、激活期密钥加载与无效持久记录。webserver 测试证明 authenticated 注册要求提供方，且拒绝会阻止 handler 分发。Connection 与 Gateway 测试断言 authenticated route 声明；真实 WebSocket 与 frontend 组合证明 upgrade 与 index route 受保护，同时公开资产仍可访问。

## 曾考虑的替代方案

**把认证 helper 保留在 Connection 上。** 这会保留迫使无关 route owner 理解 RPC 传输的依赖，也阻止替换提供方控制全部受保护 route。

**让每条 route 自行调用提供方。** handler 本地调用可能遗漏、在 HTTP 与 upgrade 路径间不同，或在解析正文后才运行。集中分发提供一个 fail-closed 执行点，同时 route owner 仍选择 public 或 authenticated access。

**把 authenticated 设为默认值。** 省略字段会隐藏安全意图，并让公开插件资产依赖默认行为。必填判别字段使每条注册可审计，也让 typecheck 拒绝不完整插件。

## 后果

认证提供方现在可以在组合时替换，无需修改 Connection、Gateway 或 frontend 服务。route 作者必须显式写出 access 策略，受保护 route 不能在提供方之前激活。webserver 现在依赖认证服务定义，但仍独立于浏览器凭据语义。

由于凭据所有权变化，现有浏览器会话会一次性失效。旧 Connection 记录可能继续作为未使用数据留在凭据存储中；预发布 foundation 策略下没有兼容 shim 读取或迁移它。

本说明取代[浏览器启动令牌认证](2026-08-24-browser-token-authentication.zh.md)中的包所有权、helper 调用与凭据键陈述，同时保留该说明作为身份与 cookie 安全决策的有效权威。它也保留[浏览器请求信任](2026-07-28-api-browser-trust-boundary.zh.md)作为 Host、Origin、Fetch-Metadata 与配置 authority 语义的权威。没有 Agent Note 被归档，因为两份既有记录都保有未来决策价值。
