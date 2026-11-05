# SPEC v1.2 → v1.2.1 差异单（report.md + mermaid · t1051）

日期 2026-11-04 America/Ojinaga。客户拍板：最终结论 markdown 可下载；有【A 硬事实】则同文件内嵌 mermaid 时序图。

## 判定（架构代定）

| 问题 | 结论 | 理由 |
|------|------|------|
| Skill-only 够不够？ | **够** | V1 已有 `report.md` ARTIFACT 下载；mermaid 是 md 内嵌内容，由写报告的 Agent 按 Skill 生成 |
| 要不要 Orchestrator/Web 后处理？ | **不要** | 后处理需解析 A 段、易与真模型输出打架；openapi/artifacts 形状已够 |
| 动 openapi？ | **不动** | 无新字段、无新 artifact 类型 |
| 客户还需拍什么？ | **无** | 形态已拍板；实现路径架构代定 Skill-first |

## SoT 变更

- `/workspace/ota-docs/arch/OTA-SCENE-RECONSTRUCT-SPEC-v1.md` → **DRAFT v1.2.1**，新增 **§0.1 交付物形态** + 验收 **V11**。

## 仓内 PR 计划（Log-Inference · 独立于 PR#2）

1. 同步 domain SPEC 工作副本 → v1.2.1（含 §0.1）。
2. `SKILL.md` Hard output contract：产物文件名 `report.md`；A 后 B 前插入 mermaid 规则（与 §0.1 同文）。
3. `GOLDEN.md`：条件满足时 A 后应有 `sequenceDiagram`；旧 samples 无图不算回归失败（形状演进，新跑才强制）。
4. `PROMPT-TEMPLATE.md`：首轮 execute 硬约束加一行「write report.md; if A has timed facts → mermaid sequenceDiagram after A」——只加约束句，不改 fence/占位符结构。
5. `RULES-INDEX.md`：Procedure 表加 §0.1 一行。
6. **禁止**：apps/、packages/、docs/openapi.yaml、Web、Orchestrator、PR#2。

## 验收

| 项 | 标准 |
|----|------|
| V11a | 有时序 A：`report.md` 含 mermaid `sequenceDiagram`，参与方 ⊆ A 模块 |
| V11b | A 空/无时序：有跳过注明，无空图 |
| V11c | 下载仍走既有 artifacts；openapi diff 为空 |

## 风险

- Stub 仍不执行 Skill → 真模型落地前可能仍无图（与 A–E 同局限）。
- 模型画坏图：靠 Skill「图边 ⊆ A」自检；V1 不做服务端校验。
