import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  CreateTaskRequestSchema,
  ExecuteRequestSchema,
  StopRequestSchema,
  getModel,
  type Artifact,
  type ExecuteResponse,
  type StageStatus,
  type StopResponse,
  type TaskCreatedResponse,
  type TaskDetail,
  type DeleteTaskResponse,
  type TaskListResponse,
  type TaskStatus,
  type TaskSummary,
  MAX_RETAINED_TASKS,
} from "@vtask/shared";
import { iso, type Clock } from "./clock.js";
import type { AppConfig } from "./config.js";
import { ContainerRuntime, type AgentEvent } from "./container-runtime.js";
import {
  ARTIFACT_FILES,
  contentTypeFor,
  describeStage,
  formatLogLine,
  freshStages,
  initialMetrics,
  type ContainerRecord,
  type TaskRecord,
} from "./domain.js";
import { HttpError } from "./http-error.js";
import { ModelProviderLayer } from "./model-provider.js";
import { MemoryStore } from "./store.js";
import type { ImportFile } from "@vtask/shared";
import { composePrompt, commitStagedImport, lookupImport, type StagedImport } from "./imports.js";
import { loadProjectSkillPackage, ProjectSkillError } from "./project-skill.mjs";
import { assertSafeFilename } from "./sandbox.js";
import { zipStore } from "./zip.js";

export interface ListQuery {
  status?: string;
  skill?: string;
  model?: string;
  q?: string;
  page: number;
  pageSize: number;
  sort: "created_at" | "updated_at";
}

export class Orchestrator {
  private readonly destroying = new Set<string>();
  private readonly purged = new Set<string>();
  private readonly stageStarted = new Map<string, number>();
  private retentionTail: Promise<unknown> = Promise.resolve();

  constructor(
    readonly store: MemoryStore,
    readonly models: ModelProviderLayer,
    private readonly runtime: ContainerRuntime,
    private readonly clock: Clock,
    readonly config: AppConfig,
  ) {
    fs.mkdirSync(config.dataDir, { recursive: true });
  }

  async create(input: unknown, staged?: StagedImport): Promise<TaskCreatedResponse> {
    return this.withRetention(() => this.createUnlocked(input, staged));
  }

  private async createUnlocked(input: unknown, staged?: StagedImport): Promise<TaskCreatedResponse> {
    const body = CreateTaskRequestSchema.parse(input);
    try {
      loadProjectSkillPackage(body.skill, this.config.skillsRoot);
    } catch (error) {
      if (error instanceof ProjectSkillError) throw new HttpError(400, "bad_request", error.message);
      throw error;
    }
    const model = getModel(body.model);
    if (!model) {
      throw new HttpError(400, "bad_request", `Unknown model: ${body.model}`);
    }
    await this.prepareRetentionSlot();

    const now = iso(this.clock);
    const taskId = randomUUID();
    const timeout = body.timeout_minutes ?? this.config.defaultTimeoutMinutes;
    const workdir = path.join(this.config.dataDir, taskId);
    const injection = this.models.inject(taskId, body.model, now);
    const task: TaskRecord = {
      task_id: taskId,
      description: body.description,
      skill: body.skill,
      model: body.model,
      model_display: model.displayName,
      status: "created",
      container_id: null,
      timeout_minutes: timeout,
      metadata: body.metadata ?? {},
      created_at: now,
      updated_at: now,
      last_activity: now,
      stopped_at: null,
      logs: [],
      stages: freshStages(),
      metrics: initialMetrics(timeout),
      current_stage: "Initialization",
      execution_count: 0,
      busy: false,
      failure_reason: null,
      last_summary: null,
      injection_sha256: injection.sha256,
    };
    this.store.saveTask(task);

    let containerId = "";
    let pid = -1;
    try {
      const created = await this.runtime.create({
        taskId,
        skill: body.skill,
        workdir,
        injection,
        onEvent: (event) => this.onAgentEvent(taskId, event),
        onExit: (code, signal) => this.onUnexpectedExit(taskId, code, signal),
      });
      containerId = created.containerId;
      pid = created.pid;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      task.status = "failed";
      task.failure_reason = message;
      task.updated_at = iso(this.clock);
      this.store.saveTask(task);
      throw new HttpError(500, "internal", `Failed to start container: ${message}`);
    }

    const started = iso(this.clock);
    const mapping: ContainerRecord = {
      task_id: taskId,
      container_id: containerId,
      status: "running",
      started_at: started,
      stopped_at: null,
      workdir,
      pid,
      last_heartbeat: started,
      injection_sha256: injection.sha256,
    };
    this.store.saveContainer(mapping);
    task.container_id = containerId;
    task.status = "running";
    task.updated_at = started;
    task.last_activity = started;
    task.busy = true;
    task.execution_count = 1;
    this.store.saveTask(task);
    this.appendLog(
      taskId,
      "INFO",
      `Container ${containerId} started. Model config injected once (sha256 ${injection.sha256.slice(0, 12)}).`,
    );

    let attached: ImportFile[] = [];
    if (staged) {
      try {
        attached = [await commitStagedImport(workdir, staged)];
      } catch (error) {
        await this.destroyContainer(task, "failed", "import rejected");
        throw error;
      }
    }
    const executionId = randomUUID();
    const promptText = composePrompt(body.description, attached, {
      skillId: body.skill,
      phase: "create",
      skillsRoot: this.config.skillsRoot,
    });
    try {
      this.runtime.send(taskId, { type: "prompt", id: executionId, text: promptText });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      task.busy = false;
      task.status = "failed";
      task.failure_reason = message;
      this.store.saveTask(task);
      throw new HttpError(500, "internal", message);
    }

    return {
      task_id: taskId,
      status: "created",
      container_id: containerId,
      created_at: task.created_at,
      skill: task.skill,
      model: task.model,
    };
  }

  async execute(taskId: string, input: unknown, staged?: StagedImport): Promise<ExecuteResponse> {
    this.assertUuid(taskId);
    const body = ExecuteRequestSchema.parse(input);
    if (body.import_filename) assertSafeFilename(body.import_filename);
    const task = this.requireTask(taskId);
    const mapping = this.store.getContainer(taskId);
    if (!mapping || mapping.status !== "running") {
      throw new HttpError(409, "conflict", "Container is not running", {
        container_id: mapping?.container_id ?? task.container_id,
        status: task.status,
        container_status: mapping?.status ?? "unknown",
      });
    }
    if (task.busy) {
      throw new HttpError(409, "conflict", "An execution is already in progress on this container", {
        container_id: mapping.container_id,
        status: task.status,
        container_status: mapping.status,
      });
    }

    try {
      loadProjectSkillPackage(task.skill, this.config.skillsRoot);
    } catch (error) {
      if (error instanceof ProjectSkillError) throw new HttpError(400, "bad_request", error.message);
      throw error;
    }
    const attached: ImportFile[] = [];
    if (staged) attached.push(await commitStagedImport(mapping.workdir, staged));
    if (body.import_filename) attached.push(lookupImport(mapping.workdir, body.import_filename));
    const promptText = composePrompt(body.prompt, attached, {
      skillId: task.skill,
      phase: "execute",
      skillsRoot: this.config.skillsRoot,
      emptyPromptHypothesis: task.execution_count <= 1 ? task.description : undefined,
    });

    const now = iso(this.clock);
    const executionId = randomUUID();
    task.busy = true;
    task.status = "running";
    task.last_activity = now;
    task.updated_at = now;
    task.execution_count += 1;
    task.stages = freshStages();
    task.current_stage = describeStage(task.stages, true);
    this.clearStageClock(taskId);
    this.store.saveTask(task);
    this.appendLog(
      taskId,
      "INFO",
      `Execute accepted on container ${mapping.container_id} (same container, execution ${task.execution_count}). Model Provider Layer was not called.`,
    );
    this.runtime.send(taskId, { type: "prompt", id: executionId, text: promptText });
    return {
      accepted: true,
      message: `Reused container ${mapping.container_id}`,
      execution_id: executionId,
      container_id: mapping.container_id,
    };
  }

  async attachImport(taskId: string, staged: StagedImport): Promise<ImportFile> {
    this.assertUuid(taskId);
    const task = this.requireTask(taskId);
    const mapping = this.store.getContainer(taskId);
    if (!mapping || mapping.status !== "running") {
      throw new HttpError(409, "conflict", "Container is not running", {
        container_id: mapping?.container_id ?? task.container_id,
        status: task.status,
        container_status: mapping?.status ?? "unknown",
      });
    }
    return commitStagedImport(mapping.workdir, staged);
  }

  async delete(taskId: string): Promise<DeleteTaskResponse> {
    this.assertUuid(taskId);
    return this.withRetention(async () => {
      const task = this.requireTask(taskId);
      await this.purgeTask(task);
      return { task_id: taskId, deleted: true };
    });
  }

  async stop(taskId: string, input: unknown): Promise<StopResponse> {
    this.assertUuid(taskId);
    const body = input === undefined || input === null ? {} : StopRequestSchema.parse(input);
    const task = this.requireTask(taskId);
    if (task.status === "stopped" && task.stopped_at) {
      return { status: "stopped", stopped_at: task.stopped_at };
    }
    await this.destroyContainer(task, "stopped", body.reason ?? "stopped by user");
    return { status: "stopped", stopped_at: task.stopped_at ?? iso(this.clock) };
  }

  async reclaimIdle(taskId: string): Promise<void> {
    const task = this.store.getTask(taskId);
    if (!task || task.status === "stopped" || task.status === "failed") return;
    const mapping = this.store.getContainer(taskId);
    if (!mapping || mapping.status !== "running") return;
    await this.destroyContainer(task, "stopped", `idle timeout (${task.timeout_minutes}m)`);
  }

  list(query: ListQuery): TaskListResponse {
    let tasks = this.store.listTasks();
    if (query.status) tasks = tasks.filter((task) => task.status === query.status);
    if (query.skill) tasks = tasks.filter((task) => task.skill === query.skill);
    if (query.model) tasks = tasks.filter((task) => task.model === query.model);
    if (query.q) {
      const needle = query.q.toLowerCase();
      tasks = tasks.filter((task) =>
        [task.task_id, task.description, task.skill, task.model, task.container_id ?? ""]
          .join("\n")
          .toLowerCase()
          .includes(needle),
      );
    }
    tasks.sort((a, b) => (a[query.sort] < b[query.sort] ? 1 : a[query.sort] > b[query.sort] ? -1 : 0));
    const start = (query.page - 1) * query.pageSize;
    const items = tasks.slice(start, start + query.pageSize).map((task) => this.toSummary(task));
    return { total: tasks.length, page: query.page, page_size: query.pageSize, items };
  }

  detail(taskId: string, includeLogs: boolean, logLines: number): TaskDetail {
    this.assertUuid(taskId);
    const task = this.requireTask(taskId);
    const mapping = this.store.getContainer(taskId);
    const logs = includeLogs ? task.logs.slice(-logLines) : [];
    return {
      task_id: task.task_id,
      status: task.status,
      skill: task.skill,
      model: task.model,
      description: task.description,
      created_at: task.created_at,
      updated_at: task.updated_at,
      last_activity: task.last_activity,
      container_id: mapping?.container_id ?? task.container_id ?? "",
      container_status: mapping?.status ?? "unknown",
      uptime_seconds: this.uptime(mapping),
      logs,
      artifacts: this.listArtifacts(taskId),
      stages: task.stages,
      metrics: task.metrics,
      current_stage: task.current_stage,
      busy: task.busy,
      model_display: task.model_display,
      execution_count: task.execution_count,
      last_heartbeat: mapping?.last_heartbeat ?? null,
      timeout_minutes: task.timeout_minutes,
      failure_reason: task.failure_reason,
      last_summary: task.last_summary,
      log_bytes: Buffer.byteLength(task.logs.join("\n")),
      container_pid: mapping?.status === "running" ? mapping.pid : null,
    };
  }

  listArtifacts(taskId: string): Artifact[] {
    this.assertUuid(taskId);
    this.requireTask(taskId);
    return this.store.listArtifacts(taskId).map((artifact) => ({
      filename: artifact.filename,
      size: artifact.size,
      content_type: artifact.content_type,
      created_at: artifact.created_at,
    }));
  }

  readArtifact(taskId: string, filename: string): { filename: string; contentType: string; body: Buffer } {
    this.assertUuid(taskId);
    if (!isSafeFilename(filename)) {
      throw new HttpError(400, "bad_request", "Invalid artifact name");
    }
    this.requireTask(taskId);
    const artifact = this.store.getArtifact(taskId, filename);
    if (!artifact || !fs.existsSync(artifact.path)) {
      throw new HttpError(404, "not_found", `Artifact not found: ${filename}`);
    }
    return {
      filename: artifact.filename,
      contentType: artifact.content_type,
      body: fs.readFileSync(artifact.path),
    };
  }

  readLogs(taskId: string): string {
    this.assertUuid(taskId);
    const task = this.requireTask(taskId);
    return `${task.logs.join("\n")}\n`;
  }

  bundleZip(taskId: string): Buffer {
    this.assertUuid(taskId);
    this.requireTask(taskId);
    const files = this.store.listArtifacts(taskId).flatMap((artifact) => {
      if (!fs.existsSync(artifact.path)) return [];
      return [{ name: artifact.filename, data: fs.readFileSync(artifact.path) }];
    });
    if (files.length === 0) {
      throw new HttpError(404, "not_found", "No artifacts to bundle");
    }
    return zipStore(files);
  }

  snapshotLogs(taskId: string) {
    this.assertUuid(taskId);
    this.requireTask(taskId);
    return this.store.snapshotLogs(taskId);
  }

  subscribeLogs(taskId: string, listener: (entry: { seq: number; line: string; ts: string }) => void): () => void {
    this.assertUuid(taskId);
    this.requireTask(taskId);
    return this.store.subscribe(taskId, listener);
  }

  async shutdown(): Promise<void> {
    const running = this.store.listTasks().filter((task) => {
      const mapping = this.store.getContainer(task.task_id);
      return mapping?.status === "running";
    });
    await Promise.all(
      running.map((task) => this.destroyContainer(task, task.status === "failed" ? "failed" : "stopped", "shutdown")),
    );
  }

  /**
   * Serialize create and delete so a burst of creates cannot leave more than
   * MAX_RETAINED_TASKS records visible.
   */
  private withRetention<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.retentionTail.then(fn, fn);
    this.retentionTail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  /**
   * Make room for one new task. When the store already holds MAX_RETAINED_TASKS,
   * purge the oldest records (and their files) the same way DELETE does.
   * A create that the container cap still rejects does not purge anything.
   */
  private async prepareRetentionSlot(): Promise<void> {
    const tasks = this.store.oldestFirst();
    const overflow = tasks.length - (MAX_RETAINED_TASKS - 1);
    if (overflow <= 0) {
      if (this.store.countRunning() >= this.config.maxContainers) {
        throw new HttpError(409, "conflict", "Maximum concurrent containers reached");
      }
      return;
    }
    const victims = tasks.slice(0, overflow);
    let runningFreed = 0;
    for (const victim of victims) {
      if (this.store.getContainer(victim.task_id)?.status === "running") runningFreed += 1;
    }
    if (this.store.countRunning() - runningFreed >= this.config.maxContainers) {
      throw new HttpError(409, "conflict", "Maximum concurrent containers reached");
    }
    for (const victim of victims) {
      await this.purgeTask(victim);
    }
  }

  private async purgeTask(task: TaskRecord): Promise<void> {
    if (this.purged.has(task.task_id)) return;
    this.purged.add(task.task_id);
    this.destroying.add(task.task_id);
    try {
      await this.runtime.destroy(task.task_id);
      removeTaskWorkdir(this.config.dataDir, task.task_id);
      this.store.removeTask(task.task_id);
      this.models.release(task.task_id);
      this.clearStageClock(task.task_id);
    } catch (error) {
      this.purged.delete(task.task_id);
      throw error;
    } finally {
      this.destroying.delete(task.task_id);
    }
  }

  private async destroyContainer(task: TaskRecord, finalStatus: TaskStatus, reason: string): Promise<void> {
    if (this.purged.has(task.task_id) || this.destroying.has(task.task_id)) return;
    this.destroying.add(task.task_id);
    const now = iso(this.clock);
    this.appendLog(task.task_id, "INFO", `Stopping container ${task.container_id ?? "(none)"}: ${reason}`);
    this.syncArtifacts(task);
    await this.runtime.destroy(task.task_id);
    if (this.purged.has(task.task_id) || !this.store.getTask(task.task_id)) return;
    const mapping = this.store.getContainer(task.task_id);
    if (mapping) {
      mapping.status = "stopped";
      mapping.stopped_at = now;
      mapping.pid = null;
      this.store.saveContainer(mapping);
    }
    task.status = finalStatus;
    task.busy = false;
    task.stopped_at = now;
    task.updated_at = now;
    task.last_activity = now;
    if (finalStatus === "failed") task.failure_reason = reason;
    this.store.saveTask(task);
    this.syncArtifacts(task);
  }

  private onAgentEvent(taskId: string, event: AgentEvent): void {
    if (this.purged.has(taskId)) return;
    const task = this.store.getTask(taskId);
    if (!task) return;
    const touch = () => {
      const now = iso(this.clock);
      task.last_activity = now;
      task.updated_at = now;
    };

    if (event.type === "ready") {
      this.appendLog(
        taskId,
        "INFO",
        `ACP channel ready on container ${event.container_id}. Model loads=${event.model_injections}.`,
      );
      return;
    }
    if (event.type === "log") {
      touch();
      this.appendLog(taskId, event.level || "INFO", event.message, event.ts);
      return;
    }
    if (event.type === "stage") {
      touch();
      this.applyStage(task, event.stage);
      this.store.saveTask(task);
      return;
    }
    if (event.type === "artifact") {
      touch();
      this.syncArtifacts(task);
      return;
    }
    if (event.type === "metrics") {
      touch();
      task.metrics = {
        ...task.metrics,
        cpu_usage: event.cpu_usage,
        memory_used_gb: event.memory_used_gb,
        tool_calls: event.tool_calls,
        output_used_mb: event.output_used_mb,
      };
      this.store.saveTask(task);
      return;
    }
    if (event.type === "heartbeat") {
      const mapping = this.store.getContainer(taskId);
      if (mapping && mapping.status === "running") {
        mapping.last_heartbeat = event.ts || iso(this.clock);
        this.store.saveContainer(mapping);
      }
      return;
    }
    if (event.type === "stopping") {
      this.appendLog(taskId, "INFO", `Container ${event.container_id ?? task.container_id} acknowledged stop.`);
      return;
    }
    if (event.type === "done") {
      touch();
      task.busy = false;
      task.last_summary = event.summary ?? null;
      if (task.status !== "stopped" && task.status !== "failed") {
        task.status = event.ok ? "completed" : "running";
        task.failure_reason = event.ok ? null : (event.summary ?? "execution failed");
      }
      task.current_stage = describeStage(task.stages, task.busy);
      this.syncArtifacts(task);
      this.appendLog(
        taskId,
        event.ok ? "INFO" : "ERROR",
        event.ok
          ? `Execution ${event.step} finished on container ${event.container_id}. Container remains alive.`
          : `Execution ${event.step} failed on container ${event.container_id}: ${event.summary ?? "failed"}`,
      );
      this.store.saveTask(task);
    }
  }

  private onUnexpectedExit(taskId: string, code: number | null, signal: NodeJS.Signals | null): void {
    if (this.purged.has(taskId) || this.destroying.has(taskId)) return;
    const task = this.store.getTask(taskId);
    if (!task) return;
    const mapping = this.store.getContainer(taskId);
    const now = iso(this.clock);
    if (mapping && mapping.status === "running") {
      mapping.status = "stopped";
      mapping.stopped_at = now;
      mapping.pid = null;
      this.store.saveContainer(mapping);
    }
    task.status = "failed";
    task.busy = false;
    task.failure_reason = `container exited (${code ?? signal ?? "unknown"})`;
    task.updated_at = now;
    this.store.saveTask(task);
    this.appendLog(taskId, "ERROR", task.failure_reason);
  }

  private applyStage(
    task: TaskRecord,
    incoming: {
      id: string;
      label: string;
      detail?: string;
      status: string;
      substep?: { id: string; label: string; status: string };
    },
  ): void {
    const stage = task.stages.find((item) => item.id === incoming.id);
    if (!stage) return;
    const key = `${task.task_id}:${stage.id}`;
    if (incoming.status === "running" && !this.stageStarted.has(key)) {
      this.stageStarted.set(key, Date.now());
    }
    stage.status = asStageStatus(incoming.status);
    if (incoming.detail) stage.detail = incoming.detail;
    if (incoming.status === "done") {
      const started = this.stageStarted.get(key);
      if (started) stage.duration_s = roundSeconds((Date.now() - started) / 1000);
    }
    if (incoming.substep && stage.substeps) {
      const sub = stage.substeps.find((item) => item.id === incoming.substep?.id);
      if (sub) {
        const subKey = `${key}:${sub.id}`;
        if (incoming.substep.status === "running" && !this.stageStarted.has(subKey)) {
          this.stageStarted.set(subKey, Date.now());
        }
        sub.status = asStageStatus(incoming.substep.status);
        if (incoming.substep.status === "done") {
          const started = this.stageStarted.get(subKey);
          if (started) sub.duration_s = roundSeconds((Date.now() - started) / 1000);
        }
      }
    }
    task.current_stage = describeStage(task.stages, true);
  }

  private syncArtifacts(task: TaskRecord): void {
    const mapping = this.store.getContainer(task.task_id);
    if (!mapping) return;
    for (const filename of ARTIFACT_FILES) {
      const filePath = path.join(mapping.workdir, filename);
      if (!fs.existsSync(filePath)) continue;
      const stat = fs.statSync(filePath);
      this.store.upsertArtifact({
        artifact_id: `${task.task_id}:${filename}`,
        task_id: task.task_id,
        filename,
        path: filePath,
        size: stat.size,
        content_type: contentTypeFor(filename),
        created_at: stat.mtime.toISOString(),
      });
    }
  }

  private appendLog(taskId: string, level: string, message: string, ts?: string): void {
    const when = ts ?? iso(this.clock);
    const line = formatLogLine(when, level, message);
    this.store.appendLog(taskId, line, when);
  }

  private requireTask(taskId: string): TaskRecord {
    const task = this.store.getTask(taskId);
    if (!task) throw new HttpError(404, "not_found", "Task not found");
    return task;
  }

  private assertUuid(taskId: string): void {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(taskId)) {
      throw new HttpError(400, "bad_request", "task_id must be a UUID");
    }
  }

  private uptime(mapping: ContainerRecord | undefined): number {
    if (!mapping) return 0;
    const end = mapping.status === "running" ? this.clock.now() : Date.parse(mapping.stopped_at ?? mapping.started_at);
    return Math.max(0, Math.floor((end - Date.parse(mapping.started_at)) / 1000));
  }

  private toSummary(task: TaskRecord): TaskSummary {
    const mapping = this.store.getContainer(task.task_id);
    return {
      task_id: task.task_id,
      status: task.status,
      skill: task.skill,
      model: task.model,
      created_at: task.created_at,
      updated_at: task.updated_at,
      description: task.description.slice(0, 180),
      model_display: task.model_display,
      container_id: mapping?.container_id ?? task.container_id,
      container_status: mapping?.status ?? "unknown",
    };
  }

  private clearStageClock(taskId: string): void {
    for (const key of this.stageStarted.keys()) {
      if (key.startsWith(`${taskId}:`)) this.stageStarted.delete(key);
    }
  }
}

function asStageStatus(value: string): StageStatus {
  if (value === "running" || value === "done" || value === "failed" || value === "pending") return value;
  return "pending";
}

function roundSeconds(value: number): number {
  return Math.max(0.1, Math.round(value * 10) / 10);
}

function isSafeFilename(filename: string): boolean {
  return /^[\w.\-]+$/.test(filename) && !filename.includes("..");
}

/** Delete `dataDir/<taskId>` and everything under it (imports, report.md, config.toml, artifacts). */
function removeTaskWorkdir(dataDir: string, taskId: string): void {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(taskId)) return;
  const root = path.resolve(dataDir);
  const target = path.resolve(root, taskId);
  const relative = path.relative(root, target);
  if (relative === "" || relative.startsWith("..") || path.isAbsolute(relative)) return;
  let stat: fs.Stats;
  try {
    stat = fs.lstatSync(target);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    throw error;
  }
  if (stat.isSymbolicLink()) {
    fs.unlinkSync(target);
    return;
  }
  fs.rmSync(target, { recursive: true, force: true });
}
