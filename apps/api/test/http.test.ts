import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { TaskCreatedResponseSchema } from "@vtask/shared";
import { makeStack, waitFor, SAMPLE_TASK, type TestStack } from "./helpers.js";

const OPENAPI_PATHS = [
  "/tasks:",
  "/tasks/{task_id}:",
  "/tasks/{task_id}/execute:",
  "/tasks/{task_id}/stop:",
  "/tasks/{task_id}/artifacts:",
  "/tasks/{task_id}/artifacts/{filename}:",
  "/tasks/{task_id}/logs/stream:",
  "/tasks/{task_id}/imports:",
];

describe("http api", () => {
  let stack: TestStack;

  afterEach(async () => {
    await stack?.close();
  });

  it("registers every OpenAPI task path", () => {
    stack = makeStack();
    const spec = fs.readFileSync(fileURLToPath(new URL("../../../docs/openapi.yaml", import.meta.url)), "utf8");
    for (const entry of OPENAPI_PATHS) expect(spec).toContain(entry);
    const routes = stack.app.printRoutes();
    expect(routes).toContain("execute");
    expect(routes).toContain("artifacts");
    expect(routes).toContain("/stream");
    expect(routes).toContain("stop");
    expect(routes).toContain("imports");
    expect(spec).toContain("operationId: deleteTask");
    expect(routes.toLowerCase()).toContain("delete");
  });

  it("validates create, lists tasks, streams logs, downloads artifacts, and stops", async () => {
    stack = makeStack();

    const missing = await stack.app.inject({
      method: "POST",
      url: "/api/v1/tasks",
      payload: { skill: "verify-ota-flow", model: "qwen3-72b-instruct" },
    });
    expect(missing.statusCode).toBe(400);

    const badModel = await stack.app.inject({
      method: "POST",
      url: "/api/v1/tasks",
      payload: { ...SAMPLE_TASK, model: "nope" },
    });
    expect(badModel.statusCode).toBe(400);

    const createdRes = await stack.app.inject({
      method: "POST",
      url: "/api/v1/tasks",
      payload: SAMPLE_TASK,
    });
    expect(createdRes.statusCode).toBe(201);
    const created = TaskCreatedResponseSchema.parse(createdRes.json());

    const unknown = await stack.app.inject({
      method: "GET",
      url: "/api/v1/tasks/11111111-1111-4111-8111-111111111111",
    });
    expect(unknown.statusCode).toBe(404);
    expect(unknown.json().error).toBe("not_found");

    await waitFor(async () => {
      const detail = await stack.app.inject({ method: "GET", url: `/api/v1/tasks/${created.task_id}` });
      const body = detail.json() as { busy: boolean; artifacts: Array<{ filename: string }> };
      return body.busy === false && body.artifacts.some((artifact) => artifact.filename === "result.json");
    });

    const detail = await stack.app.inject({
      method: "GET",
      url: `/api/v1/tasks/${created.task_id}?include_logs=true&log_lines=50`,
    });
    expect(detail.statusCode).toBe(200);
    const detailBody = detail.json() as {
      container_id: string;
      container_status: string;
      container_pid: number;
      logs: string[];
      status: string;
    };
    expect(detailBody.container_id).toBe(created.container_id);
    expect(detailBody.container_status).toBe("running");
    expect(detailBody.container_pid).toBeGreaterThan(0);
    expect(detailBody.logs.join("\n")).toContain("injected once");

    const listed = await stack.app.inject({
      method: "GET",
      url: "/api/v1/tasks?status=completed&skill=ota-scene-reconstruct",
    });
    expect(listed.statusCode).toBe(200);
    expect(listed.json().items).toEqual([
      expect.objectContaining({ task_id: created.task_id, status: "completed" }),
    ]);

    const artifact = await stack.app.inject({
      method: "GET",
      url: `/api/v1/tasks/${created.task_id}/artifacts/result.json`,
    });
    expect(artifact.statusCode).toBe(200);
    const result = artifact.json() as { container_id: string; model_injections: number; execution_count: number };
    expect(result.container_id).toBe(created.container_id);
    expect(result.model_injections).toBe(1);
    expect(result.execution_count).toBe(1);

    const missingFile = await stack.app.inject({
      method: "GET",
      url: `/api/v1/tasks/${created.task_id}/artifacts/missing.txt`,
    });
    expect(missingFile.statusCode).toBe(404);

    await stack.app.listen({ port: 0, host: "127.0.0.1" });
    const address = stack.app.server.address();
    if (!address || typeof address === "string") throw new Error("expected a TCP port");
    const stream = await fetch(`http://127.0.0.1:${address.port}/api/v1/tasks/${created.task_id}/logs/stream`);
    expect(stream.headers.get("content-type")).toContain("text/event-stream");
    const reader = stream.body?.getReader();
    if (!reader) throw new Error("missing stream body");
    const decoder = new TextDecoder();
    let sse = "";
    const readUntil = async (needle: string) => {
      const started = Date.now();
      while (!sse.includes(needle)) {
        if (Date.now() - started > 8000) throw new Error(`SSE missing ${needle}\n${sse}`);
        const chunk = await reader.read();
        if (chunk.done) break;
        sse += decoder.decode(chunk.value);
      }
    };
    await readUntil("Model config injected once");

    const executed = await stack.app.inject({
      method: "POST",
      url: `/api/v1/tasks/${created.task_id}/execute`,
      payload: { prompt: "Add a second note on the same container.", stream: true },
    });
    expect(executed.statusCode).toBe(202);
    expect(executed.json()).toMatchObject({
      accepted: true,
      container_id: created.container_id,
    });
    await readUntil("same container");
    await reader.cancel();

    await waitFor(async () => {
      const body = await stack.app.inject({
        method: "GET",
        url: `/api/v1/tasks/${created.task_id}/artifacts/result.json`,
      });
      return body.json().execution_count === 2;
    });
    const again = await stack.app.inject({
      method: "GET",
      url: `/api/v1/tasks/${created.task_id}`,
    });
    expect(again.json().container_pid).toBe(detailBody.container_pid);

    const zip = await stack.app.inject({
      method: "GET",
      url: `/api/v1/tasks/${created.task_id}/bundle.zip`,
    });
    expect(zip.statusCode).toBe(200);
    expect(zip.rawPayload.subarray(0, 2).toString()).toBe("PK");

    const stopped = await stack.app.inject({
      method: "POST",
      url: `/api/v1/tasks/${created.task_id}/stop`,
      payload: { reason: "done" },
    });
    expect(stopped.statusCode).toBe(200);
    expect(stopped.json().status).toBe("stopped");

    const conflict = await stack.app.inject({
      method: "POST",
      url: `/api/v1/tasks/${created.task_id}/execute`,
      payload: { prompt: "should conflict" },
    });
    expect(conflict.statusCode).toBe(409);
  });
});
