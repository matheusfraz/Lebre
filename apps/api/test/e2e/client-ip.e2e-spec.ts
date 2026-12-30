import { clientIp } from '../../src/common/client-ip';

describe('clientIp', () => {
  it('is the socket address with no proxy, whatever the client writes in the header', () => {
    expect(clientIp('1.1.1.1', '9.9.9.9', 0)).toBe('9.9.9.9');
  });

  it('is the address added by the trusted proxies, not the one the client invented', () => {
    expect(clientIp('6.6.6.6, 1.1.1.1', '10.0.0.1', 1)).toBe('1.1.1.1');
    expect(clientIp('6.6.6.6, 1.1.1.1, 10.0.0.2', '10.0.0.1', 2)).toBe('1.1.1.1');
  });

  it('is the farthest known address when there are fewer proxies than expected', () => {
    expect(clientIp(undefined, '9.9.9.9', 2)).toBe('9.9.9.9');
    expect(clientIp('1.1.1.1', '10.0.0.1', 2)).toBe('1.1.1.1');
  });
});
