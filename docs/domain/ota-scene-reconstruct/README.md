# OTA 有界场景重建（DRAFT 域材料）

来源：系统软件架构师交接（2026-11-04）。状态：**DRAFT v1.2.4**（工作副本是架构师交付文件的字节复制。§0.1 为正文/附录版式：`## 正文` 五段，可选 `### 要点时序图` 紧跟关键时间线、位于依据之前；`## 附录` 内字面 `##` 路径与 A–E、`## 下一包`；覆盖图在 `### 时序（完整）`。推理规则、§1–§7 与 V8–V10 相对 v1.2.3 未改。mermaid 硬语法仍为 v1.2.2。§7.1 压测补丁仍在其下，冲突时 §7.2 覆盖 §7.1）。

## SoT（客户拍板 2026-11-04）

- **规格 SoT 仍以** `ota-docs/arch`（box：`/workspace/ota-docs/arch/OTA-SCENE-RECONSTRUCT-SPEC-v1.md`）**为准**。
- 本目录是 Log-Inference 仓内的**工作副本 / 可引用域包**，不是规格权威源；升 v2 先改 ota-docs/arch，再同步到此。
- Skill 正文已落在 `skills/ota-scene-reconstruct/`。evidence schema / openapi 仍后补，本目录不改协议。

## 本目录

| 路径 | 说明 |
|------|------|
| `OTA-SCENE-RECONSTRUCT-SPEC-v1.md` | 核心规格副本 **DRAFT v1.2.4**（字节复制，不在本仓改写）：MSO / R-GAP（含 13–27）/ D-* / 置信度四维取 min；输出合同 A–E；§0.1 正文/附录版式；§7.2 feature-map 补丁；V8–V12 |
| `SPEC-v1.2-from-feature-map-delta.md` | v1.1→v1.2 差异单（客户 feature-map zip）。伴随文档，不是第二权威 |
| `SPEC-v1.2.1-report-mermaid-delta.md` | v1.2→v1.2.1 差异单（`report.md` + mermaid · t1051）。伴随文档，不是第二权威 |
| `SPEC-v1.2.2-mermaid-syntax-delta.md` | v1.2.1→v1.2.2 差异单（mermaid 硬语法）。伴随文档，不是第二权威 |
| `SPEC-v1.2.3-show-me-report-delta.md` | v1.2.2→v1.2.3 差异单（`report.md` show-me 版式）。伴随文档，不是第二权威 |
| `SPEC-v1.2.4-presentation-delta.md` | v1.2.3→v1.2.4 差异单（正文/附录版式）。伴随文档，不是第二权威 |
| `report-v1.2.4-layout-skeleton.md` | v1.2.4 版式占位模板。不是真实报告，也不是生成证明 |
| `samples/pv093/` | 禁言失败→progress0 重建报告（中+英证链）+ `report-show-me-skeleton-pv093.md`（v1.2.3 show-me 骨架样例） |
| `samples/a19g/` | 60s 等待切任务卡住 |
| `samples/blind1/` | 无问题描述盲样 + `dltparse.py`（二进制 DLT 无损 verbose） |

原始大日志在实验室路径 `/workspace/ota-log-*`，**不**进本 Git 仓库。

## 在 V1 里选用

创建任务时选择 skill `ota-scene-reconstruct`（Web 创建页的 Skill 下拉，或 `POST /api/v1/tasks` 的 `skill` 字段）：create task → skill=`ota-scene-reconstruct`。问题描述不是硬输入；没有缺陷正文时，在必填的 `description` 里写明无问题描述，Skill 进入盲样模式（整案结论最高 MED）。日志用导入，不贴进描述，执行提示里的 `IMPORT path=<绝对路径> bytes=<n> sha256=<hex>` 才是观测入口。作业正文在 `skills/ota-scene-reconstruct/`（`SKILL.md` 照做规格 §6，最新覆盖层为 §7.2（§7.2 覆盖 §7.1），`GOLDEN.md` 指向 `samples/pv093/report-show-me-skeleton-pv093.md` 的 show-me 骨架；三份旧样例可早于该版式）。Create 时 Orchestrator 只读 `skills/ota-scene-reconstruct/PROMPT-TEMPLATE.md`（描述段 + 首轮 execute 硬约束），注入 skill id、description（假设入口）和 IMPORT 行，拼出第一条 ACP prompt。不使用 `docs/Prompt-Templates.md`。Web 预填不是主路径。V1 Agent 仍是 stub，只记录所选 id，不会加载或执行 Skill 正文。

## 与 V1 产品边界

Verification Task System V1 = Web + Orchestrator + 长驻 Container + Agent + Skill。  
本规格优先落为 **Skill/域文档 + 证据输出合同**；规则引擎 / evidence schema / openapi 扩展属 backlog。
