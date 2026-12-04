// Copied from apps/backend/src/common/config/trust-proxy.ts, which is the original, so
// TRUST_PROXY means the same to both servers. Keep the two the same.
import { isIP } from 'node:net';

/** What Express's `trust proxy` setting is given: off, a hop count, or addresses/subnets. */
export type TrustProxySetting = false | number | string[];

function refuse(raw: string): Error {
  return new Error(
    `TRUST_PROXY is set to "${raw}", which is neither a positive integer hop count nor a `
    + 'comma-separated list of IP addresses or CIDR subnets. This deployment refuses to boot '
    + 'rather than guess: a wrong value either trusts a forged X-Forwarded-For header or '
    + 'leaves every visitor sharing one rate-limit bucket. Leave it unset to trust no proxy.',
  );
}

function isAddressOrSubnet(entry: string): boolean {
  const [address, prefix, ...rest] = entry.split('/');
  const family = isIP(address);
  if (family === 0 || rest.length > 0) return false;
  if (prefix === undefined) return true;
  if (!/^\d+$/.test(prefix)) return false;
  return Number(prefix) <= (family === 4 ? 32 : 128);
}

/**
 * Reads `TRUST_PROXY` into the same setting the backend gives Express's `trust proxy`.
 *
 * Unset, empty and `0` are off, the default: with no proxy in front, a client-supplied
 * `X-Forwarded-For` must never decide `req.ip`. A positive integer is the number of proxy
 * hops to trust; otherwise a comma-separated list of addresses or CIDR subnets. **Never
 * `true`**, which would trust every hop and let any caller choose their own address, and
 * no Express keywords either: anything not listed here throws.
 *
 * @param raw - the raw environment value
 * @returns the proxies to trust when reading a client's address
 * @throws Error when the value is none of the accepted forms
 */
export function parseTrustProxy(raw: string | undefined): TrustProxySetting {
  const value = raw?.trim() ?? '';
  if (value === '' || value === '0') return false;
  if (/^\d+$/.test(value)) return Number(value);
  const entries = value.split(',').map((entry) => entry.trim());
  if (!entries.every(isAddressOrSubnet)) throw refuse(raw ?? '');
  return entries;
}
