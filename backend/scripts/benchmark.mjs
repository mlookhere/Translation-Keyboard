import fs from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";

const nonempty = value => typeof value === "string" && Boolean(value.trim());

export async function runBenchmark(cases, {
  baseUrl = "http://127.0.0.1:8787", clientToken = "", accessToken = "",
  timeoutMs = 30_000
} = {}) {
  if (!Array.isArray(cases) || !cases.length) throw new Error("Benchmark requires at least one case");
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 120_000) {
    throw new Error("Benchmark timeout must be an integer from 1 to 120000 ms");
  }
  const url = new URL("/v1/translate", baseUrl);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname))) {
    throw new Error("Benchmark requires HTTPS or local HTTP");
  }
  const results = [];
  for (const { id, ...item } of cases) {
    const started = performance.now();
    let ok = false, error = "", hasWarning = false;
    try {
      const response = await fetch(url, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          "Content-Type": "application/json",
          ...(clientToken ? { "X-Client-Token": clientToken } : {}),
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {})
        },
        body: JSON.stringify({ ...item, includeMeaningCheck: true })
      });
      const body = await response.json();
      ok = response.ok && nonempty(body?.translation) && nonempty(body?.meaningCheck);
      hasWarning = nonempty(body?.warning);
      if (!ok) error = response.ok ? "incomplete_response" : `http_${response.status}`;
    } catch (cause) {
      error = cause?.name === "TimeoutError" ? "timeout" : "request_failed";
    }
    results.push({ id, ok, latencyMs: Math.round(performance.now() - started), hasWarning, error });
  }
  const latencies = results.filter(r => r.ok).map(r => r.latencyMs).sort((a, b) => a - b);
  const percentile = p => latencies.length ? latencies[Math.ceil(p * latencies.length) - 1] : null;
  return {
    results,
    summary: {
      cases: results.length, passed: latencies.length, failed: results.length - latencies.length,
      p50LatencyMs: percentile(0.5), p95LatencyMs: percentile(0.95),
      linguisticQuality: "not_assessed"
    }
  };
}

async function main() {
  const cases = JSON.parse(await fs.readFile(new URL("../benchmarks/cases.json", import.meta.url), "utf8"));
  const { results, summary } = await runBenchmark(cases, {
    baseUrl: process.env.TRANSLATION_BASE_URL || undefined,
    clientToken: process.env.APP_CLIENT_TOKEN || "",
    accessToken: process.env.BENCHMARK_ACCESS_TOKEN || "",
    timeoutMs: Number(process.env.BENCHMARK_TIMEOUT_MS || 30_000)
  });
  console.table(results);
  console.log(JSON.stringify(summary, null, 2));
  if (summary.failed) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { await main(); }
  catch { console.error("Benchmark configuration or execution failed."); process.exitCode = 1; }
}
