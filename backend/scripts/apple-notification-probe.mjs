import { readConfig } from "../src/config.mjs";
import { createAppleServerApiClient } from "../src/apple-store.mjs";

const config = readConfig();
if (config.apple.environment !== "Sandbox") {
  throw new Error("Phase B Apple notification testing requires APPLE_ENVIRONMENT=Sandbox");
}

const client = await createAppleServerApiClient(config.apple);
const token = process.argv[2] || "";
if (token) {
  const status = await client.getTestNotificationStatus(token);
  const { signedPayload: _signedPayload, ...safeStatus } = status || {};
  console.log(JSON.stringify(safeStatus, null, 2));
} else {
  const result = await client.requestTestNotification();
  if (!result?.testNotificationToken) throw new Error("Apple did not return a test notification token");
  console.log(result.testNotificationToken);
}
