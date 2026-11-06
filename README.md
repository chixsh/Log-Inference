# OTA Lab — verification tasks

Web console for verification tasks. A person pastes a bug description or log, picks a skill and a model, and watches a long-lived container run an agent. Follow-up prompts reuse that same container. Model configuration is injected once, when the container is created. Idle time or an explicit stop destroys it.

V1 runs the container as a child process. The agent is a stub that speaks a line-oriented ACP-style protocol on stdin/stdout. It does not call a real model and it does not talk to devices.

## Layout

- `apps/api` — orchestrator, model provider, container runtime, HTTP API
- `apps/web` — create, live execution, and result screens
- `packages/shared` — skill/model catalog and Zod schemas aligned with `docs/openapi.yaml`
- `docs/` — PRD, architecture, web prototype notes, OpenAPI, screenshots
- `docs/domain/ota-scene-reconstruct/` — DRAFT scene-reconstruct working copy (spec SoT remains ota-docs/arch)
- `skills/ota-scene-reconstruct/` — skill body for catalog id `ota-scene-reconstruct` (select it at task create; the V1 stub records the id and does not execute the body). `PROMPT-TEMPLATE.md` supplies the 首轮 execute fence that Orchestrator create uses for the first ACP prompt.
- `decisions.tsv` — decisions made while building V1
- `scripts/e2e-smoke.sh` — curl smoke test against a running API

## Run

Requirements: Node.js 22+ and pnpm 10.

```bash
pnpm install
pnpm dev
```

- API: [http://127.0.0.1:43110](http://127.0.0.1:43110/health)
- Web: [http://127.0.0.1:43111](http://127.0.0.1:43111)

The web app proxies `/api/v1` to the API, so the browser only needs the web port.

The result page prefers this task's `report.md` when that artifact exists, and still shows `result.json`. Behavior, runtime limits, and the U1 acceptance record are in `docs/UX-U1.md`. Task state is not a validation verdict. The page does not record which agent process ran. New scene-reconstruct reports put a short body first and the literal A–E appendix after it. A heading `### 时序（完整）` opens a tall, resizable diagram. Older `### 时序` reports stay inline. See `docs/report-format.md`.

Task history keeps the newest 3 tasks. `DELETE /api/v1/tasks/{task_id}` removes that task and its workdir (`imports/`, `report.md`, and the other files under `DATA_DIR/<task_id>/`). Creating a task when 3 are already stored purges the oldest the same way, whether the task is still running or already stopped.

Useful environment variables for the API:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `43110` | API listen port |
| `HOST` | `0.0.0.0` | API bind address |
| `DATA_DIR` | `./data` | Per-task workdirs and artifacts |
| `IDLE_TIMEOUT_MINUTES` | `30` | Default idle timeout when a request omits `timeout_minutes` |
| `IDLE_CHECK_INTERVAL_MS` | `5000` | How often the reaper scans for idle containers |
| `MAX_CONTAINERS` | `4` | Concurrent running containers |

Large logs are not pasted into `description` or `prompt` (both stay at 10000 characters). Upload the file instead:

- `POST /api/v1/tasks` as `multipart/form-data` with text fields plus one `log` file, or
- `POST /api/v1/tasks/{id}/imports` then `POST .../execute` with `import_filename`

The orchestrator checks size (32 MiB per file, 64 MiB and 8 files per task), type (`.log`, `.txt`, or `.md`), and content (non-empty UTF-8 text, no NUL bytes) before it writes `workdir/imports/<name>`. The ACP prompt contains `IMPORT path=<absolute> bytes=<n> sha256=<hex>` only. The agent stream-reads that path and will not follow a symlink or `..` outside the task workdir.

The catalog lists only directories under this repository's `skills/` whose `SKILL.md` and `PROMPT-TEMPLATE.md` are readable and whose instruction-named project files stay inside the repository. Metadata can label a real package. It cannot add one that is not on disk. An empty list has no default skill, and create is rejected. Create and every later execute re-read that package and place the file bytes in the ACP prompt, ahead of the caller text. The files are `SKILL.md`, `PROMPT-TEMPLATE.md`, and the project markdown those two texts name as a rule source, index, report shape, procedure, or load-and-follow target. Sample paths inside a referenced file are not pulled in. A missing file, a path that leaves the repository, or a symlink that resolves outside it fails before the prompt is sent. No other skill directory is searched, and `docs/Prompt-Templates.md` is not applied as a slash template. The sha256 is the bytes this process read, not evidence that a model opened the file. This repository does not record a backend payload limit; the bytes are not truncated. `PROJECT_SKILL_MAX_BYTES`, when set to a positive integer, rejects a larger package before send. The agent is a local child of this API process. These paths are on this machine. A Windows process was not run. The V1 stub records the skill id and does not execute `SKILL.md`.

| `AGENT_FAST` | unset | Set to `1` to make the stub agent emit with almost no delay |

## Test

```bash
pnpm test
pnpm typecheck
bash scripts/e2e-smoke.sh
```

The smoke script starts the API on port 43110 when nothing is listening, then proves create, SSE, execute-on-the-same-container, artifact download, and stop → 409. Idle reclaim is covered by `apps/api/test/idle.test.ts` with a manual clock (the production default stays 30 minutes).
