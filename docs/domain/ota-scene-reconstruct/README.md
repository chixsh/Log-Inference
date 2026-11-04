# OTA 有界场景重建（DRAFT 域材料）

来源：系统软件架构师交接（2026-11-04）。状态：**DRAFT v1**。

## SoT（客户拍板 2026-11-04）

- **规格 SoT 仍以** `ota-docs/arch`（box：`/workspace/ota-docs/arch/OTA-SCENE-RECONSTRUCT-SPEC-v1.md`）**为准**。
- 本目录是 Log-Inference 仓内的**工作副本 / 可引用域包**，不是规格权威源；升 v2 先改 ota-docs/arch，再同步到此。
- 下一刀优先：**Skill-first**（MSO / R-GAP / 输出合同 A–E 做成可跑 Skill）；evidence schema / openapi 后补。

## 本目录

| 路径 | 说明 |
|------|------|
| `OTA-SCENE-RECONSTRUCT-SPEC-v1.md` | 核心规格副本：MSO / R-GAP / D-* / 置信度四维取 min；输出合同 A–E |
| `samples/pv093/` | 禁言失败→progress0 重建报告（中+英证链） |
| `samples/a19g/` | 60s 等待切任务卡住 |
| `samples/blind1/` | 无问题描述盲样 + `dltparse.py`（二进制 DLT 无损 verbose） |

原始大日志在实验室路径 `/workspace/ota-log-*`，**不**进本 Git 仓库。

## 与 V1 产品边界

Verification Task System V1 = Web + Orchestrator + 长驻 Container + Agent + Skill。  
本规格优先落为 **Skill/域文档 + 证据输出合同**；规则引擎 / evidence schema / openapi 扩展属 backlog。
