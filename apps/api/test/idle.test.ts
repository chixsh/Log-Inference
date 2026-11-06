import { afterEach, describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { makeStack, waitFor, SAMPLE_TASK, type TestStack } from "./helpers.js";

describe("idle reclaim", () => {
  let stack: TestStack;

  afterEach(async () => {
    await stack?.close();
  });

  it("defaults the idle timeout to 30 minutes", () => {
    expect(loadConfig({}).defaultTimeoutMinutes).toBe(30);
    expect(loadConfig({ IDLE_TIMEOUT_MINUTES: "12" }).defaultTimeoutMinutes).toBe(12);
  });

  it("defaults max containers to 4 and honors MAX_CONTAINERS", () => {
    expect(loadConfig({}).maxContainers).toBe(4);
    expect(loadConfig({ MAX_CONTAINERS: "12" }).maxContainers).toBe(12);
  });

  it("destroys the container after the idle window and then rejects execute", async () => {
    stack = makeStack();
    const created = await stack.orch.create({ ...SAMPLE_TASK, timeout_minutes: 1, skill: "ota-scene-reconstruct" });
    await waitFor(() => stack.store.getTask(created.task_id)?.busy === false);
    const pid = stack.store.getContainer(created.task_id)?.pid ?? -1;
    expect(pid).toBeGreaterThan(0);

    stack.clock.advance(59_000);
    expect(await stack.reaper.sweep()).toEqual([]);
    expect(stack.store.getContainer(created.task_id)?.status).toBe("running");

    stack.clock.advance(1_000);
    expect(await stack.reaper.sweep()).toEqual([created.task_id]);
    expect(stack.store.getContainer(created.task_id)?.status).toBe("stopped");
    expect(stack.store.getTask(created.task_id)?.status).toBe("stopped");
    expect(() => process.kill(pid, 0)).toThrow();

    const response = await stack.app.inject({
      method: "POST",
      url: `/api/v1/tasks/${created.task_id}/execute`,
      payload: { prompt: "this should fail because the container was reclaimed" },
    });
    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({
      error: "conflict",
      container_id: created.container_id,
      container_status: "stopped",
    });

    expect(await stack.reaper.sweep()).toEqual([]);
  });
});
