import { describe, expect, it } from "vitest";
import { freshStages, initialMetrics } from "../src/domain.js";
import { MemoryStore } from "../src/store.js";

describe("memory store", () => {
  it("keeps task, container, and artifact records and replaces an artifact by filename", () => {
    const store = new MemoryStore();
    store.saveTask({
      task_id: "11111111-1111-4111-8111-111111111111",
      description: "boot loop",
      skill: "verify-log-triage",
      model: "qwen3-32b-instruct",
      model_display: "Qwen3-32B-Instruct (32K)",
      status: "running",
      container_id: "cnt_abc",
      timeout_minutes: 30,
      metadata: {},
      created_at: "2026-11-02T00:00:00.000Z",
      updated_at: "2026-11-02T00:00:00.000Z",
      last_activity: "2026-11-02T00:00:00.000Z",
      stopped_at: null,
      logs: [],
      stages: freshStages(),
      metrics: initialMetrics(30),
      current_stage: "Initialization",
      execution_count: 0,
      busy: false,
      failure_reason: null,
      last_summary: null,
      injection_sha256: "abc",
    });
    store.saveContainer({
      task_id: "11111111-1111-4111-8111-111111111111",
      container_id: "cnt_abc",
      status: "running",
      started_at: "2026-11-02T00:00:00.000Z",
      stopped_at: null,
      workdir: "/tmp/example",
      pid: 42,
      last_heartbeat: null,
      injection_sha256: "abc",
    });
    store.upsertArtifact({
      artifact_id: "a",
      task_id: "11111111-1111-4111-8111-111111111111",
      filename: "result.json",
      path: "/tmp/example/result.json",
      size: 10,
      content_type: "application/json",
      created_at: "2026-11-02T00:00:00.000Z",
    });
    store.upsertArtifact({
      artifact_id: "a",
      task_id: "11111111-1111-4111-8111-111111111111",
      filename: "result.json",
      path: "/tmp/example/result.json",
      size: 24,
      content_type: "application/json",
      created_at: "2026-11-02T00:00:01.000Z",
    });

    expect(store.getTask("11111111-1111-4111-8111-111111111111")?.status).toBe("running");
    expect(store.getContainer("11111111-1111-4111-8111-111111111111")?.status).toBe("running");
    expect(store.countRunning()).toBe(1);
    expect(store.listArtifacts("11111111-1111-4111-8111-111111111111")).toHaveLength(1);
    expect(store.getArtifact("11111111-1111-4111-8111-111111111111", "result.json")?.size).toBe(24);

    const first = store.appendLog("11111111-1111-4111-8111-111111111111", "line-1", "2026-11-02T00:00:00.000Z");
    const second = store.appendLog("11111111-1111-4111-8111-111111111111", "line-2", "2026-11-02T00:00:01.000Z");
    expect(second.seq).toBeGreaterThan(first.seq);
    expect(store.snapshotLogs("11111111-1111-4111-8111-111111111111").map((entry) => entry.line)).toEqual([
      "line-1",
      "line-2",
    ]);
    expect(store.getTask("11111111-1111-4111-8111-111111111111")?.logs).toEqual(["line-1", "line-2"]);
  });

  it("drops every record for a task id and orders equal timestamps by insertion", () => {
    const store = new MemoryStore();
    const base = {
      description: "boot loop",
      skill: "verify-log-triage",
      model: "qwen3-32b-instruct",
      model_display: "Qwen3-32B-Instruct (32K)",
      status: "stopped" as const,
      container_id: "cnt_abc",
      timeout_minutes: 30,
      metadata: {},
      created_at: "2026-11-02T00:00:00.000Z",
      updated_at: "2026-11-02T00:00:00.000Z",
      last_activity: "2026-11-02T00:00:00.000Z",
      stopped_at: "2026-11-02T00:00:00.000Z",
      logs: [],
      stages: freshStages(),
      metrics: initialMetrics(30),
      current_stage: "Initialization",
      execution_count: 0,
      busy: false,
      failure_reason: null,
      last_summary: null,
      injection_sha256: "abc",
    };
    const first = "11111111-1111-4111-8111-111111111111";
    const second = "22222222-2222-4222-8222-222222222222";
    store.saveTask({ ...base, task_id: first });
    store.saveTask({ ...base, task_id: second, created_at: "2026-11-02T00:00:00.000Z" });
    store.saveContainer({
      task_id: first,
      container_id: "cnt_abc",
      status: "stopped",
      started_at: base.created_at,
      stopped_at: base.created_at,
      workdir: "/tmp/example",
      pid: null,
      last_heartbeat: null,
      injection_sha256: "abc",
    });
    store.upsertArtifact({
      artifact_id: "a",
      task_id: first,
      filename: "report.md",
      path: "/tmp/example/report.md",
      size: 4,
      content_type: "text/markdown",
      created_at: base.created_at,
    });
    store.appendLog(first, "line-1", base.created_at);
    const seen: string[] = [];
    store.subscribe(first, (entry) => seen.push(entry.line));

    expect(store.oldestFirst().map((task) => task.task_id)).toEqual([first, second]);
    expect(store.removeTask(first)).toBe(true);
    expect(store.getTask(first)).toBeUndefined();
    expect(store.getContainer(first)).toBeUndefined();
    expect(store.listArtifacts(first)).toEqual([]);
    expect(store.snapshotLogs(first)).toEqual([]);
    expect(store.listTasks().map((task) => task.task_id)).toEqual([second]);
    store.appendLog(first, "after-delete", base.created_at);
    expect(seen).toEqual([]);
    expect(store.removeTask(first)).toBe(false);
  });
});
