import type { IncomingMessage } from 'node:http';
import proxyaddr from 'proxy-addr';
import { clientAddressKey } from './clientAddressKey';
import type { TrustProxySetting } from './parseTrustProxy';

/**
 * Builds the one way this server reads a client's address key from a request.
 *
 * The address is read the way the backend reads it: from the socket unless `TRUST_PROXY`
 * names the proxy in front, and then through {@link clientAddressKey}, so an IPv6 `/64`
 * counts as one address. Room creation counts by this key and streamer rooms bar by it;
 * both use this reader, so the two never disagree about who a client is.
 *
 * @param trustProxy - which proxies may name the client in `X-Forwarded-For`
 * @returns a function from a request to its client's address key
 */
export function createAddressKeyReader(
  trustProxy: TrustProxySetting,
): (request: IncomingMessage) => string {
  let trust: (address: string, hop: number) => boolean;
  if (trustProxy === false) trust = () => false;
  else if (typeof trustProxy === 'number') trust = (_address, hop) => hop < trustProxy;
  else trust = proxyaddr.compile(trustProxy);
  return (request) => clientAddressKey(proxyaddr(request, trust));
}
