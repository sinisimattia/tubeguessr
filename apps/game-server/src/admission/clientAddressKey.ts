// Copied from apps/backend/src/throttling/client-address-key.ts, which is the original: the
// game server cannot import from the backend, and core runs in browsers, where node:net does
// not exist. Keep the two the same.
import { isIPv4, isIPv6 } from 'node:net';

/** Expands an IPv6 address (no zone) to its eight 16-bit groups. */
function expandIPv6(address: string): number[] {
  const bare = address.split('%')[0];
  const [head, tail] = bare.split('::');
  const toGroups = (part: string | undefined): number[] =>
    part === undefined || part === '' ? [] : part.split(':').map((group) => parseInt(group, 16));
  const headGroups = toGroups(head);
  if (tail === undefined) return headGroups;
  const tailGroups = toGroups(tail);
  const zeros = new Array<number>(8 - headGroups.length - tailGroups.length).fill(0);
  return [...headGroups, ...zeros, ...tailGroups];
}

/** Rewrites a trailing dotted IPv4 (`::ffff:1.2.3.4`) into two hex groups so the rest is uniform. */
function withHexTail(address: string): string {
  const match = /^(.*:)(\d+\.\d+\.\d+\.\d+)$/.exec(address);
  if (match === null) return address;
  const [a, b, c, d] = match[2].split('.').map(Number);
  return `${match[1]}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
}

/**
 * The throttle key for a client address.
 *
 * An IPv4 address is its own bucket. An IPv6 address is keyed by its `/64` prefix:
 * one subscriber is routinely handed a whole `/64` and can source requests from any
 * address in it, so keying the full address would give them a fresh budget per request.
 * An IPv4-mapped IPv6 address (`::ffff:a.b.c.d`, how a dual-stack socket reports an IPv4
 * client) is that IPv4 address. Anything unparseable falls back to the text as given.
 *
 * @param address - the client address, already resolved through any trusted proxy
 * @returns `client:` followed by the address or normalised prefix
 */
export function clientAddressKey(address: string): string {
  if (isIPv4(address)) return `client:${address}`;
  if (!isIPv6(address.split('%')[0])) return `client:${address}`;
  const groups = expandIPv6(withHexTail(address.split('%')[0]));
  const isMapped = groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff;
  if (isMapped) {
    return `client:${groups[6] >> 8}.${groups[6] & 0xff}.${groups[7] >> 8}.${groups[7] & 0xff}`;
  }
  const prefix = groups.slice(0, 4).map((group) => group.toString(16)).join(':');
  return `client:${prefix}::/64`;
}
