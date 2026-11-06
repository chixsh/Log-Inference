# UX U1 — report-first result view

| Field | Value |
| --- | --- |
| Status | Implemented on this branch only. Not merged. Not a live deployment. |
| Source of this brief | Coordinator handoff for the first UX unit, including the architecture clarification in the same unit. There is no separate static UX design and no earlier approved unit brief. This file records that supplied scope. It does not override domain rules. |
| Domain SoT | `ota-docs/arch` → `docs/domain` and agreed mirrors. U1 does not edit those rules. |
| Depends on open PRs | U1 does not reimplement them. After they merged, this branch merged `origin/main` (`df1e478`, commits `#8` and `#9`). |

## What shipped on this branch

The result page reads **this task's** `report.md` from the existing artifact URL and renders it. `result.json` stays on the page. No OpenAPI path, orchestrator behavior, persistence scheme, or Skill/domain rule was added or changed.

## Executable brief

1. Audit the runtime and artifacts on current `main` before changing the view. Separate code capability from a live deployment.
2. Prefer the `report.md` that belongs to this task when it is present. Do not synthesize a report from `result.json` or from demo fixtures. Keep author text: conclusion line, HIGH/MED/LOW, expected/observed wording, A–E headings, and evidence anchors when the file actually contains them. Those are content. Do not invent missing values, require a new report syntax, or reject older or other-Skill reports.
3. Do not depend on unmerged SPEC DRAFT v1.2.3 (leading verdict / path headings). A v1.2.2 A–E `report.md` stays fully readable and downloadable.
4. A leading summary is an optional display enhancement. Recognize a conclusion and confidence tier only from an explicit first line `# <conclusion> · HIGH|MED|LOW`. Otherwise show `未提供`. Never guess from body prose. Process completion and a `result.json` “MATCH SUCCESS” / `match: true` must not become a verification-pass conclusion. The system verdict on this page is `未提供`.
5. Render Markdown as untrusted. Do not execute raw HTML or script. Mermaid uses a strict configuration. A chart that fails leaves its original source readable, and one bad chart does not blank the page. Evidence links may point only at a heading this render actually emitted, or at a filename on this task's artifact list. Do not fabricate log or source jumps. `(A1)`-style anchors stay text.
6. Skills that only have `result.json` keep the legacy JSON view. Distinguish report not generated, fetch error, and loading. A missing or unreadable report does not hide legacy artifacts and is not a pass/fail.
7. Runtime task state and a verification conclusion are different. `completed` / `stopped` / `failed` are lifecycle. The task API does not record an entrypoint. The result heading is `入口未由接口记录`. A model id only says which process the current routing rule would select. That sentence is not this task's execution record, not proof a stub wrote the files, and not proof `SKILL.md` loaded or ran. Do not infer that from report prose or from the skill id.
8. Use existing interfaces. If `report.md` had needed a new route, stop and propose it. It does not: see the audit below.

## Acceptance

| Check | How this branch meets it |
| --- | --- |
| This task's `report.md` is primary when present | Result page fetches `/api/v1/tasks/{id}/artifacts/report.md` only after that name is on the task. Bytes are rendered, not rewritten from JSON. |
| v1.2.2 A–E still renders | Parser does not require a leading tier line or `## 路径（期望 vs 观测）`. Fixture `apps/web/test/fixtures/demo-report-ae.md`. |
| Explicit tier only | `recognizeLeadingSummary` accepts only the first-line pattern above. Anything else is `未提供`. |
| System verdict | `displayVerification(...).systemVerdict` is always `未提供`, including when task status is `completed` or `result.json` says `match: true`. |
| Unsafe Markdown | Raw HTML stays text. `javascript:`, external URLs, `..`, and other-task paths do not become `href`s. |
| Bad mermaid fence | The fence text stays a block. Pele draws it inside a sandboxed iframe, or the page shows the original source. One failure does not hide the rest of the report. There is no Mermaid.js fallback. |
| Missing vs error vs loading | `classifyReportFetch`. |
| Legacy JSON | The result page always has a `result.json` panel. |
| Stub vs adapter | UI copies `agentBackend()`'s model-id condition and says it is not an API field. Skill id is not an input. |
| No domain edit | Diff under `docs/domain` and `skills/` is empty for this unit. |

## Implementation status

| Item | In this branch | Merged to main | Live deployment |
| --- | --- | --- | --- |
| U1 result view and this document | Yes | No | Not verified; no deployment was contacted |
| SPEC DRAFT v1.2.3 show-me layout (PR 8) | On this branch only because main was merged in. U1 commits do not edit that spec. | Merged to main as `#8` | Not checked as a live deployment |
| Per-task Delete and newest-3 retention (PR 9) | On this branch only because main was merged in. U1 commits do not edit that feature. | Merged to main as `#9` | Not checked as a live deployment |
| History status, summary, demo markers, cleanup | Not this unit | No | n/a |
| Runtime phase UX | Not this unit | No | n/a |
| Creation guidance | Not this unit | No | n/a |

Later units stay in that order. This branch does not implement them.

Persistence across process restart is **unverified**. `MemoryStore` (`apps/api/src/store.ts`) keeps tasks in process memory. Artifact bytes sit in `DATA_DIR/<task_id>/`. An in-memory cap, including the unmerged PR 9 cap, is not durable storage.

## Runtime and artifact audit (code, not a live site)

The runtime audit below was read from `main` `c1e2ae4aa9e3083bc818ba2a2ddfc78011dee75b` before `#8` and `#9` merged. On 2026-11-06 those pull requests were merged (`860a244` and `df1e478`) and this branch merged that `main`. The artifact route and `agentBackend()` model-id switch described below were still present after that merge. This branch does not claim a live deployment.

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

No OpenAPI, orchestrator, or task-schema change is in this branch. No entrypoint field was added. The result heading `入口未由接口记录` is the display of that absence. Artifact routes are unchanged. `report.md` remains `GET /api/v1/tasks/{id}/artifacts/{filename}`.

There is no log-line or evidence-position API. The page therefore does not link `(A1)`, timestamps, or `#L10` fragments to a source location.

## Usage

1. Create a task and open **Result** (or the result link on the live page).
2. If this task's artifact list contains `report.md`, the page GETs that file and renders it. **Original text** shows the same bytes. **Download** is the same artifact URL. The zip bundle still includes whatever files the index has.
3. If the list has no `report.md`, or the GET returns 404, the panel says the report was not generated. That is not a verdict. `result.json` remains underneath when it exists.
4. A non-404 failure (HTTP 5xx or a network error) is a fetch error. It is not shown as “not generated”, and it does not remove the JSON panel.
5. Read **Runtime task state** as lifecycle. Read **System verification verdict** as `未提供`. Author conclusion / tier change only when the file starts with the explicit line documented above.
6. The heading `入口未由接口记录` stays even when the task is `completed`, `stopped`, or `failed`, and when `result.json` contains `match: true`. For a qwen catalog model the sentence says the current rule would select `agent-stub.mjs`. For `grok-*` or `qmodel_38max` it says the current rule would select `agent-adapter.mjs`. Neither sentence is a record that this task started, that a stub wrote the files, or that `SKILL.md` ran. An empty model id and a string that looks like a skill id are still only that rule.

Labeled fixtures used by tests and by the browser pass (not analysis output):

- `apps/web/test/fixtures/demo-report-ae.md`
- `apps/web/test/fixtures/demo-report-explicit.md`
- `apps/web/test/fixtures/demo-report-bad-mermaid.md`

## Diagram renderer (Pele)

`main` at `c1e2ae4aa9e3083bc818ba2a2ddfc78011dee75b` has no Mermaid.js dependency and no diagram renderer in `apps/web`. This PR adds a Pele renderer for fenced `mermaid` blocks on the result page. An earlier commit on this same branch inserted Pele SVG into the host DOM and rejected some strings with a regex. That path existed only on this branch. It is removed. It was not a renderer that `main` already had.

| Item | Value |
| --- | --- |
| Package | npm `pele@1.13.0`, MIT, no runtime dependencies. Checked from the installed package manifest. |
| Git revision inspected | `https://github.com/obsidianmd/pele.git` commit `3a2f075ee0c3d914f0fad3545fc0f193693975ac`, subject `Release: 1.13.0`, dated 2026-10-30. The app does not depend on that git checkout. Equality between the npm tarball and that commit was not verified. |
| License | MIT, copyright 2026 kepano, read from that git checkout's `LICENSE`. The same file notes the Lucide reset icon (ISC) used by Pele's optional zoom controls. This page does not call `mount()`. |
| Call | `render()` with `links: false` and `images: false`. No icon resolver and no math resolver. |
| Display | `assignDiagramFrame` sets `sandbox=""` (no tokens, so no `allow-scripts` and no `allow-same-origin`) and then assigns `srcdoc` as a DOM property. The frame document starts with CSP `default-src 'none'; style-src 'unsafe-inline'; img-src 'none'; font-src 'none'; connect-src 'none'; frame-src 'none'; object-src 'none'; media-src 'none'; base-uri 'none'; form-action 'none'`. The `<style>` block is a fixed string in `pele-diagram.ts`. Report text is not copied into it. The frame is 420px tall and scrolls. |
| Failure | If Pele throws, or the sandbox attribute is not empty, the frame is not given the drawing and the fence source stays readable. Original text and download of `report.md` are unchanged. |

A Chrome probe loads a controlled SVG fixture that is not Pele output: an `onload` attribute without whitespace, a `<script>`, an `<image href>` to a local listener, and a style that tries to recolor `#host`. The host title stayed `isolation-host`, `window.XSS` stayed unset, the host color stayed `rgb(1, 2, 3)`, `contentDocument` was null or threw, the sandbox attribute stayed empty, and the listener received no request. That checks the frame around an adversarial document. It does not show that Pele, with `links: false` and `images: false`, emits those strings from diagram source.

### Other Mermaid mentions

| Location | Status |
| --- | --- |
| `apps/web` result view, fenced `mermaid` blocks | New on this PR. `main` did not render them. |
| `docs/Architecture.md` sequence fences | Not applicable. Repository Markdown. The web app does not render that file. |
| `docs/domain/**`, `skills/**` | Not applicable as renderers. Authoring rules for `report.md` bytes. U1 does not edit them. The fence language stays `mermaid`. |
| Orchestrator / OpenAPI | Not applicable. No server-side diagram render and no new route. |

`sequenceDiagram` lines that use Mermaid's `click` statement do not parse in Pele 1.13.0 (probed: `click A "https://…"` and `click A href "…"` both throw `PeleError` syntax). Those fences stay as source. That is a renderer gap, not an API change. Reports that only use messages and `Note over` still draw.

## Known limits

- The artifact index can still name `report.md` after the file is gone, until some later sync. A 404 body is shown as not generated.
- The heading `入口未由接口记录` is a limit of the task payload. A `completed` task, a stopped task, a startup `failure_reason`, or an old task with only a model id still has no stored entrypoint. The model-name sentence is only the current rule.
- Code in `agent-stub.mjs` does write simulated `report.md` when that process runs. The result page does not use the model id to assert that this task's files came from that process.
- Restart retention is unverified.
- Pele 1.13.0 does not parse sequence `click` statements. The fence source stays on the page. There is no second renderer for that case.
- The iframe isolation probe uses a hand-written SVG fixture. It is not evidence that diagram source can or cannot make Pele emit that SVG.
- `../passwd.log` upload is an existing mismatch and is not changed here. `importFilename` in `apps/api/src/sandbox.ts` keeps the basename, and `passwd.log` passes `assertSafeFilename`. On this branch, `imports.test.ts` (“ingests a log over 10KB…”) reached `expect(badName.statusCode).toBe(400)` and got HTTP 200. A direct call `importFilename("../passwd.log")` returned `passwd.log`. The old test and `scripts/e2e-smoke.sh` still expect 400.

## Change record

`decisions.tsv` row `UX-U1`. Design notes that this unit replaces are the result-page bullets in `docs/Web-Prototype.md` and `docs/PRD.md` §6.4. Domain files were not edited.
