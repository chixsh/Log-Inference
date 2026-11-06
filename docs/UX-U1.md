# UX U1 — report-first result view

| Field | Value |
| --- | --- |
| Status | Implemented on this branch only. Not merged. Not a live deployment. |
| Source of this brief | Coordinator handoff for the first UX unit, including the architecture clarification in the same unit. There is no separate static UX design and no earlier approved unit brief. This file records that supplied scope. It does not override domain rules. |
| Domain SoT | `ota-docs/arch` → `docs/domain` and agreed mirrors. U1 does not edit those rules. |
| Depends on open PRs | No. PR 8 and PR 9 stay out of this branch. |

## What shipped on this branch

The result page reads **this task's** `report.md` from the existing artifact URL and renders it. `result.json` stays on the page. No OpenAPI path, orchestrator behavior, persistence scheme, or Skill/domain rule was added or changed.

## Executable brief

1. Audit the runtime and artifacts on current `main` before changing the view. Separate code capability from a live deployment.
2. Prefer the `report.md` that belongs to this task when it is present. Do not synthesize a report from `result.json` or from demo fixtures. Keep author text: conclusion line, HIGH/MED/LOW, expected/observed wording, A–E headings, and evidence anchors when the file actually contains them. Those are content. Do not invent missing values, require a new report syntax, or reject older or other-Skill reports.
3. Do not depend on unmerged SPEC DRAFT v1.2.3 (leading verdict / path headings). A v1.2.2 A–E `report.md` stays fully readable and downloadable.
4. A leading summary is an optional display enhancement. Recognize a conclusion and confidence tier only from an explicit first line `# <conclusion> · HIGH|MED|LOW`. Otherwise show `未提供`. Never guess from body prose. Process completion and a `result.json` “MATCH SUCCESS” / `match: true` must not become a verification-pass conclusion. The system verdict on this page is `未提供`.
5. Render Markdown as untrusted. Do not execute raw HTML or script. Mermaid uses a strict configuration. A chart that fails leaves its original source readable, and one bad chart does not blank the page. Evidence links may point only at a heading this render actually emitted, or at a filename on this task's artifact list. Do not fabricate log or source jumps. `(A1)`-style anchors stay text.
6. Skills that only have `result.json` keep the legacy JSON view. Distinguish report not generated, fetch error, and loading. A missing or unreadable report does not hide legacy artifacts and is not a pass/fail.
7. Runtime task state and a verification conclusion are different. `completed` / `stopped` / `failed` are lifecycle. V1 stub output is demo/simulated, not Skill execution and not model validation. Do not infer the runtime from report prose or from the skill id.
8. Use existing interfaces. If `report.md` had needed a new route, stop and propose it. It does not: see the audit below.

## Acceptance

| Check | How this branch meets it |
| --- | --- |
| This task's `report.md` is primary when present | Result page fetches `/api/v1/tasks/{id}/artifacts/report.md` only after that name is on the task. Bytes are rendered, not rewritten from JSON. |
| v1.2.2 A–E still renders | Parser does not require a leading tier line or `## 路径（期望 vs 观测）`. Fixture `apps/web/test/fixtures/demo-report-ae.md`. |
| Explicit tier only | `recognizeLeadingSummary` accepts only the first-line pattern above. Anything else is `未提供`. |
| System verdict | `displayVerification(...).systemVerdict` is always `未提供`, including when task status is `completed` or `result.json` says `match: true`. |
| Unsafe Markdown | Raw HTML stays text. `javascript:`, external URLs, `..`, and other-task paths do not become `href`s. |
| Bad mermaid fence | The fence text stays a block. Pele draws it or the page shows the original source. One failure does not hide the rest of the report. Mermaid.js is not a fallback. |
| Missing vs error vs loading | `classifyReportFetch`. |
| Legacy JSON | The result page always has a `result.json` panel. |
| Stub vs adapter | UI copies `agentBackend()`'s model-id condition and says it is not an API field. Skill id is not an input. |
| No domain edit | Diff under `docs/domain` and `skills/` is empty for this unit. |

## Implementation status

| Item | In this branch | Merged to main | Live deployment |
| --- | --- | --- | --- |
| U1 result view and this document | Yes | No | Not verified; no deployment was contacted |
| SPEC DRAFT v1.2.3 show-me layout (PR 8) | Not included | No (open at audit) | n/a |
| Per-task Delete and newest-3 retention (PR 9) | Not included | No (open at audit) | n/a |
| History status, summary, demo markers, cleanup | Not this unit | No | n/a |
| Runtime phase UX | Not this unit | No | n/a |
| Creation guidance | Not this unit | No | n/a |

Later units stay in that order. This branch does not implement them.

Persistence across process restart is **unverified**. `MemoryStore` (`apps/api/src/store.ts`) keeps tasks in process memory. Artifact bytes sit in `DATA_DIR/<task_id>/`. An in-memory cap, including the unmerged PR 9 cap, is not durable storage.

## Runtime and artifact audit (code, not a live site)

Branch base is `main` `c1e2ae4aa9e3083bc818ba2a2ddfc78011dee75b`, re-checked 2026-11-06. PR 8 (`6f99c2498f0966e417ad3f09410b6e0a88a78c2b`) and PR 9 (`b8fef5743f11686d9fb909c37a5d029c6a30f990`) were still open at that check. The audit below is against that tree.

### What actually runs

| Path | Evidence | What it does |
| --- | --- | --- |
| Process entry | `apps/api/src/index.ts` | Builds `ContainerRuntime` with `agent-stub.mjs` and `agent-adapter.mjs`. Store is `MemoryStore`. |
| Entrypoint choice | `agentBackend()` in `apps/api/src/container-runtime.ts` | Model id `grok-*` or `qmodel_38max` spawns the adapter. Every other model id spawns the stub. Skill id is not read here. |
| V1 stub | `apps/api/src/agent-stub.mjs` `writeArtifacts` | Writes `result.json`, `report.md`, `verification.log`, and `session-state.json`. The report is a generated template (task id, prompt, outcome string). It does not load `SKILL.md`. `result.json` sets `status` and `match` from a simulated ok/fail (`SIMULATE_FAIL` in the prompt). That is demo output. |
| ACP adapter | `apps/api/src/agent-adapter.mjs` | Speaks the orchestrator's line protocol and ACP JSON-RPC to an external `grok` or `qoder` CLI. It does not write `report.md` itself. A file appears only if that CLI writes `workdir/report.md`. The task payload has no field that proves the CLI loaded the Skill body or that a model validated a conclusion. |
| First prompt | `composePrompt` in `apps/api/src/imports.ts` | For create, a skill with `skills/<id>/PROMPT-TEMPLATE.md` contributes that fence. This is prompt text, not execution of `SKILL.md`. |
| Tests | `apps/api/test/helpers.ts` | The test stack passes only the stub path into `ContainerRuntime`. |

`README.md` still says the agent is a stub and does not call a real model. That matches the stub path and the test stack. It is incomplete for the adapter path: grok and qoder model ids select `agent-adapter.mjs`. This page does not treat either path as validation PASS.

No deployed API was called. Code on this checkout is not evidence of a live environment.

### Artifacts and endpoints that already existed

| Capability | Evidence |
| --- | --- |
| Registered names | `ARTIFACT_FILES` in `apps/api/src/domain.ts`: `result.json`, `report.md`, `verification.log`, `session-state.json` |
| Index | `Orchestrator.syncArtifacts` upserts a name when that file exists in the task workdir. It does not delete the index entry when the file later disappears. |
| List | `GET /api/v1/tasks/{task_id}/artifacts` — `apps/api/src/server.ts` |
| One file | `GET /api/v1/tasks/{task_id}/artifacts/{filename}` — `content-type` from `contentTypeFor` (`text/markdown` for `.md`), `content-disposition: inline` |
| Zip and log | `GET /api/v1/tasks/{task_id}/bundle.zip` and `GET /api/v1/tasks/{task_id}/logs` already existed (decision U4). U1 does not add them. |
| Browser proxy | `apps/web/src/app/api/v1/[...path]/route.ts` forwards status and body. |
| Web before U1 | `apps/web` fetched `result.json` on the live page and the result page. It did not render `report.md`. The artifact list link could still download it. |

U1 uses those routes. It does not add a report protocol, a JSON report schema, or a backend store.

### Interface review

No interface change is in this branch.

Optional follow-up, **not implemented**, for architect review if the UI should stop mirroring `agentBackend()`:

- Add an optional response field on the existing task detail, set by the orchestrator when the container is created, for example `agent_entrypoint: "v1-stub" | "acp-adapter"`.
- Do not infer it from prose or skill id.
- Leave OpenAPI artifact routes unchanged. `report.md` is already a filename on `GET .../artifacts/{filename}`.

Until that field exists, the result page repeats the model-id condition and labels it as implied, not attested.

There is no log-line or evidence-position API. The page therefore does not link `(A1)`, timestamps, or `#L10` fragments to a source location.

## Usage

1. Create a task and open **Result** (or the result link on the live page).
2. If this task's artifact list contains `report.md`, the page GETs that file and renders it. **Original text** shows the same bytes. **Download** is the same artifact URL. The zip bundle still includes whatever files the index has.
3. If the list has no `report.md`, or the GET returns 404, the panel says the report was not generated. That is not a verdict. `result.json` remains underneath when it exists.
4. A non-404 failure (HTTP 5xx or a network error) is a fetch error. It is not shown as “not generated”, and it does not remove the JSON panel.
5. Read **Runtime task state** as lifecycle. Read **System verification verdict** as `未提供`. Author conclusion / tier change only when the file starts with the explicit line documented above.
6. For a qwen catalog model, the provenance line says the V1 stub wrote simulated files. For `grok-*` or `qmodel_38max`, it says the ACP adapter was selected and that this response still does not prove Skill execution.

Labeled fixtures used by tests and by the browser pass (not analysis output):

- `apps/web/test/fixtures/demo-report-ae.md`
- `apps/web/test/fixtures/demo-report-explicit.md`
- `apps/web/test/fixtures/demo-report-bad-mermaid.md`

## Diagram renderer (Pele)

Customer requirement: draw Mermaid fences with [Pele](https://github.com/obsidianmd/pele.git), not Mermaid.js.

| Item | Value |
| --- | --- |
| Package | `pele@1.13.0` on npm, MIT, no runtime dependencies |
| Git revision inspected | `3a2f075ee0c3d914f0fad3545fc0f193693975ac` (commit subject `Release: 1.13.0`, 2026-10-30). The app depends on the published package, not a git submodule. |
| License | MIT, copyright 2026 kepano. `LICENSE` also notes the Lucide reset icon (ISC) used by Pele's optional zoom controls. This page does not use `mount()` or those controls. |
| Syntax target | Pele README: every diagram type built into Mermaid 12.1.0. Checked in this unit: `sequenceDiagram` with `participant … as …`, messages, and `Note over` of one or two actors returns SVG. |
| Entry point | `render()` from `pele`, called only from `apps/web/src/lib/pele-diagram.ts`. Options: `links: false`, `images: false`. No `icons` resolver and no `math` resolver. |
| Insert path | The SVG string is inserted only after `diagramSvgIsSafe`. That rejects `script`, `foreignObject`, `iframe`, event-handler attributes, `javascript:`, and `<a>`. A failure shows the fence source as text. |
| Why not Mermaid.js settings | Pele does not read `securityLevel` or `htmlLabels`. Its own filter drops `javascript` / `data` / `vbscript` and, with `links: false`, drops http(s) click targets too. Icon markup would be inserted unfiltered, so this page supplies none. Math can emit `foreignObject` HTML, so math is off. |

### Other Mermaid mentions

| Location | Status |
| --- | --- |
| `apps/web` result view, fenced `mermaid` blocks | Replaced. This was the only runtime renderer. |
| `docs/Architecture.md` sequence fences | Not applicable. They are repository Markdown. The web app does not render that file. |
| `docs/domain/**`, `skills/**` | Not applicable as renderers. They are authoring rules for the bytes inside `report.md`. U1 does not edit them. The fence language stays `mermaid` so existing reports do not change shape. |
| Orchestrator / OpenAPI | Not applicable. No diagram is rendered on the server. No route was added. |

`sequenceDiagram` lines that use Mermaid's `click` statement do not parse in Pele 1.13.0 (probed: `click A "https://…"` and `click A href "…"` both throw `PeleError` syntax). Those fences stay as source. That is a renderer gap, not an API change. Reports that only use messages and `Note over` still draw.

## Known limits

- The artifact index can still name `report.md` after the file is gone, until some later sync. A 404 body is shown as not generated.
- Stub `report.md` is still this task's file, so the page shows it and marks the entrypoint as simulated. It is not a domain conclusion.
- Adapter runs are not marked “real Skill execution”. The API does not say whether the CLI wrote the file or followed the Skill.
- Restart retention is unverified.
- Pele 1.13.0 does not parse sequence `click` statements. The fence source stays on the page. The page does not draw that fence with Mermaid.js instead.
- Diagram text is escaped by Pele. A message written as `<script>alert(1)</script>` does not become a script element. The original fence is still in the report and in the source disclosure.
- `../passwd.log` upload is an existing mismatch and is not changed here. `importFilename` in `apps/api/src/sandbox.ts` keeps the basename, and `passwd.log` passes `assertSafeFilename`. On this branch, `imports.test.ts` (“ingests a log over 10KB…”) reached `expect(badName.statusCode).toBe(400)` and got HTTP 200. A direct call `importFilename("../passwd.log")` returned `passwd.log`. The old test and `scripts/e2e-smoke.sh` still expect 400.

## Change record

`decisions.tsv` row `UX-U1`. Design notes that this unit replaces are the result-page bullets in `docs/Web-Prototype.md` and `docs/PRD.md` §6.4. Domain files were not edited.
