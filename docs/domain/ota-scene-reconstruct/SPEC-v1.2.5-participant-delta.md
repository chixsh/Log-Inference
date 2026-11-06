# SPEC v1.2.4 → v1.2.5 差异单（时序参与方身份）

| 字段 | 值 |
|------|-----|
| 日期 | 2026-11-06 America/Ojinaga |
| 状态 | **DRAFT v1.2.5**（本地 SoT，未合仓）。本轮不另滚版本 |
| 授权 | 用户指出 HWUM/UDSI/HWIM/FASotam 非项目组件泳道；随后质疑图中「多点库存采样」等自造名，明确要求保持函数原有名字、不要造词，并要求真正调整图标签。系统软件架构师单写本地 SoT；PM 不并写 |
| 权威 SPEC | `/workspace/ota-docs/arch/OTA-SCENE-RECONSTRUCT-SPEC-v1.md` |
| 改前备份（本轮） | `/workspace/pele-render-check/OTA-SCENE-RECONSTRUCT-SPEC-v1.md.v1.2.5-pre-fnname.bak` 等 `*.pre-fnname.bak` |
| v1.2.4.bak | `/workspace/pele-render-check/OTA-SCENE-RECONSTRUCT-SPEC-v1.md.v1.2.4.bak`（未改） |
| 人工修正样例 | `/workspace/report-participant-fix/customer-report-parent-lanes-manual.md` |
| 源报告 | `/workspace/report-participant-fix/customer-report.md`（未改） |

## 变更

1. 时序出图条件：≥2 参与方按已确认项目组件身份归一后计数；不得用 CTID/上下文别名凑人数。
2. 泳道默认只用项目组件；包内观察用父 `Note over`；真实子模块内部泳道仅代码/架构证据且在可证父边界内；父子不得平级；不用 box 冒充归属。
3. 要点图真子集按事实比对；**标签可缩短，但参与方、方向、时序和含义不得改变**。
4. **原名（本轮补）**：时序图描述日志已明确标识的函数/接口/符号时，保留原名和大小写；可简述可证行为/返回；不能用自造业务名/阶段名替换；无原函数名则保留原日志短语与已证状态，不猜函数名。不要求每条观察强找函数；正文仍可用普通业务语言。
5. 短身份映射可放技术附录。
6. V11：身份归一后 ≥2 才出图；并含原名约束。V12 未改。不新增 V13。

## 不变

- §1 起至 V10 推理合同；V12；v1.2.4 正文/附录版式。
- `report-v1.2.4-layout-skeleton.md` 与 `SPEC-v1.2.4-presentation-delta.md` 未改。
- 载体仍 `report.md`；无 OpenAPI/Orchestrator/HTML 字段变更。
- 源报告与全部旧备份未改写。

## 本报告样例（非一般新规则）

两图仅 FAS/CSM、全 Note。去掉自造业务名。交 PM 前再修：A14 诊断收发与 ParseUds0x22Response 回调分开写；完整 A2/A3 保留 22 f1 89/87；完整 A4 保留「收到正响应」；要点 A11 不增 getUpdateMode；要点 A12 持续 progress 0，不把 can't find ecu_id 塞进短图。

## 文件指纹（写后实测）

| 文件 | 字节 | sha256 |
|------|------|--------|
| SPEC v1.2.5 | 40551 | `2860242f86260d2739dda841d9148c7764827bafd42cd058229d9560051494fc` |
| SPEC v1.2.5-pre-fnname.bak | 39790 | `50386a6ed336f9736bf297ef80132d13a24140d3d3ed3d7fd9e74a15b0b9f8fa` |
| SPEC v1.2.4.bak | 37695 | `b83defad8c090aa52f76e7e64079811b4f51f071c02e64efb4eb2312cdefd997` |
| 源报告 customer-report.md | 19857 | `e86346b3fc4a07bab952c6f8a67d64d96919007f2db5b7f9d93bada727358668` |
| 人工修正版 | 23471 | `96e70baf5723d0cca54b4e93aa3bdd5a10294fa78b80d379d86563765dfc5dbb` |
| 人工稿 pre-fnname.bak | 22450 | `ab63e6af25627f0efa6a10ca3417d9cb2bfbb81c0d2afca4df79a603dd437073` |

本差异单路径：`/workspace/ota-docs/arch/log-inference-handoff/SPEC-v1.2.5-participant-delta.md`（字节与 sha256 以落盘后 `sha256sum` 为准）。
