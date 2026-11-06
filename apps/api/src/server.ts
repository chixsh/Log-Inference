import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import { MAX_IMPORT_BYTES, MODELS, SKILLS, type TaskStatus } from "@vtask/shared";
import { defaultSkillsRoot, listProjectSkills } from "./project-skill.mjs";
import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";
import { ZodError } from "zod";
import { HttpError } from "./http-error.js";
import { assertImportType, discardStaged, isBinaryImport, spoolUpload, type StagedImport } from "./imports.js";
import type { Orchestrator } from "./orchestrator.js";
import { importFilename } from "./sandbox.js";

const STATUSES = new Set<TaskStatus>(["created", "running", "completed", "failed", "stopped"]);

export function buildApp(orchestrator: Orchestrator, options?: { logger?: boolean }): FastifyInstance {
  const app = Fastify({
    logger: options?.logger ?? false,
    requestTimeout: 0,
    bodyLimit: MAX_IMPORT_BYTES + 1024 * 1024,
  });

  void app.register(multipart, {
    preservePath: false,
    limits: {
      fileSize: MAX_IMPORT_BYTES,
      files: 1,
      fields: 16,
      fieldSize: 64 * 1024,
    },
  });

  app.addContentTypeParser("application/json", { parseAs: "string" }, (_request, body, done) => {
    if (body === "" || body === undefined || body === null) {
      done(null, {});
      return;
    }
    if ((body as string).length > 1_000_000) {
      const err = new Error("JSON body too large");
      (err as Error & { statusCode?: number }).statusCode = 413;
      done(err, undefined);
      return;
    }
    try {
      done(null, JSON.parse(body as string));
    } catch (error) {
      const err = error instanceof Error ? error : new Error("Invalid JSON");
      (err as Error & { statusCode?: number }).statusCode = 400;
      done(err, undefined);
    }
  });

  app.register(cors, { origin: true });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) {
      return reply.status(400).send({
        error: "bad_request",
        message: "Invalid request",
        issues: error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
      });
    }
    if (error instanceof HttpError) {
      return reply.status(error.statusCode).send({
        error: error.code,
        message: error.message,
        ...(error.details ?? {}),
      });
    }
    if (error instanceof SyntaxError) {
      return reply.status(400).send({ error: "bad_request", message: "Invalid JSON" });
    }
    const statusCode = (error as { statusCode?: number }).statusCode;
    if (statusCode === 413) {
      const message = error instanceof Error ? error.message : "Import exceeds the size limit";
      return reply.status(413).send({ error: "payload_too_large", message });
    }
    request.log.error(error);
    const message = error instanceof Error ? error.message : "Internal error";
    return reply.status(500).send({ error: "internal", message });
  });

  app.get("/health", async () => ({ ok: true }));

  app.get("/api/v1/catalog", async () => ({
    skills: listProjectSkills(orchestrator.config.skillsRoot || defaultSkillsRoot(), SKILLS),
    models: MODELS,
    defaults: { timeout_minutes: orchestrator.config.defaultTimeoutMinutes },
  }));

  app.post("/api/v1/tasks", async (request, reply) => {
    if (isMultipart(request)) {
      const { fields, staged } = await readUpload(request);
      try {
        const created = await orchestrator.create(
          {
            description: fields.description,
            skill: fields.skill,
            model: fields.model,
            timeout_minutes: fields.timeout_minutes ? Number(fields.timeout_minutes) : undefined,
            metadata: fields.metadata ? (JSON.parse(fields.metadata) as Record<string, unknown>) : undefined,
          },
          staged,
        );
        return reply.status(201).send(created);
      } catch (error) {
        discardStaged(staged);
        throw error;
      }
    }
    const created = await orchestrator.create(request.body);
    return reply.status(201).send(created);
  });

  app.get("/api/v1/tasks", async (request) => {
    const query = request.query as Record<string, string | undefined>;
    const page = integerQuery(query.page, 1);
    const pageSize = integerQuery(query.page_size, 20);
    if (page < 1) throw new HttpError(400, "bad_request", "page must be >= 1");
    if (pageSize < 1 || pageSize > 100) throw new HttpError(400, "bad_request", "page_size must be 1..100");
    const sort = query.sort ?? "created_at";
    if (sort !== "created_at" && sort !== "updated_at") {
      throw new HttpError(400, "bad_request", "sort must be created_at or updated_at");
    }
    if (query.status && !STATUSES.has(query.status as TaskStatus)) {
      throw new HttpError(400, "bad_request", "invalid status filter");
    }
    return orchestrator.list({
      status: query.status,
      skill: query.skill,
      model: query.model,
      q: query.q,
      page,
      pageSize,
      sort,
    });
  });

  app.delete("/api/v1/tasks/:task_id", async (request) => {
    const { task_id: taskId } = request.params as { task_id: string };
    return orchestrator.delete(taskId);
  });

  app.get("/api/v1/tasks/:task_id", async (request) => {
    const { task_id: taskId } = request.params as { task_id: string };
    const query = request.query as Record<string, string | undefined>;
    const includeLogs = query.include_logs === "true" || query.include_logs === "1";
    const logLines = integerQuery(query.log_lines, 100);
    if (logLines < 1 || logLines > 5000) throw new HttpError(400, "bad_request", "log_lines must be 1..5000");
    return orchestrator.detail(taskId, includeLogs, logLines);
  });

  app.post("/api/v1/tasks/:task_id/execute", async (request, reply) => {
    const { task_id: taskId } = request.params as { task_id: string };
    if (isMultipart(request)) {
      const { fields, staged } = await readUpload(request);
      try {
        const result = await orchestrator.execute(
          taskId,
          {
            prompt: fields.prompt,
            stream: fields.stream === undefined ? undefined : fields.stream !== "false",
            import_filename: fields.import_filename || undefined,
          },
          staged,
        );
        return reply.status(202).send(result);
      } catch (error) {
        discardStaged(staged);
        throw error;
      }
    }
    const result = await orchestrator.execute(taskId, request.body ?? {});
    return reply.status(202).send(result);
  });

  app.post("/api/v1/tasks/:task_id/imports", async (request) => {
    const { task_id: taskId } = request.params as { task_id: string };
    if (!isMultipart(request)) {
      throw new HttpError(400, "bad_request", "Expected a multipart form with one file field");
    }
    const { staged } = await readUpload(request);
    if (!staged) throw new HttpError(400, "bad_request", "Import file is required");
    try {
      return await orchestrator.attachImport(taskId, staged);
    } catch (error) {
      discardStaged(staged);
      throw error;
    }
  });

  app.post("/api/v1/tasks/:task_id/stop", async (request) => {
    const { task_id: taskId } = request.params as { task_id: string };
    return orchestrator.stop(taskId, request.body ?? {});
  });

  app.get("/api/v1/tasks/:task_id/artifacts", async (request) => {
    const { task_id: taskId } = request.params as { task_id: string };
    return orchestrator.listArtifacts(taskId);
  });

  app.get("/api/v1/tasks/:task_id/artifacts/:filename", async (request, reply) => {
    const { task_id: taskId, filename } = request.params as { task_id: string; filename: string };
    const file = orchestrator.readArtifact(taskId, filename);
    return reply
      .header("content-type", file.contentType)
      .header("content-disposition", `inline; filename="${file.filename}"`)
      .send(file.body);
  });

  app.get("/api/v1/tasks/:task_id/logs", async (request, reply) => {
    const { task_id: taskId } = request.params as { task_id: string };
    const body = orchestrator.readLogs(taskId);
    return reply
      .header("content-type", "text/plain; charset=utf-8")
      .header("content-disposition", `attachment; filename="task-${taskId}.log"`)
      .send(body);
  });

  app.get("/api/v1/tasks/:task_id/bundle.zip", async (request, reply) => {
    const { task_id: taskId } = request.params as { task_id: string };
    const body = orchestrator.bundleZip(taskId);
    return reply
      .header("content-type", "application/zip")
      .header("content-disposition", `attachment; filename="task-${taskId}-artifacts.zip"`)
      .send(body);
  });

  app.get("/api/v1/tasks/:task_id/logs/stream", async (request, reply) => {
    const { task_id: taskId } = request.params as { task_id: string };
    const snapshot = orchestrator.snapshotLogs(taskId);
    reply.hijack();
    const raw = reply.raw;
    raw.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });

    const seen = new Set<number>();
    const write = (entry: { seq: number; line: string; ts: string }) => {
      if (seen.has(entry.seq) || raw.destroyed) return;
      seen.add(entry.seq);
      raw.write(`id: ${entry.seq}\ndata: ${JSON.stringify({ seq: entry.seq, line: entry.line, ts: entry.ts })}\n\n`);
    };

    const unsubscribe = orchestrator.subscribeLogs(taskId, write);
    for (const entry of snapshot) write(entry);

    const ping = setInterval(() => {
      if (!raw.destroyed) raw.write(`: ping\n\n`);
    }, 15000);
    const close = () => {
      clearInterval(ping);
      unsubscribe();
    };
    request.raw.on("close", close);
  });

  return app;
}

function isMultipart(request: FastifyRequest): boolean {
  return typeof request.isMultipart === "function" && request.isMultipart();
}

async function readUpload(request: FastifyRequest): Promise<{ fields: Record<string, string>; staged?: StagedImport }> {
  const fields: Record<string, string> = {};
  let staged: StagedImport | undefined;
  try {
    for await (const part of request.parts()) {
      if (part.type === "file") {
        if (staged) {
          part.file.resume();
          throw new HttpError(400, "bad_request", "Only one import file is accepted");
        }
        let filename = "";
        try {
          filename = importFilename(part.filename || "");
          assertImportType(filename, part.mimetype);
        } catch (error) {
          part.file.resume();
          throw error;
        }
        const spooled = await spoolUpload(part.file, MAX_IMPORT_BYTES, { binary: isBinaryImport(filename) });
        staged = { filename, tempPath: spooled.tempPath, size: spooled.size, sha256: spooled.sha256 };
      } else {
        fields[part.fieldname] = String(part.value ?? "");
      }
    }
    return { fields, staged };
  } catch (error) {
    discardStaged(staged);
    throw error;
  }
}

function integerQuery(value: string | undefined, fallback: number): number {
  if (value === undefined || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) {
    throw new HttpError(400, "bad_request", "expected an integer query parameter");
  }
  return parsed;
}
