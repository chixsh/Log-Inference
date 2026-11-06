import { z } from "zod";

export const TASK_STATUSES = ["created", "running", "completed", "failed", "stopped"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const CONTAINER_STATUSES = ["running", "stopped"] as const;
export type ContainerStatus = (typeof CONTAINER_STATUSES)[number];

export const TaskStatusSchema = z.enum(TASK_STATUSES);
export const ContainerStatusSchema = z.enum(CONTAINER_STATUSES);

export interface SkillInfo {
  id: string;
  label: string;
  summary: string;
}

export interface ModelInfo {
  id: string;
  label: string;
  displayName: string;
  contextWindow: number;
  provider: string;
}

export const SKILLS: SkillInfo[] = [
  {
    id: "verify-ota-flow",
    label: "verify-ota-flow",
    summary: "Check a bug report or log about an install-on-reboot flow and write result.json.",
  },
  {
    id: "verify-log-triage",
    label: "verify-log-triage",
    summary: "Triage pasted error logs into a structured verification result.",
  },
  {
    id: "verify-repro-steps",
    label: "verify-repro-steps",
    summary: "Walk the reproduction steps in the description and record what was observed.",
  },
  {
    id: "verify-signature-check",
    label: "verify-signature-check",
    summary: "Review a signature-mismatch report and record the verification outcome.",
  },
  {
    id: "ota-scene-reconstruct",
    label: "ota-scene-reconstruct",
    summary:
      "Bounded OTA scene reconstruction from incomplete logs; A–E output; confidence short-board.",
  },
];

export const MODELS: ModelInfo[] = [
  {
    id: "qwen3-72b-instruct",
    label: "Qwen3-72B-Instruct (32K)",
    displayName: "Qwen3-72B-Instruct (32K)",
    contextWindow: 32768,
    provider: "model-provider-layer",
  },
  {
    id: "qwen3-32b-instruct",
    label: "Qwen3-32B-Instruct (32K)",
    displayName: "Qwen3-32B-Instruct (32K)",
    contextWindow: 32768,
    provider: "model-provider-layer",
  },
  {
    id: "qwen2.5-coder-32b",
    label: "Qwen2.5-Coder-32B (32K)",
    displayName: "Qwen2.5-Coder-32B (32K)",
    contextWindow: 32768,
    provider: "model-provider-layer",
  },
  {
    id: "grok-4.7",
    label: "Grok 4.7 (256K)",
    displayName: "Grok 4.7 (256K)",
    contextWindow: 256000,
    provider: "xai",
  },
  {
    id: "qmodel_38max",
    label: "Qwen3.8-Max (200K)",
    displayName: "Qwen3.8-Max (200K)",
    contextWindow: 200000,
    provider: "qoder-cn",
  },
];

export function getSkill(id: string): SkillInfo | undefined {
  return SKILLS.find((skill) => skill.id === id);
}

export function getModel(id: string): ModelInfo | undefined {
  return MODELS.find((model) => model.id === id);
}

/** Short pasted text. Logs larger than this belong in a workdir import, not in the string. */
export const MAX_DESCRIPTION_CHARS = 10000;
export const MAX_PROMPT_CHARS = 10000;
/** Single attached log. Enforced while streaming to disk. */
export const MAX_IMPORT_BYTES = 32 * 1024 * 1024;
export const MAX_IMPORT_TOTAL_BYTES = 64 * 1024 * 1024;
export const MAX_IMPORT_FILES = 8;

export const CreateTaskRequestSchema = z.object({
  description: z
    .string()
    .max(MAX_DESCRIPTION_CHARS)
    .refine((value) => value.trim().length > 0, "description is required"),
  skill: z.string().min(1),
  model: z.string().min(1),
  timeout_minutes: z.number().int().min(1).max(1440).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export type CreateTaskRequest = z.infer<typeof CreateTaskRequestSchema>;

export const TaskCreatedResponseSchema = z.object({
  task_id: z.string().uuid(),
  status: z.literal("created"),
  container_id: z.string(),
  created_at: z.string(),
  skill: z.string(),
  model: z.string(),
});
export type TaskCreatedResponse = z.infer<typeof TaskCreatedResponseSchema>;

export const ExecuteRequestSchema = z.object({
  prompt: z.string().min(1).max(MAX_PROMPT_CHARS),
  stream: z.boolean().optional(),
  import_filename: z.string().min(1).max(180).optional(),
});
export type ExecuteRequest = z.infer<typeof ExecuteRequestSchema>;

export const ImportFileSchema = z.object({
  filename: z.string(),
  path: z.string(),
  size: z.number().int().nonnegative(),
  sha256: z.string(),
});
export type ImportFile = z.infer<typeof ImportFileSchema>;

export const ExecuteResponseSchema = z.object({
  accepted: z.boolean(),
  message: z.string(),
  execution_id: z.string().uuid(),
  container_id: z.string(),
});
export type ExecuteResponse = z.infer<typeof ExecuteResponseSchema>;

export const ArtifactSchema = z.object({
  filename: z.string(),
  size: z.number().int().nonnegative(),
  content_type: z.string(),
  created_at: z.string(),
});
export type Artifact = z.infer<typeof ArtifactSchema>;

export const StageStatusSchema = z.enum(["pending", "running", "done", "failed"]);
export type StageStatus = z.infer<typeof StageStatusSchema>;

export const StageSchema = z.object({
  id: z.string(),
  label: z.string(),
  detail: z.string(),
  status: StageStatusSchema,
  duration_s: z.number().optional(),
  substeps: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
        status: StageStatusSchema,
        duration_s: z.number().optional(),
      }),
    )
    .optional(),
});
export type Stage = z.infer<typeof StageSchema>;

export const MetricsSchema = z.object({
  cpu_limit: z.number(),
  cpu_usage: z.number(),
  memory_limit_gb: z.number(),
  memory_used_gb: z.number(),
  time_limit_s: z.number(),
  max_tool_calls: z.number(),
  tool_calls: z.number(),
  output_limit_mb: z.number(),
  output_used_mb: z.number(),
});
export type Metrics = z.infer<typeof MetricsSchema>;

export const TaskDetailSchema = z.object({
  task_id: z.string().uuid(),
  status: TaskStatusSchema,
  skill: z.string(),
  model: z.string(),
  description: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
  last_activity: z.string(),
  container_id: z.string(),
  container_status: z.enum(["running", "stopped", "unknown"]),
  uptime_seconds: z.number().int().nonnegative(),
  logs: z.array(z.string()),
  artifacts: z.array(ArtifactSchema),
  stages: z.array(StageSchema),
  metrics: MetricsSchema,
  current_stage: z.string(),
  busy: z.boolean(),
  model_display: z.string(),
  execution_count: z.number().int().nonnegative(),
  last_heartbeat: z.string().nullable(),
  timeout_minutes: z.number().int(),
  failure_reason: z.string().nullable(),
  last_summary: z.string().nullable(),
  log_bytes: z.number().int().nonnegative(),
  container_pid: z.number().int().nullable(),
});
export type TaskDetail = z.infer<typeof TaskDetailSchema>;

export const TaskSummarySchema = z.object({
  task_id: z.string().uuid(),
  status: TaskStatusSchema,
  skill: z.string(),
  model: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
  description: z.string(),
  model_display: z.string(),
  container_id: z.string().nullable(),
  container_status: z.enum(["running", "stopped", "unknown"]),
});
export type TaskSummary = z.infer<typeof TaskSummarySchema>;

export const TaskListResponseSchema = z.object({
  total: z.number().int().nonnegative(),
  page: z.number().int(),
  page_size: z.number().int(),
  items: z.array(TaskSummarySchema),
});
export type TaskListResponse = z.infer<typeof TaskListResponseSchema>;

export const StopRequestSchema = z.object({
  reason: z.string().max(500).optional(),
});
export type StopRequest = z.infer<typeof StopRequestSchema>;

export const StopResponseSchema = z.object({
  status: z.literal("stopped"),
  stopped_at: z.string(),
});
export type StopResponse = z.infer<typeof StopResponseSchema>;

export const DeleteTaskResponseSchema = z.object({
  task_id: z.string().uuid(),
  deleted: z.literal(true),
});
export type DeleteTaskResponse = z.infer<typeof DeleteTaskResponseSchema>;

/** History keeps this many tasks. Creating another purges the oldest. */
export const MAX_RETAINED_TASKS = 3;

export const CatalogSchema = z.object({
  skills: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      summary: z.string(),
    }),
  ),
  models: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      displayName: z.string(),
      contextWindow: z.number(),
      provider: z.string(),
    }),
  ),
  defaults: z.object({
    timeout_minutes: z.number().int(),
  }),
});
export type Catalog = z.infer<typeof CatalogSchema>;

export const LogEventSchema = z.object({
  seq: z.number().int(),
  line: z.string(),
  ts: z.string(),
});
export type LogEvent = z.infer<typeof LogEventSchema>;

export const DEFAULT_TIMEOUT_MINUTES = 30;
export const DESCRIPTION_EXAMPLE = `Enter the bug description, error logs, or reproduction steps here…

Example:
Device fails to install OTA package on reboot.

Log:
[OTA] Download failed: 403 Forbidden
[OTA] Retrying…
[OTA] Verification failed: signature mismatch}

Reproduction steps:
1. Trigger OTA update
2. Reboot during download
3. Update fails after retry,`;
