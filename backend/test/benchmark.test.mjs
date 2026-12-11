import http from "node:http";
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { runBenchmark } from "../scripts/benchmark.mjs";

const fixture = { id: "fixture", sourceLanguage: "en", targetLanguage: "ko", sourceText: "Hello" };
const reply = (res, body, status = 200) => {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
};
async function withServer(handler, run) {
  const server = http.createServer(handler);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  try { await run("http://127.0.0.1:" + server.address().port); }
  finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
}

test("benchmark sends private authentication and returns only safe metadata", async () => {
  await withServer(async (req, res) => {
    assert.equal(req.url, "/v1/translate");
    assert.equal(req.headers.authorization, "Bearer private-access");
    assert.equal(req.headers["x-client-token"], "private-client");
    let raw = "";
    for await (const chunk of req) raw += chunk;
    assert.deepEqual(JSON.parse(raw), { sourceLanguage: "en", targetLanguage: "ko", sourceText: "Hello", includeMeaningCheck: true });
    reply(res, { translation: "private-translation", meaningCheck: "private-check", warning: "private-warning", confidence: 1 });
  }, async baseUrl => {
    const output = await runBenchmark([fixture], { baseUrl, clientToken: "private-client", accessToken: "private-access" });
    assert.equal(output.summary.passed, 1);
    assert.equal(output.summary.failed, 0);
    assert.equal(output.summary.linguisticQuality, "not_assessed");
    assert.equal(output.summary.p95LatencyMs, output.results[0].latencyMs);
    assert.equal(output.results[0].hasWarning, true);
    assert.doesNotMatch(JSON.stringify(output), /private-|Hello/);
  });
});

test("benchmark counts missing response fields and HTTP errors as failures", async () => {
  let count = 0;
  await withServer((req, res) => {
    if (++count === 1) return reply(res, { translation: " ", meaningCheck: "Hello" });
    reply(res, { error: { code: "private-error" } }, 402);
  }, async baseUrl => {
    const output = await runBenchmark([fixture, fixture], { baseUrl });
    assert.equal(output.summary.failed, 2);
    assert.equal(output.summary.p50LatencyMs, null);
    assert.equal(output.summary.p95LatencyMs, null);
    assert.deepEqual(output.results.map(r => r.error), ["incomplete_response", "http_402"]);
    assert.doesNotMatch(JSON.stringify(output), /private-error/);
  });
});

test("benchmark aborts a stalled response body", async () => {
  await withServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.write("{");
  }, async baseUrl => {
    const output = await runBenchmark([fixture], { baseUrl, timeoutMs: 100 });
    assert.equal(output.summary.failed, 1);
    assert.equal(output.results[0].error, "timeout");
  });
});

test("benchmark rejects empty suites, invalid timeouts and remote cleartext", async () => {
  await assert.rejects(runBenchmark([]), /at least one/);
  await assert.rejects(runBenchmark([fixture], { timeoutMs: 0 }), /timeout/);
  await assert.rejects(runBenchmark([fixture], { baseUrl: "http://example.com" }), /HTTPS/);
});

test("benchmark CLI exits nonzero on failures and zero on complete responses", async () => {
  let status = 402;
  await withServer((req, res) => reply(res, { translation: "synthetic", meaningCheck: "synthetic" }, status), async baseUrl => {
    const run = () => new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [fileURLToPath(new URL("../scripts/benchmark.mjs", import.meta.url))], {
        env: { ...process.env, TRANSLATION_BASE_URL: baseUrl, APP_CLIENT_TOKEN: "", BENCHMARK_ACCESS_TOKEN: "", BENCHMARK_TIMEOUT_MS: "5000" },
        stdio: "ignore"
      });
      child.once("error", reject);
      child.once("close", resolve);
    });
    assert.equal(await run(), 1);
    status = 200;
    assert.equal(await run(), 0);
  });
});
