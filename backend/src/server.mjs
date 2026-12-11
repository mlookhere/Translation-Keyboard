import http from "node:http";
import { createApp } from "./app.mjs";
import { readConfig } from "./config.mjs";
import { readPhaseBConfig } from "../scripts/phase-b-config.mjs";
import { createAccessPolicy } from "./access-policy.mjs";
import { createEntitlementLifecycleService } from "./entitlement-lifecycle.mjs";
import { createEntitlementService } from "./entitlement.mjs";
import { createSqliteEntitlementStore } from "./entitlement-store.mjs";
import { createGeminiProvider } from "./providers/gemini.mjs";
import { createOpenAIProvider } from "./providers/openai.mjs";

const config = process.argv.includes("--phase-b") ? readPhaseBConfig() : readConfig();
const provider = config.provider === "openai" ? createOpenAIProvider(config.openai) : createGeminiProvider(config.gemini);
const entitlementStore = config.accessMode === "store" ? createSqliteEntitlementStore(config.entitlementDbPath) : null;
const accessPolicy = createAccessPolicy(config, { entitlementStore });
const entitlementService = config.accessMode === "store"
  ? createEntitlementService(config, { entitlementStore })
  : { verify: async () => { throw new Error("Store access disabled"); } };
const lifecycleService = config.accessMode === "store"
  ? createEntitlementLifecycleService(config, { store: entitlementStore })
  : null;
const server = http.createServer(createApp({ provider, entitlementService, lifecycleService, accessPolicy, config }));
server.listen(config.port, "0.0.0.0", () => {
  console.log(`translate-keyboard backend listening on :${config.port} (${provider.name}, ${config.accessMode})`);
});

function shutdown() {
  server.close(() => {
    entitlementStore?.close();
    process.exit(0);
  });
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
