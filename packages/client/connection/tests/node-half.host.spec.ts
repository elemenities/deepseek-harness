/** Node half: authenticated route declarations and RPC HTTP bridging. */

import { EventEmitter } from 'node:events'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Readable } from 'node:stream'
import { Context } from '@deepseek-ai/cordis'
import type { AttachmentStore } from '@deepseek-ai/dsh-attachment'
import type { WebAuthentication } from '@deepseek-ai/dsh-host-authentication'
import type { WebRoute, WebServer, WebUpgradeRoute } from '@deepseek-ai/dsh-host-webserver'
import { describe, expect, it } from 'vitest'
import { API_PATH, RpcId, apply, inject, type ClientRequest, type HostConnectionHandle } from '../src/index.ts'
import { DEFAULT_MAX_REQUEST_BODY_BYTES } from '../src/http-bridge.ts'

function fakeHttpServer(routes: WebRoute[], upgrades: WebUpgradeRoute[]): WebServer {
  return {
    register(route: WebRoute) {
      if (routes.some(candidate => candidate.kind === route.kind && candidate.path === route.path)) {
        throw new Error(`duplicate route ${route.path}`)
      }
      routes.push(route)
      return () => { routes.splice(routes.indexOf(route), 1) }
    },
    registerUpgrade(route: WebUpgradeRoute) {
      upgrades.push(route)
      return () => { upgrades.splice(upgrades.indexOf(route), 1) }
    },
    tapIndex: () => () => {},
    port: 0,
  } as unknown as WebServer
}

function provideAuthentication(ctx: Context): void {
  ctx.provide('webAuthentication', {
    authenticate: () => ({ type: 'allow' }),
    authenticatedUrl: (url: string) => url,
  } as unknown as WebAuthentication)
}

function fakeRequest(url = `${API_PATH}/session.list`): IncomingMessage {
  const request = Readable.from([]) as unknown as IncomingMessage
  Object.assign(request, { url, method: 'GET', headers: {} })
  return request
}

function fakePost(url: string, body: unknown): IncomingMessage {
  const request = Readable.from([Buffer.from(JSON.stringify(body))]) as unknown as IncomingMessage
  Object.assign(request, { url, method: 'POST', headers: { 'content-type': 'application/json' } })
  return request
}

function fakeRawPost(url: string, body: string, contentType?: string): IncomingMessage {
  const request = Readable.from([Buffer.from(body)]) as unknown as IncomingMessage
  Object.assign(request, {
    url,
    method: 'POST',
    headers: contentType === undefined ? {} : { 'content-type': contentType },
  })
  return request
}

function fakeResponse(): {
  readonly response: ServerResponse
  readonly state: { status?: number; headers?: Record<string, string>; body?: string }
} {
  const state: { status?: number; headers?: Record<string, string>; body?: string } = {}
  const chunks: Buffer[] = []
  const response = Object.assign(new EventEmitter(), {
    writableEnded: false,
    writeHead(value: number, headers?: Record<string, string>) {
      state.status = value
      if (headers !== undefined) state.headers = headers
      return this
    },
    write(value: string | Uint8Array) { chunks.push(Buffer.from(value)); return true },
    end(this: { writableEnded: boolean }, value?: string | Uint8Array) {
      if (value !== undefined) chunks.push(Buffer.from(value))
      if (chunks.length > 0) state.body = Buffer.concat(chunks).toString()
      this.writableEnded = true
      return this
    },
  }) as unknown as ServerResponse
  return { response, state }
}

async function mounted(): Promise<{
  readonly routes: WebRoute[]
  readonly upgrades: WebUpgradeRoute[]
  readonly connection: HostConnectionHandle
  readonly dispose: () => Promise<void>
}> {
  const ctx = new Context()
  const routes: WebRoute[] = []
  const upgrades: WebUpgradeRoute[] = []
  provideAuthentication(ctx)
  ctx.provide('webServer', fakeHttpServer(routes, upgrades))
  const fiber = ctx.plugin({ inject: [...inject], apply })
  await fiber.await()
  return {
    routes,
    upgrades,
    connection: ctx.get('connection') as HostConnectionHandle,
    dispose: () => fiber.dispose(),
  }
}

describe('connection node half', () => {
  it('reserves enough default carrier capacity for the 200 MiB image batch', () => {
    expect(DEFAULT_MAX_REQUEST_BODY_BYTES).toBe(300 * 1024 * 1024)
    expect(DEFAULT_MAX_REQUEST_BODY_BYTES).toBeGreaterThan(Math.ceil(200 * 1024 * 1024 * 4 / 3) + 1024 * 1024)
  })

  it('fails loud when the carrier cap cannot hold the configured image batch', async () => {
    const ctx = new Context()
    const routes: WebRoute[] = []
    provideAuthentication(ctx)
    ctx.provide('webServer', fakeHttpServer(routes, []))
    ctx.provide('attachments', {
      imageLimits: { maxMessageImageBytes: 20 * 1024 * 1024 },
    } as AttachmentStore)
    expect(() => { apply(ctx, { maxRequestBodyBytes: 1024 }) })
      .toThrow(/must be at least .* aggregate image limit/u)
    expect(routes).toHaveLength(0)
  })

  it('registers only an authenticated HTTP route and removes it with the fiber', async () => {
    const { routes, upgrades, dispose } = await mounted()
    expect(routes).toHaveLength(1)
    expect(routes[0]).toMatchObject({ kind: 'prefix', access: 'authenticated', path: API_PATH })
    expect(upgrades).toHaveLength(0)
    await dispose()
    expect(routes).toHaveLength(0)
  })

  it('provides a disposable authenticated RPC channel', async () => {
    const { routes, connection, dispose } = await mounted()
    const calls: unknown[] = []
    const remove = connection.rpc.handle('/rpc', async (endpoint, payload) => {
      calls.push({ endpoint, payload })
      return { ok: true, value: { accepted: true } }
    })
    const route = routes.find(candidate => candidate.path === '/rpc')
    expect(route).toMatchObject({ kind: 'prefix', access: 'authenticated' })

    const request: ClientRequest = {
      type: 'client-request',
      rpcId: RpcId('rpc-dedicated'),
      method: 'goals/create',
      payload: { args: { agentId: 'agent-1' } },
    }
    const result = fakeResponse()
    await route!.handler(fakePost('/rpc/goals/create', request), result.response)
    expect(result.state.status).toBe(200)
    expect(JSON.parse(result.state.body ?? '')).toEqual({
      type: 'server-response',
      rpcId: 'rpc-dedicated',
      result: { ok: true, value: { accepted: true } },
    })
    expect(calls).toEqual([{
      endpoint: 'goals/create',
      payload: { args: { agentId: 'agent-1' } },
    }])
    expect(() => connection.rpc.handle('/rpc', async () => ({ ok: true, value: null })))
      .toThrow(/duplicate route/u)
    await remove()
    expect(routes.map(candidate => candidate.path)).toEqual([API_PATH])
    await dispose()
  })

  it('dispatches claimed shared endpoints and withdraws the claim', async () => {
    const { routes, connection, dispose } = await mounted()
    const calls: unknown[] = []
    const remove = connection.rpc.intercept(
      '/api',
      endpoint => endpoint === 'goals/create',
      async (endpoint, payload) => {
        calls.push({ endpoint, payload })
        return { ok: true, value: { accepted: true } }
      },
    )
    const route = routes.find(candidate => candidate.path === API_PATH)!
    const request: ClientRequest = {
      type: 'client-request',
      rpcId: RpcId('rpc-shared'),
      method: 'goals/create',
      payload: { args: { agentId: 'agent-1' } },
    }
    const claimed = fakeResponse()
    await route.handler(fakePost('/api/goals/create', request), claimed.response)
    expect(JSON.parse(claimed.state.body ?? '')).toMatchObject({
      rpcId: 'rpc-shared', result: { ok: true },
    })
    expect(calls).toHaveLength(1)
    await remove()
    const withdrawn = fakeResponse()
    await route.handler(fakePost('/api/goals/create', request), withdrawn.response)
    expect(withdrawn.state.status).toBe(404)
    await dispose()
  })

  it('applies JSON envelope checks to generic channels', async () => {
    const { routes, connection, dispose } = await mounted()
    const remove = connection.rpc.handle('/rpc', async (endpoint) => {
      if (endpoint === 'fail') throw new Error('handler broke')
      return { ok: true, value: null }
    })
    const route = routes.find(candidate => candidate.path === '/rpc')!
    for (const [request, status] of [
      [fakeRequest('/rpc/goals/create'), 404],
      [fakePost('/outside/goals/create', {}), 404],
      [fakePost('/rpc/goals//create', {}), 404],
      [fakeRawPost('/rpc/goals/create', '{}'), 415],
      [fakeRawPost('/rpc/goals/create', '{}', 'text/plain'), 415],
      [fakeRawPost('/rpc/goals/create', '{', 'application/json; charset=utf-8'), 400],
    ] as const) {
      const result = fakeResponse()
      await route.handler(request, result.response)
      expect(result.state.status).toBe(status)
    }
    const mismatch = fakeResponse()
    await route.handler(fakePost('/rpc/goals/create', {
      type: 'client-request', rpcId: 'rpc-bad', method: 'other', payload: {},
    }), mismatch.response)
    expect(JSON.parse(mismatch.state.body ?? '')).toMatchObject({
      rpcId: 'rpc-bad', result: { ok: false, error: { code: 'gateway/bad-request' } },
    })
    const failed = fakeResponse()
    await route.handler(fakePost('/rpc/fail', {
      type: 'client-request', rpcId: 'rpc-fail', method: 'fail', payload: {},
    }), failed.response)
    expect(failed.state).toMatchObject({ status: 500, body: 'handler failure: Error: handler broke' })
    await remove()
    await dispose()
  })
})
