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
});
