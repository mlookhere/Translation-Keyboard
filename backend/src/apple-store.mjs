import fs from "node:fs";

export function createAppleSignedDataVerifier(config) {
  let verifierPromise;
  return async function appleSignedDataVerifier() {
    if (!config.bundleId || !config.productIds.length || !config.rootCertificatePaths.length) {
      throw new Error("App Store verification is not configured");
    }
    if (!verifierPromise) {
      verifierPromise = (async () => {
        const { SignedDataVerifier, Environment } = await import("@apple/app-store-server-library");
        const environment = config.environment === "Production" ? Environment.PRODUCTION : Environment.SANDBOX;
        const roots = config.rootCertificatePaths.map(path => fs.readFileSync(path));
        return new SignedDataVerifier(
          roots,
          true,
          environment,
          config.bundleId,
          environment === Environment.PRODUCTION ? config.appAppleId : undefined
        );
      })();
    }
    return verifierPromise;
  };
}

export async function createAppleServerApiClient(config) {
  if (!config.bundleId || !config.apiKeyId || !config.apiIssuerId || !config.apiPrivateKeyPath) {
    throw new Error("App Store Server API is not configured");
  }
  const { AppStoreServerAPIClient, Environment } = await import("@apple/app-store-server-library");
  const environment = config.environment === "Production" ? Environment.PRODUCTION : Environment.SANDBOX;
  const signingKey = fs.readFileSync(config.apiPrivateKeyPath, "utf8");
  return new AppStoreServerAPIClient(signingKey, config.apiKeyId, config.apiIssuerId, config.bundleId, environment);
}

export function createAppleVerifier(config) {
  const signedDataVerifier = createAppleSignedDataVerifier(config);
  return async function verifyApple({ signedTransaction }) {
    if (!signedTransaction) throw new Error("Missing App Store transaction");
    const verifier = await signedDataVerifier();
    const transaction = await verifier.verifyAndDecodeTransaction(signedTransaction);
    return validateAppleTransaction(transaction, config);
  };
}

export function createAppleNotificationVerifier(config) {
  const signedDataVerifier = createAppleSignedDataVerifier(config);
  return async function verifyAppleNotification(signedPayload) {
    if (!signedPayload) throw new Error("Missing App Store notification");
    try {
      const verifier = await signedDataVerifier();
      const notification = await verifier.verifyAndDecodeNotification(signedPayload);
      const signedTransaction = notification.data?.signedTransactionInfo;
      if (!signedTransaction) return { notification, transaction: null, renewal: null };
      const transaction = await verifier.verifyAndDecodeTransaction(signedTransaction);
      const renewal = notification.data?.signedRenewalInfo
        ? await verifier.verifyAndDecodeRenewalInfo(notification.data.signedRenewalInfo)
        : null;
      return { notification, transaction, renewal };
    } catch (error) {
      const { VerificationStatus } = await import("@apple/app-store-server-library");
      if (error?.status !== VerificationStatus.RETRYABLE_VERIFICATION_FAILURE) error.invalidNotification = true;
      throw error;
    }
  };
}

export function validateAppleTransaction(transaction, config, now = Date.now()) {
  if (!config.productIds.includes(transaction.productId)) throw new Error("Unexpected App Store product");
  if (transaction.revocationDate) throw new Error("App Store subscription was revoked");
  if (transaction.isUpgraded) throw new Error("App Store transaction was superseded");
  const expiry = Number(transaction.expiresDate);
  if (!Number.isFinite(expiry) || expiry <= now) throw new Error("App Store subscription is expired");
  const subjectSource = transaction.originalTransactionId || transaction.transactionId;
  if (!subjectSource) throw new Error("App Store transaction identity is missing");
  return {
    platform: "apple",
    productId: transaction.productId,
    expiresAt: new Date(expiry).toISOString(),
    subjectSource,
    sourceVersion: Number.isSafeInteger(Number(transaction.signedDate)) ? Number(transaction.signedDate) : now
  };
}

export function normalizeAppleLifecycle({ notification, transaction, renewal }, config, now = Date.now()) {
  if (!transaction || !config.productIds.includes(transaction.productId)) return null;
  const subjectSource = transaction.originalTransactionId || transaction.transactionId;
  const sourceVersion = Number(notification?.signedDate || transaction.signedDate || 0);
  const eventId = String(notification?.notificationUUID || "");
  const expiry = Number(transaction.expiresDate);
  if (!subjectSource || !eventId || !Number.isSafeInteger(sourceVersion) || sourceVersion <= 0 || !Number.isFinite(expiry)) {
    throw new Error("Incomplete App Store lifecycle notification");
  }

  const graceExpiry = Number(renewal?.gracePeriodExpiresDate || 0);
  let state = "inactive";
  let entitledUntil = expiry;
  if (!transaction.revocationDate && !transaction.isUpgraded) {
    if (graceExpiry > now) {
      state = "grace";
      entitledUntil = graceExpiry;
    } else if (expiry > now) {
      state = "active";
    }
  }

  return {
    eventId: `apple:${eventId}`,
    subjectSource,
    record: {
      platform: "apple",
      productId: transaction.productId,
      state,
      entitledUntil: new Date(Math.max(0, entitledUntil)).toISOString(),
      updatedAt: new Date(sourceVersion).toISOString(),
      sourceVersion
    }
  };
}
