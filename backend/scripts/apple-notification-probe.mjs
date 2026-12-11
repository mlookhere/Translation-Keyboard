import { readPhaseBConfig } from "./phase-b-config.mjs";
import { createAppleServerApiClient } from "../src/apple-store.mjs";

const config = readPhaseBConfig();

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
