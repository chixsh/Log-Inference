import path from "node:path";
import { DEFAULT_TIMEOUT_MINUTES } from "@vtask/shared";

export interface AppConfig {
  port: number;
  host: string;
  dataDir: string;
  defaultTimeoutMinutes: number;
  idleCheckIntervalMs: number;
  maxContainers: number;
  /** Override for tests. Production leaves this unset and uses the repository `skills/` directory. */
  skillsRoot?: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    port: numberFrom(env.PORT, 43110),
    host: env.HOST ?? "0.0.0.0",
    dataDir: env.DATA_DIR ?? path.join(process.cwd(), "data"),
    defaultTimeoutMinutes: numberFrom(env.IDLE_TIMEOUT_MINUTES, DEFAULT_TIMEOUT_MINUTES),
    idleCheckIntervalMs: numberFrom(env.IDLE_CHECK_INTERVAL_MS, 5000),
    maxContainers: numberFrom(env.MAX_CONTAINERS, 4),
  };
}

function numberFrom(value: string | undefined, fallback: number): number {
  if (value === undefined || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return parsed;
}
