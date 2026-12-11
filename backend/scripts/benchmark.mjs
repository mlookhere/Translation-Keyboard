import fs from "node:fs/promises";
import { performance } from "node:perf_hooks";

const baseUrl = process.env.TRANSLATION_BASE_URL || "http://127.0.0.1:8787";
const clientToken = process.env.APP_CLIENT_TOKEN || "";
const cases = JSON.parse(await fs.readFile(new URL("../benchmarks/cases.json", import.meta.url), "utf8"));
const results = [];

for (const item of cases) {
  const started = performance.now();
  try {
    const response = await fetch(`${baseUrl}/v1/translate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(clientToken ? { "X-Client-Token": clientToken } : {})
      },
      body: JSON.stringify({ ...item, includeMeaningCheck: true })
    });
    const body = await response.json();
    const latencyMs = Math.round(performance.now() - started);
    results.push({
      id: item.id,
      ok: response.ok && Boolean(body.translation) && Boolean(body.meaningCheck),
      latencyMs,
      confidence: body.confidence ?? null,
      warning: body.warning || "",
      error: response.ok ? "" : body.error?.code || `http_${response.status}`
    });
  } catch (error) {
    results.push({ id: item.id, ok: false, latencyMs: Math.round(performance.now() - started), confidence: null, warning: "", error: error?.name || "request_failed" });
  }
}

const successful = results.filter((r) => r.ok);
const latencies = successful.map((r) => r.latencyMs).sort((a, b) => a - b);
const percentile = (p) => latencies.length ? latencies[Math.min(latencies.length - 1, Math.floor((latencies.length - 1) * p))] : null;
console.table(results);
console.log(JSON.stringify({
  cases: results.length,
  passed: successful.length,
  p50LatencyMs: percentile(0.5),
  p95LatencyMs: percentile(0.95),
  averageConfidence: successful.length ? successful.reduce((sum, r) => sum + (r.confidence || 0), 0) / successful.length : null
}, null, 2));
