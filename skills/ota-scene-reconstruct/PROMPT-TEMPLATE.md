# ota-scene-reconstruct — 提示词模板（给 Log-Inference 落地）

SoT：`ota-docs/arch` SPEC DRAFT v1.1。仓内工作副本：`skills/ota-scene-reconstruct/`。  
本文件是 **description / 首轮 execute prompt** 的填空模板，不是规格正文。

## V1 正确用法（不是 slash 命令）

1. **Create Task**
   - Skill 下拉选 `ota-scene-reconstruct`（或 `POST /api/v1/tasks` 的 `skill` 字段）
   - **description**：填下方「描述模板」（必填非空；无缺陷正文时写明「无问题描述」→ 盲样）
   - **大日志不要贴进 description**（≤10000 字）；用「Attach log file」导入（.log/.txt/.md/.dlt，单文件 ≤32MB）
   - 多份日志：创建时挂一份，任务页「继续执行」再逐份 Attach；执行提示里会出现 `IMPORT path=… bytes=… sha256=…`
2. **继续执行**：用下方「首轮 execute」模板（可改细节，不要删硬约束）
3. **不要**指望 `/ota-scene-reconstruct` 这种斜杠命令——V1 Web 无此入口
4. **现状**：V1 Agent stub **只记录 skill id，不执行** `SKILL.md`；真模型接入并加载 Skill 后，本模板才有完整效果。在此之前仍可用来对齐人工/半自动流程。

## 描述模板（Create → description）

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

## 首轮 execute 提示词模板（任务页 → 继续执行）

```text
Load and follow skills/ota-scene-reconstruct/SKILL.md (spec working copy DRAFT v1.1; SoT remains ota-docs/arch). §7.1 overrides earlier sections.

Inputs:
- Task description is a hypothesis entrance only (R-GAP-15). Do not put customer wording into A until aligned to log state names.
- Read every IMPORT path= line in this turn (and prior imports in the workdir). Logs are files, not pasted bodies. Lossy extracts (strings / truncated timeline) are not hard facts (R-GAP-17)—repair parse first.

Hard inequalities every run:
1) busy ≠ unreachable
2) Accept ≠ flashed
3) cancel success ≠ IDLE
4) blind / 无问题描述 → whole-case conclusion ≤ MED; task/campaign table first
5) fail-then-success same function → do not grade HIGH off the success line alone

Procedure: SKILL mandatory steps 0→7 (quality notes, task table, uptime preference, MSO, R-GAP/D-*, then A–E).
Output exactly:
## A 硬事实
## B 推断
## C 缺口
## D 备选场景
## E 天花板
Then the next-package list. Write report.md (and keep claims inside evidence).
```

## 建议落地位置（给 PM / 开发）

优先（Skill-first，不改 openapi）：
1. `skills/ota-scene-reconstruct/PROMPT-TEMPLATE.md` ← 本文件入库
2. Web Create 页：当 skill=`ota-scene-reconstruct` 时，「Insert example」换成上述描述模板 A（可再加盲样切换）
3. 任务页「继续执行」：对该 skill 预填上述首轮 execute 文本（可编辑）

勿在本刀改 Orchestrator / evidence schema。Stub 未执行 Skill 前，预填仍有教学与对齐价值。

## 自检（人工试用）

- [ ] Skill 下拉里能选到 `ota-scene-reconstruct`
- [ ] description 未塞大日志；IMPORT 路径出现在执行上下文
- [ ] 报告含 A–E 五节；盲样结论未标 HIGH
- [ ] 未出现 busy=不通 / Accept=已刷写 / cancel=已 IDLE
