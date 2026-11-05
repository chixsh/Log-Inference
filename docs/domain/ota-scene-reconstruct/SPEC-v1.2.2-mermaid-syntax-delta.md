# SPEC v1.2.1 → v1.2.2 差异单（mermaid 硬语法 · 客户 2026-11-04）

日期 2026-11-04 America/Ojinaga。客户复现：`report.md` 内 mermaid 语法错误；架构判定责任在 Skill/SPEC 未写死 mermaid 硬语法（非 PM）。

## 根因（已用 mermaid.js 复现）

炸行：`Note over UCM,CSM,OtaClient: …`  
`sequenceDiagram` 的 `Note over` **只允许 1 或 2 个**参与方。三个逗号列表 → `Expecting 'TXT', got ','`。

## SoT 变更

- `/workspace/ota-docs/arch/OTA-SCENE-RECONSTRUCT-SPEC-v1.md` → **DRAFT v1.2.2**
- §0.1 增补：**覆盖**（主时间线 A 全覆盖，勿只挑 1 条）+ **语法**表（`Note over` ≤2；禁裸 `#`；participant 短名；自检）
- V11：要求图 **可解析**

## 仓内 PR 计划（Log-Inference · 仅 skills/domain）

1. domain SPEC 工作副本 → v1.2.2（整文件替换为 SoT 同步内容，或至少 §0.1/V11/修订表对齐）。
2. `SKILL.md` Hard output contract：把 §0.1 硬语法表原文写入（`Note over` 1–2 only；≥3 拆条；主时间线覆盖；禁裸 `#`）；V11 自检加「可解析 / Note over 逗号数 ≤2」。
3. `GOLDEN.md`：好例用 `Note over A,B:`；坏例注明「三参与方 Note over = fail」。
4. `PROMPT-TEMPLATE.md`：首轮 execute fence **加一行**硬约束（不改 fence/占位符结构），例如：`mermaid Note over: 1 or 2 actors only; cover main-timeline A facts; no bare #.`
5. `RULES-INDEX.md`：§0.1 行注明 v1.2.2 硬语法。
6. 同步附带 delta：`docs/domain/ota-scene-reconstruct/SPEC-v1.2.2-mermaid-syntax-delta.md`（本文件）。
7. **禁止**：apps/、packages/、docs/openapi.yaml、Web、Orchestrator、PR#2。

## 验收

| 项 | 标准 |
|----|------|
| V11d | Skill/PROMPT 明文禁止 `Note over A,B,C` |
| V11e | SPEC 头为 DRAFT v1.2.2；§0.1 含硬语法表 |
| V11f | openapi / apps diff 为空 |

## 非目标

- 不做服务端 mermaid 校验
- 不重跑历史 report；客户自行再试新 Skill
