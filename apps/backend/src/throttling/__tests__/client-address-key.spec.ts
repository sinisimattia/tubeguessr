import { clientAddressKey } from '../client-address-key';

describe('clientAddressKey', () => {
  it('keys an IPv4 address by the full address', () => {
    expect(clientAddressKey('203.0.113.7')).toBe('client:203.0.113.7');
  });

  it('treats an IPv4-mapped IPv6 address as that IPv4 address', () => {
    expect(clientAddressKey('::ffff:203.0.113.7')).toBe('client:203.0.113.7');
    expect(clientAddressKey('::FFFF:cb00:7107')).toBe('client:203.0.113.7');
  });

  it('keys a full IPv6 address by its /64 prefix', () => {
    expect(clientAddressKey('2001:0db8:85a3:0001:aaaa:bbbb:cccc:dddd')).toBe(
      'client:2001:db8:85a3:1::/64',
    );
  });

  it('puts every address in one /64 in one bucket, whatever its interface identifier', () => {
    const first = clientAddressKey('2001:db8:85a3:1::1');
    expect(clientAddressKey('2001:db8:85a3:1:ffff:ffff:ffff:ffff')).toBe(first);
    expect(clientAddressKey('2001:DB8:85A3:1:1234::9')).toBe(first);
    expect(clientAddressKey('2001:db8:85a3:2::1')).not.toBe(first);
  });

  it('expands a compressed :: before taking the prefix', () => {
    expect(clientAddressKey('2001:db8::1')).toBe('client:2001:db8:0:0::/64');
    expect(clientAddressKey('::1')).toBe('client:0:0:0:0::/64');
    expect(clientAddressKey('fe80::1%eth0')).toBe('client:fe80:0:0:0::/64');
  });
});
