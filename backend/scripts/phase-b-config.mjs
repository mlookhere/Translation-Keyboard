import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { readConfig } from "../src/config.mjs";

export function readPhaseBConfig(path = ".env.phase-b") {
  const env = parseEnv(readFileSync(path, "utf8"));
  if (env.ACCESS_MODE !== "store") {
    throw new Error("Phase B requires ACCESS_MODE=store");
  }
  if (env.APPLE_ENVIRONMENT !== "Sandbox") {
    throw new Error("Phase B requires APPLE_ENVIRONMENT=Sandbox");
  }
  if (!env.ENTITLEMENT_DB_PATH || env.ENTITLEMENT_DB_PATH === ":memory:") {
    throw new Error("Phase B requires an explicit persistent ENTITLEMENT_DB_PATH");
  }
  return readConfig(env);
}
