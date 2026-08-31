/** Host/Origin request trust checks for browser-facing protected routes. */

import type { WebAuthenticationRequest } from '@deepseek-ai/dsh-host-authentication'

function header(headers: WebAuthenticationRequest['headers'], name: string): string | undefined {
  if (headers instanceof Headers) return headers.get(name) ?? undefined
  const value = headers[name]
  return typeof value === 'string' ? value : undefined
}

function parseAuthority(authority: string): URL | undefined {
  try {
    return new URL(`http://${authority}`)
  } catch {
    return undefined
  }
}

function canonicalAuthority(entry: string, entryUrl: URL): string {
  const port = entryUrl.port !== '' ? entryUrl.port : new URL(`https://${entry}`).port
  return port === '' ? entryUrl.hostname : `${entryUrl.hostname}:${port}`
}

function isLoopbackHostname(hostname: string): boolean {
  if (hostname === 'localhost' || hostname === '[::1]') return true
  const parts = hostname.split('.')
  return parts.length === 4
    && parts[0] === '127'
    && parts.every(part => /^\d{1,3}$/.test(part) && Number(part) <= 255)
}

/**
 * Reject a configured authority that WHATWG parsing would rewrite or interpret
 * as a URL containing credentials, path, query, or fragment.
 * @param entry - configured `host` or `host:port` value.
 */
export function assertTrustedAuthority(entry: string): void {
  const entryUrl = parseAuthority(entry)
  if (entryUrl !== undefined && canonicalAuthority(entry, entryUrl) === entry.toLowerCase()) return
  throw new Error(
    `host-browser-authentication: trustedHosts entry ${JSON.stringify(entry)} is not a bare host[:port] authority`,
  )
}

function isTrustedAuthority(hostUrl: URL, trustedHosts: readonly string[]): boolean {
  return trustedHosts.some((entry) => {
    const entryUrl = parseAuthority(entry)
    if (entryUrl === undefined) return false
    return canonicalAuthority(entry, entryUrl) === entryUrl.hostname
      ? entryUrl.hostname === hostUrl.hostname
      : entryUrl.host === hostUrl.host
  })
}

/**
 * Check DNS-rebinding and cross-site browser request evidence.
 * @param request - request headers to inspect.
 * @param trustedHosts - additional canonical serving authorities.
 * @returns true when Host is owned and attached browser markers are same-origin.
 */
export function isTrustedBrowserRequest(
  request: WebAuthenticationRequest,
  trustedHosts: readonly string[],
): boolean {
  const host = header(request.headers, 'host')
  if (host === undefined) return false
  const hostUrl = parseAuthority(host)
  if (hostUrl === undefined) return false
  if (!isLoopbackHostname(hostUrl.hostname) && !isTrustedAuthority(hostUrl, trustedHosts)) return false
  if (header(request.headers, 'sec-fetch-site') === 'cross-site') return false
  const origin = header(request.headers, 'origin')
  if (origin === undefined) return true
  try {
    return new URL(origin).host === hostUrl.host
  } catch {
    return false
  }
}

/**
 * Read one scalar request header.
 * @param headers - Node-style or Fetch-style request headers.
 * @param name - case-normalized header name to read.
 * @returns the scalar value, or undefined when absent or non-scalar.
 */
export function requestHeader(
  headers: WebAuthenticationRequest['headers'],
  name: string,
): string | undefined {
  return header(headers, name)
}
