> 人工版式示例，基于同一问题报告，不是 Agent 或 Skill 重生成。原文是同目录 `a19g-8766-original.md`。附录从 `## 路径（期望 vs 观测）` 起与原文逐字相同，只把完整图标题改成 `### 时序（完整）`。`docs/domain/ota-scene-reconstruct/report-v1.2.4-layout-skeleton.md` 是占位模板，不是这份报告。

# 新任务切到车上之后，主控接受了取消，但直到日志结束都没有回到空闲。 · HIGH

| 字段 | 值 |
|------|-----|
| taskId / 战役 | 同 strategyId `1705115458810228738` 四段：`…8770`（E1）→ `…8771`（E2）→ `…8772`（E3）→ `…8766`（E4 卡住）。不跨战役混算。 |
| 时间窗 + 时区依据 | 日志覆盖 2026-10-06 14:32:48.009–14:50:12.419；unix `1791268367` 与墙钟对齐为 UTC+8；时长/细顺序用 uptime 762.549–1806.712。客户现象对齐 E4（14:44:01.814 起）。 |
| 模式 | 有题（A19-G / GACCCU-2402；工单只作假设入口，R-GAP-15） |
| 包内模块 | OTDA pid 2523（OTAM/OSM/UIA/VCC/VROT/IDC…）、UCMM pid 1905（ST/VPM/VDA…）、FAS pid 1881、CSM pid 1878；单文件 UTF-8 verbose DLT 16299 条 + JSON 续行 1336 |

> 档位说明：HIGH 只覆盖本句的 UCM 未回 IDLE（E 天花板「模块内」）。跨模块归因与整车见 E。

> 原结论句（保留范围，不再作为标题）：新任务 …8766 进入 VEHICLEPACKAGE_TRANSFERRING 后 cancel 被接受，UCM 至日志结束未回 IDLE，OTAC 持续 Waitting TransferState Idle / Current Transferring · HIGH

## 正文

### 结论

新任务切过来之后，车上的主控接受了取消，但直到这份日志写完都没有回到空闲。车上的客户端一直在等它空闲。

这件事里比较有把握的，只是主控没有回到空闲。为什么回不去，以及车上其他部分和整车，把握都更低。范围写在上面的档位说明里，这里不另写一条标题。

### 关键时间线

- 14:45 左右，车端切到这个新任务。
- 几秒后开始传车辆包，取消随即被接受。
- 之后大约五分钟，主控一直停在传输中，没有回到空闲。
- 同一次日志里，更早两次取消之后主控回到了空闲；那两次传的是软件包，不是这一次的车辆包。

更细的时刻和原句在附录 A。

### 要点时序图

这一幅只留完整图里已经有的几步。参与方是完整图的一部分。每条消息只去掉了时刻，发送方、接收方、方向和原句都没改。两条观察仍是 Note，没有改成箭头，也没有排成新的确定先后。序号只是阅读顺序，不是证据编号。对照表在文末。

```mermaid
sequenceDiagram
    autonumber
    participant OtaClient
    participant UCM
    participant FA
    OtaClient->>OtaClient: 旧 task ...8772 新 task ...8766
    OtaClient->>UCM: TransferVehiclePackage begin
    UCM-->>OtaClient: TURN TO VEHICLEPACKAGE_TRANSFERRING TransferState 1
    OtaClient->>UCM: StateCancelCallback
    UCM->>FA: Cancel
    FA-->>UCM: DoCancel success
    UCM-->>OtaClient: SetDisableCampaign Success 调用Cancel成功
    Note over OtaClient,UCM: 14:45:07.255 起 Waitting Idle / Current Transferring x306
    Note over UCM: Getter 活动态 2 至 14:50:12 无 TURN TO IDLE
```

### 依据

日志里看得到取消已经被接受，也看得到主控直到记录结束都没有回到空闲。同一次日志里另有两次取消，之后确实回到了空闲，但发生在传软件包的时候。所以这次一直停着的是车辆包传输，不是那两次软件包传输。

### 还不确定

还不能分清主控是没有回到空闲的出路，还是出路被挡住了。取消记录里没有写明打在哪一个任务上。云端何时下发、座舱是不是人在操作、重启之后会怎样，这份日志都不够。

### 下一步

先看主控在传车辆包时接受取消之后本应走到哪，以及这次取消从哪里触发、对应哪个任务。然后再补卡住当时留下的状态文件、重启后的日志，以及云端的下发记录。

## 附录

<!--APPENDIX-START-->
## 路径（期望 vs 观测）

切任务先验：新 taskId → cancel 并收敛 IDLE →（本包 E2/E3）sleep 60s → 再启动。E4 在 60s 等待结束后启动 …8766 进入车辆包传输，随后到达的 cancel 被接受，UCM 未回 IDLE。

```diff
  H-WAIT60     14:44:01.814 sleep 60s → 14:45:01.908 检查到新版本 Δuptime 60.022s；窗内 EventTrgger id 6 x16，出队 OTAC_0282 x15  (A1)
  H-CHECK      14:45:05.012 ApiChecking …8772→…8766 code 1000；new task check result success  (A2)
  H-SWITCH     14:45:05.171 旧…8772 新…8766  (A2)
  H-CANCEL     14:45:07.253 StateCancelCallback + VehiclePackageManagerVehiclepackageTransferringState SetDisableCampaign Success + 调用Cancel成功  (A3)
- H-CANCEL     收敛 TURN TO IDLE / TransferState 0 / 活动态 0（对照 E1/E3 A6）
+ D-ACCEPT-STALL  停在 VEHICLEPACKAGE_TRANSFERRING；无 TURN TO IDLE / EndOfCampaign / RevertCancelState  (A4)
+ D-POLL-NOTIMEOUT  Waitting TransferState Idle / Current Transferring x306，间隔 1.000s，至 14:50:12  (A4)
- H-SWXFER     SOFTWAREPACKAGE_TRANSFERRING / TransferStart / 接收UCM软件包通知的个数 1
- H-END        成功/失败/取消终态
```

## A 硬事实

钉住点是 A3 的 cancel 被接受之后，UCM 没有 TURN TO IDLE；OTAC 从 A4 起一直 Waitting TransferState Idle。

战役/任务表（时长用 uptime）：

| 段 | taskId | 窗 | 结局 | 见到的模块 |
|----|--------|----|------|------------|
| E1 | `…8770` | 14:33:45 检查 → 14:33:50 VP → 14:33:51 SWP → TransferData 失败至剩余 0 次 | 14:34:22 即将返回IDLE → 14:34:24 cancel → **TURN TO IDLE** | OTDA UCMM FAS CSM |
| E2 | `…8770→…8771` | 14:40:24.280 旧/新 → 14:40:26.388 cancel（UCM 已 IDLE）→ 14:40:27.478 sleep 60s → 14:41:27.278 检查 | `…8771` 走到 installtrigger / SWP | OTDA UCMM FAS CSM |
| E3 | `…8771→…8772` | 14:43:58.655 旧/新 + Install_Task_Invalid → 14:44:00.791 SWP 态 cancel → 14:44:00.844 **TURN TO IDLE** → 14:44:01.814 sleep 60s | 进入 60s 等待 | OTDA UCMM FAS CSM |
| E4 | `…8772→…8766` | 14:45:01.908 等待结束 → 14:45:07.073 VP 传输 → 14:45:07.254 cancel Success | **无 IDLE**，至 14:50:12 | OTDA UCMM FAS（至 cancel）CSM（至 VP 通知） |

工单「传输中等待默认状态」对齐日志 `Waitting TransferState Idle` / `Current TransferState Transferring`。「UCM transferring」对齐 **VEHICLEPACKAGE_TRANSFERRING**（活动态 2 / CSM `VehiclePackageTransferring` / `TransferState: state is 1`），不是 SOFTWAREPACKAGE_TRANSFERRING（活动态 3）。车端第一次见到 `…8766` 在 14:45:05.010，**晚于** 60s 等待结束 14:45:01.908；等待期内 IDC New Version Getter 仍带 `taskId …8771`。日志无重启段，不把「重启后恢复」写入 A（R-GAP-12/15）。

```text
OTAC/UIA
└─ Waitting TransferState Idle / Current Transferring   14:45:07.255–14:50:12  x306  (A4)
UCM ST
└─ VehiclePackageManagerVehiclepackageTransferringState
   ├─ SetDisableCampaign Success                         14:45:07.254  (A3)
   ├─ CancelCampaign return promise.get_future()         14:45:07.255  (A3)
   └─ had be canceled … StateTransferData                14:45:07.931  (A4)
      └─ 无 TURN TO IDLE / EndOfCampaign / RevertCancelState / SetVpmState 0
```

1. **A1 · H-WAIT60 · 14:44:01.814–14:45:01.908**（uptime 1436.243→1496.265，Δ 60.022s）OTDA OTAM `[OTAC_0253] checkResults new version need sleep 60s.` 后 60.022s 出现 `取消升级任务置为false` 与 `检查到新版本升级`。等待期内 16 次 `EventTrggerCallback … id: 6`（14:44:08.998–14:44:50.351），同源 `IDC New Version Getter`、`GetCurrentState is ->  2`（OTAMASTER 体系，当时 OSM 为 `otamaster_idlest` / 当前状态 2）。其中 14:44:08.998 当场打了 1 次 `[OTAC_0282] Check master get new upgrade task.`；其余在 14:45:02.994–14:45:02.997 连续 15 次 OTAC_0282。同秒进入等待时 IDC `Notify IDC UpdateMode` `taskId …8771, installType: 5`。对照：E2 同句 sleep 后 Δuptime 60.021s 才 `检查到新版本升级`。
2. **A2 · H-CHECK / H-SWITCH · 14:45:04.958–14:45:05.966** OTAM `The new version is received in the IDLE state`；OSM `otamaster_idlest` → `otamaster_syncingst`（当前状态 4）。14:45:05.010 VROT `taskid： -1705115458810228766`（车端首次）。14:45:05.012 VCC `ApiChecking old task: …8772 , new task: …8766 ,code: 1000`；14:45:05.035 `new task check result success,taskID: …8766`。14:45:05.171 OTAM `旧的taskId: …8772 ,新的taskID： …8766`。14:45:05.966 UIA `Waitting TransferState Idle` / `Current TransferState Idle`。Getter 此时仍 `state is  0`。
3. **A3 · H-CANCEL 接受 · 14:45:06.954–14:45:07.255** ST `VehiclePackageManagerIdleState::StateTransferVehiclePackage begin` → 14:45:07.073 `UCMMASTER TURN TO VEHICLEPACKAGE_TRANSFERRING STATE`；VPM `TransferState: state is  1`；VPMS `SetVpmState … state:  2`；VDA `SetDiCampaignState: state is  2`。CSM `CampaignState =  VehiclePackageTransferring`。OSM `otamaster_syncingst` → `otamaster_downloadst`（当前状态 6）。14:45:07.253 OTAM `StateCancelCallback transferID size() :  16` → UIA `调用  Cancel 之后!!!!` → UCMM `VehiclePackageManager::Cancel() begin` → FAS `DoCancel() success!`（Cancel ID 全 0）→ ST `VehiclePackageManagerVehiclepackageTransferringState SetDisableCampaign Success.` → UIA `调用Cancel成功` / OTAM `取消车辆包调用UcmMaster->cancel接口成功`。无 `处理云端2001`。H-CANCEL 来源形态：新 taskId 后的 `StateCancelCallback`（§7.2 ②）。
4. **A4 · D-ACCEPT-STALL / D-POLL-NOTIMEOUT · 14:45:07.255–14:50:12.419** 自 14:45:07.255 起 UIA `Waitting TransferState Idle` / `Current TransferState Transferring` **306** 对，间隔 uptime 1.000s（首末 Δ 305.076s），中间无 `Current TransferState Idle`。Getter `state is  2` 从 14:45:07.723 至 14:50:12.419 共 305 次，无回 0。14:45:07.931 ST 最后一行 `[WARN]had be canceled VehiclePackageManagerVehiclepackageTransferringState::StateTransferData`；OTAM `传输车辆包失败！！`；COMM `ErrorCode: kNetworkBindingFailure`。此后 UCMM ST **无** `TURN TO IDLE`、`EndOfCampaign`、`RevertCancelState`、`ifCancel.json`、`SetVpmState … 0`、`TransferState: state is  0`。E4 无第二次 `SetDisableCampaign`。
5. **A5 · H-END 无终态 · 14:45:08.994–14:50:12.419** OTAM `CURRENT OTAMASTER_STATE :  6` 与 `即将下载软件包`；随后 `接收UCM软件包通知的个数 0` **60** 次（约 5s 间隔至 14:50:09）。IDC Getter 14:46:25 起 `GetCurrentState is ->  6`。UCMM `CheckMethodAlive … result  true` 在 14:45:07 后 305 次；`ReportHeartbeatToPhm()` 14:47:00.707 仍在。FAS 最后一条 14:45:07.255 `GetSwPackages()`；CSM 最后一条 14:45:07.073 活动态通知。四进程 pid 全窗不变，uptime 无回落。
6. **A6 · 同文件对照（4b）** E1：`VehiclePackageManagerTransferringState SetDisableCampaign Success.` 14:34:24.112（uptime 858.638）→ `WaitForParallelTransferSwpOver` / `Swp Step failed` / `Rollout index: 1 failed.` / `EndOfCampaign` → 14:34:24.437 **TURN TO IDLE**（Δ 0.326s）→ `RevertCancelState`；UIA Waitting Idle 只出现 1 次即收敛。E3：同状态类 Success 14:44:00.791（1435.167）→ `Swp Step failed` / `Rollout index: 2 failed.` / `EndOfCampaign` → 14:44:00.844 **TURN TO IDLE**（Δ 0.093s）。两次对照都在 **SOFTWAREPACKAGE_TRANSFERRING**（活动态 3 / CSM `SoftwarePackageTransferring` / 状态类 `VehiclePackageManagerTransferringState`）。E4 在 **VEHICLEPACKAGE_TRANSFERRING**（活动态 2 / 状态类 `VehiclePackageManagerVehiclepackageTransferringState`），无上述收敛链。E1 VP→SWP Δuptime 1.113s；E2 1.112s。E4 在 VP 态停留 0.183s 后收到 cancel，未进 SWP。
7. **A7 · 切任务到 StateCancelCallback 的时差（uptime）** E2：14:40:24.280→14:40:26.388，Δ 2.064s，当时 UCM IDLE（`CancelCampaign , in VehiclePackageManagerState`，UIA `调用Cancel失败 3`）。E3：14:43:58.655→14:44:00.789，Δ 2.103s，SWP 传输中 → IDLE。E4：14:45:05.171→14:45:07.253，Δ 2.044s，VP 传输中 → 不收敛。三次 `StateCancelCallback transferID size() :  16` 均不带 taskId。
8. **A8 · D-LOG-CONTRADICT（非 E4 那次 Success）** E1 14:34:24.232 与 E3 14:44:00.793：ST `SetDisableCampaign CancelFailed.` + UIA `调用Cancel失败 3`，同一毫秒 OTAM `取消软件包调用UcmMaster->cancel接口成功`。E2 14:40:26.388：UIA `调用Cancel失败 3` 与 OTAM `取消车辆包调用UcmMaster->cancel接口成功` 同毫秒。E4 的 stall cancel 两侧均为 Success，无这对矛盾行。
9. **A9 · E1 不是切任务** 14:34:22.721 UIA `TransferData失败…还剩 0 次` / `传输重试次数够了...即将返回IDLE` → 14:34:24.058 `Download_Failed will be reported!` → 随后 cancel。全文件无 `处理云端2001错误码`。

### 时序（完整）

省略：A6 A8 A9（历史对照 / 日志矛盾 / E1 来源，非 E4 主时间线消息边）。

```mermaid
sequenceDiagram
    participant IDC
    participant OtaClient
    participant UCM
    participant FA
    participant CSM
    OtaClient->>OtaClient: 14:44:01.814 checkResults new version need sleep 60s
    Note over IDC,OtaClient: A1 14:44:08.998-14:44:50.351 EventTrgger id 6 x16 GetCurrentState 2
    OtaClient->>OtaClient: 14:45:01.908 检查到新版本升级
    Note over OtaClient: A1 14:45:02.994-02.997 OTAC_0282 x15
    OtaClient->>OtaClient: 14:45:04.958 idlest 切到 syncingst
    OtaClient->>OtaClient: 14:45:05.171 旧 task ...8772 新 task ...8766
    Note over OtaClient,UCM: A2 14:45:05.966 Waitting Idle / Current Idle
    OtaClient->>UCM: 14:45:06.954 TransferVehiclePackage begin
    UCM-->>OtaClient: 14:45:07.073 TURN TO VEHICLEPACKAGE_TRANSFERRING TransferState 1
    UCM->>CSM: 14:45:07.073 CampaignState VehiclePackageTransferring
    Note over OtaClient: A3 OSM syncingst 切到 downloadst
    OtaClient->>UCM: 14:45:07.253 StateCancelCallback
    UCM->>FA: 14:45:07.253 Cancel
    FA-->>UCM: 14:45:07.253 DoCancel success
    UCM-->>OtaClient: 14:45:07.255 SetDisableCampaign Success 调用Cancel成功
    Note over OtaClient,UCM: A4 14:45:07.255 起 Waitting Idle / Current Transferring x306
    Note over UCM: A4 Getter 活动态 2 至 14:50:12 无 TURN TO IDLE
    UCM-->>OtaClient: 14:45:07.931 had be canceled StateTransferData 传输车辆包失败
    Note over OtaClient: A5 14:45:08.994 OTAMASTER_STATE 6 即将下载软件包 软件包通知个数 0 x60
    Note over UCM: A5 14:47:00 ReportHeartbeatToPhm 仍在
```

## B 推断

| 推断 | 规则 / 证据 | E | X | C | K | **档** |
|------|-------------|---|---|---|---|--------|
| E4 中 UCM 接受 cancel 后停在 VEHICLEPACKAGE_TRANSFERRING，日志结束前 ≥305s 未回 IDLE；OTAC「Waitting TransferState Idle / Current Transferring」就是在等这个 IDLE | H-CANCEL · D-ACCEPT-STALL · A3 A4 A5；G5 用调用方轮询 + ST 无 TURN TO IDLE + Getter 活动态 2 | HIGH | HIGH（进程活、无重启、Getter 持续 2，排除「已回 IDLE 但漏打日志」） | HIGH（A6 两次对照） | HIGH（H-CANCEL 调用方 G5 与 UCMM ST/Getter；CSM 名称广播不另计，R-GAP-16） | **HIGH** |
| 工单「一直 transferring」应写成车辆包传输态（活动态 2 / 状态类 VehiclePackageManagerVehiclepackageTransferringState），不是软件包传输态 | R-GAP-11/15/24 · A3 A4 A6 | HIGH | HIGH | HIGH | MED（CSM 名称来自 UCM 通知，R-GAP-16） | **MED** |
| VP 态收到 cancel 后只见到 SetDisableCampaign Success，没有走到 SWP 态那条 step 失败 → Rollout failed → EndOfCampaign → TURN TO IDLE | A4 vs A6；R-GAP-09 不改写 Master 契约 | MED（无源码/状态表） | MED（竞争：有 IDLE 出口但被 TransferData/锁挡住，A4 最后 ST 是 StateTransferData） | HIGH | MED（仅 UCMM） | **MED** |
| 14:45:07.253 的 cancel 来自 `…8772→…8766` 这次切任务（约 2.04s 后执行），打在新任务刚建立的 VP 传输上；cancel 日志不带 taskId | H-SWITCH · D-STALE-CMD · R-GAP-13 · A7 | MED | MED（竞争见 D3） | HIGH（3/3 同文件） | MED（仅 OTAM 时序） | **MED** |
| 等待结束后「新任务启动 VP」与「切任务 cancel」并行，中间无同步日志；cancel 晚于 VP 进入 0.183s。E2/E3 的 cancel 发生在 sleep 60s 之前 | A1 A2 A3 A7 | HIGH（顺序） | MED（「无屏障」来自无同步日志） | HIGH | MED | **MED** |
| 等待期 16 个 id:6 在 14:45:02.994 集中出队（D-WAIT-BURST），可能让 E4 没有走 E2/E3 的「先 cancel 再 sleep 60s」 | A1；R-GAP-10 | LOW | LOW | MED | MED | **LOW** |
| OTAC 等 TransferState Idle 在本窗 ≥305s 无超时收尾；不能写成系统永远没有超时 | D-POLL-NOTIMEOUT · R-GAP-14 · A4 | HIGH | MED（窗只有 5 分钟） | MED | MED | **MED** |
| OTAM 在 UIA 打印「调用Cancel失败 3」的同一毫秒仍打印「cancel 接口成功」（E1/E2/E3）；不得把成功行当唯一依据 | D-LOG-CONTRADICT · V7 · A8 | HIGH | HIGH | HIGH | HIGH（UIA 与 OTAM 同进程两行 + ST CancelFailed） | **HIGH**（只针对日志不一致） |
| E1 的 cancel 来自下载失败耗尽重试，不是任务切换 | A9 | HIGH | HIGH | HIGH | HIGH | **HIGH** |
| 「重启后恢复」 | 包内无重启 · R-GAP-12 · A5 | — | — | — | — | **N/A** |

竞争假说在档为 MED/LOW 的行：B3 对 D2；B4/B5 对 D3；B6 对「出队与路径无关」。

## C 缺口

观测质量（步骤 1，先于故事）：单文件 UTF-8 verbose DLT，无损解析（R-GAP-17）；墙钟 0 次倒退；四 pid uptime 连续（无 D-CLOCK / D-REBOOT）；存储时间非 batch flush，时长用 uptime。FAS/CSM 在 14:45:07 后无新行，属事件驱动静默，不单独当模块缺失。日志结束仍卡住，无截断半行，全案 C 不因拼接下调；「等待是否永远无超时」仍受覆盖窗限制（R-GAP-14）。

| 缺口 | 因此禁止的结论 |
|------|----------------|
| 云端对 `…8772` / `…8766` 的下发时刻与关系 | 不能把「60s 窗口内云端下发了 …8766」写入 A；只能写车端 14:45:05.010 首次见到（D-CLOUD、R-GAP-15） |
| OTAM 切任务 cancel 的实现（延时 / 线程 / 队列）与 cancel 的 taskId 绑定 | B4/B5 不能升 HIGH；不能写「代码里是 sleep(2)」 |
| UCM Master 状态表 / 源码：`VehiclePackageManagerVehiclepackageTransferringState::CancelCampaign` 之后的出口 | B3 不能升 HIGH；不能断言「VP 态缺少 IDLE 转移」是设计缺陷还是实现 bug |
| UCM 线程栈 / core | 分不出「没有出口」与「出口被阻塞」（D1 vs D2） |
| 14:45:07 之后的 `ucm_master_state.json` / `*.state` | 不能断言落盘活动态是 2，也不能推出「重启会从落盘恢复成 IDLE」 |
| 重启后日志 | B10 N/A；不能解释「为什么重启能恢复」 |
| HMI/IDC 对端 | 不能判断 16 次 id:6 是用户操作还是 HMI 轮询 |
| Cancel↔IDLE 契约（成功返回后是否必须在 T 内回 IDLE、适用于哪些状态类） | 不能把「cancel 成功却不回 IDLE」写成违约，只能写成偏离同文件对照（A6） |
| 无目标 ECU / 无 H-VEH 车况 | 整车天花板 ≤ LOW；本窗也未进入 H-INSTALL |

## D 备选场景

```text
E4 cancel 打在 VP 传输态
├─ D1 VP 态无 IDLE 出口                         MED
├─ D2 有出口但被 StateTransferData/锁挡住         MED
├─ D3 该 cancel 有意针对 …8766 自身               LOW
└─ D4 等待积压出队打乱切任务顺序                   LOW
```

| 场景 | 与残片 | 档 |
|------|--------|----|
| **D1** 切任务 cancel 延迟约 2s，打中新任务 VP 态；该态接受 cancel 后没有 IDLE 出口 | 相容 | MED |
| **D2** VP 态有 IDLE 出口，但 14:45:07.931 `had be canceled … StateTransferData` 之后未释放 | 相容，要栈才能排他 | MED |
| **D3** OTAM 有意取消刚启动的 `…8766` | OTAM 随后仍 `即将下载软件包` 并轮询软件包通知，与「有意取消自己」弱相容 | LOW |
| **D4** id:6 出队改变切任务序（B6） | 部分相容，证据弱 | LOW |

未排他则全部保留（R-GAP-10）。D1/D2 指向同一可修点：VP 传输态的 cancel 必须收敛；cancel 必须绑定 taskId/会话。

## E 天花板

| 范围 | 档 | 短板 |
|------|----|------|
| 模块内（UCMM：停在 VP 传输、没有 IDLE） | **HIGH** | B1 |
| 模块内（UCMM：为何没有 IDLE） | MED | B3，缺源码/栈 |
| 跨模块（OTAM 切任务 → 延迟 cancel → UCM 不收敛 → OTAC 无限等待） | **MED** | min(B3, B4, B5) |
| 整车（云端两次下发时序、HMI、重启恢复、车况） | **LOW** | 缺云端、HMI 对端、重启段、H-VEH |

## 下一包

1. **P0** UCM Master 源码或状态表：`VehiclePackageManagerVehiclepackageTransferringState::CancelCampaign` 之后的出口；14:45:07 之后的线程栈（闭合 D1/D2，解锁 B3 HIGH）
2. **P0** OtaClient/OTAM：切任务 cancel 的触发点、约 2.04s 延迟来源、cancel 绑定的 taskId/会话（闭合 R-GAP-13，解锁 B4）
3. **P1** 卡住时的 `ucm_master_state.json` / `*.state`，加上重启后日志（解释「重启恢复」，解除 B10 N/A）
4. **P1** 云端对 `…8772` / `…8766` 的下发记录（时间、关系；解除「等待期内下发」禁令）
5. **复现** 让 cancel 落在 `TURN TO VEHICLEPACKAGE_TRANSFERRING` 之后、`SOFTWAREPACKAGE_TRANSFERRING` 之前（本包 E1/E2 的 VP→SWP 约 1.11s；E4 窗口 0.18s 已卡住）
<!--APPENDIX-END-->

## 追溯（评审用，不放在要点图旁边）

| 阅读序号 | 要点图上的边 | 证据 | 完整图中的原句 |
| --- | --- | --- | --- |
| 1 | OtaClient 自消息：旧 task ...8772 新 task ...8766 | A2 | `OtaClient->>OtaClient: 14:45:05.171 旧 task ...8772 新 task ...8766` |
| 2 | OtaClient→UCM：TransferVehiclePackage begin | A3 | `OtaClient->>UCM: 14:45:06.954 TransferVehiclePackage begin` |
| 3 | UCM→OtaClient：TURN TO VEHICLEPACKAGE_TRANSFERRING TransferState 1 | A3 | `UCM-->>OtaClient: 14:45:07.073 TURN TO VEHICLEPACKAGE_TRANSFERRING TransferState 1` |
| 4 | OtaClient→UCM：StateCancelCallback | A3 | `OtaClient->>UCM: 14:45:07.253 StateCancelCallback` |
| 5 | UCM→FA：Cancel | A3 | `UCM->>FA: 14:45:07.253 Cancel` |
| 6 | FA→UCM：DoCancel success | A3 | `FA-->>UCM: 14:45:07.253 DoCancel success` |
| 7 | UCM→OtaClient：SetDisableCampaign Success 调用Cancel成功 | A3 | `UCM-->>OtaClient: 14:45:07.255 SetDisableCampaign Success 调用Cancel成功` |
| Note | Waitting Idle / Current Transferring x306 | A4 | `Note over OtaClient,UCM: A4 14:45:07.255 起 Waitting Idle / Current Transferring x306` |
| Note | Getter 活动态 2 至 14:50:12 无 TURN TO IDLE | A4 | `Note over UCM: A4 Getter 活动态 2 至 14:50:12 无 TURN TO IDLE` |

只留在完整图里的已有边：A1 的 sleep 自消息、IDC 与 OtaClient 的 Note、检查到新版本的自消息、OTAC_0282 的 Note、idlest 到 syncingst 的自消息、A2 的 Idle Note、UCM 到 CSM 的活动态通知、OSM 切到 downloadst 的 Note、had be canceled 回包、A5 的两条 Note。没有新的参与方或调用。
