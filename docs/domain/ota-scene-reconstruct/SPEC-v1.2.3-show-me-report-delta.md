# SPEC v1.2.2 → v1.2.3 差异单（report.md show-me 版式 · 客户 2026-11-05）

日期 2026-11-05 America/Ojinaga。状态：**等客户「合」**，合之前不开 Log-Inference PR。

## 问题

客户（t69u）喜欢 `humanlayer/skills` 的 `plugins/show-me/skills/show-me` 导出格式，要求最终结论汇总 `report.md` 照这个格式改。v1.2.2 的 `report.md` 只规定了 A–E 和 mermaid，A 前允许任意前言；结论常被埋在长段落和质量表后面，也没有「期望路径 vs 观测路径」的对照图。

## 决定

- §0.1 加 show-me 原则：一句结论带档打头；图贴着它支撑的那句短话；只出最小必要视图；载体仍只是 `report.md`。
- 可视词汇限定四种 fenced 块：path diff（` ```diff `）、stuck call-tree（` ```text `，可选）、mermaid `sequenceDiagram`（v1.2.2 硬语法不动）、fork tree（` ```text `，可选）。
- 骨架：`# 结论 · 档` → 元信息表 → `## 路径（期望 vs 观测）` → `## A 硬事实`（可含 call-tree；末尾 `### 时序`）→ `## B 推断` → `## C 缺口` → `## D 备选场景` → `## E 天花板` → `## 下一包`。
- path diff 记号：行首空格 = 期望且 A 观测到；`-` = 期望未达成；`+` = A 中观测到的偏离（带 D-*）。A 无可断言偏离时只写 `（无足够跳变对照，跳过 path diff）`。
- 盲样：质量表 + task 总表可放在 `#` 之前；整案 ≤ MED（R-GAP-18）。
- 新增 V12；V11 不变。未新增任何 R-GAP / D-* / H-* ID。

## SoT 变更

- `/workspace/ota-docs/arch/OTA-SCENE-RECONSTRUCT-SPEC-v1.md` → **DRAFT v1.2.3**（§0.1 改写、V12、修订表 v1.2.3）。
- 样例：`log-inference-handoff/report-show-me-skeleton-pv093.md`（pv-093，新版式缩写）。

## 仓内 PR 计划（Log-Inference · Skill-only；合后再开）

1. `docs/domain/ota-scene-reconstruct/OTA-SCENE-RECONSTRUCT-SPEC-v1.md` → 用 SoT v1.2.3 整文件替换（box 上的副本已同步）。
2. `SKILL.md` Hard output contract：写入 §0.1 骨架表 + 四种可视词汇 + path diff 记号 + 跳过行字面；保留 v1.2.2 mermaid 硬语法原文；自检加 V12。只改 output contract 段，不重写整份 SKILL.md。
3. `GOLDEN.md`：好例换成 pv-093 show-me 骨架；坏例补「首行不是 `#` 结论」「空 diff 块」「`+` 行写了 A 里没有的跳变」。
4. `PROMPT-TEMPLATE.md`：首轮 execute fence 加一行硬约束（fence/占位符结构不动），例如：`report.md: start with "# <verdict> · HIGH|MED|LOW"; then "## 路径（期望 vs 观测）" diff; keep A–E headings and mermaid rules.`
5. `RULES-INDEX.md`：§0.1 行注明 v1.2.3 show-me 骨架；加 V12。
6. 带上本文件：`docs/domain/ota-scene-reconstruct/SPEC-v1.2.3-show-me-report-delta.md`。

## 验收

| 项 | 标准 |
|----|------|
| V12 | 见 SPEC §7.2.6 |
| V12a | Skill/PROMPT 明文要求首行 `#` 结论 + 档、`## 路径（期望 vs 观测）` 字面标题、跳过行字面 |
| V12b | SPEC 头为 DRAFT v1.2.3；§0.1 含 show-me 原则 + 骨架表 + 未改动的 mermaid 硬语法表 |
| V12c | openapi / apps / packages / Orchestrator diff 为空 |

## 不做

- 不出配套 HTML；不做服务端 diff/mermaid 校验或渲染。
- 不改 openapi、Orchestrator、Web、apps/、packages/；车云 / IDC 格式不动。
- 不重跑历史 report。
- 不新增 R-GAP ID。

## 等待

客户回「合」后才开 Log-Inference PR；本轮只改 box 上的 SoT 和交接文件。
