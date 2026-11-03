import { fileURLToPath } from "node:url";
import { systemClock } from "./clock.js";
import { loadConfig } from "./config.js";
import { ContainerRuntime } from "./container-runtime.js";
import { IdleReaper } from "./idle-reaper.js";
import { ModelProviderLayer } from "./model-provider.js";
import { Orchestrator } from "./orchestrator.js";
import { buildApp } from "./server.js";
import { MemoryStore } from "./store.js";

const agentStubPath = fileURLToPath(new URL("./agent-stub.mjs", import.meta.url));
const agentAdapterPath = fileURLToPath(new URL("./agent-adapter.mjs", import.meta.url));

const config = loadConfig();
const clock = systemClock();
const store = new MemoryStore();
const models = new ModelProviderLayer();
const runtime = new ContainerRuntime(agentStubPath, agentAdapterPath);
const orchestrator = new Orchestrator(store, models, runtime, clock, config);
const reaper = new IdleReaper(orchestrator, clock);
const app = buildApp(orchestrator, { logger: true });

const timer = setInterval(() => {
  void reaper.sweep().catch((error) => {
    app.log.error({ err: error }, "idle sweep failed");
  });
}, config.idleCheckIntervalMs);
timer.unref();

let closing = false;
async function shutdown(signal: string): Promise<void> {
  if (closing) return;
  closing = true;
  app.log.info({ signal }, "shutting down");
  clearInterval(timer);
  await orchestrator.shutdown();
  await app.close();
  process.exit(0);
}

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});
process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});

await app.listen({ port: config.port, host: config.host });
app.log.info({ port: config.port, dataDir: config.dataDir }, "verification task api listening");
