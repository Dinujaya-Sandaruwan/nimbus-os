/**
 * Which destinations the relay will connect to. A public relay must not
 * become a way into the network it runs on, so private, loopback and
 * link-local addresses are refused unless explicitly allowed.
 */
import { isIP } from 'node:net';

type Range = [base: number, bits: number];

const PRIVATE_V4: Range[] = [
  [0x00000000, 8], // "this" network
  [0x0a000000, 8], // 10.0.0.0/8
  [0x64400000, 10], // carrier-grade NAT
  [0x7f000000, 8], // loopback
  [0xa9fe0000, 16], // link-local (and cloud metadata)
  [0xac100000, 12], // 172.16.0.0/12
  [0xc0000000, 24], // IETF protocol assignments
  [0xc0000200, 24], // TEST-NET-1
  [0xc0a80000, 16], // 192.168.0.0/16
  [0xc6120000, 15], // benchmarking
  [0xc6336400, 24], // TEST-NET-2
  [0xcb007100, 24], // TEST-NET-3
  [0xe0000000, 4], // multicast
  [0xf0000000, 4], // reserved and broadcast
];

function v4ToNumber(ip: string): number {
  return ip.split('.').reduce((n, part) => n * 256 + Number(part), 0);
}

function inRange(value: number, [base, bits]: Range): boolean {
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (value & mask) >>> 0 === base;
}

function isPrivateV4(ip: string): boolean {
  const value = v4ToNumber(ip);
  return PRIVATE_V4.some((range) => inRange(value, range));
}

function isPrivateV6(ip: string): boolean {
  const lower = ip.toLowerCase();
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(lower);
  if (mapped?.[1]) return isPrivateV4(mapped[1]);
  if (lower === '::' || lower === '::1') return true;
  const head = lower.split(':')[0];
  const first = head ? parseInt(head, 16) : 0;
  return (
    (first & 0xfe00) === 0xfc00 || // unique local fc00::/7
    (first & 0xffc0) === 0xfe80 || // link-local fe80::/10
    (first & 0xff00) === 0xff00 // multicast
  );
}

/** Whether an IP address is private, loopback, link-local or otherwise not public. */
export function isPrivateAddress(ip: string): boolean {
  const family = isIP(ip);
  if (family === 4) return isPrivateV4(ip);
  if (family === 6) return isPrivateV6(ip);
  return false;
}

export interface DestinationPolicy {
  allowPrivate: boolean;
  blockedPorts: number[];
}

export type Verdict = { allowed: true } | { allowed: false; reason: string };

/** Checks a resolved destination against the policy. */
export function checkDestination(ip: string, port: number, policy: DestinationPolicy): Verdict {
  if (port === 0) return { allowed: false, reason: 'port 0' };
  if (policy.blockedPorts.includes(port))
    return { allowed: false, reason: `port ${port} is blocked` };
  if (!policy.allowPrivate && isPrivateAddress(ip)) {
    return { allowed: false, reason: `${ip} is not a public address` };
  }
  return { allowed: true };
}
