# ota-scene-reconstruct — 提示词模板（给 Log-Inference 落地）

SoT：`ota-docs/arch`。仓内工作副本是 `docs/domain/ota-scene-reconstruct/OTA-SCENE-RECONSTRUCT-SPEC-v1.md`（DRAFT v1.2.4，按架构师交付的字节复制）。技能正文在 `skills/ota-scene-reconstruct/`。  
本文件是 **本技能自己的** description 段和首轮 execute 硬约束。Orchestrator 在 Create 时只读本文件，把 skill id、任务 description、IMPORT 行注入这两段，拼成一条 ACP `prompt`。不读取、不套用 `docs/Prompt-Templates.md`（那是 pstack 模板，与本技能无关）。本文件不是规格正文。

## V1 正确用法（不是 slash 命令）

主路径：Create（skill + description + 可选日志导入 + model）→ 启动 → **服务端**用本文件的首轮 execute 围栏、任务 description 和 IMPORT 列表拼出一条 ACP `prompt` 并发送。用户不必自己粘贴首轮模板。

1. **Create Task**
   - Skill 选 `ota-scene-reconstruct`（Web 下拉，或 `POST /api/v1/tasks` 的 `skill` 字段）
   - **description**：任务描述（必填非空）。可参考下方「描述模板」；无缺陷正文时写明「无问题描述」→ 盲样
   - **大日志不要贴进 description**（≤10000 字）；用导入（.log/.txt/.md/.dlt，单文件 ≤32MB）
   - 多份日志：创建时挂一份，任务页「继续执行」再逐份导入；本轮执行提示里会出现 `IMPORT path=… bytes=… sha256=…`
   - 服务端把 description 当作假设入口（R-GAP-15）注入本文件的描述段和首轮 execute 硬约束，并附上 skill id 与 IMPORT 行。不要只贴描述模板，也不要套 pstack 的 `docs/Prompt-Templates.md`
2. **继续执行**：提交用户自己的跟进 `prompt`。服务端在该文本后追加本轮 IMPORT 行，不要求再贴首轮模板。Web「Insert example」/ 预填若存在，只是辅助，不是主路径
3. **不要**指望 `/ota-scene-reconstruct` 这种斜杠命令——V1 Web 无此入口
4. **现状**：V1 Agent stub **只记录 skill id，不加载、不执行** `SKILL.md`。本文件由 Orchestrator 读取来拼 prompt。真模型接入并加载 Skill 后，这条 prompt 才有完整效果

## Compose（Orchestrator）

任意技能只要带 `skills/<skill-id>/PROMPT-TEMPLATE.md`，且其中有标题含「首轮 execute」或 `execute-template` 的围栏，Create 就用**该文件**当主干：描述段（标题含「描述模板」或 `description template`，若有）加上首轮 execute 围栏里的硬约束。没有该文件或没有该围栏时，行为与原来一样：`description` 或后续 `prompt` 原文，再追加 IMPORT 行。不会改去读 `docs/Prompt-Templates.md`。

Create 拼出的文本至少包含：

- `Skill: <skill-id>`
- 任务 description，标明为假设入口（R-GAP-15）
- 本文件的描述段（A/B 是描述应覆盖的内容，不是整段 prompt）
- 首轮 execute 围栏（硬约束，原样）
- 本轮 `IMPORT path=… bytes=… sha256=…`（无导入则不追加）

继续执行只在用户 `prompt` 为空、且还没有后续 execute（create 若未发出首轮 prompt）时，才用同一围栏补一次。已有跟进文本的请求保持原文加 IMPORT。OpenAPI 请求/响应形状不变。

## 描述模板（Create → description）

服务端把任务 description 注入本节，作为假设入口（R-GAP-15）。A/B 说明描述要覆盖什么；它们和下面的首轮 execute 硬约束一起组成 ACP prompt，而不是单独成篇。

### A. 有缺陷/现象（常规）

```text
【场景重建 · ota-scene-reconstruct】
现象：{一句话症状，例如：禁言失败后进度一直 0 / 60s 等待后切任务卡住}
时间窗：{开始} – {结束}（时区：{如 CST/UTC+8}；若只有车端 uptime 请写明）
taskId / campaign：{可见则填；不可见写「日志内未见」}
涉及模块/日志：{OTAM / Master / FA / CSM / …}（已导入文件名列在此）
已知约束：车云上下行与 IDC 协议形态不可改；外联只经 OtaClient
请求：按 skills/ota-scene-reconstruct 做有界场景重建；输出强制 A–E；置信度 E/X/C/K 取 min；禁止把客户措辞直接当 A 硬事实
```

### B. 无问题描述（盲样）

```text
【场景重建 · ota-scene-reconstruct · 盲样】
无问题描述。请进入盲样模式（R-GAP-18）：先出战役/任务表，整案结论最高 MED。
时间窗：{若不知则写「以导入日志覆盖窗为准」}
已导入模块：{文件名列表}
请求：同上 Skill；勿编造症状；Accept≠已刷写；busy≠不通；cancel 成功≠已 IDLE
```

## 首轮 execute 提示词模板（Create 时由 Orchestrator 用作 ACP prompt 主干）

```text
Load and follow skills/ota-scene-reconstruct/SKILL.md (spec working copy DRAFT v1.2.4, byte-copied; SoT remains ota-docs/arch; epistemic sections unchanged from v1.2.3). §7.2 overrides §7.1 which overrides earlier sections.

Inputs:
- Task description is a hypothesis entrance only (R-GAP-15). Do not put customer wording into A until aligned to log state names.
- Read every IMPORT path= line in this turn (and prior imports in the workdir). Logs are files, not pasted bodies. Lossy extracts (strings / truncated timeline) are not hard facts (R-GAP-17)—repair parse first.

Hard inequalities every run:
1) busy ≠ unreachable
2) Accept ≠ flashed
3) cancel success ≠ IDLE
4) blind / 无问题描述 → whole-case conclusion ≤ MED; task/campaign table first
5) fail-then-success same function → do not grade HIGH off the success line alone

Procedure: SKILL mandatory steps 0→7 (quality notes, task table, uptime preference, MSO, R-GAP/D-*, then A–E). Do the step-1 component normalization before any diagram: APID, pid, and CTID locate a row and are not a component definition; a context or CTID alias is not a certified submodule and does not add a lifeline. Count participants only after normalization. Under 2, write "（无足够 A 硬事实时序，跳过 mermaid）" and draw neither diagram. Internal observations are Note over the parent. A child lifeline needs code or architecture evidence and a proven parent boundary, and is not a peer of the parent. No box as a stand-in. The same pid does not prove same or different components. Epistemic rules are the unchanged v1.2.3 sections inside the v1.2.4 copy; participant identity is DRAFT v1.2.5 §0.1. Presentation order is DRAFT v1.2.4 §0.1.
report.md: one H1 "# <one sentence> · HIGH|MED|LOW" in plain language (the only H1; do not add a second H1 for a longer technical title). Then the meta table, then ## 正文 with ### 结论, ### 关键时间线, optional ### 要点时序图, ### 依据, ### 还不确定, ### 下一步. The four meta key names stay literal and each cell is a short value. Rule ids, raw counts, the long technical verdict, and the grade-ceiling explanation go in an appendix side note, not on the first screen. The five prose subsections must not contain R-GAP, H-, D-, or E/X/C/K, and must not explain with long raw state strings. Do not raise a grade above the H1. Do not repeat the same sentence in 结论 and 依据, and do not narrate the writing process. (A#) pointers are allowed.
Optional ### 要点时序图 sits immediately after ### 关键时间线 and before ### 依据. One business sentence before the fence. Mapping and generation notes go in the appendix. At most one sequenceDiagram. Participants may match the coverage diagram or be a subset. Messages and observations are a semantic subset, not a byte copy of the full labels. A plain-language shortening is allowed only for evidenced behavior or a result. When the log names a function, interface, or symbol, keep that name and its case; do not replace it with a coined business or stage name. If the fact names no function, keep the original log phrase and evidenced state and do not invent a function. The same A number, endpoints, direction, order, and meaning stay. A local success such as DoCancel success must not be worded as the whole task having finished cancelling. End-state observations stay Note over, not new calls or causes. Do not invent a direct call by dropping an intermediate. Do not turn a same-window Note into ordered arrows. If nothing would be omitted, omit this fence. autonumber is optional and only numbers messages already in that fence. No activate/deactivate unless the coverage diagram already has them.
Then ## 附录. Inside it keep these literal ## headings, not demoted: ## 路径（期望 vs 观测） with the diff or the skip line "（无足够跳变对照，跳过 path diff）"; ## A 硬事实; ## B 推断; ## C 缺口; ## D 备选场景; ## E 天花板; ## 下一包.
Coverage diagram: under ### 时序（完整）, after the A list and before ## B 推断. Exactly one sequenceDiagram only when the normalized project-component count is at least 2; otherwise only the skip line "（无足够 A 硬事实时序，跳过 mermaid）". It covers main-timeline A facts; name omitted historical A ids before the fence. Note over: 1 or 2 actors only; no bare #; diagram must parse. Do not emit a second copy of this fence as the key-action diagram. Older reports that use ### 时序 for the coverage diagram stay valid.
```

## 落地

- 本文件路径：`skills/ota-scene-reconstruct/PROMPT-TEMPLATE.md`
- 主路径：Orchestrator create 读取上面的首轮 execute 围栏并发送 ACP prompt
- Web「Insert example」/「继续执行」预填只是辅助，不能代替服务端 compose

## 自检（人工试用）

- [ ] Skill 下拉里能选到 `ota-scene-reconstruct`
- [ ] Create 后第一条 ACP prompt 含首轮 execute 主干、description、IMPORT 行；用户未手贴该模板
- [ ] description 未塞大日志
- [ ] 继续执行的跟进 prompt 仍是用户原文（另加本轮 IMPORT）
- [ ] 报告含 A–E 五节；盲样结论未标 HIGH
- [ ] 未出现 busy=不通 / Accept=已刷写 / cancel=已 IDLE
- [ ] V1 stub 仍只记录 skill id，不执行 `SKILL.md`
