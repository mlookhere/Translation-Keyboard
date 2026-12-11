import { createAppleNotificationVerifier, normalizeAppleLifecycle } from "./apple-store.mjs";
import { createGooglePlayClient, normalizeGoogleSubscription } from "./google-play.mjs";
import { createGooglePushVerifier } from "./google-push-auth.mjs";
import { entitlementSubject } from "./entitlement-subject.mjs";
import { badRequest } from "./request.mjs";

function decodePubSubEnvelope(input) {
  const message = input?.message;
  if (!message?.messageId || !message.data) throw badRequest("invalid_notification", "Invalid Pub/Sub notification.");
  let payload;
  try {
    payload = JSON.parse(Buffer.from(message.data, "base64").toString("utf8"));
  } catch {
    throw badRequest("invalid_notification", "Invalid Pub/Sub notification.");
  }
  return { message, payload };
}

export function createEntitlementLifecycleService(config, dependencies = {}) {
  const store = dependencies.store;
  if (!store) throw new Error("Entitlement lifecycle store is required");
  const verifyAppleNotification = dependencies.verifyAppleNotification || createAppleNotificationVerifier(config.apple);
  const googlePlayClient = dependencies.googlePlayClient || createGooglePlayClient(config.googlePlay, dependencies.fetchImpl);
  const verifyGooglePush = dependencies.verifyGooglePush || createGooglePushVerifier(config.googlePush, dependencies.fetchImpl);
  const now = dependencies.now || (() => Date.now());

  return {
    async handleApple(input) {
      if (!input || typeof input.signedPayload !== "string") throw badRequest("invalid_notification", "Missing App Store signed payload.");
      let decoded;
      try {
        decoded = await verifyAppleNotification(input.signedPayload);
      } catch (error) {
        if (!error?.invalidNotification) throw error;
        throw badRequest("invalid_notification", "Invalid App Store notification.");
      }
      const normalized = normalizeAppleLifecycle(decoded, config.apple, now());
      if (!normalized) {
        return { applied: false, ignored: true, test: decoded.notification?.notificationType === "TEST" };
      }
      const subject = entitlementSubject("apple", normalized.subjectSource, config.entitlementSubjectSecret);
      const record = { subject, ...normalized.record };
      return store.apply(record, { eventId: normalized.eventId });
    },

    async handleGoogle(input, authorizationToken) {
      await verifyGooglePush(authorizationToken);
      const { message, payload } = decodePubSubEnvelope(input);
      const eventId = `google:${message.messageId}`;
      if (await store.hasEvent(eventId)) return { applied: false, duplicate: true, stale: false };
      if (payload.packageName !== config.googlePlay.packageName) {
        throw badRequest("invalid_notification", "Invalid Google Play notification.");
      }
      const eventTime = Number(payload.eventTimeMillis || Date.parse(message.publishTime || ""));
      if (!Number.isSafeInteger(eventTime) || eventTime <= 0) throw badRequest("invalid_notification", "Invalid Google Play notification time.");
      if (payload.testNotification?.version) {
        if (payload.subscriptionNotification) throw badRequest("invalid_notification", "Invalid Google Play notification.");
        return { applied: false, ignored: true, test: true };
      }
      if (!payload.subscriptionNotification?.purchaseToken) {
        throw badRequest("invalid_notification", "Invalid Google Play notification.");
      }

      const purchaseToken = payload.subscriptionNotification.purchaseToken;
      const purchase = await googlePlayClient.getSubscription(purchaseToken, payload.packageName);
      const normalized = normalizeGoogleSubscription(purchase, {
        purchaseToken,
        configuredProductIds: config.googlePlay.productIds,
        now: now(),
        sourceVersion: eventTime
      });
      const subject = entitlementSubject("android", purchaseToken, config.entitlementSubjectSecret);
      const linkedSubjects = normalized.linkedSubjectSource
        ? [entitlementSubject("android", normalized.linkedSubjectSource, config.entitlementSubjectSecret)]
        : [];
      const record = {
        subject,
        platform: normalized.platform,
        productId: normalized.productId,
        state: normalized.state,
        entitledUntil: normalized.entitledUntil,
        updatedAt: new Date(eventTime).toISOString(),
        sourceVersion: eventTime,
        lastEventId: eventId
      };
      return store.apply(record, { eventId, linkedSubjects });
    }
  };
}
