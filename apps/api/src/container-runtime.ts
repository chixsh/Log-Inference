import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import type { ModelInjection } from "./model-provider.js";

export type AgentEvent =
  | { type: "ready"; container_id: string; task_id: string; model_injections: number; nonce: string }
  | { type: "log"; level: string; message: string; ts: string; step?: number; container_id?: string }
  | {
      type: "stage";
      stage: {
        id: string;
        label: string;
        detail?: string;
        status: string;
        substep?: { id: string; label: string; status: string };
      };
      step?: number;
      container_id?: string;
    }
  | { type: "artifact"; filename: string; container_id?: string }
  | {
      type: "metrics";
      container_id?: string;
      cpu_usage: number;
      memory_used_gb: number;
      tool_calls: number;
      output_used_mb: number;
      elapsed_s: number;
    }
  | { type: "done"; execution_id: string; ok: boolean; step: number; container_id: string; summary?: string }
  | { type: "heartbeat"; container_id?: string; ts: string }
  | { type: "stopping"; container_id?: string };

export interface CreateContainerOptions {
  taskId: string;
  skill: string;
  workdir: string;
  injection: ModelInjection;
  onEvent: (event: AgentEvent) => void;
  onExit: (code: number | null, signal: NodeJS.Signals | null) => void;
}

interface Slot {
  containerId: string;
  child: ChildProcess;
}

export function parseAgentLine(line: string): AgentEvent | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  try {
    const value = JSON.parse(trimmed) as AgentEvent;
    if (!value || typeof value !== "object" || typeof value.type !== "string") return null;
    return value;
  } catch {
    return { type: "log", level: "INFO", message: trimmed, ts: new Date().toISOString() };
  }
}

export function agentBackend(modelId: string): "grok" | "qoder" | undefined {
  if (modelId === "grok-4.7" || modelId.startsWith("grok-")) return "grok";
  if (modelId === "qmodel_38max") return "qoder";
  return undefined;
}

export class ContainerRuntime {
  private readonly slots = new Map<string, Slot>();

  constructor(
    private readonly agentEntry: string,
    private readonly adapterEntry?: string,
  ) {}

  async create(options: CreateContainerOptions): Promise<{ containerId: string; pid: number }> {
    fs.mkdirSync(options.workdir, { recursive: true });
    fs.writeFileSync(path.join(options.workdir, "config.toml"), options.injection.configToml, "utf8");
    const containerId = `cnt_${randomBytes(6).toString("hex")}`;
    const backend = agentBackend(options.injection.modelId);
    if (backend && !this.adapterEntry) {
      throw new Error(`No adapter configured for the ${backend} agent`);
    }
    const child = spawn(process.execPath, [backend ? this.adapterEntry! : this.agentEntry], {
      cwd: options.workdir,
      env: {
        ...process.env,
        ...options.injection.env,
        AGENT_TASK_ID: options.taskId,
        AGENT_CONTAINER_ID: containerId,
        AGENT_SKILL: options.skill,
        AGENT_MODEL_ID: options.injection.modelId,
        AGENT_MODEL_DISPLAY: options.injection.displayName,
        AGENT_WORKDIR: options.workdir,
        AGENT_FAST: process.env.AGENT_FAST ?? "0",
        AGENT_BACKEND: backend ?? "",
        PATH: process.env.PATH ?? "",
      },
      stdio: ["pipe", "pipe", "pipe"],
    });
    this.slots.set(options.taskId, { containerId, child });
    try {
      await this.waitUntilReady(child, options.onEvent, options.onExit, backend ? 20_000 : 8_000);
    } catch (error) {
      child.kill("SIGKILL");
      this.slots.delete(options.taskId);
      throw error;
    }
    return { containerId, pid: child.pid ?? -1 };
  }

  send(taskId: string, message: unknown): void {
    const slot = this.slots.get(taskId);
    if (!slot || !slot.child.stdin || slot.child.stdin.destroyed || slot.child.exitCode !== null) {
      throw new Error(`ACP channel is closed for task ${taskId}`);
    }
    slot.child.stdin.write(`${JSON.stringify(message)}\n`);
  }

  async destroy(taskId: string): Promise<void> {
    const slot = this.slots.get(taskId);
    if (!slot) return;
    const { child } = slot;
    if (child.exitCode !== null || child.signalCode !== null) {
      this.slots.delete(taskId);
      return;
    }
    try {
      child.stdin?.write(`${JSON.stringify({ type: "stop" })}\n`);
    } catch {
      // The process may already be gone.
    }
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
      }, 1500);
      child.once("exit", () => {
        clearTimeout(timer);
        resolve();
      });
    });
    this.slots.delete(taskId);
  }

  private waitUntilReady(
    child: ChildProcess,
    onEvent: (event: AgentEvent) => void,
    onExit: (code: number | null, signal: NodeJS.Signals | null) => void,
    readyMs: number,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      let settled = false;
      const rl = readline.createInterface({ input: child.stdout! });
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error("timed out waiting for the agent ACP ready line"));
      }, readyMs);

      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (error) reject(error);
        else resolve();
      };

      rl.on("line", (line) => {
        const event = parseAgentLine(line);
        if (!event) return;
        if (event.type === "ready" && !settled) {
          onEvent(event);
          finish();
          return;
        }
        onEvent(event);
      });

      child.stderr?.on("data", (buf: Buffer) => {
        const text = buf.toString("utf8").trim();
        if (!text) return;
        onEvent({ type: "log", level: "ERROR", message: text, ts: new Date().toISOString() });
      });

      child.once("error", (error) => {
        finish(error instanceof Error ? error : new Error(String(error)));
      });

      child.once("exit", (code, signal) => {
        if (!settled) {
          finish(new Error(`agent exited before ready (${code ?? signal ?? "unknown"})`));
          return;
        }
        onExit(code, signal);
      });
    });
  }
}

