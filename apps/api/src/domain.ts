import type { ContainerStatus, Metrics, Stage, StageStatus, TaskStatus } from "@vtask/shared";

export interface TaskRecord {
  task_id: string;
  description: string;
  skill: string;
  model: string;
  model_display: string;
  status: TaskStatus;
  container_id: string | null;
  timeout_minutes: number;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  last_activity: string;
  stopped_at: string | null;
  logs: string[];
  stages: Stage[];
  metrics: Metrics;
  current_stage: string;
  execution_count: number;
  busy: boolean;
  failure_reason: string | null;
  last_summary: string | null;
  injection_sha256: string;
}

export interface ArtifactRecord {
  artifact_id: string;
  task_id: string;
  filename: string;
  path: string;
  size: number;
  content_type: string;
  created_at: string;
}

export interface ContainerRecord {
  task_id: string;
  container_id: string;
  status: ContainerStatus;
  started_at: string;
  stopped_at: string | null;
  workdir: string;
  pid: number | null;
  last_heartbeat: string | null;
  injection_sha256: string;
}

export interface LogEntry {
  seq: number;
  line: string;
  ts: string;
  task_id: string;
}

const STAGE_TEMPLATE: Array<Omit<Stage, "status" | "duration_s"> & { status?: StageStatus }> = [
  { id: "init", label: "Initialization", detail: "Setup environment and context" },
  { id: "context", label: "Context Loading", detail: "Load skill context and session memory" },
  { id: "planning", label: "Planning", detail: "Analyze task and create plan" },
  {
    id: "execution",
    label: "Agent Execution",
    detail: "Agent is executing the plan",
    substeps: [
      { id: "4.1", label: "Tool Selection", status: "pending" },
      { id: "4.2", label: "Code Execution", status: "pending" },
      { id: "4.3", label: "Result Validation", status: "pending" },
      { id: "4.4", label: "Summary", status: "pending" },
    ],
  },
  { id: "verification", label: "Verification", detail: "Validate results and constraints" },
  { id: "finalization", label: "Finalization", detail: "Generate artifacts and cleanup" },
  { id: "completion", label: "Completion", detail: "Turn completed; container still running" },
];

export function freshStages(): Stage[] {
  return STAGE_TEMPLATE.map((stage) => ({
    id: stage.id,
    label: stage.label,
    detail: stage.detail,
    status: "pending",
    substeps: stage.substeps?.map((sub) => ({ ...sub, status: "pending" as const })),
  }));
}

export function initialMetrics(timeoutMinutes: number): Metrics {
  return {
    cpu_limit: 4,
    cpu_usage: 0.04,
    memory_limit_gb: 8,
    memory_used_gb: 0.42,
    time_limit_s: timeoutMinutes * 60,
    max_tool_calls: 200,
    tool_calls: 0,
    output_limit_mb: 10,
    output_used_mb: 0,
  };
}

export function describeStage(stages: Stage[], busy: boolean): string {
  const runningIndex = stages.findIndex((stage) => stage.status === "running");
  if (runningIndex >= 0) {
    return `${stages[runningIndex].label} (Step ${runningIndex + 1}/${stages.length})`;
  }
  const allDone = stages.length > 0 && stages.every((stage) => stage.status === "done");
  if (allDone) {
    return busy ? `Completion (Step ${stages.length}/${stages.length})` : "Awaiting instruction";
  }
  const nextPending = stages.findIndex((stage) => stage.status === "pending");
  if (nextPending > 0) {
    return `${stages[nextPending - 1].label} (Step ${nextPending}/${stages.length})`;
  }
  return "Initialization";
}

export function formatLogLine(isoTime: string, level: string, message: string): string {
  const date = new Date(isoTime);
  const stamp = Number.isNaN(date.getTime())
    ? "00:00:00.000"
    : `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}.${pad(date.getUTCMilliseconds(), 3)}`;
  const clean = message.replace(/mpl-placeholder-[a-f0-9]+/g, "[redacted]").replace(/[^\S\n]+/g, " ").trim();
  return `${stamp}  ${level.padEnd(10)} ${clean}`;
}

export function contentTypeFor(filename: string): string {
  if (filename.endsWith(".json")) return "application/json";
  if (filename.endsWith(".md")) return "text/markdown; charset=utf-8";
  if (filename.endsWith(".log") || filename.endsWith(".txt")) return "text/plain; charset=utf-8";
  return "application/octet-stream";
}

export const ARTIFACT_FILES = ["result.json", "report.md", "verification.log", "session-state.json"] as const;

function pad(value: number, width = 2): string {
  return String(value).padStart(width, "0");
}
