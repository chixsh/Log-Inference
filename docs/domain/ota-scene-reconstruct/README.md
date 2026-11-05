# OTA 有界场景重建（DRAFT 域材料）

来源：系统软件架构师交接（2026-11-04）。状态：**DRAFT v1.1**（工作副本已含 §7.1 压测补丁）。

## SoT（客户拍板 2026-11-04）

- **规格 SoT 仍以** `ota-docs/arch`（box：`/workspace/ota-docs/arch/OTA-SCENE-RECONSTRUCT-SPEC-v1.md`）**为准**。
- 本目录是 Log-Inference 仓内的**工作副本 / 可引用域包**，不是规格权威源；升 v2 先改 ota-docs/arch，再同步到此。
- Skill 正文已落在 `skills/ota-scene-reconstruct/`。evidence schema / openapi 仍后补，本目录不改协议。

## 本目录

| 路径 | 说明 |
|------|------|
| `OTA-SCENE-RECONSTRUCT-SPEC-v1.md` | 核心规格副本 **DRAFT v1.1**：MSO / R-GAP（含 13–18）/ D-* / 置信度四维取 min；输出合同 A–E |
| `samples/pv093/` | 禁言失败→progress0 重建报告（中+英证链） |
| `samples/a19g/` | 60s 等待切任务卡住 |
| `samples/blind1/` | 无问题描述盲样 + `dltparse.py`（二进制 DLT 无损 verbose） |

原始大日志在实验室路径 `/workspace/ota-log-*`，**不**进本 Git 仓库。

## 在 V1 里选用

提示词模板：[`skills/ota-scene-reconstruct/PROMPT-TEMPLATE.md`](../../../skills/ota-scene-reconstruct/PROMPT-TEMPLATE.md)。

V1 没有斜杠命令 `/ota-scene-reconstruct`。Create Task 的 Skill 下拉选 `ota-scene-reconstruct`，填写 description，并可上传日志。任务页「继续执行」用来发后续 prompt 或再导入。大日志走 IMPORT，不要贴进 description。V1 stub 仍只记录 skill id。

创建任务时选择 skill `ota-scene-reconstruct`（Web 创建页的 Skill 下拉，或 `POST /api/v1/tasks` 的 `skill` 字段）：create task → skill=`ota-scene-reconstruct`。问题描述不是硬输入；没有缺陷正文时，在必填的 `description` 里写明无问题描述，Skill 进入盲样模式（整案结论最高 MED）。日志用导入，不贴进描述，执行提示里的 `IMPORT path=<绝对路径> bytes=<n> sha256=<hex>` 才是观测入口。作业正文在 `skills/ota-scene-reconstruct/`（`SKILL.md` 照做规格 §6 与 §7.1，`GOLDEN.md` 指向本目录三份样例的形状）。V1 Agent 仍是 stub，只记录所选 id，不会执行 Skill 正文。

## 与 V1 产品边界

Verification Task System V1 = Web + Orchestrator + 长驻 Container + Agent + Skill。  
本规格优先落为 **Skill/域文档 + 证据输出合同**；规则引擎 / evidence schema / openapi 扩展属 backlog。
