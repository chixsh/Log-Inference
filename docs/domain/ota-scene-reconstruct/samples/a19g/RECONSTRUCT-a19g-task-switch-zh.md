# A19-G / GACCCU-2402 有界场景重建：60s 等待期内切任务，卡在「等待传输默认态」

| 字段 | 值 |
|------|----|
| 规格 | `OTA-SCENE-RECONSTRUCT-SPEC-v1.md`（DRAFT v1）|
| 观测 | `/workspace/ota-log-a19g/logtext.txt`，单文件，约 2.6MB，16299 条 DLT 记录（另有 1336 行是多行 JSON 续行）|
| 日志时间窗 | 2026-10-06 14:32:48.009 → 14:50:12.419（车端 DLT 墙钟，日志本身没有标时区，下文原样引用）|
| 结论一句话 | 新任务 `…766` 刚把 UCM Master 推进 **VEHICLEPACKAGE_TRANSFERRING**，约 0.3s 后，上一次切任务（`…772→…766`）派生的 cancel 就落到这个状态上。UCM 接受了 cancel（`SetDisableCampaign Success`），但**再也没切回 IDLE**。OTAC 每秒轮询一次「Waitting TransferState Idle / Current Transferring」，到日志结尾 5 分钟一直这样。|

---

## 0. 观测质量（§6-1）

| 项 | 结果 | 对置信的影响 |
|----|------|--------------|
| 模块清单（APID / 进程号）| `OTDA` 2523（OtaClient/OTAM；CTID 含 OTAM/OSM/UIA/VCC/VROT/IDC/DI/PST 等）、`UCMM` 1905（UCM Master；ST/VPM/VPMS/VPMI/FAPP/TRSF/SWPS/VDA 等）、`FAS` 1881（FA/FAS；FWMR/FWSM/FWMI/UDSI 等）、`CSM` 1878（VDIS/VDA/SCC 等）| 四个模块都在，链路可以闭合 |
| 时钟 | 墙钟单调（0 次倒退）；四个进程的 uptime 都连续（无复位）| 无 D-CLOCK，无 D-REBOOT |
| 覆盖 | FAS/CSM 是事件驱动日志（14:35–14:40 本来也是静默），最后一条在 14:45:07.25 | FAS/CSM 后段静默**不算缺口**，更像没有活动 |
| 截断 | 日志结束在 14:50:12，仍处在卡住状态，**没有重启段** | 「重启后恢复」不可观测（R-GAP-12）|
| 缺失 | 云端下发侧、HMI/IDC 对端、UCM/OTAM 线程栈、`ucm_master_state.json` 内容、重启后的日志 | 见 C 段 |

## 先验轨迹（本包里实际出现的 4 段任务）

| 段 | taskId | 关键时间 | 结局 |
|----|--------|----------|------|
| E1 | `-1705115458810228770` | 14:33:48 syncing → 14:33:50 VP 传输 → 14:33:51 SWP 传输 → 软件包 TransferData 重试 4 次都失败 | 14:34:22「传输重试次数够了…即将返回IDLE」→ 14:34:24 cancel×2 → **UCM IDLE**（失败路径，不是切任务）|
| E2 | `…770 → …771` 切换 | 14:40:24 发现新任务 → 14:40:26 cancel（UCM 已在 IDLE）→ 14:40:27 `sleep 60s` → 14:41:30 开始 `…771` | `…771` 走到 installtrigger / SWP_1 |
| E3 | `…771 → …772` 切换 | 14:43:58.65 发现新任务 → 14:44:00.79 cancel×2（UCM 在 SWP Transferring）→ **14:44:00.84 UCM IDLE** → 14:44:01.81 `sleep 60s` | 进入 60s 等待 |
| **E4** | `…772 → …766` 切换 | 14:45:01.91 等待结束 → 14:45:04.96 idle→syncing → 14:45:05.17 发现旧/新 taskId 不一致 → 14:45:06.95 新任务开始 VP 传输 → **14:45:07.25 cancel** | **卡死**，到 14:50:12 都没有 IDLE |

客户描述的现象落在 E4。

---

## A 硬事实（观测直接支撑）

**A1. 60s 等待窗口与「等待期内又出现新任务」**
- `14:44:01.814 OTDA OTAM [OTAC_0253]…checkResults new version need sleep 60s.`
- `14:45:01.907 OTDA OTAM 取消升级任务置为false` / `****** 检查到新版本升级 ！！！*****`（与上一行相隔 60.09s）
- 等待期间收到 16 次 `EventTrggerCallback 有事触发 id: 6`（来源是 `IDC New Version Getter was called`，`GetCurrentState is -> 2`），时间在 14:44:08–14:44:50。14:45:02.994–.997 集中出队，连续执行 16 次 `[OTAC_0282]…Check master get new upgrade task.`
- 车端第一次看到 `…766`：`14:45:05.010 OTDA VROT taskid： -1705115458810228766`、`14:45:05.012 VCC ApiChecking old task: …772 , new task: …766 ,code: 1000`

**A2. 新任务先启动，切任务 cancel 后到**
- `14:45:04.958 OTAM The new version is received in the IDLE state` → `OSM 状态从 otamaster_idlest 切换到 : otamaster_syncingst`
- `14:45:05.170 OTAM ****** 旧的taskId: …772 ,新的taskID： …766 ！！！*****`
- `14:45:05.965 UIA Waitting TransferState Idle / Current TransferState Idle`（此时 UCM 空闲）
- `14:45:06.954 UCMM ST VehiclePackageManagerIdleState::StateTransferVehiclePackage begin`
- `14:45:07.072 UCMM ST [INFO]UCMMASTER TURN TO VEHICLEPACKAGE_TRANSFERRING STATE`；`VPM TransferState: state is 1`
- `14:45:07.072 CSM VDA 收到Master升级任务状态(CampaignState)变更通知!CampaignState = VehiclePackageTrans…`
- `14:45:07.073 OSM syncingst → downloadst`
- `14:45:07.252 OTAM StateCancelCallback transferID size() : 16` → `UIA 调用 Cancel 之后!!!!` → `UCMM VPM VehiclePackageManager::Cancel() begin` → `FAS FWMR Cancel() 取消动作被调用，ID为： 0_0_…_0_` → `FAS FWMI DoCancel() success!`
- `14:45:07.253 UCMM ST VehiclePackageManagerVehiclepackageTransferringState SetDisableCampaign Success.`
- `14:45:07.254 UIA 调用Cancel成功` / `OTAM 取消车辆包调用UcmMaster->cancel接口成功`

**A3. cancel 之后 UCM 没有收敛**
- `14:45:07.930 UCMM ST [WARN]had be canceled VehiclePackageManagerVehiclepackageTransferringState::StateTransferData` → `OTDA COMM ErrorCode: kNetworkBindingFailure` → `OTAM ****** 传输车辆包失败！！*****`
- 14:45:07.254 之后，`UCMM ST` **没有任何**新状态行（全文件最后一条 ST 就是上面 14:45:07.930 这条）。也**没有出现**：`TURN TO IDLE`、`SetVpmState … 0`、`TransferState: state is 0`、`EndOfCampaign`、`RevertCancelState`、`ifCancel.json` 删除
- `CampaignStateGetterCallBack: state is 2` 从 14:45:07.723 一直持续到 14:50:12.419，约 1 秒一次
- `Waitting TransferState Idle` / `Current TransferState Transferring` 在 14:45:07.254–14:50:12.419 之间**连续 307 次**，中间没有超时，也没有错误收尾
- OTAM 停在 `CURRENT OTAMASTER_STATE : 6`（14:45:08.993 `即将下载软件包`），`14:45:14.033 接收UCM软件包通知的个数 0`
- 进程还活着：`UCMM RHTP ReportHeartbeatToPhm()` 14:47:00 仍在；`CheckMethodAlive … result true` 持续

**A4. 同文件对照：cancel 能收敛到 IDLE 的两次（E1/E3）**
- E1：`14:34:24.112 ST VehiclePackageManagerTransferringState SetDisableCampaign Success.` → `TRSF had be canceled …WaitForParallelTransferSwpOver` → `SWPS Swp Step failed` → `VPKG …Rollout index: 1 failed.` → `VPMI had be canceled in EndOfCampaign` → `14:34:24.437 TURN TO IDLE STATE` → `RevertCancelState`；UIA 的 `Waitting Idle` 只出现 1 次就收敛（约 200ms）
- E3：14:44:00.790 → 14:44:00.844 走同一条链到 IDLE，用时约 54ms
- 两次对照都发生在 **`VehiclePackageManagerTransferringState`**（SOFTWAREPACKAGE_TRANSFERRING，CampaignState 3）；E4 发生在 **`VehiclePackageManagerVehiclepackageTransferringState`**（VEHICLEPACKAGE_TRANSFERRING，CampaignState 2）

**A5. 切任务 cancel 与「旧/新 taskId」日志的时间差（3 次都在 2.1s 左右）**
| 切换 | `旧的taskId` 日志 | `StateCancelCallback` | 时差 | 当时 UCM 状态 |
|------|------------------|----------------------|------|---------------|
| E2 | 14:40:24.280 | 14:40:26.388 | 2.11s | IDLE → `CancelCampaign , in VehiclePackageManagerState`，UIA `调用Cancel失败 3` |
| E3 | 14:43:58.655 | 14:44:00.789 | 2.13s | SWP Transferring → IDLE |
| E4 | 14:45:05.171 | 14:45:07.253 | 2.08s | VP Transferring（新任务的）→ **不收敛** |

**A6. 返回码和日志对不上**
- `14:40:26.388 UIA 调用Cancel失败 3`，同一毫秒 `OTAM 取消车辆包调用UcmMaster->cancel接口成功`
- `14:34:24.231` 和 `14:44:00.792`：`ST SetDisableCampaign CancelFailed.` / `UIA 调用Cancel失败 3`，同时 `OTAM 取消软件包调用UcmMaster->cancel接口成功`

**A7. E1 不是切任务**
- `14:34:22.720 UIA TransferData失败,需要重新下载,还剩 0 次` → `传输重试次数够了...即将返回IDLE` → `14:34:24.058 VCC Download_Failed will be reported!` → cancel

---

## B 推断（规则 ID + 证据指针 + 四维短板）

四维记号：E=证据闭合，X=排他性，C=对照轨迹，K=跨模块一致性。最终档 = min。

| # | 推断 | 依据 / 规则 | E | X | C | K | **档** |
|---|------|-------------|---|---|---|---|--------|
| B1 | E4 中 UCM Master 接受 cancel 后**停在 VEHICLEPACKAGE_TRANSFERRING**，日志结束前（≥5 分钟）没有回 IDLE；OTAC「卡在传输中等待默认状态」就是在等这个 IDLE | A2、A3；H-END 写成「仍心跳、无终态」| HIGH | HIGH（进程活、无重启、无 IDLE 行，排除「已回 IDLE 但漏打日志」：Getter 一直报 2）| HIGH（A4 两次对照）| HIGH（UCMM ST/Getter 与 OTDA 轮询两侧同向；注：OTDA/CSM 读的是 UCM 自报的状态，不完全独立，见压测）| **HIGH** |
| B2 | 客户描述「UCM 一直处于 transferring」应细化为**车辆包**传输态（CampaignState 2 / CSM 记作 `VehiclePackageTransferring`），**不是**软件包传输态 | A2、A3；R-GAP-11（数值 2 只按同时出现做映射，不定义协议含义）| HIGH | HIGH | HIGH | MED（CSM 的名称同样来自 UCM 通知）| **MED** |
| B3 | 卡死的机制：VP 传输态收到 cancel 后，只做了 `SetDisableCampaign`，**没有走到** SWP 态那条「step 失败 → Rollout failed → EndOfCampaign → TURN TO IDLE」收敛链（E4 时战役/rollout 还没创建）| A3 vs A4 偏离；R-GAP-09 精神（不改写 Master 契约）| MED（只有日志，没有源码/状态表）| MED（竞争假说：存在 IDLE 出口，但被某个等待/锁挡住，例如等 TransferData 线程；没有栈分不出）| HIGH | MED（只有 UCMM 单模块）| **MED** |
| B4 | 14:45:07.252 的 cancel 来自 `…772→…766` 这次切任务（固定约 2.1s 延迟之后执行），**不是**新任务 `…766` 自己的取消；它以「当前会话」为对象，打中了新任务刚建立的 VP 传输 | A5 三次时差一致；A2 中 StateCancelCallback 前没有其它 cancel 源 | MED（cancel 日志不带 taskId/会话关联）| MED（竞争见 D 段）| HIGH（3/3 同文件）| MED（只有 OTAM）| **MED** |
| B5 | 时序竞态：等待结束后，「新任务启动」和「切任务 cancel」两条路径并行，中间**没有屏障**。新任务 0.3s 前刚进入 VP 传输，cancel 晚到就打在新状态上；而 E2/E3 中 cancel 发生在 `sleep 60s` **之前**，没有和新任务重叠 | A1、A2、A5 的先后顺序是硬事实；「缺少屏障」是推断 | HIGH（顺序）| MED（「没有屏障」只能从「没有同步日志」推出）| HIGH | MED | **MED** |
| B6 | 等待期间排队的 16 个 id:6 事件在 14:45:02.99 集中出队，可能促成了「等待一结束就直接 syncing」，从而让 E4 这次没有像 E2/E3 那样「先 cancel、再 sleep 60s」| A1；R-GAP-10 只能列为备选 | LOW | LOW | MED | MED | **LOW** |
| B7 | OTAC 等 `TransferState Idle` 这一步**至少 5 分钟没有超时兜底**（不能说「永远没有超时」）| A3 | HIGH | MED（时间窗只有 5 分钟）| MED | MED | **MED** |
| B8 | OTAM 不管 UCM 返回什么都打印「cancel 接口成功」，日志会误导判责（与本次卡死没有直接因果）| A6 | HIGH | HIGH | HIGH | HIGH（UIA 与 OTAM 同进程两条日志、ST 一条）| **HIGH**（只针对「日志与返回不一致」）|
| B9 | E1 的 cancel 来自下载失败，不是任务切换；客户「传车辆包时云端下发新任务」这句话，对应的是 E4 的结构，不是 E1 | A7 | HIGH | HIGH | HIGH | HIGH | **HIGH** |
| B10 | 「重启后恢复」| 包里没有重启 | — | — | — | — | **N/A** |

---

## C 缺口（缺什么 → 因此禁止哪些结论）

| 缺口 | 禁止的结论 |
|------|------------|
| 云端下发记录（`…766` 什么时候下发、和 `…772` 什么关系）| 不能断言「`…766` 是在 60s 窗口内下发的」，只能说车端 14:45:05 第一次看到；taskId 数值大小不做解读（R-GAP-11）|
| OTAM 切任务 cancel 的实现（是延时、单独线程还是队列）以及 cancel 的目标绑定 | B4/B5 不能升到 HIGH；不能写「代码里是 sleep(2)」|
| UCM Master 状态机定义 / 源码（VP 传输态的 cancel 出口）| B3 不能升到 HIGH；不能断言「VP 态缺少 IDLE 转移」是设计缺陷还是实现 bug |
| UCM 线程栈 / core | 分不出「没有出口」和「出口被阻塞」（B3 竞争假说）|
| 14:45:07 之后的 `ucm_master_state.json` / `*.state` 文件 | 不能断言落盘态是 2；也就不能推出「重启会从落盘恢复成 IDLE」|
| 重启后的日志 | B10 N/A；不能解释「为什么重启能恢复」|
| HMI/IDC 对端 | 不能判断 16 次 id:6 是用户操作还是 HMI 轮询 |
| Cancel↔IDLE 契约文档（「cancel 返回成功后，Master 是否必须在 T 内回到 IDLE」）| 不能把「cancel 成功却不回 IDLE」直接定性为违约，只能定为**偏离同文件对照** |

## D 备选场景（R-GAP-10）

| 场景 | 内容 | 和残片相容吗 | 档 |
|------|------|-------------|----|
| **S1（主）** | 切任务 cancel 延迟约 2s 执行，打中新任务的 VP 传输态；VP 态收到 cancel 后没有 IDLE 出口 → 永久 Transferring | 完全相容 | MED |
| S2 | VP 态有 IDLE 出口，但被阻塞，例如 cancel 后 `StateTransferData` 返回错误时某个 promise/锁没有释放（14:45:07.930 `had be canceled …StateTransferData` 是最后一条 ST）| 相容，要栈才能排他 | MED |
| S3 | 这个 cancel 是 OTAM 有意对 `…766` 自己发的（比如为了重建会话），只是 UCM 不支持在 VP 态取消 | 相容，但 OTAM 之后仍然推进到「即将下载软件包」，和「有意取消自己」矛盾 | LOW |
| S4 | 等待期间积压事件的批量出队（B6）引起状态机重入，打乱了切任务的顺序 | 部分相容，证据弱 | LOW |

S1 和 S2 都指向同一个可修点：VP 传输态的 cancel 必须收敛；cancel 必须绑定 taskId/会话。区别只在 UCM 内部机制。

## E 天花板

| 范围 | 档 | 说明 |
|------|----|------|
| 模块内（UCMM：卡在 VP 传输、没有 IDLE）| **HIGH** | B1 |
| 模块内（UCMM：为什么没有 IDLE）| MED | B3，缺源码/栈 |
| 跨模块链路（OTAM 切任务 → 延迟 cancel → UCM 不收敛 → OTAC 无限等待）| **MED** | min(B4, B3, B5) |
| 整车场景（云端两次下发的真实时序、HMI 行为、重启恢复）| **LOW** | 缺云端、HMI、重启段 |

---

## 下一包要什么（按本案重排优先级）

1. **P0** UCM Master 源码或状态表：`VehiclePackageManagerVehiclepackageTransferringState::CancelCampaign` 之后的出口；14:45:07 之后的线程栈
2. **P0** OtaClient/OTAM：切任务 cancel 的触发点、约 2s 延迟的来源、cancel 绑定的 taskId/会话
3. **P1** 卡住时的 `ucm_master_state.json` / `*.state` 快照，加上重启后的日志（解释「重启恢复」）
4. **P1** 云端对 `…772`/`…766` 的下发记录（时间、关系）
5. **复现建议**：让 cancel 在 `TURN TO VEHICLEPACKAGE_TRANSFERRING` 之后、`SOFTWAREPACKAGE_TRANSFERRING` 之前到达（窗口约 1s；E1/E2 中 VP→SWP 分别用时约 1.20s / 1.07s），看是否稳定卡住

---

## 对规格的压测

**用上并且有效的**
- **R-GAP-10**：逼出 S1/S2 两个并列场景，避免把「VP 态缺出口」写成 HIGH
- **R-GAP-11**：CampaignState 0/2/3、FAS cancel ID 全 0、`code: 1000` 都只原样引用，没有自己定义含义
- **R-GAP-12**：「重启后恢复」老实标 N/A
- **H-END**（「仍心跳、无终态」）直接对应 A3
- **C 维的同文件对照**：本案最强的证据就是 E1/E3 两次成功收敛和 E4 的差集，C 维 HIGH 完全合理
- **D-* 里的 D-CLOUD** 部分适用（`…766` 只有车端检查证据）

**规格缺的或偏弱的**（以下都是修订建议，**没有**发明任何协议）
1. **跳变表偏 FA，没有任务切换/取消相关的跳变。** 建议新增：
   - `H-SWITCH`：旧/新 taskId 判定 + 切换决策 + 后续动作（cancel / sleep / 直接启动）
   - `H-CANCEL`：cancel 发起方 + 目标（taskId/会话）+ 被调方返回码 + **收敛证据**（Master 回 IDLE / TransferState 0）。只有「返回成功」不等于「已取消」，与 R-GAP-02 的「Accept≠开刷」对称
   - `H-TIMER`：策略计时器（如 60s sleep）的开始/结束，以及窗口内排队的事件数
2. **公共字段缺「状态坐标系」。** 本案的关键在 UCM 内部「VP 传输态 vs SWP 传输态」，规格 §1 拓扑只有模块，没有状态。建议加一个附录码表（只登记日志里出现过的名称，不定义语义）：OTAM OSM 状态名、UCM ST 状态类名、CampaignState 数值与 CSM 名称的共现关系、TransferState
3. **偏离集缺 5 类：**
   - `D-NOCONVERGE`：命令被接受，但目标状态在 T 内没有出现（本案核心）
   - `D-STUCK-WAIT`：调用方轮询某个状态，N 次 / T 秒都没有超时收尾
   - `D-STALE-CMD`：为旧任务/旧会话发出的命令，执行时打在新任务上（需要关联字段才能确认）
   - `D-RETMASK`：调用方日志写「成功」，被调方返回错误码（A6）
   - `D-QUEUE-BURST`：计时/休眠窗口内积压的事件集中出队
4. **闸门缺 3 条：**
   - `R-GAP-13`：命令没有 taskId/会话关联时，靠时序归因到某个触发点，要求同文件 ≥2 次重复、时差一致；最高 MED
   - `R-GAP-14`：「T 分钟内没有观测到超时」只能写成「≥T 没有超时」，禁止写「没有超时机制」
   - `R-GAP-15`：客户描述中的状态名必须映射到日志里的状态名；映射不上或更细时要显式改写（B2）
5. **K 维定义太宽。** 「≥2 模块同向」在本案会虚高：OTDA 轮询和 CSM 通知读的都是 UCM 自报的状态，属于回声，不是独立证据。建议改成「≥2 **独立观测源**」，被动转述同一状态的不算
6. **§2.4 基线包是固定的 FA 优先。** 本案 P0 应该是 OTAM + UCM Master，FA 只是旁证。建议改成「按涉及的跳变确定 P0」：切任务/取消类 → OTAM + Master 为 P0
7. **缺少契约登记位。** 「cancel 返回成功 ⇒ Master 必须在 T 内回 IDLE」这条契约，规格里没有，本案也**不能自己定**。建议在规格中增加「待确认契约」清单，由 Master 负责人给出 T 和适用状态集合；没确认之前，偏离只按「偏离同文件对照」处理，不按「违约」处理
8. **竞态类推断缺规则。** 建议：要断言「A/B 两路径竞态」，需要两条路径在同一时钟下的时间戳 + 两者之间没有同步日志；不看源码时最高 MED
