import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";

// The orchestrator speaks one JSON object per line. Grok and Qoder speak ACP JSON-RPC.
// This process is the line-protocol peer and the ACP client.

const taskId = process.env.AGENT_TASK_ID;
const containerId = process.env.AGENT_CONTAINER_ID;
const skill = process.env.AGENT_SKILL;
const modelId = process.env.AGENT_MODEL_ID;
const workdir = process.env.AGENT_WORKDIR;
const backend = process.env.AGENT_BACKEND;

if (!taskId || !containerId || !skill || !modelId || !workdir || !backend) {
  process.stderr.write("agent adapter missing required environment\n");
  process.exit(2);
}

function bin(envName, fallback) {
  const fromEnv = process.env[envName];
  if (fromEnv) return fromEnv;
  if (fs.existsSync(fallback)) return fallback;
  return path.basename(fallback, ".exe");
}

function launch() {
  if (backend === "grok") {
    return {
      command: bin("GROK_BIN", path.join(os.homedir(), ".grok", "bin", "grok.exe")),
      args: ["agent", "--always-approve", "-m", modelId, "stdio"],
    };
  }
  if (backend === "qoder") {
    const args = ["--acp", "-m", modelId, "--permission-mode", "bypass_permissions"];
    if (/^\d+$/.test(process.env.MODEL_CONTEXT_WINDOW ?? "")) {
      args.push("--context-window", process.env.MODEL_CONTEXT_WINDOW);
    }
    return {
      command: bin("QODER_BIN", path.join(os.homedir(), ".qoder-cn", "bin", "qoderclicn", "qoderclicn.exe")),
      args,
    };
  }
  process.stderr.write(`unknown agent backend ${backend}\n`);
  process.exit(2);
}

function emit(event) {
  process.stdout.write(`${JSON.stringify(event)}\n`);
}

function textOf(content) {
  if (!content) return "";
  if (typeof content === "string") return content;
  if (typeof content.text === "string") return content.text;
  return "";
}

function allowOption(options) {
  if (!Array.isArray(options) || options.length === 0) return undefined;
  const allow = options.find((option) => typeof option.kind === "string" && option.kind.startsWith("allow"));
  return (allow ?? options[0]).optionId;
}

const spec = launch();
const child = spawn(spec.command, spec.args, {
  cwd: workdir,
  env: process.env,
  stdio: ["pipe", "pipe", "pipe"],
});
let stopping = false;
let nextId = 1;
let sessionId = "";
let step = 0;
/** @type {Map<number, { resolve: (value: unknown) => void, reject: (error: Error) => void }>} */
const pending = new Map();
/** @type {string[]} */
const queued = [];
let turn = null;

function fail(message) {
  if (stopping) return;
  stopping = true;
  emit({
    type: "log",
    level: "ERROR",
    message,
    ts: new Date().toISOString(),
    container_id: containerId,
  });
  killChild();
  process.exit(1);
}

function killChild() {
  if (child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === "win32" && child.pid) {
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    return;
  }
  child.kill("SIGKILL");
}

function send(method, params) {
  const id = nextId;
  nextId += 1;
  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
  });
}

function reply(id, result) {
  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, result })}\n`);
}

function onAgentMessage(message) {
  if (message.id !== undefined && pending.has(message.id) && message.method === undefined) {
    const waiter = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) {
      const text = message.error.message || JSON.stringify(message.error);
      waiter.reject(new Error(text));
      return;
    }
    waiter.resolve(message.result ?? {});
    return;
  }
  if (message.id !== undefined && message.method === "session/request_permission") {
    const optionId = allowOption(message.params?.options);
    reply(message.id, optionId ? { outcome: { outcome: "selected", optionId } } : { outcome: { outcome: "cancelled" } });
    return;
  }
  if (message.id !== undefined && message.method) {
    child.stdin.write(
      `${JSON.stringify({ jsonrpc: "2.0", id: message.id, error: { code: -32601, message: `unsupported ${message.method}` } })}\n`,
    );
    return;
  }
  if (message.method !== "session/update") return;
  const update = message.params?.update ?? {};
  if (update.sessionUpdate === "agent_message_chunk") {
    const text = textOf(update.content);
    if (!text) return;
    if (turn) turn.summary += text;
    emit({
      type: "log",
      level: "INFO",
      message: text,
      ts: new Date().toISOString(),
      step,
      container_id: containerId,
    });
    return;
  }
  if (update.sessionUpdate === "tool_call" || update.sessionUpdate === "tool_call_update") {
    const title = update.title || update.toolCallId || update.sessionUpdate;
    emit({
      type: "log",
      level: "INFO",
      message: `${update.sessionUpdate}: ${title}`,
      ts: new Date().toISOString(),
      step,
      container_id: containerId,
    });
  }
}

async function runPrompt(message) {
  step += 1;
  turn = { summary: "" };
  try {
    const result = await send("session/prompt", {
      sessionId,
      prompt: [{ type: "text", text: `Skill: ${skill}\n\n${message.text ?? ""}` }],
    });
    const stopReason = result && typeof result.stopReason === "string" ? result.stopReason : "end_turn";
    emit({
      type: "done",
      execution_id: message.id,
      ok: stopReason === "end_turn",
      step,
      container_id: containerId,
      summary: turn.summary.trim().slice(0, 500) || stopReason,
    });
  } catch (error) {
    emit({
      type: "done",
      execution_id: message.id,
      ok: false,
      step,
      container_id: containerId,
      summary: error instanceof Error ? error.message : String(error),
    });
  } finally {
    turn = null;
  }
}

async function drain() {
  if (turn || !sessionId) return;
  const next = queued.shift();
  if (!next) return;
  await runPrompt(next);
  await drain();
}

const childLines = readline.createInterface({ input: child.stdout });
childLines.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    onAgentMessage(JSON.parse(trimmed));
  } catch {
    emit({
      type: "log",
      level: "INFO",
      message: trimmed,
      ts: new Date().toISOString(),
      container_id: containerId,
    });
  }
});
child.stderr.on("data", (buf) => {
  const text = buf.toString("utf8").trim();
  if (!text || stopping) return;
  emit({ type: "log", level: "INFO", message: text, ts: new Date().toISOString(), container_id: containerId });
});
child.once("exit", (code, signal) => {
  if (stopping) return;
  fail(`agent exited (${code ?? signal ?? "unknown"})`);
});
child.once("error", (error) => {
  fail(error instanceof Error ? error.message : String(error));
});

const parent = readline.createInterface({ input: process.stdin });
parent.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let message;
  try {
    message = JSON.parse(trimmed);
  } catch {
    return;
  }
  if (message.type === "stop") {
    stopping = true;
    emit({ type: "stopping", container_id: containerId });
    killChild();
    process.exit(0);
  }
  if (message.type === "prompt") {
    queued.push(message);
    void drain();
  }
});

try {
  await send("initialize", {
    protocolVersion: 1,
    clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false },
    clientInfo: { name: "vtask", version: "0.1.0" },
  });
  const created = await send("session/new", {
    cwd: workdir,
    mcpServers: [],
    ...(backend === "grok" ? { _meta: { yoloMode: true } } : {}),
  });
  sessionId = created.sessionId;
  if (!sessionId) fail("agent did not return a session id");
  emit({
    type: "ready",
    container_id: containerId,
    task_id: taskId,
    model_injections: 1,
    nonce: process.env.MODEL_INJECTION_NONCE || "unknown",
  });
  const heartbeat = setInterval(() => {
    emit({ type: "heartbeat", container_id: containerId, ts: new Date().toISOString() });
  }, 5000);
  heartbeat.unref();
  void drain();
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
