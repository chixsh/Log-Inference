# Skill: ota-scene-reconstruct

| Field | Value |
|-------|--------|
| id | `ota-scene-reconstruct` |
| Status | Runnable procedure for humans and a future agent. V1's stub agent records the id and does not execute this file. |
| Rule source | `docs/domain/ota-scene-reconstruct/OTA-SCENE-RECONSTRUCT-SPEC-v1.md` (byte copy of architect **DRAFT v1.2.5**) |
| Customer SoT | `ota-docs/arch` (`/workspace/ota-docs/arch/OTA-SCENE-RECONSTRUCT-SPEC-v1.md`). If SoT and this copy differ, SoT wins; re-sync before treating this skill as current. |
| On conflict inside the spec | **§7.2 overrides §7.1 which overrides** earlier sections. |

Index of rule ids: `skills/ota-scene-reconstruct/RULES-INDEX.md`. Shape of a finished report: `skills/ota-scene-reconstruct/GOLDEN.md`. First ACP prompt: `skills/ota-scene-reconstruct/PROMPT-TEMPLATE.md` (Orchestrator create reads the 首轮 execute fence; callers do not paste it).

## When to use

Use this skill when the task is **bounded scene reconstruction** of one OTA episode from incomplete logs: what the vehicle-side slice, module states, and campaign context were, plus confidence and the forks that the residue cannot rule out.

Use it for a new fragment, a retell of pv-093 / A19-G / the blind four-module sample, or a follow-up on the same container that adds imports. The goal is a reconstruction that stays inside the evidence, not a root-cause novel and not a protocol change.

Do not use it to:

- Redesign the product state machine, or invent a module-to-module contract the logs do not show.
- Change cloud uplink/downlink format, IDC protocol shape, or any path that bypasses OtaClient.
- Treat a customer sentence that matches the residue on the surface as a hard fact.
- Substitute for `verify-log-triage` / `verify-ota-flow` when the ask is a pass/fail verification result rather than an A–E reconstruction.

Standing constraint from the spec: external connectivity goes through OtaClient; do not invent business contracts between modules.

## Required inputs

| Input | Required? | Where it comes from in V1 |
|-------|-----------|---------------------------|
| BUG text (customer symptom, ticket, time window, task id) | **Optional.** Absent or explicitly "无问题描述" / "no problem description" → **blind mode** (R-GAP-18). | Task `description`. The create API still requires a non-empty string; if there is no bug text, write that fact in `description`. Do not invent a symptom. Description is a hypothesis entrance only (§5.5). It never enters **A 硬事实** until a log state name has been aligned to it (R-GAP-15). |
| Logs | **Required** as files, not as pasted blobs. | Workdir imports. The execute prompt carries one line per file: `IMPORT path=<absolute> bytes=<n> sha256=<hex>`. Read those paths. Do not follow a symlink or `..` outside the task workdir. Large logs stay out of `description` and `prompt` (both capped at 10000 characters). |
| Rule source | Required reading | The spec path above. This file is the procedure; it does not replace the spec. |

Lossy extracts (`strings`, truncated `timeline`, length-byte prefixes, dropped numeric or CJK arguments) are **not** logs you may quote as hard facts (R-GAP-17). Stop and repair the parse (lossless text or raw Viewer text) before section A. `docs/domain/ota-scene-reconstruct/samples/blind1/dltparse.py` is a lab note that a lossless verbose decode was required for that sample. This skill does not ship or run a DLT engine, and binary DLT does not belong in git.

Do not add observations that are not in the IMPORT paths or in the bug text. Missing modules become **C 缺口**, not guessed log lines.

## Hard inequalities (apply on every run)

These are easy to violate and are acceptance items (V3, V5, V7):

1. **busy ≠ unreachable.** A `busy` / `reject` body means the callee was reached and refused (R-GAP-03, D-BUSY). Do not write 不通 / 不可达 / "service down".
2. **Accept ≠ flashed.** `install` Accept is interface acceptance. Flashing has started only when Accept **and** a bus/UDS programming request (or target-ECU programming-session evidence) is present (H-INSTALL, R-GAP-02). Accept alone forbids "ECU already on the new version".
3. **cancel success ≠ IDLE.** A successful cancel return is not "cancelled" and not IDLE. H-CANCEL also requires whether UCM/FA **later converged** to IDLE or another terminal state (D-ACCEPT-STALL). Same shape as Accept ≠ flashed.
4. **Blind mode max MED.** No problem description → judge anomalies against in-sample norms, emit the campaign/task table first, and keep the **whole-case conclusion ≤ MED** (R-GAP-18). Direct log lines still belong in A. Do not promote a locally closed hop into a HIGH lead conclusion about which anomaly is "the" scene.
5. **Contradictory success line.** Same function logs failure and then "success" (D-LOG-CONTRADICT). Do not take the success line as the only basis, and do not raise that claim to HIGH (V7).

## Mandatory procedure

Mirror of spec §6 with the §7.1 pressure-test patches. Do the steps in order. Do not skip 0, the task table, or 4b when their conditions hold.

0. **Lossy extract → fix the parse first** (R-GAP-17). No hard fact from a lossy extract alone.
1. **Observation quality, before any story.** Format, timezone basis, concatenation, truncation, coverage window, module list (APID / pid). Write the quality notes into the preamble of **C 缺口** and apply confidence downgrades now. Before any sequence diagram, normalize observations onto confirmed project components. APID, pid, and CTID locate a row; they do not define a component. A context or CTID alias is not a certified submodule and does not add a lifeline. Count participants only after that normalization; under 2, use the existing skip line and draw neither diagram. Observations inside a parent are `Note over` that parent. A child lifeline needs code or architecture evidence and a proven parent boundary, and it is not drawn as the parent's peer. Do not use a box as a stand-in for that evidence. The same pid does not prove the same component or different components.
   - Truncation, or two segments not merged in time → whole-case **C** down one grade (§5.3).
   - Storage timestamps that batch-flush → durations and fine order must use **uptime**; any conclusion that relies on storage time alone has **C** down one grade (§7.1 step 1b).
   - A module that is not in the package → **E** for claims about that module is at most MED (§5.3).
1-table. **Task / campaign table first** (§7.1 step 1). Columns at least: taskId or "not visible", window, outcome, which modules saw it. No cross-campaign arithmetic. Historical reboots stay background (R-GAP-12).
1b. Prefer **uptime** for durations and fine order. State when storage time is only a minute-level index.
1c. Classify restarts **separately**: whole ECU (uptime reset), grouped multi-process (uptime continuous, several pids change together), single-process exit. Do not mix these into one "reboot".
2. **Align task id and time window.** A lead-in before the customer window is allowed when it is how you find a D-PAIR whose effect shows up inside the window. Say that the lead-in is outside the reported window.
3. **Lay the prior trajectory** and mark the hops you expected. Flow A: Cloud config → OtaClient (shallow forward) → FA. Flow B: FA inventory → OtaClient→Cloud → upgrade info → OtaClient manifest → Master → CSM preconditions (DriverApproval) → mute / session → install → progress → terminal. Also mark v1.1 hops when the residue touches them: H-SWITCH, H-CANCEL, H-WAIT60, H-SWXFER, H-APPROVAL. Extension is by cloud-delivered config, not by changing the protocol.
4. **Pull the deviation set** against that trajectory. Use only ids from the lists below (v1 and v1.1) and the §7.2 ids in `RULES-INDEX.md`. A deviation locates and classifies; it is not itself a root-cause label.
4b. If this package contains **≥1 success** of the same flow, do a **line-by-line breakpoint diff** against the failure. That diff is the strongest **C** source (§7.1).
5. **For each candidate assertion:**
   - Look up MSO for its hop (§2.3, plus §7.1 and §7.2 hop rows). Public fields G1–G5 first for any cross-module claim: task/campaign id, wall-clock window plus timezone basis, process liveness and boot/uptime, current hop name, call→return pair or an explicit timeout.
   - MSO complete → **A 硬事实**, with timestamp or index. Quote protocol fields whose meaning is unknown; do not invent the meaning (R-GAP-11).
   - Any MSO member missing → the claim does not enter A. Apply the matching **R-GAP-***. Score **E / X / C / K** and set the grade to the minimum (§5). Every inference must point at ≥1 hard-fact time. It cannot launch from "what usually happens".
   - P0 logs are the modules of **the hops this assertion uses**, not "always FA" (§7.1 on §2.4). A task-switch case has P0 = OTAM + Master.
6. **Emit A–E** using the contract below. If two scenes both fit, keep both (R-GAP-10). Do not leave a single story marked HIGH while a competitor is still alive.
7. **Next package**, ordered by the hops this case still cannot close (§2.4 priorities, retargeted by step 5). State which forbidden conclusion each missing log would unlock.

## Confidence

Only these words, on every inference and on E:

| Grade | Meaning | Where it may be written |
|-------|---------|-------------------------|
| **HIGH** | Observation is closed and the main competing hypothesis is excluded | May lead the conclusion |
| **MED** | Partly closed; ≥1 reasonable competitor remains | Inference section; name the competitor |
| **LOW** | Weak clue, or a strong dependence on a missing module | Hypothesis / repro suggestion only |
| **N/A** | A rule forbids the assertion | Gap section, unscored |

Score each inference on four axes, then take the **short-board**. Do not average.

| Axis | HIGH | MED | LOW |
|------|------|-----|-----|
| **E** evidence closure | MSO(I) fully met | Missing one non-critical member, or downstream-only | Missing a critical member |
| **X** exclusion | Main competitor contradicted by observation | Competitor remains, but evidence leans | Hypotheses equivalent |
| **C** contrast trajectory | Same package or version has a success contrast; the deviation is quantifiable | Doc/contract contrast only; no in-package contrast | No contrast |
| **K** cross-module consistency | ≥2 **independent** sources agree. A relay of the same state (Master→OTAM/CSM echo) is **one** source (R-GAP-16) | One module, strong evidence | Narrative stitching |

**Final grade = min(E, X, C, K).** Any axis N/A → the inference is N/A.

Explicit adjustments (§5.3), applied to one axis, not as a free bump of the final grade:

| Condition | Adjustment |
|-----------|------------|
| In-file success contrast (for example a normal `SetUDSData`) | C may be HIGH |
| Another process on the same window still completes diag | X for "bus entirely dead" may be HIGH (excluded). E/X for "this process is at fault" up one grade, cap HIGH |
| Single anomaly, no paired count | X at most MED |
| Truncated log, or two segments not merged in time | Whole-case C down one grade |
| Claim depends on a module that is not in the package | E for that claim at most MED |
| Protocol field undefined | Related semantic K = N/A |
| Command attributed only by time, no task/session binding | Whole claim at most MED (R-GAP-13) |
| "No timeout fired inside the window" | At most MED, and it does **not** mean "there is no timeout" (R-GAP-14) |
| Blind mode | Whole-case conclusion at most MED (R-GAP-18) |

Ceiling for the case (§5.4), one sentence per band, reported in **E 天花板**:

- In-module: the best short-board among that module's key inferences.
- Cross-module path: min along the hops on the path.
- Whole vehicle: min with H-VEH and target-ECU availability; if those are missing, vehicle ceiling ≤ LOW.

Do not publish a percentage as the precision. A household feel such as "about 85–90%" may sit beside a grade only if the grade is also written. A complete story is not HIGH. Agreement with the customer's wording is not an upgrade.

## Gates (R-GAP) and deviations (D-*)

Full wording is in the spec. §7.1 and §7.2 rows are in force; on conflict §7.2 overrides §7.1. Apply every gate whose condition holds. Do not invent a new id in the report (a missing id is a spec gap, recorded under C, not a private rule).

### R-GAP-01 … R-GAP-12 (§3)

| ID | Allowed | Forbidden | Cap |
|----|---------|-----------|-----|
| R-GAP-01 | FA was called and what it returned; "upstream did initiate" | OTAM policy, retry budget, why install continued | MED |
| R-GAP-02 | "Interface accepted"; "flashing did not actually start" | "ECU is already on the new version" | HIGH for not-started; LOW for version |
| R-GAP-03 | Reachable but refused | Unreachable / 不通 | HIGH |
| R-GAP-04 | Caller got no result inside the deadline | Peer is dead, or peer is busy, as the sole reading | MED |
| R-GAP-05 | Transport works for some processes; leans to this process | Whole-vehicle diag bus is dead | HIGH for excluding total bus death |
| R-GAP-06 | That callback path did not finish and the UDS client stalled | Naming the mechanism (deadlock vs spin vs lock class) | HIGH for stall; MED for mechanism |
| R-GAP-07 | In-process hypothesis via R-GAP-05/06 | "Channel layer is proven faulty" | MED |
| R-GAP-08 | List "preconditions may matter" as a gap | "Caused by speed/power" as a hard fact | N/A as fact |
| R-GAP-09 | Downstream FA/CSM shows there was campaign activity | Rewriting Master contract or internal state-machine detail | LOW–MED |
| R-GAP-10 | Must emit the alternate set | One story at HIGH | Each fork ≤ MED unless a new observation excludes it |
| R-GAP-11 | Quote the field | Invent the field's meaning | N/A for the invented meaning |
| R-GAP-12 | Historical reboot as background | "An in-window reset caused this stall" | N/A for that cause |

### R-GAP-13 … R-GAP-18 (§7.1)

| ID | Rule |
|----|------|
| R-GAP-13 | No task/session binding; time-only attribution → **max MED** |
| R-GAP-14 | "Timeout did not fire in the observation window" ≠ "the system has no timeout" → **max MED** |
| R-GAP-15 | Customer or ticket state names enter **A 硬事实** only after they are aligned to log state names |
| R-GAP-16 | A same-source state broadcast counts as **one** independent source on **K** |
| R-GAP-17 | Lossy extract is not, by itself, a hard fact |
| R-GAP-18 | **Blind mode:** in-sample norm, task table first, **whole-case conclusion max MED** |

### D-* (§4.1 and §7.1)

| ID | Normal expectation violated |
|----|-----------------------------|
| D-PAIR | `callback in` / request left without out / return |
| D-SILENCE | After the hop, the bus Request that should appear is absent (Accept then silence) |
| D-BUSY | Mute/diag returned busy instead of handling or a definite failure code |
| D-PROG0 | After install, progress stays 0 while heartbeats continue |
| D-SKIP | Mute failure should have stopped or taken an explicit degrade path; install still happened |
| D-INV51 | Inventory stuck on code 51 while a new task is opened |
| D-CLOCK | Clocks disagree, concatenation is out of order, or two segments were not merged |
| D-REBOOT | Uptime reset inside the window |
| D-PRECOND | CSM conditions contradict vehicle state, or the signals are missing |
| D-CLOUD | Next hop exists with no cloud evidence |
| D-ACCEPT-STALL | Command accepted; state does not converge (cancel success without IDLE is this id) |
| D-POLL-NOTIMEOUT | Polling wait has no timeout inside the observation window |
| D-STALE-CMD | A command from the old task lands on the new task's session |
| D-LOG-CONTRADICT | Same function prints failure, then "success"; do not trust the success line alone |
| D-WAIT-BURST | Events pile up during a wait, then dequeue together and change the path |

Hop ids to resolve MSO against: H-CLOUD, H-CFG→FA, H-INV, H-MANIFEST, H-PRECOND, H-MUTE, H-SESS, H-INSTALL, H-PROG, H-END, H-BUS-ALIVE, H-VEH (§2.3); H-SWITCH, H-CANCEL, H-WAIT60, H-SWXFER, H-APPROVAL (§7.1); H-REG, H-CHECK, H-PRECOND-CSM, H-FLASH-OK, H-METHOD-RET, H-ROLLBACK, H-ACT, H-FINISH (§7.2). Section letters in `RULES-INDEX.md`.

## Hard output contract

Write the final conclusion to the task artifact **`report.md`** (Markdown). Download stays on the existing artifacts path (single file or zip). Do not open a new protocol, do not change openapi, and do not ask Orchestrator or Web to post-process mermaid or diff. This skill writes the file. The carrier is **`report.md` only** (no companion HTML).

The normative file is the DRAFT v1.2.4 byte copy. Epistemic sections are unchanged from v1.2.3; this contract only places the report. Do not invent a second spec. The report is incomplete if any of A–E is missing. Headings marked 字面 must match exactly, including the `##` level. `## 正文` and `## 附录` are placement. They are not a new epistemic section and must not carry a higher grade than the H1. The only report H1 is the one-sentence verdict.

**Skeleton.** Write the blocks in this order:

| Order | Block | Rule |
|-------|-------|------|
| 0 | Blind preamble only | A quality table and the campaign/task table may sit **before** the `#` verdict (R-GAP-18 / V6). No other long preamble. |
| 1 | `# <一句话结论> · <HIGH\|MED\|LOW>` | The only H1. The grade word is only HIGH, MED, or LOW (§5.1). Take the §5 short-board. Do not grade above the §5.4 ceiling of the scope that sentence covers. Blind whole-case ≤ MED (R-GAP-18). |
| 2 | Meta table | Immediately after the H1. The four key names stay literal: `taskId / 战役`, `时间窗 + 时区依据`, `模式` (有题 / 盲样), `包内模块`. Each cell is a short readable value. Rule ids, raw counts, the long technical verdict, and the grade-ceiling explanation go in an appendix side note, outside any lossless evidence block. |
| 3 | `## 正文` | Reading marker. Order inside it: `### 结论`, `### 关键时间线`, optional `### 要点时序图`, `### 依据`, `### 还不确定`, `### 下一步`. The five prose subsections stay plain language. Do not put `R-GAP`, `H-`, `D-`, or `E/X/C/K` in them, and do not explain them with long raw state strings. Do not raise any grade above the H1. Do not repeat the same sentence in `### 结论` and `### 依据`, and do not narrate the writing process. `(A#)` pointers are allowed. |
| 3c | `### 要点时序图` | Optional. Immediately after `### 关键时间线` and before `### 依据`. At most one. Not an epistemic section. Omit it when it would not be a strict subset of the coverage diagram's messages and observations. Participants may be the same set or a subset. |
| 4 | `## 附录` | Placement only. The literal sections below keep their `##` headings inside it. |
| 5 | `## 路径（期望 vs 观测）` (字面) | At most two lead sentences, then one ` ```diff ` path diff. If A cannot assert any hop deviation (for example A is empty), write only this line and no fence: `（无足够跳变对照，跳过 path diff）`. |
| 6 | `## A 硬事实` (字面) | Optional stuck call-tree first, then numbered hard facts. Each item has a timestamp and/or index and the source module. No inference verbs (因此 / 根因 / caused by). |
| 6a | `### 时序（完整）` | After the A list and before `## B 推断`. The only coverage diagram, or the mermaid skip line. Not a new contract section. Older reports that still use `### 时序` for this same role stay valid to read. New runs write `### 时序（完整）`. |
| 7 | `## B 推断` (字面) | One row per inference: claim, rule id (R-GAP-* and/or D-*/H-*), evidence pointer into A, E, X, C, K, **grade = min**. Name the surviving competitor whenever the grade is MED or LOW. |
| 8 | `## C 缺口` (字面) | Each gap: what minimum observation is missing, and which conclusions that absence forbids. Include the observation-quality downgrades from step 1. N/A claims live here. |
| 9 | `## D 备选场景` (字面) | At least one scene compatible with the residue when R-GAP-10 applies, each with a grade ≤ MED unless a later observation excludes it. Optional fork tree. If nothing remains unexcluded, say so and point at the excluding hard fact. Do not drop D. |
| 10 | `## E 天花板` (字面) | Three rows: 模块内 / 跨模块 / 整车, each a single grade from §5.4. Blind mode: the case sentence in front of these rows is ≤ MED. |
| 11 | `## 下一包` | The step-7 next-package list, ordered by §2.4 priority. |

**Visual vocabulary — fenced blocks:**

| Fence | When | Markers |
|-------|------|---------|
| path diff ` ```diff ` | Under `## 路径（期望 vs 观测）`, unless the skip line applies | Leading space = expected and observed in A. `-` = expected but not observed or not achieved in A. `+` = a deviation that A actually observed, with a D-* id. Hop names are SPEC short names (H-*) or log function names. An unobserved hop is neither a space line nor a `+` line. |
| stuck call-tree ` ```text ` | Optional. A has a clear pin (D-PAIR / D-ACCEPT-STALL / D-APPROVAL-STALL, or the same shape) | Process or hop stack and the stuck frame. Every node matches an A number. |
| mermaid `sequenceDiagram` | One coverage fence under `### 时序（完整）` when the condition below holds. At most one more under `### 要点时序图`. | v1.2.2 hard syntax, table below, unchanged. `autonumber` is optional and only numbers messages already in that fence. It is not an A id and not a new fact. |
| fork tree ` ```text ` | Optional, under `## D 备选场景` | Shallow tree, at most two levels. D's heading and prose stay required. Each fork ≤ MED (R-GAP-10). Every node matches a D fork. |

Do not invent an actor or a call that A does not contain. Do not draw B, C, D, or E into the mermaid, and do not put them on a path-diff `+` line. Do not repeat a visual block as a long paragraph. Do not add an epistemic section that smuggles a HIGH conclusion the short-board forbids.

**Coverage diagram, under `### 时序（完整）`, after A and before B.** Insert it only when A has ≥1 hard fact with a timestamp or index **and**, after the step-1 normalization, ≥2 confirmed project components remain. Otherwise write `（无足够 A 硬事实时序，跳过 mermaid）` and do not draw a key-action diagram. Actor names are those confirmed components, not context aliases. Do not invent an actor or a call that A does not contain. Package-internal observations stay `Note over` the parent. Same-timestamp or otherwise unordered events use `Note over` marked 无序/同窗; do not invent order to fill the diagram. Do not draw B, C, D, or E into the diagram, and do not turn customer wording into messages. Every edge must correspond to an item in A. `activate` / `deactivate` only if A already states that activation.

**Coverage (§0.1).** 一张完整图应覆盖 **本重建主时间线上、与结论相关的全部 A 时序事件**（可压缩措辞，不可只挑 1 条「代表」）。无关历史对照段可省略，但须在图前一行注明省略了哪些 A 编号. The coverage diagram covers every timed A fact on the main timeline that the conclusion depends on. Compress wording; do not pick a single representative fact. If you omit historical-contrast A items, one line before the fence names the omitted A ids. This duty stays on `### 时序（完整）`. It is not relaxed, and it does not move to the key-action diagram.

**Key-action diagram (`### 要点时序图`).** Optional, immediately after `### 关键时间线` and before `### 依据`. One business sentence before the fence. The participant list, the label map, and any remark about how the diagram was shortened go in the appendix, not beside the picture. Participants may equal the coverage diagram's set or be a subset. Messages and observations are a semantic subset of the coverage diagram, not a byte-for-byte copy of its labels. A plain-language translation is allowed only for evidenced behavior or a result. When the log already names a function, interface, or symbol, keep that name and its case; do not replace it with a coined business or stage name. If the fact does not name a function, keep the original log phrase and the evidenced state, and do not invent a function name. Every simplified message or note still maps to one existing full-diagram event: the same A number, the same endpoints, the same direction, the same order, and the same meaning. A local success such as `DoCancel success` must not be labeled as the whole task having finished cancelling. An end-state observation stays a `Note over`; do not turn it into a new call or a cause. Omitting an intermediate must not create a direct call the coverage diagram does not have. A same-window `Note over` stays a note; do not turn it into ordered arrows. If nothing would be omitted, do not emit this fence. `autonumber` may number the messages that remain. It must not number actors or notes into new events.

**Hard syntax (§0.1, DRAFT v1.2.2).** 生成的 fence **必须是可解析的 mermaid `sequenceDiagram`**. 画坏图 = 未交 V11. An unparseable fence misses V11.

| Rule | Requirement (verbatim §0.1) |
|------|------------------------------|
| `Note over` actor count | **只能 1 个或 2 个** / **exactly 1 or 2 actors**. `Note over A,B:` 合法 / legal. `Note over A,B,C:` **非法** / illegal (mermaid.js: `Expecting 'TXT', got ','`). ≥3 角色同窗：拆成多条 `Note over`（两端或单角色），或只标首尾两端. Three or more actors in the same window: split into multiple `Note over` lines (the two endpoints, or one actor), or note only the two endpoints. |
| Message text | 时间戳里的 `:`、中文标点、`/`、`×`、`–` 允许出现在 **冒号分隔符之后的整段文本**；不要在参与方名里塞这些字符. Those characters may appear in the text after the colon separator. Do not put them in actor names. |
| No bare `#` | 消息/Note 正文 **禁止裸 `#`**（mermaid 会当行注释吃掉后半句）；需要井号时改写或去掉. No bare `#` in message or Note text. Rewrite or drop the hash. |
| participant | 用已确认项目组件的稳定短名（如 `OtaClient`/`UCM`/`FA`/`FAS`/`CSM`）；`participant X as Y` 可选；不得 invent A 未支撑的项目组件；不得把 CTID/上下文别名直接列为泳道. Confirmed project-component short names. Do not list a CTID or context alias as its own lifeline. |

Otherwise — A empty, a blind sample that has only a quality or task table and no timed events, or a single actor so no edge is possible — do not draw a diagram. Under `### 时序（完整）`, write this one line and nothing else in its place: `（无足够 A 硬事实时序，跳过 mermaid）`. Do not add a key-action diagram in that case.

Then `## 下一包` (the step-7 list). `## 正文` and `## 附录` are placement only. Do not add another epistemic section, and do not state a grade in the business subsections that is higher than the H1.

### Self-check before you finish (spec §7 and §7.1)

- V1: A–E all present and the procedure above was actually run.
- V2: every B row has a rule id and E/X/C/K with the min written out.
- V3 direction, if this is a pv-093-shaped mute→progress-0 residue: mute is busy (reachable), flashing did not start, the pinning deviation can sit before the customer window (D-PAIR).
- V4: with no OTAM log, no HIGH claim about OTAM policy.
- V5 direction, if this is an A19-G-shaped task switch: stuck in vehicle-package transfer; cancel success ≠ IDLE.
- V6: blind (无问题描述 / 无标题) → case conclusion ≤ MED and the task table is in the report.
- V7: a fail-then-success pair is not graded HIGH off the success line.
- V11: `report.md` is the downloadable final conclusion. If A has ≥1 timed hard fact and, after identity normalization, ≥2 confirmed project components, exactly one coverage `sequenceDiagram` sits under `### 时序（完整）` after A and before B. Context aliases do not count toward that 2. If the normalized count is under 2, the skip line is required even when A has timed facts. It covers the main-timeline A facts (omitted historical-contrast A ids named on the line before the fence). `Note over` has 1 or 2 actors. No bare `#`. The fence parses. At most one key-action `sequenceDiagram` sits under `### 要点时序图` immediately after the key timeline and before 依据. Its messages and observations are a strict subset of the coverage diagram; participants may be the same set or a subset. A short label does not change sender, receiver, direction, order, or meaning. No new call created by skipping an intermediate, and no same-window note turned into ordered arrows. A second copy of the unchanged coverage chart fails V11. `autonumber` is optional. Otherwise the skip line `（无足够 A 硬事实时序，跳过 mermaid）` is under `### 时序（完整）` and there is no key-action diagram. Older files that put the coverage diagram under `### 时序` still satisfy this check. B/C/D/E are not in either diagram.
- V12: The first heading is `# <一句话结论> · HIGH|MED|LOW` (blind whole-case ≤ MED; a quality table and the campaign/task table may precede that H1 and do not replace it). A meta table follows the H1. `## 正文` then holds `### 结论`, `### 关键时间线`, optional `### 要点时序图`, `### 依据`, `### 还不确定`, `### 下一步`. `## 附录` then holds the literal `##` headings `## 路径（期望 vs 观测）`, `## A 硬事实`, `## B 推断`, `## C 缺口`, `## D 备选场景`, `## E 天花板`, and `## 下一包`. Those headings are not demoted. Path-diff rules are unchanged. The five business subsections do not contain `R-GAP`, `H-`, `D-`, or `E/X/C/K`, and they do not raise a grade. Mermaid rules are V11. Stuck call-tree and fork tree stay optional.

## What this skill does not do

It does not change Orchestrator HTTP shapes, the OpenAPI evidence schema, Docker, or the agent stub. Selecting it in V1 is `create task → skill=ota-scene-reconstruct`. Create composes the first ACP prompt only from this directory's `PROMPT-TEMPLATE.md` (description section plus the 首轮 execute hard constraints, with skill id, the task description, and IMPORT lines injected). It does not use `docs/Prompt-Templates.md`. The stub still only records the id and does not load or execute this file. Execution of this body waits on a real model that loads this file. Sync from `ota-docs/arch` is manual.
