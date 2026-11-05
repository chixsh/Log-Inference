import type { ArtifactRecord, ContainerRecord, LogEntry, TaskRecord } from "./domain.js";

export class MemoryStore {
  private readonly tasks = new Map<string, TaskRecord>();
  private readonly containers = new Map<string, ContainerRecord>();
  private readonly artifacts = new Map<string, ArtifactRecord>();
  private logSeq = 0;
  private insertSeq = 0;
  private readonly inserted = new Map<string, number>();
  private readonly logBuffers = new Map<string, LogEntry[]>();
  private readonly listeners = new Map<string, Set<(entry: LogEntry) => void>>();

  saveTask(task: TaskRecord): void {
    if (!this.inserted.has(task.task_id)) this.inserted.set(task.task_id, ++this.insertSeq);
    this.tasks.set(task.task_id, task);
  }

  /**
   * Drop the task and every in-memory record keyed by its id.
   * Workdir files are removed by the orchestrator, which owns the data directory.
   */
  removeTask(taskId: string): boolean {
    const existed = this.tasks.delete(taskId);
    this.containers.delete(taskId);
    this.logBuffers.delete(taskId);
    this.listeners.delete(taskId);
    this.inserted.delete(taskId);
    for (const key of this.artifacts.keys()) {
      if (key.startsWith(`${taskId}:`)) this.artifacts.delete(key);
    }
    return existed;
  }

  /** Oldest created_at first. Equal timestamps keep insertion order. */
  oldestFirst(): TaskRecord[] {
    return [...this.tasks.values()].sort((a, b) => {
      if (a.created_at !== b.created_at) return a.created_at < b.created_at ? -1 : 1;
      return (this.inserted.get(a.task_id) ?? 0) - (this.inserted.get(b.task_id) ?? 0);
    });
  }

  getTask(taskId: string): TaskRecord | undefined {
    return this.tasks.get(taskId);
  }

  listTasks(): TaskRecord[] {
    return [...this.tasks.values()];
  }

  saveContainer(container: ContainerRecord): void {
    this.containers.set(container.task_id, container);
  }

  getContainer(taskId: string): ContainerRecord | undefined {
    return this.containers.get(taskId);
  }

  countRunning(): number {
    let count = 0;
    for (const container of this.containers.values()) {
      if (container.status === "running") count += 1;
    }
    return count;
  }

  upsertArtifact(artifact: ArtifactRecord): void {
    this.artifacts.set(`${artifact.task_id}:${artifact.filename}`, artifact);
  }

  listArtifacts(taskId: string): ArtifactRecord[] {
    return [...this.artifacts.values()]
      .filter((artifact) => artifact.task_id === taskId)
      .sort((a, b) => a.filename.localeCompare(b.filename));
  }

  getArtifact(taskId: string, filename: string): ArtifactRecord | undefined {
    return this.artifacts.get(`${taskId}:${filename}`);
  }

  appendLog(taskId: string, line: string, ts: string): LogEntry {
    const entry: LogEntry = { seq: ++this.logSeq, line, ts, task_id: taskId };
    const buffer = this.logBuffers.get(taskId) ?? [];
    buffer.push(entry);
    if (buffer.length > 5000) buffer.splice(0, buffer.length - 5000);
    this.logBuffers.set(taskId, buffer);
    const task = this.tasks.get(taskId);
    if (task) {
      task.logs.push(line);
      if (task.logs.length > 5000) task.logs.splice(0, task.logs.length - 5000);
    }
    for (const listener of this.listeners.get(taskId) ?? []) listener(entry);
    return entry;
  }

  snapshotLogs(taskId: string): LogEntry[] {
    return [...(this.logBuffers.get(taskId) ?? [])];
  }

  subscribe(taskId: string, listener: (entry: LogEntry) => void): () => void {
    const set = this.listeners.get(taskId) ?? new Set();
    set.add(listener);
    this.listeners.set(taskId, set);
    return () => {
      set.delete(listener);
    };
  }
}
