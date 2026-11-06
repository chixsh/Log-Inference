import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "../src/http-error.js";
import { makeStack, waitFor, SAMPLE_TASK, type TestStack } from "./helpers.js";

describe("container lifecycle", () => {
  let stack: TestStack;

  afterEach(async () => {
    await stack?.close();
  });

  it("injects model config once, reuses the same container, and writes result.json", async () => {
    stack = makeStack();
    const spy = vi.spyOn(stack.models, "inject");
    const created = await stack.orch.create(SAMPLE_TASK);

    expect(created.status).toBe("created");
    expect(created.container_id.startsWith("cnt_")).toBe(true);
    expect(spy).toHaveBeenCalledTimes(1);

    const configPath = path.join(stack.dir, created.task_id, "config.toml");
    const before = fs.readFileSync(configPath);
    const sha = createHash("sha256").update(before).digest("hex");
    expect(sha).toBe(stack.store.getContainer(created.task_id)?.injection_sha256);
    const nonce = /nonce = "(.+)"/.exec(before.toString("utf8"))?.[1] ?? "";
    const placeholder = `mpl-placeholder-${nonce}`;

    await waitFor(() => {
      const task = stack.store.getTask(created.task_id);
      return Boolean(task && !task.busy && stack.store.getArtifact(created.task_id, "result.json"));
    });

    const pid = stack.store.getContainer(created.task_id)?.pid;
    expect(pid).toBeGreaterThan(0);
    expect(stack.store.getTask(created.task_id)?.status).toBe("completed");

    const continued = await stack.orch.execute(created.task_id, {
      prompt: "Continue on the same container and confirm model config was not injected again.",
    });
    expect(continued.accepted).toBe(true);
    expect(continued.container_id).toBe(created.container_id);
    expect(continued.message).toContain(created.container_id);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(stack.models.calls).toHaveLength(1);

    await waitFor(() => {
      const task = stack.store.getTask(created.task_id);
      if (!task || task.busy) return false;
      const file = stack.store.getArtifact(created.task_id, "result.json");
      if (!file) return false;
      const parsed = JSON.parse(fs.readFileSync(file.path, "utf8")) as { execution_count: number };
      return parsed.execution_count === 2;
    });

    expect(stack.store.getContainer(created.task_id)?.pid).toBe(pid);
    expect(stack.store.getContainer(created.task_id)?.container_id).toBe(created.container_id);
    expect(fs.readFileSync(configPath).equals(before)).toBe(true);

    const result = JSON.parse(fs.readFileSync(path.join(stack.dir, created.task_id, "result.json"), "utf8")) as {
      container_id: string;
      execution_count: number;
      model_injections: number;
      status: string;
    };
    expect(result.container_id).toBe(created.container_id);
    expect(result.execution_count).toBe(2);
    expect(result.model_injections).toBe(1);
    expect(result.status).toBe("success");

    const session = fs.readFileSync(path.join(stack.dir, created.task_id, "session-state.json"), "utf8");
    const logs = (stack.store.getTask(created.task_id)?.logs ?? []).join("\n");
    expect(session).not.toContain(placeholder);
    expect(logs).not.toContain(placeholder);
    expect(logs).toContain("same container");
    expect(logs).toContain("not re-injected");
  });

  it("does not inject config when the skill is unknown", async () => {
    stack = makeStack();
    await expect(
      stack.orch.create({ ...SAMPLE_TASK, skill: "not-a-skill" }),
    ).rejects.toBeInstanceOf(HttpError);
    expect(stack.models.calls).toHaveLength(0);
  });

  it("returns 409 for execute after stop destroys the container", async () => {
    stack = makeStack();
    const created = await stack.orch.create({ ...SAMPLE_TASK, skill: "ota-scene-reconstruct" });
    await waitFor(() => stack.store.getTask(created.task_id)?.busy === false);
    const stopped = await stack.orch.stop(created.task_id, { reason: "operator" });
    expect(stopped.status).toBe("stopped");
    expect(stack.store.getContainer(created.task_id)?.status).toBe("stopped");

    await expect(stack.orch.execute(created.task_id, { prompt: "again" })).rejects.toMatchObject({
      statusCode: 409,
      code: "conflict",
    });
  });
});
