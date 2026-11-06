import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { makeStack, waitFor, SAMPLE_TASK, type TestStack } from "./helpers.js";

describe("existing report.md artifact route", () => {
  let stack: TestStack;

  afterEach(async () => {
    await stack?.close();
  });

  it("returns this task's report.md bytes from the artifact route and does not invent a missing name", async () => {
    stack = makeStack();
    const created = await stack.orch.create(SAMPLE_TASK);
    await waitFor(() => Boolean(stack.store.getArtifact(created.task_id, "report.md")));

    const response = await stack.app.inject({
      method: "GET",
      url: `/api/v1/tasks/${created.task_id}/artifacts/report.md`,
    });
    expect(response.statusCode).toBe(200);
    expect(String(response.headers["content-type"])).toContain("text/markdown");
    const disk = fs.readFileSync(path.join(stack.dir, created.task_id, "report.md"), "utf8");
    expect(response.body).toBe(disk);
    expect(disk).toContain(`- Task: ${created.task_id}`);
    expect(disk).not.toContain("MATCH SUCCESS");

    const listed = stack.orch.listArtifacts(created.task_id).map((item) => item.filename);
    expect(listed).toContain("report.md");
    expect(listed).toContain("result.json");

    const missing = await stack.app.inject({
      method: "GET",
      url: `/api/v1/tasks/${created.task_id}/artifacts/not-a-report.md`,
    });
    expect(missing.statusCode).toBe(404);
  });
});
