/**
 * Service Definition for Host HTTP authentication. Protected web routes ask
 * one provider for a synchronous request decision, while application launchers
 * ask the same provider for a URL that can establish the caller's identity.
 * @module @deepseek-ai/dsh-host-authentication
 */

import { Context, Service } from '@deepseek-ai/cordis'

/** Request fields available to a Host authentication provider. */
export interface WebAuthenticationRequest {
  /** HTTP method when the carrier supplies one. */
  readonly method?: string | undefined
  /** Request target when the carrier supplies one. */
  readonly url?: string | undefined
  /** Request headers from the Node HTTP carrier. */
  readonly headers: Headers | Readonly<Record<string, string | readonly string[] | undefined>>
}

/** Complete response for a request the authentication provider does not admit. */
export interface WebAuthenticationResponse {
  /** HTTP response status. */
  readonly status: number
  /** Response headers, excluding transport-derived framing such as Content-Length. */
  readonly headers?: Readonly<Record<string, string>>
  /** Optional UTF-8 response body. */
  readonly body?: string
}

/** Synchronous decision for one protected Host request. */
export type WebAuthenticationDecision =
  | { readonly type: 'allow' }
  | ({ readonly type: 'respond' } & WebAuthenticationResponse)

declare module '@deepseek-ai/cordis' {
  interface Context {
    webAuthentication: WebAuthentication
  }
}

/**
 * Host authentication provider used by the webserver and application launcher.
 * Providers complete initialization before serving requests so authentication
 * remains synchronous for HTTP and upgrade dispatch.
 */
export abstract class WebAuthentication extends Service {
  constructor(ctx: Context) {
    super(ctx, 'webAuthentication')
  }

  /**
   * Decide whether one protected request may reach its registered handler.
   * A response decision owns the status, headers, and optional body but not the
   * Node response or socket; the webserver writes it consistently for HTTP and
   * upgrade requests.
   * @param request - untrusted request method, target, and headers.
   * @returns an allow decision or the complete response to send instead.
   */
  abstract authenticate(request: WebAuthenticationRequest): WebAuthenticationDecision

  /**
   * Produce an application URL that can establish this provider's identity.
   * @param baseUrl - clean canonical application origin.
   * @returns a URL suitable for printing or browser handoff.
   */
  abstract authenticatedUrl(baseUrl: string): string
}

export default WebAuthentication
