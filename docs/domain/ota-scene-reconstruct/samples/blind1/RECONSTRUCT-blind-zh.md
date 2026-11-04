# 盲样场景还原：4 份 DLT 日志（无问题描述）

> 规格：`ota-docs/arch/OTA-SCENE-RECONSTRUCT-SPEC-v1.md`（v1）
> 输入：L1 = CSM，L2 = FAS（FlashingAdapter），L3 = OTDA/OTAM，L4 = UCMM（UcmMaster）
> 证据源：用自写的 verbose DLT 解析器（`dltparse.py`）解出的 `full/L*.txt`（0 解析错误）。引用格式为「存储时间 Z / uptime 秒 / pid」。
> 时间：全文使用 DLT 存储头 UTC（Z）。不推断车端本地时区（OTAM 自己也打印了 `getTimeZone Unable to open /etc/timezone … rawOffset 0`）。需要对照用户时区时，减 6 小时即为 America/Ojinaga（UTC-6）。

---

## 0. 观测质量（先于一切结论）

| 项 | 事实 | 影响 |
|---|---|---|
| 抽取有损 | 原始 `*.timeline.txt` / `*.strings.txt` 丢了数值参数和中文，首字符是长度字节 | 不能直接作为证据。已改用自写解析器 |
| **D-CLOCK：存储时间按 flush 量化** | 一批 1–2 s 的真实事件会被打上相隔 µs 的存储时间。例如 10:38:54.0716–.0722 这 0.6 ms 存储时间里，uptime 实际是 30460.86→30462.60。OTAM 每秒一次的「巡检」在存储时间上两两成对、间隔约 2 s | 时长和先后**一律用 uptime（tmsp）**。存储时间只用来定位到分钟级。按 §5.3，凡是只靠存储时间的结论，C 降一档 |
| 时钟一致性 | uptime 是每块 ECU 一个时钟，4 个模块共用。OTAM 的 `巡检时间 1793170246` = 2026-10-28 06:50:46Z，存储时间是 06:50:48Z，相差约 2 s | 跨模块对齐可信（HIGH） |
| 覆盖 | CSM、FAS、UCM 覆盖 10-22 → 10-29。**OTAM 只从 2026-10-28 06:50:48Z 开始**有日志 | 四模块重叠窗口为 10-28 06:50Z → 10-29 04:21Z。10-22～10-27 缺 OTAM 和云端，属于 R-GAP-01/09 |
| ECU 启动（uptime 归零） | 10-22 01:49、10-22 11:41、10-26 02:37、10-28 02:11、10-29 04:01 | 启动段内日志连续，未见丢段 |
| 进程重启（uptime 连续、pid 变） | CSM、FAS、UCM **成组**重启（几秒内同时换 pid）：10-28 03:38、03:40、04:00、04:03、04:05、04:19、04:42、05:04、08:06、09:24、10:40:39、10:42:43、10:44:27、10:56:00。退出前都有有序关闭的痕迹，例如 `StopOffer`、`FA Terminate`、`Report kTerminating`；OTAM 在 10:40、10:42、10:44 打印 `startPollingCheck kill 15退出`（SIGTERM） | 谁发起的重启（人工、部署脚本还是 EM）**N/A**：没有进程管理器日志 |
| 环境 | `LAB: VIN from OTA_LAB_VIN`（14 次）；`Test mode resize mock data length: 6532`（11 次）；每次启动都有 `Server endpoint creation failed (3)` / `acceptor bind: Cannot assign requested address` | **这是实验台架，测试模式用 mock 数据**，不是实车（H-VEH） |

---

## 1. Campaign / taskId 总表（按 R-GAP-12 分开，不混算）

### 1.1 10-28 有 OTAM 的窗口

| taskId | 开始（Z） | 结束（Z） | 结局 | 备注 |
|---|---|---|---|---|
| 1136 | 08:07:17 | 09:20:22 | **云端失效**：`down_error_code: 2001` → `处理云端2001错误码` → `Install_Task_Invalid` → `推送过期任务指令 isUpdate 2` | UCM 在 `WaitForTrueRes` 等了约 73 min（08:07:40→09:20:21），一直没收到 `UpdateMode Setter installType 1`。UCM 端：`SetDisableCampaign CancelFailed` → `Rollout Step index: 1 begin, fail` → `Campaign failed` → IDLE |
| 1138 | 09:25:55 | 09:29:01 | 成功（`installResult` 原样：先 3 后 0） | 完整走到 PROCESSING |
| **1139** | 09:35:04 | 被取代（10:45 以后） | **主故障**：SW 传输停住约 63 min，OTAM 重启后才续传完；接着连续 3 次成组重启，一直停在等审批 | 见 §2 |
| 1141 | 10:45:31 | 10:48:32 | 成功（`installResult 0`，进度 50→100） | |
| 1142 | 10:48:44 | 10:56:00（重启） | **用户/IDC 取消**：`UpdateMode Setter … installType 5` → `收到IDC取消升级` → `Install_Canceled_Can_ReInstall` | UCM 从 10:49:07 起 `WaitForTrueRes`，10:56:00 被成组重启打断（`need exit`），重启后回到 IDLE |
| 1143 | 10:56:39 | 11:00:02 | 成功 | |
| 1144 | 11:28:44 | 11:31:56 | 成功 | |
| 1149 | 11:39:25 | 11:42:33 | 成功 | 10-29 04:01 启动后仍保留，`isUpdate 0`，UCM IDLE |

10-28 03:38～05:05（OTAM 日志还没开始）：UCM 每个周期都是 VP→SW transferring 起步，还没到 PROCESSING 就被成组重启打断（`need exit`）。

### 1.2 10-22 ～ 10-27（没有 OTAM，只有 UCM/FAS/CSM，taskId 不可见）

| 时间段 | 模式 | 证据 |
|---|---|---|
| 10-22 03:05 → 10-23 14:00，加上 10-26 06:50（共 14 次） | **FA 配置文件/密钥失败 → 传输失败** | FAS：`GetConfigFileKey: ReadKeyFromFile failed` → `TransferConfigFileToFirware failed!result = N` → `TransferData failed, exec snapshot`；UCM：`Transfer of software package … failed`（每次 4 条）→ `SetDisableCampaign CancelFailed` → `Campaign failed`。10-23 另有 `SaveKeyToEncryptStorage … Failed to save the key`、`解析SWPKG_MANIFEST文件异常` |
| 10-23 14:07、10-26 06:56 | **激活后校验失败** | FAS `Finish error: 130 , Unknown error.` → UCM `Finish Failed in ActivationStep::Verify()` / `ExecuteFinish failed`，`CampaignFailure: 1`（数值原样引用） |
| 10-27 02:01 起 | 成功为主 | 走到 VEHICLECHECKING，`CampaignFailure: 0`。中间穿插 `need exit` 重启 |
| CSM 10-22/23 | 高压控制失败 | `上高压失败` / `下高压失败`、`连续N次设置高压状态失败`、`DOWNLOAD_ENVIRONMENT_MONITOR:CancelHighVoltage`。和上面的失败同一时段（台架没有真实高压） |

这段时间呈「先失败、后成功」的趋势，**像是台架联调或修复的过程**（推断，LOW：没有变更记录）。

---

## 2. 主故事：taskId 1139 的 SW 传输停顿

时间线（uptime 秒 / 存储时间 Z）：

1. 26631 / 09:35:04：OTAM 看到 `旧的taskId 1138 新的taskID 1139`。取消上一个车辆包时打出 `调用Cancel失败 3` + `ErrorCode: kNetworkBindingFailure`，**紧接着下一行**又打出 `取消车辆包调用UcmMaster->cancel接口成功`。
2. 约 26641 / 09:35:14：车辆包传输成功；UCM 进入 SOFTWAREPACKAGE_TRANSFERRING；OTAM `UcmInteractive::TransferData(blocksSent) 1`（车辆包）。
3. 26647.27 / 09:35:20：OTAM 打出 `transfterSWData begain` → `curId.size() is valid !!` → `[downloadT] Call / Call结束 / Post ResponseCode: 200` → `Test mode resize mock data length: 6532` → 车辆状态上报成功 → `downlinkSign pass before calc`。FAS 收到 `TransferStart`，大小 6532，state 0。
4. **26647.34 → 30410.38（约 62.7 min）：OTAM 不再打出任何传输相关日志**。主线程的 1 Hz「巡检」没断，进程活着。UCM 留在 SW transferring，FAS 等 TransferData；三方都**没有超时**。CSM 留在 `DownloadEnvironmentMonitor`，`pollingCycle 86400`。
5. 30410.38 / 10:38:01.92：OTAM（pid 55383）最后一行 `[pauseT] 状态线程结束！！`，然后退出。**没有** `kill 15退出`（10:40/10:42/10:44 那几次 OTAM 退出都有这一行）。10:38:07 UCM/FAS/CSM 看到 `connection_reset`。
6. 10:38:20：**只有 OTAM** 重启（pid 36554），从持久化状态 `otamaster_downloadst` 断点续传：`bContinuously: True`、`curId.size() is't valid`。30461.04 发出 `TransferData(blocksSent) 1`，**约 0.4 s 内**传完。FAS 对 0x16E2 的 UDS 序列完成：10 03 / 27 / 38 / 37 / TesterPresent。F189 响应 `8775CRD000 S.A00`，manifest 是 `0100000000 S.219`。10:39:02 `软件包传输成功` → InstallTrigger；UCM 10:39:01 step0 结束 → `WaitForTrueRes`。
7. 10:40:39、10:42:43、10:44:27：CSM、FAS、UCM、OTAM 成组 SIGTERM 重启。UCM 每次打出 `StartUpdateCampaign failed … need exit`。重启后 1139 以 `旧的taskId: 0 新的taskID 1139` 重新进入，传输都正常（约 0.15 s），走到 `首次设置升级指令 installType 6`，但始终没有收到 `Setter installType 1`。10:45:31 被 1141 取代。

**关键对照（同一程序、同一 6532 字节 mock 包，11 次 SW 传输）：**
其余 10 次在 `Test mode resize mock data` 之后 **0.07–0.15 s** 内都出现 `UcmInteractive::TransferData(blocksSent) 1`，随后是 FA 状态回调和 `传输成功`。唯独 09:35:20 这一次，日志序列和成功样本逐行一致，**到 `downlinkSign pass before calc` 后就断了**，缺的那一步是「OTAM 调 UCM TransferData」。停顿点在 OTAM 进程内部，在 mock 数据准备完、调用 TransferData 之前。UCM/FAS 只是被动等待。

---

## A. 硬事实（日志原文可直接核对）

- A1 1139 的 SW 传输：`transfterSWData begain`（26647.27）之后，到 OTAM 退出（30410.38）为止，没有 `TransferData(blocksSent) 1`。另外 10 次 SW 传输里都有这一行，间隔 ≤ 0.15 s。
- A2 停顿期间 OTAM 1 Hz 巡检连续，进程存活；UCM/FAS 没有超时日志。
- A3 OTAM pid 55383 退出时没有 `kill 15退出`，其他 3 次 OTAM 退出都有这一行。重启后断点续传约 0.4 s 内成功。
- A4 OTAM 在 10-28 共 12 次打出 `调用Cancel失败 3`，**每次**下一行都是 `…cancel接口成功`。UCM 同时刻有 `FlashingAdapter Cancel(): 1` / `CancelCampaign`，说明请求到达了 UCM。
- A5 1136：UCM `WaitForTrueRes` 08:07:40→09:20:21（约 73 min），以云端 `down_error_code: 2001` → `Install_Task_Invalid` 结束。
- A6 1142：IDC 下发 `installType 5` → `收到IDC取消升级` → `Install_Canceled_Can_ReInstall`。UCM 一直 `WaitForTrueRes`，直到 10:56:00 成组重启。
- A7 UCM 每次启动都有：`extract …0_0_…_1_.zip` → `Poco::Exception Failed to extract an archive: I/O error: Bad input stream` → `DeleteTransfer err[kOperationNotPermitted]` → `file not good: …/ifCancel.json` → IDLE。10-26/27/28 各 5/12/12 次。
- A8 FAS 10-28 共 168 次 `IsDiskOtaDirSpaceLack Insufficient directory space, dir = /ota, total 3964313600, used 3280814080, available 478715904`。同一天仍有 5 个 campaign 成功。
- A9 10-22～10-26：14 次 `TransferConfigFileToFirware failed` / `ReadKeyFromFile failed` → `Campaign failed`。2 次 `Finish error: 130` → `ActivationStep::Verify()` 失败。10-27 起出现 `CampaignFailure: 0`。
- A10 台架环境：`OTA_LAB_VIN`、`Test mode resize mock data`、SOME/IP `acceptor bind: Cannot assign requested address`。

## B. 推断（每条带规则号和 E/X/C/K；总等级取最短板 min）

| # | 推断 | 规则 | E | X | C | K | 总 |
|---|---|---|---|---|---|---|---|
| B1 | 本批日志的**主异常**是 1139 的 SW 传输在 OTAM 侧停住约 63 min，原因在 OTAM 内部的「mock 数据准备 → 调 UCM TransferData」之间，UCM/FAS 不是起因 | D-PAIR（begin 无 end）+ D-SILENCE + 10 个同构成功样本作对照 | HIGH | HIGH | MED（用 uptime，跨模块对齐 HIGH；无问题描述，无法确认这就是客户关心的点） | MED（不读源码，不知道该处是锁、回调还是线程等待） | **MED** |
| B2 | 停顿期间链路上**没有任何一层超时兜底**；能解除停顿的只有 OTAM 进程退出 | D-SILENCE + H-PROG 缺失 | HIGH | MED（有可能存在 >63 min 的超时，只是没触发） | HIGH | MED | **MED** |
| B3 | 10:38:01 OTAM 退出不是 SIGTERM 有序退出（没有 `kill 15退出`），可能是 SIGKILL、看门狗或崩溃 | D-REBOOT 归因 | MED（证据是「缺一行」） | LOW（也可能日志没 flush） | MED | LOW | **LOW** |
| B4 | OTAM 的 Cancel 返回值处理有缺陷：`失败 3` 后无条件打印「成功」。是否影响行为不能判断（UCM 实际收到了 cancel） | 矛盾日志 | HIGH | MED | HIGH | LOW（`3`、`kNetworkBindingFailure` 的语义不解释，R-GAP-11） | **LOW** |
| B5 | 1136 是「长时间等用户确认安装 → 云端判任务失效」的正常业务结束，不是故障 | H-END + D-CLOUD | HIGH | MED（`2001` 的语义未知） | MED | LOW | **LOW** |
| B6 | 1142 是 IDC 侧主动取消，`Can_ReInstall` 语义下 UCM 保持等待，不是故障 | H-END | HIGH | MED | HIGH | LOW | **LOW** |
| B7 | 10-28 那一串成组重启（尤其 10:40～10:56 间隔约 2 min）是外部有序操作（人工或脚本），不是 OTA 自身崩溃 | D-REBOOT | HIGH（SIGTERM、kTerminating） | MED | MED | N/A（看不到发起者） | **N/A** |
| B8 | UCM 启动时 `Bad input stream` 解压失败是残留包清理问题，每次都出现，与 1139 停顿**无因果** | D-SKIP（背景噪声）+ 时间不相关 | HIGH | HIGH | HIGH | MED | **MED** |
| B9 | `/ota` 空间告警不是 10-28 失败的原因（同一天成功 5 次） | 反例排除 | HIGH | HIGH | HIGH | MED | **MED** |
| B10 | 10-22～10-26 的失败（配置密钥读写、Finish 130）是另一条独立的台架联调问题，10-27 起已经不再出现 | R-GAP-12 分开 + 趋势 | HIGH | MED | LOW（缺 OTAM 和云端，R-GAP-01/09） | LOW | **LOW** |
| B11 | 场景是实验台架上的测试模式 OTA 冒烟或回归，不是实车用户升级 | H-VEH | HIGH | HIGH | HIGH | MED | **MED** |

## C. 缺口（R-GAP-*）

- R-GAP-01/09：10-28 06:50Z 以前没有 OTAM 日志，也没有任何云端或平台侧日志。
- R-GAP-11：`installType 0/1/5/6`、`isUpdate 0/1/2`、`installResult 3/0`、campaign state 数字、`调用Cancel失败 3`、`2001`、`Finish error 130` 全部原样引用，不解释含义。
- R-GAP-新：没有进程管理器（EM/systemd）日志，所有重启的发起者都无法判断。
- R-GAP-新：OTAM 10:38:01 退出前 6 s 没有任何异常日志，没有 core，也没有 dmesg。
- R-GAP-新：**没有问题描述**，不知道用户关心的是 1139 的卡顿、1136 的失效、1142 的取消，还是 10-22 的失败。
- 日志有损抽取的风险：`timeline` / `strings` 文件不可用，已用全量解码绕过。

## D. 备选解释（针对 B1）

| 备选 | 支持 | 反对 | 现状 |
|---|---|---|---|
| D1 OTAM 内部线程或回调死等（例如等 FA 状态回调、锁、条件变量） | 日志断点固定；断点续传走另一条分支（`bContinuously True` / `curId is't valid`）就立刻成功 | 不读源码无法确认 | 最可能 |
| D2 UCM/FAS 侧没响应 | — | OTAM 根本没发出 TransferData；UCM/FAS 一直在线（取消请求、连接都正常） | 基本排除 |
| D3 日志丢失（其实传了但没记） | — | FAS/UCM 也没有收到任何 TransferData，FA 状态也没变 | 排除 |
| D4 测试模式 mock 路径的竞态 | 11 次中 1 次复现；这次 `bContinuously` 和 `curId` 两行的打印顺序与 1138 不同（成功样本里两种顺序都出现过，所以不构成充分证据） | 样本太少 | 可能，和 D1 不互斥 |

## E. 天花板（§5.4）

- 仅凭日志能到达的上限：**定位到 OTAM 进程内、具体两行日志之间的停顿**，并证明下游无责、全链无超时（MED）。
- 定位到函数或代码行（K 提到 HIGH）需要读 OTAM `transfterSWData` / `downloadT` / `recivedT` 的源码，或者拿到复现时的线程栈。
- 退出原因（B3）需要 EM 日志或 core 才能定论。

---

## 无问题描述时的可达上限

**能说的：**
- 这批日志里「最不正常」的事件是哪个，以及为什么（1139：11 次里唯一一次停顿，持续约 63 min，比基线长 4 个数量级以上）。
- 每个 taskId 的结局，以及正常、取消、失效、失败的分类（数值字段原样引用）。
- 哪些是背景噪声（解压失败、空间告警、bind 失败），并有反例支撑。

**不能说的：**
- 「用户报的就是这个问题」：可能用户关心的是 1136 为什么失效，或者 10-22 的 14 次失败。
- 「这是 bug」：63 min 是不是异常，取决于预期的超时设计；台架测试有可能故意在这一步停住。
- 停顿的触发条件、能否复现、是否只出现在测试 mock 路径。
- 10:38:01 是谁终止了 OTAM，以及 10:40～10:56 那几次成组重启的目的。

**有问题描述后能升级的：** B1 的 C 从 MED 升到 HIGH；B3、B7 可以借助操作记录归因；能确定要不要深入 10-22 那条线。

---

## 对规格的压测（v1 → v2 建议）

**好用的：**
- E/X/C/K 最短板评分，能有效阻止「看起来对」的结论被抬高（B3、B4 被压到 LOW）。
- R-GAP-11 「不解释协议字段」，在这批日志里被频繁触发，起到了约束作用。
- R-GAP-12 / campaign 分开处理，避免把 10-22 的失败和 10-28 的卡顿混为一谈。
- D-PAIR / D-SILENCE 直接命中了主故障。

**缺的：**
1. **H-XFER-SW 传输跳**：v1 的 MSO 没有单独的「SW 包传输」跳，主故障恰好落在这里。建议拆成 TransferStart / TransferData / TransferExit 三个子 MSO。
2. **审批等待和过期跳（H-APPROVAL / H-EXPIRE）**：`WaitForTrueRes`、`installType` 设置、云端失效，在 v1 里没有位置。
3. **D-CLOCK 要包含 flush 量化**：v1 只考虑时钟漂移。实际存储时间可以把 1.7 s 压成 0.6 ms。规格应要求优先使用 uptime，并在报告里声明使用的是哪个时钟。
4. **重启归因规则**：区分 ECU 启动（uptime 归零）、成组重启（多个 pid 同时变）、单进程退出（有没有 SIGTERM 日志）三类，并在没有 EM 日志时默认 K = N/A。
5. **多 campaign 分离步骤**：§6 第一步应先列出 taskId / campaign 总表，再找 D-*。
6. **矛盾日志规则（D-CONTRA）**：同一函数里先打失败后打成功，应单独标注，并禁止采信其中「成功」那一行。
7. **有损抽取门禁**：在 §6 第 0 步验证提取物有没有丢数值和中文，不合格就禁止作为证据。
8. **同构基线对照（D-BASELINE）**：用同一程序的 N 次成功样本逐行对比，找到失败样本的断点。本次最有力的证据就来自这里，v1 没有写。
9. **没有问题描述时的异常判定**：v1 假设有描述。应加「盲样模式」：以样本内基线的倍数判定异常，所有结论的 C 上限为 MED。
10. 附录：协议字段和错误码对照表（v1 已列入下版计划），用来解锁 R-GAP-11 下的 K 维。
