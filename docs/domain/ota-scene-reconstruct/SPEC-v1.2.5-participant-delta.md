# SPEC v1.2.4 → v1.2.5 差异单（时序参与方身份）

| 字段 | 值 |
|------|-----|
| 日期 | 2026-11-05 America/Ojinaga |
| 状态 | **DRAFT v1.2.5**（本地 SoT）。**不是**已合仓 / 已部署 / Skill 已同步 |
| 授权 | 用户指出时序图把 HWUM/UDSI/HWIM/FASotam 画成独立组件不成立，并要求子观察落在父组件内。用户先前已授权内容与图格式调整及质量待决。系统软件架构师据此做最小裁定并单写本地 SoT；PM 不并写 |
| 权威 SPEC | `/workspace/ota-docs/arch/OTA-SCENE-RECONSTRUCT-SPEC-v1.md` |
| 改前备份 | `/workspace/pele-render-check/OTA-SCENE-RECONSTRUCT-SPEC-v1.md.v1.2.4.bak` |
| 人工修正样例 | `/workspace/report-participant-fix/customer-report-parent-lanes-manual.md` |

## 变更

1. 时序出图条件：≥2 参与方按已确认项目组件身份归一后计数；不得用 CTID/上下文别名凑人数；归一后 <2 仍用原跳过句。
2. 泳道默认只用项目组件。APID/pid/CTID 是定位证据，不是组件定义；同 pid 不证明同组件或不同组件。
3. 包内观察画在父组件 `Note over`。真实子模块内部泳道仅当有代码/架构证据且处于可证父边界内才允许；父子不得平级；仅有上下文/CTID 时不用 box 冒充归属。
4. 要点图子集：参与方 ⊆ 完整图（可相等）；消息/观察真子集按事实比对。**标签可缩短，但参与方、方向、时序和含义不得改变**（语义子集不等于可改事实）。
5. 短身份映射可放技术附录。不是新 API/schema。
6. V11：**当且仅当** A 有时序硬事实且身份归一后 ≥2 参与方才出完整图，否则跳过；避免与「仅有 A 事实则出图」冲突。V12 未改。

## 不变

- §1 起 MSO、缺口闸门、§5、R-GAP/D-*/H-*、A–E 认识论。
- v1.2.4 正文/附录版式与 V12。
- `report-v1.2.4-layout-skeleton.md` 与 `SPEC-v1.2.4-presentation-delta.md` 未改。
- 载体仍 `report.md`；无 OpenAPI/Orchestrator/HTML 字段变更。
- v1.2.4.bak 未改写。

## 本报告裁定摘要（样例，非一般新规则）

本包无代码/架构级子模块证据，两图仅 FAS/CSM，无内部泳道、无 box。HWUM/UDSI/HWIM 仅上下文（UDSI 另有样本 CTID 线索）；FASotam 为报告别名，不得等同车外 OTA Master。完整图 A5 按采样起点排在 A2 后、A3 前，标签写明多点采样与诊断时段重叠，不写成持续状态。

## 文件指纹（写后实测）

| 文件 | 字节 | sha256 |
|------|------|--------|
| SPEC v1.2.5 | 39790 | `50386a6ed336f9736bf297ef80132d13a24140d3d3ed3d7fd9e74a15b0b9f8fa` |
| SPEC v1.2.4.bak | 37695 | `b83defad8c090aa52f76e7e64079811b4f51f071c02e64efb4eb2312cdefd997` |
| 源报告 customer-report.md | 19857 | `e86346b3fc4a07bab952c6f8a67d64d96919007f2db5b7f9d93bada727358668` |
| 人工修正版 | 22450 | `ab63e6af25627f0efa6a10ca3417d9cb2bfbb81c0d2afca4df79a603dd437073` |

本差异单路径：`/workspace/ota-docs/arch/log-inference-handoff/SPEC-v1.2.5-participant-delta.md`（字节与 sha256 以落盘后 `sha256sum` 为准）。
