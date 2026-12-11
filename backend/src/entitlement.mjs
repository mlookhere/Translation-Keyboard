import { createAppleVerifier } from "./apple-store.mjs";
import { createGooglePlayVerifier } from "./google-play.mjs";
import { issueAccessToken } from "./access-token.mjs";
import { entitlementSubject } from "./entitlement-subject.mjs";
import { badRequest } from "./request.mjs";

export function createEntitlementService(config, dependencies = {}) {
  const verifyApple = dependencies.verifyApple || createAppleVerifier(config.apple);
  const verifyGooglePlay = dependencies.verifyGooglePlay || createGooglePlayVerifier(config.googlePlay, dependencies.fetchImpl);
  const entitlementStore = dependencies.entitlementStore;
  const now = dependencies.now || (() => Date.now());

  return {
    async verify(input) {
      if (!input || typeof input !== "object") throw badRequest("invalid_entitlement", "Invalid entitlement proof.");
      let verified;
      if (input.platform === "apple") verified = await verifyApple(input);
      else if (input.platform === "android") verified = await verifyGooglePlay(input);
      else throw badRequest("invalid_entitlement", "Unsupported entitlement platform.");

      const subject = entitlementSubject(verified.platform, verified.subjectSource, config.entitlementSubjectSecret);
      const sourceVersion = Number.isSafeInteger(verified.sourceVersion) ? verified.sourceVersion : now();
      if (entitlementStore) {
        await entitlementStore.apply({
          subject,
          platform: verified.platform,
          productId: verified.productId,
          state: "active",
          entitledUntil: verified.expiresAt,
          updatedAt: new Date(sourceVersion).toISOString(),
          sourceVersion,
          lastEventId: ""
        });
      }
      const accessToken = issueAccessToken({ ...verified, subject }, config.accessTokenSecret);
      return { accessToken, expiresAt: verified.expiresAt, productId: verified.productId, platform: verified.platform };
    }
  };
}
