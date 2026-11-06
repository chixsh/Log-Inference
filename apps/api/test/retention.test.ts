import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DeleteTaskResponseSchema } from "@vtask/shared";
import { makeStack, waitFor, SAMPLE_TASK, type TestStack } from "./helpers.js";

describe("task delete and retention", () => {
  let stack: TestStack;

  afterEach(async () => {
    await stack?.close();
  });

  it("deletes a stopped task record and its workdir files", async () => {
    stack = makeStack();
    const created = await stack.orch.create({ ...SAMPLE_TASK, skill: "verify-log-triage", description: "Short bug summary for a large attached log" });
    await waitFor(() => {
      const task = stack.store.getTask(created.task_id);
      return Boolean(task && !task.busy && fs.existsSync(path.join(stack.dir, created.task_id, "report.md")));
    });
    await stack.orch.stop(created.task_id, { reason: "demo" });
    expect(stack.store.getTask(created.task_id)?.status).toBe("stopped");

    const workdir = path.join(stack.dir, created.task_id);
    fs.mkdirSync(path.join(workdir, "imports"), { recursive: true });
    fs.writeFileSync(path.join(workdir, "imports", "bug.log"), "log body");
    fs.writeFileSync(path.join(workdir, "imports", "manifest.json"), "{}\n");
    expect(fs.existsSync(path.join(workdir, "config.toml"))).toBe(true);
    expect(fs.existsSync(path.join(workdir, "result.json"))).toBe(true);

    const deleted = await stack.app.inject({
      method: "DELETE",
      url: `/api/v1/tasks/${created.task_id}`,
    });
    expect(deleted.statusCode).toBe(200);
    expect(DeleteTaskResponseSchema.parse(deleted.json())).toEqual({
      task_id: created.task_id,
      deleted: true,
    });

    expect(stack.store.getTask(created.task_id)).toBeUndefined();
    expect(stack.store.getContainer(created.task_id)).toBeUndefined();
    expect(stack.store.listArtifacts(created.task_id)).toEqual([]);
    expect(stack.store.snapshotLogs(created.task_id)).toEqual([]);
    expect(fs.existsSync(workdir)).toBe(false);
    expect(() => stack.models.inject(created.task_id, SAMPLE_TASK.model, "2026-11-02T00:00:00.000Z")).not.toThrow();

    const listed = await stack.app.inject({ method: "GET", url: "/api/v1/tasks?page_size=100" });
    expect(listed.json().total).toBe(0);
    expect(listed.json().items).toEqual([]);

    const missing = await stack.app.inject({ method: "GET", url: `/api/v1/tasks/${created.task_id}` });
    expect(missing.statusCode).toBe(404);
    const again = await stack.app.inject({ method: "DELETE", url: `/api/v1/tasks/${created.task_id}` });
    expect(again.statusCode).toBe(404);
    const bad = await stack.app.inject({ method: "DELETE", url: "/api/v1/tasks/not-a-uuid" });
    expect(bad.statusCode).toBe(400);
  });

  it("keeps the newest 3 tasks and purges older workdirs on create", async () => {
    stack = makeStack();
    const ids: string[] = [];
    for (let index = 0; index < 3; index += 1) {
      stack.clock.advance(1000);
      const created = await stack.orch.create({
        ...SAMPLE_TASK,
        description: `task ${index}`,
        skill: index % 2 === 0 ? "verify-ota-flow" : "verify-log-triage",
      });
      ids.push(created.task_id);
      fs.mkdirSync(path.join(stack.dir, created.task_id, "imports"), { recursive: true });
      fs.writeFileSync(path.join(stack.dir, created.task_id, "imports", "bug.log"), `log ${index}`);
      fs.writeFileSync(path.join(stack.dir, created.task_id, "report.md"), `# report ${index}\n`);
    }
    const oldestPid = stack.store.getContainer(ids[0])?.pid ?? -1;
    expect(oldestPid).toBeGreaterThan(0);

    stack.clock.advance(1000);
    const newest = await stack.orch.create({
      ...SAMPLE_TASK,
      description: "task 3",
      skill: "verify-repro-steps",
    });
    ids.push(newest.task_id);

    expect(stack.store.listTasks().map((task) => task.task_id).sort()).toEqual([ids[1], ids[2], ids[3]].sort());
    expect(stack.store.getTask(ids[0])).toBeUndefined();
    expect(fs.existsSync(path.join(stack.dir, ids[0]))).toBe(false);
    expect(fs.existsSync(path.join(stack.dir, ids[1], "imports", "bug.log"))).toBe(true);
    expect(fs.existsSync(path.join(stack.dir, ids[1], "report.md"))).toBe(true);
    expect(fs.existsSync(path.join(stack.dir, ids[1], "config.toml"))).toBe(true);
    expect(() => process.kill(oldestPid, 0)).toThrow();

    const listed = await stack.app.inject({
      method: "GET",
      url: "/api/v1/tasks?page_size=100&sort=created_at",
    });
    expect(listed.statusCode).toBe(200);
    expect(listed.json().total).toBe(3);
    expect(listed.json().items.map((item: { task_id: string }) => item.task_id)).toEqual([ids[3], ids[2], ids[1]]);

    stack.clock.advance(1000);
    const fifth = await stack.orch.create({ ...SAMPLE_TASK, description: "task 4" });
    const after = stack.orch.list({ page: 1, pageSize: 100, sort: "created_at" });
    expect(after.total).toBe(3);
    expect(after.items.map((item) => item.task_id)).toEqual([fifth.task_id, ids[3], ids[2]]);
    expect(fs.existsSync(path.join(stack.dir, ids[1]))).toBe(false);
    expect(fs.existsSync(path.join(stack.dir, ids[2], "config.toml"))).toBe(true);
  });

  it("does not purge when the container cap rejects the create", async () => {
    stack = makeStack({ maxContainers: 1 });
    const oldest = await stack.orch.create({ ...SAMPLE_TASK, description: "stopped oldest" });
    await stack.orch.stop(oldest.task_id, { reason: "cap" });
    const middle = await stack.orch.create({ ...SAMPLE_TASK, skill: "verify-log-triage", description: "stopped middle" });
    await stack.orch.stop(middle.task_id, { reason: "cap" });
    const running = await stack.orch.create({ ...SAMPLE_TASK, skill: "verify-repro-steps", description: "still running" });

    await expect(
      stack.orch.create({ ...SAMPLE_TASK, skill: "verify-signature-check", description: "should be rejected" }),
    ).rejects.toMatchObject({ statusCode: 409, code: "conflict" });

    expect(stack.store.listTasks()).toHaveLength(3);
    expect(stack.store.getTask(oldest.task_id)?.status).toBe("stopped");
    expect(stack.store.getContainer(running.task_id)?.status).toBe("running");
    expect(fs.existsSync(path.join(stack.dir, oldest.task_id, "config.toml"))).toBe(true);
    expect(fs.existsSync(path.join(stack.dir, middle.task_id, "config.toml"))).toBe(true);
  });

  it("unlinks a workdir symlink instead of deleting the target", async () => {
    stack = makeStack();
    const created = await stack.orch.create(SAMPLE_TASK);
    await stack.orch.stop(created.task_id, { reason: "replace workdir" });
    const workdir = path.join(stack.dir, created.task_id);
    const outside = path.join(stack.dir, "outside-target");
    fs.mkdirSync(outside);
    fs.writeFileSync(path.join(outside, "keep.txt"), "keep");
    fs.rmSync(workdir, { recursive: true, force: true });
    fs.symlinkSync(outside, workdir);

    const deleted = await stack.orch.delete(created.task_id);
    expect(deleted.deleted).toBe(true);
    expect(fs.readFileSync(path.join(outside, "keep.txt"), "utf8")).toBe("keep");
    expect(fs.existsSync(path.join(outside, "session-state.json"))).toBe(false);
    expect(() => fs.lstatSync(workdir)).toThrow();
  });
});
