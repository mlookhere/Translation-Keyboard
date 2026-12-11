const RETRYABLE = new Set([502, 503, 504]);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function readPayload(response) {
  const text = await response.text();
  if (!text) return null;
  try { return JSON.parse(text); } catch { return null; }
}

export async function postJson({ url, headers, body, fetchImpl = fetch, timeoutMs = 8_000, retries = 1 }) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json", ...headers },
        body: JSON.stringify(body),
        signal: controller.signal
      });
      const payload = await readPayload(response);
      if (response.ok || !RETRYABLE.has(response.status) || attempt === retries) {
        return { response, payload };
      }
      await sleep(180 * (attempt + 1));
    } catch (error) {
      lastError = error;
      if (error?.name === "AbortError" || attempt === retries) throw error;
      await sleep(180 * (attempt + 1));
    } finally {
      clearTimeout(timeout);
    }
  }
  throw lastError || new Error("Provider request failed");
}
