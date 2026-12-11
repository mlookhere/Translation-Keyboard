import test from "node:test";
import assert from "node:assert/strict";
import { createClientAddressResolver } from "../src/client-address.mjs";
import { readConfig } from "../src/config.mjs";

const request = (peer, headers = {}) => ({ socket: { remoteAddress: peer }, headers });

test("forwarding headers are ignored by default and for untrusted peers", () => {
  const headers = { "x-real-ip": "192.0.2.1", "x-forwarded-for": "192.0.2.2" };
  assert.equal(createClientAddressResolver()(request("127.0.0.1", headers)), "127.0.0.1");
  assert.equal(createClientAddressResolver(["127.0.0.2"])(request("127.0.0.1", headers)), "127.0.0.1");
});

test("trusted proxy resolves one validated client address, not a forwarding chain", () => {
  const resolve = createClientAddressResolver(["127.0.0.1"]);
  assert.equal(resolve(request("::ffff:127.0.0.1", { "x-real-ip": "192.0.2.1" })), "192.0.2.1");
  for (const value of [undefined, "", "192.0.2.1, 192.0.2.2", "invalid", ["192.0.2.1"]]) {
    assert.equal(resolve(request("127.0.0.1", { "x-real-ip": value, "x-forwarded-for": "192.0.2.2" })), "127.0.0.1");
  }
});

test("equivalent IPv6 client addresses share a canonical identity", () => {
  const resolve = createClientAddressResolver(["2001:db8::1"]);
  assert.equal(resolve(request("2001:0db8:0:0:0:0:0:1", { "x-real-ip": "2001:0db8:0:0:0:0:0:2" })), "2001:db8::2");
});

test("proxy configuration is opt-in and rejects nonliteral addresses", () => {
  assert.deepEqual(readConfig({}).trustedProxyAddresses, []);
  assert.deepEqual(readConfig({ TRUSTED_PROXY_ADDRESSES: "127.0.0.1, ::1" }).trustedProxyAddresses, ["127.0.0.1", "::1"]);
  for (const address of ["proxy.local", "*", "10.0.0.0/8"]) {
    assert.throws(() => createClientAddressResolver([address]), /literal IP/);
  }
});
