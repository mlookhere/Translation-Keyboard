import { isIP } from "node:net";

function normalizeIP(value) {
  if (typeof value !== "string" || !isIP(value) || value.includes("%")) return null;
  const ip = value.toLowerCase();
  if (ip.startsWith("::ffff:") && isIP(ip.slice(7)) === 4) return ip.slice(7);
  return isIP(ip) === 6 ? new URL(`http://[${ip}]`).hostname.slice(1, -1) : ip;
}

export function createClientAddressResolver(trustedProxyAddresses = []) {
  const trusted = new Set(trustedProxyAddresses.map(value => {
    const address = normalizeIP(value);
    if (!address) throw new Error("TRUSTED_PROXY_ADDRESSES must contain literal IP addresses");
    return address;
  }));

  return request => {
    const peer = normalizeIP(request.socket?.remoteAddress) || "unknown";
    if (!trusted.has(peer)) return peer;
    // Only a trusted direct proxy may supply a single, overwritten X-Real-IP.
    return normalizeIP(request.headers["x-real-ip"]) || peer;
  };
}
