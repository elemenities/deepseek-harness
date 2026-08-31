/** Package-owned invariant companion for `@deepseek-ai/dsh-host-browser-authentication`. */

import type { Context } from '@deepseek-ai/cordis'
import type { InvariantInstaller } from '@deepseek-ai/dsh-invariants'

const PACKAGE_NAME = '@deepseek-ai/dsh-host-browser-authentication'

/** Cordis companion plugin name. */
export const name = 'host-browser-authentication-invariant'
/** Service required before the companion can register. */
export const inject = ['invariants']

/**
 * No runtime invariant: authentication is a pure decision over the provider's
 * immutable activation state, while credential initialization fails activation
 * before the service can authorize requests.
 */
const install: InvariantInstaller = () => {}

/** Register this package's invariant companion. */
export const apply = (ctx: Context): Promise<() => void> =>
  Promise.resolve(ctx.invariants.register(PACKAGE_NAME, install))
