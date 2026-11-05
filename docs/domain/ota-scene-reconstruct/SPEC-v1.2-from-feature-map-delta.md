# SPEC v1.1 → v1.2 差异单（来源：客户 zip feature-map）

日期 2026-11-04 America/Ojinaga。源根 `/workspace/feature-map-skills-utf8/`（下简称 `FM/`=`OTA Documents Base/feature-map/`，`IDC/`=`Documents/OTA/Spec/IDC/`）。
原则：zip 为路线 SoT；IDC 只取交互数据/Field；ota-flow 只取无桩产品路径；不 invent 协议；lab stub 一律排除。备份：`/workspace/OTA-SCENE-RECONSTRUCT-SPEC-v1.1.bak.md`。

## 1. ADD → 正常先验轨迹（§7.2.1）

| # | 变更 | zip 证据 |
|---|------|----------|
| P1 | 主链细化为 7 跳：注册→配置→检查→软件包下载→升级触发→ECU 刷写→激活/结束 | FM/00-导览图.md「起点」 |
| P2 | 三套状态值并存规则（活动态 `currentState.uint8` 0/2/3/4/5；TransferState；OtaClient 状态）——不得混读 | FM/景点.md#三套状态值 |
| P3 | 下载后活动态仍=3，`kProcessing` 只在确认后由 `ProcessStep::Execute` 设 | FM/景点.md#传输出口仍是活动状态3；路线/04 |
| P4 | 触发子链：PROCESS 通知→WaitForTrueRes→IDC setter→CSM ConditionCheck(kStart/kStop)→DriverApproval(true,true)→kProcessing→ProcessSwPackage | 路线/05 |
| P5 | 刷写子链（域控非 CCU）：ProcessSwPackage initiated→WaitForCSMRecoveryComplate/IsUpgradeEnvReady→上电→31 01 2103→22 2104→22 F189→（失败支 ExecuteRollback）→同步 | 路线/06 |
| P6 | 收尾：kActivating→Activate→kVehicleChecking→Finish→kIdle | 路线/07 |
| P7 | 新 taskId 取消进行中活动（Install_Task_Invalid + StateCancelCallback） | FM/景点.md#新任务取消进行中的活动 |

## 2. ADD / REFINE → H-期望 / MSO（§7.2.2）

| # | 类型 | 跳变 | zip 证据 |
|---|------|------|----------|
| H1 | ADD | H-REG 注册 | 路线/01 收获/错误表 |
| H2 | REFINE | H-CFG→FA（1000+`下行数据解析成功`；`UpdatePartConfigJson`；FWLIST_MANIFEST；GE_OTC_001 仍 kSuccessed） | 路线/02；景点#一千按接口 |
| H3 | ADD | H-CHECK 检查更新（新 taskId 双日志 + 任务文件；2001/3000/2003/3002 分支） | 路线/03 |
| H4 | REFINE | H-SWXFER → 含 FA 下载子步与两句完成日志；TransferExit≠离开态3 | 路线/04；景点 |
| H5 | REFINE | H-APPROVAL：三行等待日志 + `receive approvalRequired is ok`；CSM 五格；IDC Field 对齐注（不改协议） | 路线/05；IDC/路线/02,04,06 |
| H6 | ADD | H-PRECOND-CSM（ConditionCheck kStart/kStop 与拒绝日志） | 路线/05 |
| H7 | REFINE | H-INSTALL 拆为 H-INSTALL（开刷）/ H-FLASH-OK（22F189 通过）/ H-METHOD-RET（ProcessSwpkg return true=仅就绪） | 路线/06；景点#方法成功只表示就绪 |
| H8 | ADD | H-ROLLBACK | 路线/06 多选一 |
| H9 | ADD | H-ACT / H-FINISH（kIdle≠Finish 成功） | 路线/07 |
| H10 | REFINE | H-PROG 分层：FA/OTAM progress vs IDC `UpdateProgressResult`（installResult -1/0/1/2/3） | IDC/路线/07 |
| H11 | REFINE | H-CANCEL：IDC installType=5 先通知 5 再本地 0 不推送；与云 2001 取消、新 taskId 取消分源 | IDC/路线/04；路线/03；景点 |

## 3. ADD → D-* / R-GAP（§7.2.3）

| # | ID | 证据 |
|---|----|------|
| G1 | D-APPROVAL-STALL（停在 WaitForTrueRes begin） | 路线/05 |
| G2 | D-ROLLBACK-MASKED（return true 但有 format wrong/Rollback） | 路线/06 |
| G3 | D-STATE-MIX（三套状态值混读） | 景点#三套状态值 |
| G4 | D-DM-WAIT（`Waiting for find DMDiagInterfaceClient instance...` 每秒持续） | 路线/06 错误表 |
| G5 | D-FINISH-FAIL（`ExecuteFinish failed` 且回 0） | 路线/07 |
| G6 | R-GAP-19 `ProcessSwpkg return true` 单独不得推 22F189 通过/ECU 已刷成 | 路线/06；景点 |
| G7 | R-GAP-20 活动态回 0 不得推 Finish 成功 | 路线/07 |
| G8 | R-GAP-21 TransferExit 返回/FA state=0 不得推已确认/已处理 | 路线/04；景点 |
| G9 | R-GAP-22 IDC setter 发出 / `/install`式入队 ≠ DriverApproval | 路线/05 错误表；IDC/路线/02 |
| G10 | R-GAP-23 IDCUpdateMode.json installType=0 不得推「未提交 1」或「取消未被接受」 | 路线/05 常见错；IDC/路线/04 |
| G11 | R-GAP-24 三套状态值须注明体系，不同体系同数字不得同读 | 景点 |
| G12 | R-GAP-25 IDC 超时显示（10s/120s/三次 Getter）≠ CCU 结果码 | IDC/路线/04,07 |
| G13 | R-GAP-26 `22 2104 update rst is OK` 单独不得推格式检查通过 | 路线/06 收获 |
| G14 | R-GAP-27 1000 按接口分义，不跨接口通读 | 景点#一千按接口 |

## 4. DEFER / EXCLUDE

| # | 项 | 原因 | 证据 |
|---|----|------|------|
| X1 | `/tmp/ota_lab_ecu_stub`、`OTA_LAB_CLOUD_BASE`、`lab stub DMDiagInterfaceClient`、UdsCommandManager `flag_=1` | lab 桩，用户指示排除 | 路线/06；景点#实验室前置条件桩 |
| X2 | `OTA_LAB_PRECONDITION` + `/tmp/ota_lab_precondition.json` 策略 | lab 桩；只保留「无标记走 SOA」之产品句 | 景点 |
| X3 | `POST /check`、`POST /install`、HTTP rc 0、409 `mode not committed`、:8766 | lab in-proc 驱动 | 导览图；路线/05 |
| X4 | 任务 1014–1021 实验室观察 | 观察≠返回码；仅作 C 维对照样本说明 | 导览图「不单独开路线」 |
| X5 | 预约/夜间升级 IDC 路线细节 | 本车机 Demo OOS；暂不入先验，仅 Field 注 | 路线/05；IDC/路线/03,05 |
| X6 | 升级历史查询 | 非重建主跳 | IDC/路线/08 |
| X7 | 车机下载确认/暂停（D0–D3）、SOME/IP 0x107c | 后台无表面 / PARK | 导览图 |
| X8 | Handoff verify-* 驱动步骤、helper 门 | 验证驱动，非 MSO | Handoff/.cursor/skills/* |
| X9 | 注册/配置 10s/600s 重试节奏 | 仅作 D-REG-RETRY 背景，未立规则 | 景点#十秒与六百秒 |
| X10 | IDC judgeState/isSuccess 标准自相矛盾处（0/1 vs 1/2；isSuccess -1 vs 1） | 标准两写并存，按 R-GAP-11 原样引用不定义 | IDC/路线/06 |

## 5. 与现 SPEC 冲突 / 注意

1. **H-INSTALL 措辞**：v1 用「install Accept ∧ 总线 Request」（OTAM 侧）；zip 给 Master/FA 侧链。v1.2 并存为同一跳的两侧证据，不删旧定义。
2. **`CommitIdcUpdateMode`**：zip 写为 `ServerActivity::CommitIdcUpdateMode`，此前 Origin 检索未见此符号——SPEC 中作「流程名」引用，硬事实以日志串为准。
3. **`0X222104 rsp: update rst is OK`**：zip 称其为「桩结果」；按产品路径只保留「22 2104 响应在 22 F189 前」之序，不把该文案作必需 MSO 成员。
4. **H-APPROVAL 的 2001**：v1.1 写「云端失效码 2001」；zip 中 2001 属检查更新支（云端取消任务），归入 H-CANCEL 来源之一，H-APPROVAL 保留引用。
5. §2.4 基线包未改；按 v1.1 规则选 P0。

## 6. 计数

| 类 | 数 |
|----|----|
| ADD 先验 | 7 |
| ADD H | 5（H-REG、H-CHECK、H-PRECOND-CSM、H-ROLLBACK、H-ACT/FINISH） |
| REFINE H | 6（H-CFG、H-SWXFER、H-APPROVAL、H-INSTALL、H-PROG、H-CANCEL） |
| ADD D-* | 5 |
| ADD R-GAP | 9（19–27） |
| DEFER/EXCLUDE | 10 |
| 冲突注 | 5 |
