import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { streamImportSummary } from "./import-stream.mjs";

const taskId = process.env.AGENT_TASK_ID;
const containerId = process.env.AGENT_CONTAINER_ID;
const skill = process.env.AGENT_SKILL;
const modelId = process.env.AGENT_MODEL_ID;
const modelDisplay = process.env.AGENT_MODEL_DISPLAY || modelId;
const workdir = process.env.AGENT_WORKDIR;
const fast = process.env.AGENT_FAST === "1";

if (!taskId || !containerId || !skill || !modelId || !workdir) {
  process.stderr.write("agent stub missing required environment\n");
  process.exit(2);
}

const configPath = path.join(workdir, "config.toml");
if (!fs.existsSync(configPath)) {
  process.stderr.write("config.toml missing; model config must be injected at container create\n");
  process.exit(3);
}

const configToml = fs.readFileSync(configPath, "utf8");
const nonceMatch = configToml.match(/^nonce = "(.+)"$/m);
const nonce = nonceMatch ? nonceMatch[1] : "unknown";
const configStat = fs.statSync(configPath);
const apiKeyPresent = Boolean(process.env.MODEL_API_KEY);

const session = {
  task_id: taskId,
  container_id: containerId,
  skill,
  model_id: modelId,
  model_display: modelDisplay,
  nonce,
  model_loads: 1,
  api_key_present: apiKeyPresent,
  api_key_redacted: true,
  prompts: [],
  started_at: new Date().toISOString(),
};

function emit(event) {
  process.stdout.write(`${JSON.stringify(event)}\n`);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function writeArtifacts(step, prompt, ok, durationMs, imports = []) {
  const now = new Date().toISOString();
  const sessionId = `sess_${containerId.replace(/^cnt_/, "").slice(0, 8)}`;
  const result = {
    task_id: taskId,
    session_id: sessionId,
    container_id: containerId,
    status: ok ? "success" : "failed",
    summary: ok
      ? `Skill ${skill} completed on container ${containerId} (execution ${step}). Model config was injected once.`
      : `Skill ${skill} reported a failure on container ${containerId} (execution ${step}).`,
    skill,
    model: modelId,
    model_display: modelDisplay,
    model_injections: session.model_loads,
    execution_count: step,
    match: ok,
    duration_ms: durationMs,
    metrics: {
      tests_passed: ok ? 8 + step : 2,
      tests_skipped: 1,
      execution_time_s: Number((durationMs / 1000).toFixed(2)),
      confidence: ok ? 0.98 : 0.41,
    },
    artifacts: ["result.json", "report.md", "verification.log", "session-state.json"],
    last_prompt_excerpt: prompt.slice(0, 240),
    completed_at: now,
  };
  fs.writeFileSync(path.join(workdir, "result.json"), `${JSON.stringify(result, null, 2)}\n`);
  fs.writeFileSync(
    path.join(workdir, "report.md"),
    [
      "# Verification report",
      "",
      `- Task: ${taskId}`,
      `- Session: ${sessionId}`,
      `- Container: ${containerId}`,
      `- Skill: ${skill}`,
      `- Model: ${modelDisplay}`,
      `- Execution: ${step}`,
      `- Model injections: ${session.model_loads}`,
      `- Outcome: ${result.status}`,
      "",
      "## Prompt",
      "",
      prompt,
      "",
      "## Imported logs",
      "",
      imports.length === 0
        ? "(none)"
        : imports
            .map(
              (item) =>
                `- path: ${item.path}\n- bytes: ${item.bytes}\n- sha256: ${item.sha256}\n- lines: ${item.lines}\n- first: ${item.firstLines.join(" | ")}`,
            )
            .join("\n"),
      "",
    ].join("\n"),
  );
  fs.appendFileSync(
    path.join(workdir, "verification.log"),
    `${now} step=${step} container=${containerId} injections=${session.model_loads} status=${result.status}\n`,
  );
  fs.writeFileSync(
    path.join(workdir, "session-state.json"),
    `${JSON.stringify({ ...session, config_mtime_ms: configStat.mtimeMs, updated_at: now }, null, 2)}\n`,
  );
  return result;
}

async function handlePrompt(msg) {
  const step = session.prompts.length + 1;
  const prompt = String(msg.text ?? "");
  session.prompts.push({ id: msg.id, text: prompt, at: new Date().toISOString() });
  const fail = prompt.includes("SIMULATE_FAIL");
  const gap = fast ? 6 : 80;
  const started = Date.now();

  const sendLog = async (level, message) => {
    emit({
      type: "log",
      level,
      message,
      ts: new Date().toISOString(),
      step,
      container_id: containerId,
    });
    await sleep(gap);
  };
  const sendStage = async (stage) => {
    emit({ type: "stage", stage, step, container_id: containerId });
    await sleep(fast ? 1 : 20);
  };

  await sendStage({
    id: "init",
    label: "Initialization",
    detail: "Setup environment and context",
    status: "running",
  });
  if (step === 1) {
    await sendLog("INFO", `Agent initialized with model ${modelDisplay}`);
    await sendLog("INFO", `Model config injected once at container creation (nonce ${nonce}).`);
  } else {
    await sendLog("INFO", `Continuing session on container ${containerId} (step ${step})`);
    await sendLog(
      "INFO",
      `Reusing container ${containerId}. Model config was not re-injected (loads=${session.model_loads}).`,
    );
  }
  await sendStage({
    id: "init",
    label: "Initialization",
    detail: "Setup environment and context",
    status: "done",
  });

  await sendStage({
    id: "context",
    label: "Context Loading",
    detail: "Load skill context and session memory",
    status: "running",
  });
  await sendLog("INFO", `Skill loaded: ${skill}. Toolset loaded: 6 tools available.`);
  await sendLog("INFO", `Container ${containerId} workdir ready. Session prompts so far: ${step}.`);
  await sendStage({
    id: "context",
    label: "Context Loading",
    detail: "Load skill context and session memory",
    status: "done",
  });

  await sendStage({
    id: "planning",
    label: "Planning",
    detail: "Analyze task and create plan",
    status: "running",
  });
  await sendLog("INFO", `Executing step ${step} / skill ${skill}`);
  await sendStage({
    id: "planning",
    label: "Planning",
    detail: "Analyze task and create plan",
    status: "done",
  });

  await sendStage({
    id: "execution",
    label: "Agent Execution",
    detail: "Agent is executing the plan",
    status: "running",
    substep: { id: "4.1", label: "Tool Selection", status: "running" },
  });
  await sendLog("TOOL_CALL", `search_context(query=${JSON.stringify(prompt.slice(0, 72))})`);
  await sendStage({
    id: "execution",
    label: "Agent Execution",
    detail: "Agent is executing the plan",
    status: "running",
    substep: { id: "4.1", label: "Tool Selection", status: "done" },
  });
  await sendLog("TOOL_RESULT", `Matched session notes for container ${containerId} (${step} prompt(s) in memory)`);

  const unchanged = fs.statSync(configPath).mtimeMs === configStat.mtimeMs;
  await sendStage({
    id: "execution",
    label: "Agent Execution",
    detail: "Agent is executing the plan",
    status: "running",
    substep: { id: "4.2", label: "Code Execution", status: "running" },
  });
  await sendLog("TOOL_CALL", `read_artifact(path="config.toml")`);
  await sendLog(
    "TOOL_RESULT",
    unchanged
      ? `config.toml unchanged since container create (nonce ${nonce})`
      : "config.toml changed after creation",
  );
  await sendLog("TOOL_CALL", `execute_skill(skill="${skill}", container="${containerId}")`);
  await sendLog(
    "TOOL_RESULT",
    fail
      ? `Skill ${skill} returned a simulated failure`
      : `Skill ${skill} returned success on container ${containerId}`,
  );
  await sendStage({
    id: "execution",
    label: "Agent Execution",
    detail: "Agent is executing the plan",
    status: "running",
    substep: { id: "4.2", label: "Code Execution", status: "done" },
  });

  const imports = [];
  const importPattern = /^IMPORT path=(\S+) bytes=(\d+) sha256=([a-f0-9]{64})$/gm;
  for (const match of prompt.matchAll(importPattern)) {
    try {
      const summary = await streamImportSummary(match[1], workdir);
      imports.push(summary);
      await sendLog(
        "INFO",
        `Import streamed path=${summary.path} bytes=${summary.bytes} sha256=${summary.sha256} lines=${summary.lines} first=${JSON.stringify(summary.firstLines[0] ?? "")}`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await sendLog("ERROR", `Import rejected: ${message}`);
    }
  }

  const result = writeArtifacts(step, prompt, !fail, Date.now() - started, imports);

  await sendStage({
    id: "execution",
    label: "Agent Execution",
    detail: "Agent is executing the plan",
    status: "running",
    substep: { id: "4.3", label: "Result Validation", status: "running" },
  });
  await sendLog("TOOL_CALL", `validate_result_schema(path="result.json")`);
  await sendLog(
    "TOOL_RESULT",
    `result.json ok · container_id=${containerId} · execution_count=${step} · model_injections=${session.model_loads}`,
  );
  await sendStage({
    id: "execution",
    label: "Agent Execution",
    detail: "Agent is executing the plan",
    status: "running",
    substep: { id: "4.3", label: "Result Validation", status: "done" },
  });
  await sendStage({
    id: "execution",
    label: "Agent Execution",
    detail: "Agent is executing the plan",
    status: "running",
    substep: { id: "4.4", label: "Summary", status: "done" },
  });
  await sendStage({
    id: "execution",
    label: "Agent Execution",
    detail: "Agent is executing the plan",
    status: "done",
  });

  await sendStage({
    id: "verification",
    label: "Verification",
    detail: "Validate results and constraints",
    status: "done",
  });
  await sendStage({
    id: "finalization",
    label: "Finalization",
    detail: "Generate artifacts and cleanup",
    status: "running",
  });
  for (const filename of result.artifacts) {
    emit({ type: "artifact", filename, container_id: containerId });
  }
  await sendLog("INFO", `Artifacts written under container ${containerId}. Process stays alive for reuse.`);
  await sendStage({
    id: "finalization",
    label: "Finalization",
    detail: "Generate artifacts and cleanup",
    status: "done",
  });
  await sendStage({
    id: "completion",
    label: "Completion",
    detail: "Turn completed; container still running",
    status: "done",
  });

  emit({
    type: "metrics",
    container_id: containerId,
    cpu_usage: Math.min(0.72, 0.18 + step * 0.08),
    memory_used_gb: Number((1.4 + step * 0.35).toFixed(2)),
    tool_calls: 4 + (step - 1) * 4,
    output_used_mb: Number((0.35 + step * 0.22).toFixed(2)),
    elapsed_s: Math.max(1, Math.round((Date.now() - started) / 1000)),
  });
  emit({
    type: "done",
    execution_id: msg.id,
    ok: !fail,
    step,
    container_id: containerId,
    summary: result.summary,
  });
}

const queue = [];
let draining = false;

async function drain() {
  if (draining) return;
  draining = true;
  try {
    while (queue.length) {
      const msg = queue.shift();
      try {
        await handlePrompt(msg);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        emit({
          type: "log",
          level: "ERROR",
          message,
          ts: new Date().toISOString(),
          container_id: containerId,
        });
        emit({
          type: "done",
          execution_id: msg.id,
          ok: false,
          step: session.prompts.length,
          container_id: containerId,
          summary: message,
        });
      }
    }
  } finally {
    draining = false;
  }
  if (queue.length) void drain();
}

emit({
  type: "ready",
  container_id: containerId,
  task_id: taskId,
  model_injections: session.model_loads,
  nonce,
});

const rl = readline.createInterface({ input: process.stdin });
rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let msg;
  try {
    msg = JSON.parse(trimmed);
  } catch {
    return;
  }
  if (msg.type === "stop") {
    fs.writeFileSync(
      path.join(workdir, "session-state.json"),
      `${JSON.stringify({ ...session, stopped: true, updated_at: new Date().toISOString() }, null, 2)}\n`,
    );
    emit({ type: "stopping", container_id: containerId });
    process.exit(0);
  }
  if (msg.type === "prompt") {
    queue.push(msg);
    void drain();
  }
});

const heartbeat = setInterval(() => {
  emit({ type: "heartbeat", container_id: containerId, ts: new Date().toISOString() });
}, fast ? 250 : 5000);
heartbeat.unref();
