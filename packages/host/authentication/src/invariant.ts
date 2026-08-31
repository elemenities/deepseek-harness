/** Package-owned invariant companion for `@deepseek-ai/dsh-host-authentication`. */

import type { Context } from '@deepseek-ai/cordis'
import type { InvariantInstaller } from '@deepseek-ai/dsh-invariants'

const PACKAGE_NAME = '@deepseek-ai/dsh-host-authentication'

/** Cordis companion plugin name. */
export const name = 'host-authentication-invariant'
/** Service required before the companion can register. */
export const inject = ['invariants']

/**
 * No runtime invariant: the abstract provider owns no mutable relationship;
 * the webserver checks provider presence at protected-route registration and
 * again at request dispatch.
 */
const install: InvariantInstaller = () => {}

/** Register this package's invariant companion. */
export const apply = (ctx: Context): Promise<() => void> =>
  Promise.resolve(ctx.invariants.register(PACKAGE_NAME, install))
