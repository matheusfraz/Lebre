/**
 * The client's address behind `hops` proxies, for connections Express does not handle (Socket.IO).
 * Same rule as Express' `trust proxy` with a number: each proxy adds one address to the end of X-Forwarded-For,
 * so what the client wrote there itself is never used.
 */
export function clientIp(forwardedFor: string | string[] | undefined, socketAddress: string, hops: number): string {
  const forwarded = [forwardedFor ?? []].flat().join(',').split(',');
  const fromNearest = [
    socketAddress,
    ...forwarded
      .map((ip) => ip.trim())
      .filter(Boolean)
      .reverse(),
  ];
  return fromNearest[Math.min(hops, fromNearest.length - 1)];
}
