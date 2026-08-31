/** Browser launch-token and persistent-cookie provider behavior. */

import { createHmac } from 'node:crypto'
import { Context } from '@deepseek-ai/cordis'
import type { CredentialProvider } from '@deepseek-ai/dsh-credentials'
import type { WebAuthenticationRequest } from '@deepseek-ai/dsh-host-authentication'
import { afterEach, describe, expect, it, vi } from 'vitest'
import BrowserAuthentication from '../src/index.ts'
import { RecordCredentials } from './browser-credentials.ts'

interface MountedAuthentication {
  readonly auth: BrowserAuthentication
  readonly ctx: Context
  readonly dispose: () => Promise<void>
}

async function mounted(
  store = new RecordCredentials(),
  config: { cookieMaxAgeDays?: number; trustedHosts?: string[] } = {},
  ctx = new Context(),
): Promise<MountedAuthentication> {
  if (ctx.get('credentials') === undefined) {
    ctx.provide('credentials', store as unknown as CredentialProvider)
  }
  const fiber = ctx.plugin(BrowserAuthentication, config)
  await fiber.await()
  return {
    auth: ctx.get('webAuthentication') as BrowserAuthentication,
    ctx,
    dispose: () => fiber.dispose(),
  }
}

function request(url: string, authority = '127.0.0.1:3080', init?: {
  readonly cookie?: string
  readonly method?: string
}): WebAuthenticationRequest {
  return {
    method: init?.method ?? 'GET',
    url,
    headers: {
      host: authority,
      ...init?.cookie === undefined ? {} : { cookie: init.cookie },
    },
  }
}

function exchange(
  auth: BrowserAuthentication,
  authority = '127.0.0.1:3080',
): { readonly cookie: string; readonly launchUrl: string } {
  const launchUrl = auth.authenticatedUrl(`http://${authority}`)
  const target = new URL(launchUrl)
  const decision = auth.authenticate(request(`${target.pathname}${target.search}`, authority))
  expect(decision).toMatchObject({
    type: 'respond',
    status: 303,
    headers: {
      'cache-control': 'no-store',
      'location': '/',
      'referrer-policy': 'no-referrer',
    },
  })
  if (decision.type !== 'respond') throw new Error('token exchange was admitted')
  const setCookie = decision.headers?.['set-cookie']
  if (setCookie === undefined) throw new Error('token exchange did not set a cookie')
  return { cookie: setCookie.split(';', 1)[0]!, launchUrl }
}

function isAllowed(auth: BrowserAuthentication, candidate: WebAuthenticationRequest): boolean {
  return auth.authenticate(candidate).type === 'allow'
}

function signedCookie(store: RecordCredentials, name: string, payload: unknown): string {
  const body = typeof payload === 'string'
    ? Buffer.from(payload, 'utf8').toString('base64url')
    : Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const record = store.record
  if (record?.kind !== 'grant' || typeof record.payload !== 'object' || record.payload === null) {
    throw new Error('test credential store has no signing secret')
  }
  const secret: unknown = Reflect.get(record.payload, 'secret')
  if (typeof secret !== 'string') throw new Error('test credential record has no string secret')
  const signature = createHmac('sha256', Buffer.from(secret, 'base64url')).update(body).digest('base64url')
  return `${name}=v1.${body}.${signature}`
}

afterEach(() => {
  vi.useRealTimers()
})

describe('BrowserAuthentication', () => {
  it('mints one process token and an authority-bound persistent cookie', async () => {
    const store = new RecordCredentials()
    const first = await mounted(store)
    const login = exchange(first.auth)
    expect(login.cookie).toBeTruthy()
    expect(isAllowed(first.auth, request('/', '127.0.0.1:3080', { cookie: login.cookie }))).toBe(true)
    expect(isAllowed(first.auth, {
      headers: new Headers({ host: '127.0.0.1:3080', cookie: login.cookie }),
    })).toBe(true)
    expect(isAllowed(first.auth, request('/', 'localhost:3080', { cookie: login.cookie }))).toBe(false)

    await first.dispose()
    const reloaded = await mounted(store, {}, first.ctx)
    expect(reloaded.auth.authenticatedUrl('http://127.0.0.1:3080')).toBe(login.launchUrl)
    expect(isAllowed(reloaded.auth, request('/', '127.0.0.1:3080', { cookie: login.cookie }))).toBe(true)

    const restarted = await mounted(store)
    expect(restarted.auth.authenticatedUrl('http://127.0.0.1:3080')).not.toBe(login.launchUrl)
    expect(isAllowed(restarted.auth, request('/', '127.0.0.1:3080', { cookie: login.cookie }))).toBe(true)
    await reloaded.dispose()
    await restarted.dispose()
  })

  it('returns one no-store response for every unauthenticated request', async () => {
    const loaded = await mounted()
    for (const candidate of [
      request('/'),
      request('/?token=wrong'),
      request('/?token=wrong&token=again'),
      request('/index.html?token=wrong'),
      request(loaded.auth.authenticatedUrl('http://127.0.0.1:3080'), '127.0.0.1:3080', { method: 'HEAD' }),
    ]) {
      const decision = loaded.auth.authenticate(candidate)
      expect(decision).toMatchObject({
        type: 'respond',
        status: 401,
        headers: {
          'cache-control': 'no-store',
          'content-type': 'text/plain; charset=utf-8',
        },
      })
      if (decision.type !== 'respond') throw new Error('unauthenticated request was admitted')
      expect(decision.body).toBe(candidate.method === 'HEAD'
        ? undefined
        : 'dsh web authentication required; reopen the URL printed by dsh web.\n')
    }
    await loaded.dispose()
  })

  it('rejects tampering, expiry, future issuance, and overlong lifetimes', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-24T00:00:00.000Z'))
    const store = new RecordCredentials()
    const loaded = await mounted(store)
    const { cookie } = exchange(loaded.auth)
    const [name, value] = cookie.split('=') as [string, string]
    for (const invalid of [
      `${name}=broken`,
      `${name}=${value.slice(0, -1)}x`,
      signedCookie(store, name, 'not json'),
      signedCookie(store, name, null),
      signedCookie(store, name, {
        version: 2, authority: '127.0.0.1:3080', issuedAt: Date.now(), expiresAt: Date.now() + 1000,
      }),
    ]) {
      expect(isAllowed(loaded.auth, request('/', '127.0.0.1:3080', { cookie: invalid }))).toBe(false)
    }

    const shorter = await mounted(store, { cookieMaxAgeDays: 1 })
    expect(isAllowed(shorter.auth, request('/', '127.0.0.1:3080', { cookie }))).toBe(false)
    vi.setSystemTime(new Date('2026-09-24T00:00:00.000Z'))
    expect(isAllowed(loaded.auth, request('/', '127.0.0.1:3080', { cookie }))).toBe(false)
    vi.setSystemTime(new Date('2026-08-23T00:00:00.000Z'))
    expect(isAllowed(loaded.auth, request('/', '127.0.0.1:3080', { cookie }))).toBe(false)
    await loaded.dispose()
    await shorter.dispose()
  })

  it('loads one secret per activation and replaces a deleted secret on reactivation', async () => {
    const store = new RecordCredentials()
    const first = await mounted(store)
    const original = exchange(first.auth)
    expect(store).toMatchObject({ reads: 0, modifies: 1 })
    await store.deleteRecord()
    expect(isAllowed(first.auth, request('/', '127.0.0.1:3080', { cookie: original.cookie }))).toBe(true)
    await first.dispose()

    const second = await mounted(store, {}, first.ctx)
    const replacement = exchange(second.auth)
    expect(replacement.cookie).not.toBe(original.cookie)
    expect(isAllowed(second.auth, request('/', '127.0.0.1:3080', { cookie: original.cookie }))).toBe(false)
    expect(store).toMatchObject({ reads: 0, modifies: 2 })
    await second.dispose()
  })

  it('fails loud on invalid configuration and credential records', async () => {
    await expect(mounted(new RecordCredentials(), { trustedHosts: ['harness.internal/path'] }))
      .rejects.toThrow(/not a bare host\[:port\] authority/u)

    const unsupported = new RecordCredentials()
    unsupported.record = { kind: 'api-key', key: 'not-a-cookie-secret' }
    await expect(mounted(unsupported)).rejects.toThrow(/unsupported format/u)

    const malformed = new RecordCredentials()
    malformed.record = { kind: 'grant', payload: { version: 1, secret: 'short' } }
    await expect(mounted(malformed)).rejects.toThrow(/invalid secret/u)

    const discarded = new RecordCredentials()
    discarded.discardWrites = true
    await expect(mounted(discarded)).rejects.toThrow(/was not created/u)
    await expect(mounted(new RecordCredentials(), { cookieMaxAgeDays: Number.MAX_SAFE_INTEGER }))
      .rejects.toThrow(/safe timestamp range/u)
  })
})
