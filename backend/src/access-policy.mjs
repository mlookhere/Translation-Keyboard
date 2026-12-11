import { verifyAccessToken } from "./access-token.mjs";
import { createRateLimiter } from "./rate-limit.mjs";
import { badRequest } from "./request.mjs";

export function createAccessPolicy(config, dependencies = {}) {
  const verifyToken = dependencies.verifyToken || ((token) => verifyAccessToken(token, config.accessTokenSecret));
  const entitlementStore = dependencies.entitlementStore;
  if (config.accessMode === "store" && !entitlementStore) throw new Error("Store access requires a durable entitlement store");
  const quota = dependencies.quotaLimiter || createRateLimiter({
    maxRequests: config.entitledQuotaRequests,
    windowMs: config.entitledQuotaWindowMs
  });
  const now = dependencies.now || (() => Date.now());

  return {
    async authorize(token) {
      if (config.accessMode !== "store") return null;
      const access = verifyToken(token);
      if (!access) throw badRequest("subscription_required", "A current subscription is required.", 402);
      if (entitlementStore) {
        const current = await entitlementStore.get(access.sub);
        const active = current && new Set(["active", "grace"]).has(current.state) && Date.parse(current.entitledUntil) > now();
        const matching = current && current.platform === access.platform && current.productId === access.productId;
        if (!active || !matching) throw badRequest("subscription_required", "A current subscription is required.", 402);
      }
      return access;
    },
    async consume(access) {
      if (!access) return { allowed: true, resetAt: 0 };
      return quota(access.sub);
    }
  };
}
