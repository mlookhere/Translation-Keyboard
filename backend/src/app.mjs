import { validateTranslationRequest, badRequest } from "./request.mjs";
import { createRateLimiter } from "./rate-limit.mjs";
import { createClientAddressResolver } from "./client-address.mjs";
import { createAccessPolicy } from "./access-policy.mjs";

const json = (response, status, body, headers = {}) => {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers });
  response.end(JSON.stringify(body));
};

const empty = (response, status = 204) => {
  response.writeHead(status, { "Cache-Control": "no-store" });
  response.end();
};

async function readJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 20_000) throw badRequest("request_too_large", "Request body is too large.", 413);
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw badRequest("invalid_json", "Request body must be valid JSON."); }
}

function bearer(request) {
  const value = String(request.headers.authorization || "");
  return value.startsWith("Bearer ") ? value.slice(7).trim() : "";
}

export function createApp({ provider, entitlementService, lifecycleService, config, accessPolicy = createAccessPolicy(config) }) {
  const clientAddress = createClientAddressResolver(config.trustedProxyAddresses);
  const ipLimit = createRateLimiter({ maxRequests: config.rateLimitRequests, windowMs: config.rateLimitWindowMs });
  const entitlementLimit = createRateLimiter({ maxRequests: config.entitlementVerifyRequests || 10, windowMs: config.entitlementVerifyWindowMs || 60_000 });

  return async function app(request, response) {
    try {
      if (request.method === "GET" && request.url === "/health") {
        return json(response, 200, { ok: true, provider: provider.name, accessMode: config.accessMode });
      }

      if (request.method === "POST" && request.url === "/v1/store/apple/notifications") {
        if (config.accessMode !== "store" || !lifecycleService) return json(response, 404, { error: { code: "not_found", message: "Not found." } });
        await lifecycleService.handleApple(await readJson(request));
        return empty(response);
      }

      if (request.method === "POST" && request.url === "/v1/store/google/notifications") {
        if (config.accessMode !== "store" || !lifecycleService) return json(response, 404, { error: { code: "not_found", message: "Not found." } });
        await lifecycleService.handleGoogle(await readJson(request), bearer(request));
        return empty(response);
      }

      if (request.method === "POST" && request.url === "/v1/entitlement/verify") {
        if (config.accessMode !== "store") throw badRequest("not_available", "Store entitlement verification is not enabled.", 404);
        if (config.appClientToken && request.headers["x-client-token"] !== config.appClientToken) {
          throw badRequest("unauthorized", "Invalid client token.", 401);
        }
        const key = clientAddress(request);
        const limit = entitlementLimit(key);
        if (!limit.allowed) {
          const retryAfter = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
          return json(response, 429, { error: { code: "rate_limited", message: "Please try again shortly." } }, { "Retry-After": String(retryAfter) });
        }
        return json(response, 200, await entitlementService.verify(await readJson(request)));
      }

      if (request.method !== "POST" || request.url !== "/v1/translate") {
        return json(response, 404, { error: { code: "not_found", message: "Not found." } });
      }

      if (config.accessMode !== "store" && config.appClientToken && request.headers["x-client-token"] !== config.appClientToken) {
        throw badRequest("unauthorized", "Invalid client token.", 401);
      }

      const key = clientAddress(request);
      const limit = ipLimit(key);
      if (!limit.allowed) {
        const retryAfter = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
        return json(response, 429, { error: { code: "rate_limited", message: "Please try again shortly." } }, { "Retry-After": String(retryAfter) });
      }

      const access = config.accessMode === "store" ? await accessPolicy.authorize(bearer(request)) : null;
      const input = validateTranslationRequest(await readJson(request));
      if (access) {
        const quota = await accessPolicy.consume(access);
        if (!quota.allowed) {
          const retryAfter = Math.max(1, Math.ceil((quota.resetAt - Date.now()) / 1000));
          return json(response, 429, { error: { code: "quota_reached", message: "Translation quota reached. Please try again later." } }, { "Retry-After": String(retryAfter) });
        }
      }
      return json(response, 200, await provider.translate(input));
    } catch (error) {
      // Never log source text or provider payloads. Only safe operational metadata.
      const status = Number(error?.status) || (error?.name === "AbortError" ? 504 : 502);
      const code = error?.code || (status === 401 ? "unauthorized" : status === 429 ? "rate_limited" : status >= 500 ? "translation_unavailable" : "invalid_request");
      const serviceMessage = request.url?.startsWith("/v1/store/") ? "Notification processing is temporarily unavailable." : "Translation is temporarily unavailable.";
      const message = status >= 500 ? serviceMessage : (error?.message || "Invalid request.");
      return json(response, status, { error: { code, message } });
    }
  };
}
