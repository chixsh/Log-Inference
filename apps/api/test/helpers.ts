import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { FastifyInstance } from "fastify";
import { ManualClock } from "../src/clock.js";
import { loadConfig, type AppConfig } from "../src/config.js";
import { ContainerRuntime } from "../src/container-runtime.js";
import { IdleReaper } from "../src/idle-reaper.js";
import { ModelProviderLayer } from "../src/model-provider.js";
import { Orchestrator } from "../src/orchestrator.js";
import { buildApp } from "../src/server.js";
import { MemoryStore } from "../src/store.js";

const agentStubPath = fileURLToPath(new URL("../src/agent-stub.mjs", import.meta.url));

export interface TestStack {
  dir: string;
  clock: ManualClock;
  store: MemoryStore;
  models: ModelProviderLayer;
  orch: Orchestrator;
  reaper: IdleReaper;
  app: FastifyInstance;
  config: AppConfig;
  close: () => Promise<void>;
}

export function makeStack(
  overrides?: Partial<Pick<AppConfig, "maxContainers" | "defaultTimeoutMinutes" | "skillsRoot">>,
): TestStack {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vtask-"));
  const clock = new ManualClock(Date.parse("2026-11-02T00:00:00.000Z"));
  const store = new MemoryStore();
  const models = new ModelProviderLayer();
  const runtime = new ContainerRuntime(agentStubPath);
  const config: AppConfig = {
    ...loadConfig({}),
    dataDir: dir,
    maxContainers: overrides?.maxContainers ?? 8,
    defaultTimeoutMinutes: overrides?.defaultTimeoutMinutes ?? loadConfig({}).defaultTimeoutMinutes,
    skillsRoot: overrides?.skillsRoot,
  };
  const orch = new Orchestrator(store, models, runtime, clock, config);
  const reaper = new IdleReaper(orch, clock);
  const app = buildApp(orch);
  return {
    dir,
    clock,
    store,
    models,
    orch,
    reaper,
    app,
    config,
    async close() {
      await orch.shutdown();
      await app.close();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

export async function waitFor(predicate: () => boolean | Promise<boolean>, ms = 8000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < ms) {
    if (await predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("timed out waiting for condition");
}

export const SAMPLE_TASK = {
  description: "Device fails to install OTA package on reboot.\n[OTA] Verification failed: signature mismatch",
  skill: "ota-scene-reconstruct",
  model: "qwen3-72b-instruct",
};
