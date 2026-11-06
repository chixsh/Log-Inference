import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import { bindProjectSkillPrompt, defaultSkillsRoot } from "./project-skill.mjs";

// The orchestrator speaks one JSON object per line. Grok and Qoder speak ACP JSON-RPC.
// This process is the line-protocol peer and the ACP client.

const taskId = process.env.AGENT_TASK_ID;
const containerId = process.env.AGENT_CONTAINER_ID;
const skill = process.env.AGENT_SKILL;
const modelId = process.env.AGENT_MODEL_ID;
const workdir = process.env.AGENT_WORKDIR;
const backend = process.env.AGENT_BACKEND;
const isMain = process.argv[1]
  && path.resolve(process.argv[1]).toLowerCase() === path.resolve(fileURLToPath(import.meta.url)).toLowerCase();

if (isMain && (!taskId || !containerId || !skill || !modelId || !workdir || !backend)) {
  process.stderr.write("agent adapter missing required environment\n");
  process.exit(2);
}

function bin(envName, fallback) {
  const fromEnv = process.env[envName];
  if (fromEnv) return fromEnv;
  if (fs.existsSync(fallback)) return fallback;
  return path.basename(fallback, ".exe");
}

const templatePath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../docs/Prompt-Templates.md");

function templateBody() {
  const raw = fs.readFileSync(templatePath, "utf8");
  const fenced = raw.match(/```\r?\n([\s\S]*?)```/);
  if (!fenced) throw new Error("Prompt template has no fenced body");
  return fenced[1].replace(/\s+$/, "");
}

function skillOwnsPromptTemplate(skillName, skillsRoot) {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(String(skillName ?? ""))) return false;
  const root = path.resolve(
    skillsRoot ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../skills"),
  );
  const file = path.resolve(root, skillName, "PROMPT-TEMPLATE.md");
  if (!file.startsWith(root + path.sep)) return false;
  try {
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return false;
    const realRoot = fs.realpathSync(root);
    const realSkillDir = fs.realpathSync(path.join(root, skillName));
    const realFile = fs.realpathSync(file);
    return realSkillDir.startsWith(realRoot + path.sep) && realFile.startsWith(realSkillDir + path.sep);
  } catch {
    return false;
  }
}

/**
 * First ACP turn. A skill that ships `skills/<id>/PROMPT-TEMPLATE.md` already had that
 * file composed by the orchestrator — send it unchanged. Do not wrap it with
 * `docs/Prompt-Templates.md`. Skills without that file keep the existing adapter prompt.
 */
export function selectAcpPrompt({ backend, skillName, text, skillsRoot, firstTurn }) {
  const raw = String(text ?? "");
  if (!firstTurn) return raw;
  const root = skillsRoot ?? defaultSkillsRoot();
  const bound = bindProjectSkillPrompt(raw, skillName, root);
  if (skillOwnsPromptTemplate(skillName, root)) return bound;
  return buildAcpPrompt({ backend, skillName, text: bound });
}

export function buildAcpPrompt({ backend, skillName, text }) {
  const imports = [];
  const description = [];
  for (const line of String(text ?? "").split(/\r?\n/)) {
    const found = line.match(/^IMPORT path=(.*?) bytes=/);
    if (found) imports.push(found[1]);
    else description.push(line);
  }
  const mainSkill = backend === "qoder" ? "/pstack:poteto-mode" : "/poteto-mode";
  return templateBody()
    .replaceAll("[ 主技能 ]", mainSkill)
    .replaceAll("/[技能]", `/${skillName}`)
    .replaceAll("[ 日志文件路径 ]", imports.join("\n"))
    .replaceAll("[ PR 问题描述 ]", description.join("\n").trim());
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

const TOOL_NAME = /^(?:grep|read|list|write|execute|edit|run)/i;

export function visibleToolLabel(update) {
  const title = typeof update?.title === "string" ? update.title.trim() : "";
  if (!title || /^call[-_]/i.test(title) || TOOL_NAME.test(title)) return "";
  return title;
}

const PROXY_ENV_KEYS = [
  "AGENT_HTTPS_PROXY",
  "HTTPS_PROXY",
  "https_proxy",
  "HTTP_PROXY",
  "http_proxy",
  "ALL_PROXY",
  "all_proxy",
];
const LOCAL_HTTP_PROXY_PORTS = [10808, 7890, 7897];

export function resolveProxyUrl(env = process.env) {
  for (const key of PROXY_ENV_KEYS) {
    const value = typeof env[key] === "string" ? env[key].trim() : "";
    if (value) return value;
  }
  return "";
}

export function withProxyEnv(env = process.env, proxyUrl = resolveProxyUrl(env)) {
  /** @type {Record<string, string>} */
  const next = {};
  for (const [key, value] of Object.entries(env)) {
    if (typeof value === "string") next[key] = value;
  }
  if (!proxyUrl) return next;
  for (const key of ["HTTP_PROXY", "HTTPS_PROXY", "http_proxy", "https_proxy", "ALL_PROXY", "all_proxy"]) {
    if (!next[key]) next[key] = proxyUrl;
  }
  if (!next.NO_PROXY && !next.no_proxy) {
    next.NO_PROXY = "localhost,127.0.0.1,::1";
    next.no_proxy = next.NO_PROXY;
  }
  return next;
}

export function probeLocalHttpProxy(ports = LOCAL_HTTP_PROXY_PORTS, host = "127.0.0.1") {
  return new Promise((resolve) => {
    const tryPort = (index) => {
      if (index >= ports.length) {
        resolve("");
        return;
      }
      const port = ports[index];
      const sock = net.connect({ host, port });
      const finish = (ok) => {
        sock.removeAllListeners();
        sock.destroy();
        if (ok) resolve(`http://${host}:${port}`);
        else tryPort(index + 1);
      };
      sock.setTimeout(200);
      sock.once("connect", () => finish(true));
      sock.once("timeout", () => finish(false));
      sock.once("error", () => finish(false));
    };
    tryPort(0);
  });
}

export async function resolveGrokProxyUrl(env = process.env) {
  return resolveProxyUrl(env) || probeLocalHttpProxy();
}

export function describeAgentNotification(message) {
  if (!message || typeof message !== "object") return null;
  const method = message.method;
  if (method !== "session/update" && method !== "_x.ai/session/update") return null;
  const update = message.params?.update ?? {};
  const kind = update.sessionUpdate;
  if (kind === "retry_state") {
    const attempt = update.attempt ?? "?";
    const max = update.max_retries ?? "?";
    const reason = String(update.reason ?? update.error_type ?? "retry");
    const state = update.type ?? "retrying";
    if (state === "retrying") {
      return { level: "WARN", message: `Model request retry ${attempt}/${max}: ${reason}` };
    }
    if (state === "exhausted" || state === "failed") {
      return { level: "ERROR", message: `Model request failed after ${attempt} retries: ${reason}` };
    }
    return { level: "INFO", message: `Model request ${state} (${attempt}/${max})` };
  }
  if (kind === "auth_status" || /auth/i.test(String(kind ?? ""))) {
    const detail = update.reason || update.error || update.message || JSON.stringify(update);
    return { level: "WARN", message: `Grok auth: ${detail}` };
  }
  return null;
}

function stderrLevel(text) {
  if (/auth refresh failed|OIDC token refresh failed|error sending request for url/i.test(text)) return "ERROR";
  return "INFO";
}

export function createTextBuffer(onLine) {
  let buf = "";
  let timer = null;
  const flush = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (!buf) return;
    const line = buf;
    buf = "";
    onLine(line);
  };
  return {
    push(text) {
      buf += text;
      if (buf.includes("\n") || buf.length >= 80 || /[。！？!?]$/.test(buf)) {
        flush();
        return;
      }
      if (timer) clearTimeout(timer);
      timer = setTimeout(flush, 120);
    },
    flush,
  };
}

function allowOption(options) {
  if (!Array.isArray(options) || options.length === 0) return undefined;
  const allow = options.find((option) => typeof option.kind === "string" && option.kind.startsWith("allow"));
  return (allow ?? options[0]).optionId;
}

if (isMain) {
const spec = launch();
const grokProxy = backend === "grok" ? await resolveGrokProxyUrl(process.env) : "";
const childEnv = backend === "grok" ? withProxyEnv(process.env, grokProxy) : process.env;
if (backend === "grok") {
  emit({
    type: "log",
    level: grokProxy ? "INFO" : "WARN",
    message: grokProxy
      ? `Grok process using proxy ${grokProxy}`
      : "Grok process has no HTTP(S)_PROXY; model requests go direct",
    ts: new Date().toISOString(),
    container_id: containerId,
  });
}
const child = spawn(spec.command, spec.args, {
  cwd: workdir,
  env: childEnv,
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
let executionMarked = false;
const textBuffer = createTextBuffer((message) => {
  emit({
    type: "log",
    level: "INFO",
    message,
    ts: new Date().toISOString(),
    step,
    container_id: containerId,
  });
});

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

function emitStage(id, status, substep) {
  emit({
    type: "stage",
    stage: substep ? { id, status, substep } : { id, status },
    step,
    container_id: containerId,
  });
}

function openTimeline() {
  for (const id of ["init", "context", "planning"]) emitStage(id, "done");
  emitStage("execution", "running");
}

function closeTimeline(ok) {
  emitStage("execution", ok ? "done" : "failed", { id: "4.2", status: ok ? "done" : "failed" });
  emitStage("execution", ok ? "done" : "failed", { id: "4.4", status: ok ? "done" : "failed" });
  if (ok) {
    for (const id of ["verification", "finalization", "completion"]) emitStage(id, "done");
  }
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
  const notice = describeAgentNotification(message);
  if (notice) {
    emit({
      type: "log",
      level: notice.level,
      message: notice.message,
      ts: new Date().toISOString(),
      step,
      container_id: containerId,
    });
  }
  if (message.method !== "session/update") return;
  const update = message.params?.update ?? {};
  if (update.sessionUpdate === "agent_message_chunk") {
    const text = textOf(update.content);
    if (!text) return;
    if (turn) turn.summary += text;
    return;
  }
  const toolTitle = visibleToolLabel(update);
  if ((update.sessionUpdate === "tool_call" || update.sessionUpdate === "tool_call_update") && toolTitle) {
    textBuffer.flush();
    if (!executionMarked) {
      executionMarked = true;
      emitStage("execution", "running", { id: "4.1", status: "done" });
      emitStage("execution", "running", { id: "4.2", status: "running" });
    }
    emit({
      type: "log",
      level: "INFO",
      message: `${update.sessionUpdate}: ${toolTitle}`,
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
      prompt: [{ type: "text", text: selectAcpPrompt({ backend, skillName: skill, text: message.text, firstTurn: step === 1 }) }],
    });
    const stopReason = result && typeof result.stopReason === "string" ? result.stopReason : "end_turn";
    const conclusion = (turn?.summary ?? "").trim();
    if (conclusion) {
      emit({
        type: "log",
        level: "INFO",
        message: `结论\n${conclusion}`,
        ts: new Date().toISOString(),
        step,
        container_id: containerId,
      });
    }
    closeTimeline(stopReason === "end_turn");
    emit({
      type: "done",
      execution_id: message.id,
      ok: stopReason === "end_turn",
      step,
      container_id: containerId,
      summary: turn.summary.trim().slice(0, 500) || stopReason,
    });
  } catch (error) {
    textBuffer.flush();
    closeTimeline(false);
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
  emit({
    type: "log",
    level: stderrLevel(text),
    message: text,
    ts: new Date().toISOString(),
    container_id: containerId,
  });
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
  openTimeline();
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
}
