# 禁言请求被当场拒绝，八个件只被接受安装，进度停在 0，日志结束时任务还没有结束记录 · MED

| 键 | 值 |
|---|---|
| taskId / 战役 | 938702029874658304 |
| 时间窗 + 时区依据 | 2026-11-03 08:04:36–08:33:05；日志钟面未标时区。钉住点在窗前 07:52:12 |
| 模式 | 有题 |
| 包内模块 | CCUA 上的 FAS、CSM |

> **人工修正版声明（非 Skill / 非模型重生成）** 仅改正文与附录两处时序图围栏及相关说明/映射；图标签保留 A 中已有函数/日志符号原名，不自造业务名；H1、结论与 A–E 等非图原文未改。

## 正文

### 结论

禁言调用进了刷写进程，不到 1 毫秒就返回忙，并不是一次没有到达的调用。08:33:05 之后八个件的安装接口都接受了，但这个进程没有再把编程请求送到总线上。从 08:33:07 到日志最后一条完整进度回答，进度字段一直是 0，重试次数也是 0，文件结束时还没有任务结束记录。

### 关键时间线

- 07:49:59，FAS 与 CSM 一起换了进程号，uptime 回到约 10 秒。之后到 09:06:15，两边的 uptime 都没有再回绕。
- 07:51:11，FAS 向 `0x1019` 发送 `22 f1 89`。约 3.5 秒后日志写下通信失败，并拆掉该地址的命令对象，这次发送没有配对的回调返回。
- 07:51:53，同一进程再向 `0x1019` 发送 `22 f1 87`，约 3.5 秒后同样写下通信失败。
- 07:52:12，`0x1019` 的两条正响应到达，回调进入后再也没有退出。从这之后到文件结束，FAS 没有新的诊断发送。这一刻在客户窗口开始前约 12 分钟。
- 08:02:13，任务 `938702029874658304` 的初始化返回成功。08:03:29 的诊断数据调用没有返回；08:04:30 的下一次同类调用立刻返回忙。
- 08:04:36，模式进度回答是 100，同时默认会话调用发出后没有结果。这是客户窗口的起点，它还不是刷写进度。
- 08:11:38、08:18:42、08:26:02、08:33:05，四次禁言都在 1 毫秒内返回忙。08:04:36 的默认会话，以及其后三次紧跟禁言的默认会话，到下一次禁言都按 uptime 隔了约 422 秒，而这四次默认会话都没有返回。
- 08:33:05.904 起约 0.36 秒内，八次安装都返回成功。随后只有回调注册，没有编程发送。
- 08:33:07.956 至 09:06:15.428，7209 条进度回答都是进度 0。同窗 CSM 仍能完成自己的诊断收发。文件在 09:06:15.444 的下一次查询中途结束。

### 要点时序图

窗内禁言被当场拒绝，安装没有把编程请求送上总线，进度停在 0；另一进程的诊断仍有来回。

```mermaid
sequenceDiagram
participant FAS
participant CSM
Note over FAS: 07:52:12 ParseUds0x22Response callback in 后未见 callback out；此后无 RequestMessage/SendData（A4）
Note over FAS: 08:11:38 SetSilenceDiagData 返回 Server is busy（A10）
Note over CSM: 08:33:01 诊断有收发；ParseUds0x22Response callback in/out 成对；独立对照，非 FAS 调用（A14）
Note over FAS: 08:33:05 SetSilenceDiagData 返回 Server is busy（A10）
Note over FAS: 08:33:05 install ×8 返回 code 0；注册回调后未见 SendData（A11）
Note over FAS: 08:33:07 起至日志末尾 getUpdateProgress progress 0（A12）
```

### 依据

四次禁言的错误文本都是忙，调用和返回落在同一个 uptime 刻度里，所以拒绝发生在进程内（A10）。08:04:30 的另一次诊断数据调用也是同样的忙文本（A8）。八次安装的返回码都是 0，而 07:52:12 之后该进程的发送计数是 0（A4、A11）。进度查询在同一任务上重复给出进度 0，进程内另一处日志同时写着找不到这些件的进度记录（A12）。CSM 在 08:33:01 对 `0x0761` 的一次读取有请求、有正响应、回调也成对返回（A14）。

### 还不确定

外部调用方是否把忙当成失败，以及它为什么仍继续安装，这包里没有调用方自己的日志。07:52:12 那个回调停在内部的方式，日志只显示进了没有出。八个件的软件版本有没有变化，目标件侧没有记录。09:06:15 之后任务还会不会结束，文件已经截断。禁言请求里的 `COMM` 值，以及早前一次返回体里的 `Result` 值，日志没有给出含义。

### 下一步

先补这一个 taskId 的车外调用方日志，用来看忙返回之后谁决定继续安装。再补 08:03:28 日志里点名的那份抓包，或这八个件自己的记录，用来确认总线上没有编程会话。最后要回调线程在 07:52:12 之后的栈，或一条迟到的回调退出，用来区分它是停在函数里，还是另有一把锁。

## 附录

## 路径（期望 vs 观测）

期望是禁言与默认会话都有返回，安装被接受并且总线上出现编程请求，进度离开 0 或进入失败终态。窗前那次未闭合回调写在最后，它不在客户窗口内，但是窗口内不再发送的起点。

```diff
  initialize 与 checkUpdateCondition 返回 code 0
  setUpdateMode 返回 code 0
  08:04:36 getUpdateModeProgress 的 progress 为 100
- H-MUTE SetSilenceDiagData 返回结果体
+ 四次 SetSilenceDiagData 在 1 毫秒内返回 Server is busy（D-BUSY）
- H-SESS SetDefaultSessionDiagData 返回
+ 四次 SetDefaultSessionDiagData 只有调用和注册，没有返回（D-PAIR）
  H-INSTALL install 返回 code 0 Success
- H-INSTALL 总线上出现编程请求
+ 八次 install 之后没有 RequestMessage 或 SendData（D-SILENCE）
+ 禁言已经返回 busy，安装调用仍然出现（D-SKIP）
- H-PROG 进度离开 0，或给出失败终态
+ 7209 条 getUpdateProgress 的 progress 为 0（D-PROG0）
- H-END 出现 Finish 或 Activate 完成记录
+ 到文件末尾心跳仍在，没有结束记录（D-PROG0）
  H-BUS-ALIVE CSM 同窗诊断收发闭合
+ 07:52:12 callback in 没有 callback out，其后 FAS 不再发 UDS（D-PAIR）
```

## A 硬事实

```text
FAS pid 1816
  UDSI 0x1019 callback in，没有 callback out（A4）
  HWUM SetUDSData / SetDefaultSessionDiagData 没有返回（A8、A10）
  HWUM SetSilenceDiagData 返回 Server is busy（A10）
  HWIM install 返回 code 0，之后没有 SendData（A11）
  HWIM getUpdateProgress 的 progress 为 0（A12）
```

A1. 2026-11-03 07:49:59.557，FAS pid 从 1815 变为 1816，uptime 9.8949。同秒 CSM pid 变为 1803，uptime 9.6707。FAS 最后一条在 09:06:15.444215，uptime 4586.5131。这两段 uptime 中间没有再跌回个位数。更早的多次进程号变化都在 07:49 之前。

A2. 索引 115291，07:51:11.178032，FAS pid 1816 向 `0x1019` 发送 `22 f1 89`，随后 SendData success。索引 115296，07:51:14.678974，`0X22F189 communication failed`。索引 115297，同刻 `~UdsCommandManager target_address: 0x1019`。这两条之间没有该响应的 callback in 或 callback out。uptime 从 81.5046 到 85.0050，间隔 3.500 秒。

A3. 索引 115462，07:51:53.001019，向 `0x1019` 发送 `22 f1 87` 并 SendData success。索引 115467，07:51:56.502289，`0X22F187 communication failed`。索引 115468，同刻拆掉 `0x1019` 的命令对象。

A4. 索引 115490，07:52:12.249922，收到 `sa 0x1019`、长度 20、载荷 `62 f1 89`。索引 115491，07:52:12.249994，收到长度 17、载荷 `62 f1 87`。索引 115492，07:52:12.250026，`ParseUds0x22Response sa: 0x1019 callback in`。此后到文件末尾，FAS pid 1816 没有 callback out，也没有新的 RequestMessage 或 SendData。最后一条 RequestMessage 是索引 115484，07:52:08.891240，目标 `0x0634`。索引 115496 在 07:52:12.393 注册了 `0x067c` 的回调，但没有对应发送。

A5. `getInventoryResult` 的返回体写着 `code` 51、`Collect ECU information failed!`。采样点：07:51:50.256（该接口的 state 字段为 1）、07:51:55.343（state 1）、07:52:00.353（state 0）、07:52:10.494（state 1）、07:52:15.609（state 1）。这里的 state 只属于库存结果，不拿去读进度接口。

A6. 索引 115849，08:02:13.203534，`initialize` 请求 taskId `938702029874658304`。索引 115850 的返回是 `code` 0、`Success.`

A7. 08:03:00.983328 调用 `checkUpdateCondition`，同 taskId。返回体是 `code` 0、`Success.` 请求行被查看器标成过长截断，截断后的半句不引用。

A8. 索引 115862，08:03:29.750418，`SetUDSData` 调用，`COMM` 为 `"1"`，列表含 `0x1019` 等地址。索引 115864 注册 `ta 0x0000` 的负响应回调。文件中其后没有 `SetUDSDataRes`。索引 115865，08:04:30.957230，再次调用。索引 115867，08:04:30.957668，`Server is busy!!!`。uptime 从 820.0992 到 881.2923，间隔 61.193 秒；第二次调用到错误行小于 1 毫秒。

A9. 08:04:34.642070，`setUpdateMode` 返回 `code` 0、`Success.`，taskId 同上。索引 115874，08:04:36.720105，`getUpdateModeProgress` 为 `state` 0、`progress` 100、`code` 0、`Success.`

A10. 索引 115875，08:04:36.746244，`SetDefaultSessionDiagData`，`COMM` 为空串。索引 115877 注册 `0x10` 回调，目标 `0x0000`。其后三次同类调用在 08:11:39.952659、08:19:00.510700、08:26:03.694961。四次都没有 `DefaultSessionDiagDataRes`。四次 `SetSilenceDiagData`：08:11:38.946833 至 08:11:38.947134，`COMM` `"00"`，索引 116006 为 `Server is busy!!!`；08:18:42.126154 至 08:18:42.126401，`COMM` `"00"`；08:26:02.687807 至 08:26:02.688110，`COMM` `"03"`；索引 116406 至 116408，08:33:05.834368 至 08:33:05.834832，`COMM` `"03"`。四次错误行都在调用后 1 毫秒内。按 uptime，每次默认会话调用到下一次禁言的间隔为 422.209、422.203、422.190、422.149 秒。

A11. 索引 116411，08:33:05.856579，`getUpdateMode` 为 `mode` 1、`code` 0、`Success.` 08:33:05.904046 至 08:33:06.259，八次 `install`，taskId 同上，节点 1893、1594、1659、1595、1586、1818、1828、1857，对应 `0x0765`、`0x063A`、`0x067B`、`0x063B`、`0x0632`、`0x071A`、`0x0724`、`0x0741`。八次 `InstallRes` 的 `code` 都是 0。每次旁边有 `flashTimeout` 900000。索引 116422 注册 `0x0765` 的 `0x10` 回调。从 A4 所述时刻起没有 SendData。第一次安装距最后一次忙返回约 70 毫秒（uptime 2596.2234 到 2596.2932）。

A12. 索引 116475，08:33:07.956647，FAS 内上下文 OTAM：`can't find ecu_id: 0X632`。索引 116476，08:33:07.956977，`getUpdateProgress` 对节点 1586 返回 `state` 1、`retriedTimes` 0、`serviceErrorCode` 0、`progress` 0、`code` 0、`Success.` 同一形状的件状态行共 7209 条，时间直到索引 146285，09:06:15.428152，任务都是 `938702029874658304`，八个节点的进度全是 0。`can't find ecu_id` 共 7210 条，地址为 `0X632`、`0X741`、`0X63B`、`0X67B`、`0X71A`、`0X63A`、`0X724`、`0X765`。文件最后三行是索引 146286–146288，09:06:15.444，下一次查询只写到找不到 `0X741`，没有返回体。

A13. `heartBeat` 日志带 `timeOutDuration` 1800000。08:33:05 之后到 09:06:15.183325 共 198 次调用。07:45 之后没有 `ExecuteFinish`、`Activate is finished` 或 `ProcessSwpkg` 行。

A14. CSM pid 1803，索引 41502–41507，08:33:01.628501 至 08:33:01.662381：向 `0x0761` 发送 `22 14 03`，收到 `62 14 03`，`ParseUds0x22Response` 先 callback in 再 callback out。08:04:36 至 09:06 之间，CSM 的 SendData success 与 callback out 各 248 次。

A15. 对照，同一 pid、同一地址、窗前：索引 115283，07:51:11.135026，向 `0x1019` 发送 `22 f1 87`。索引 115286–115287，07:51:11.176537 至 07:51:11.176574，callback in 后立刻 callback out。uptime 间隔约 41.5 毫秒。

A16. 对照，更早一次进程：07:11:08.525702，pid 1834 调用 `SetSilenceDiagData`，`COMM` `"00"`。07:11:12.029166 返回体为 `ECUIDList` 空、`Result` 1。返回前后有发往 `0x07df` 的发送。`Result` 的含义日志没有写。

A17. 对照：07:52:12 之前，pid 1815 的 6 次 `install` 和 pid 1834 的 3 次 `install`，每一次后面都有载荷以 `10` 开头的 SendData。07:52:12 之后的 8 次没有。

### 时序（完整）

省略历史对照 A15、A16、A17。

```mermaid
sequenceDiagram
participant FAS
participant CSM
Note over FAS,CSM: 07:49:59 pid/uptime 成组换进程，其后 uptime 未回绕（A1）
Note over FAS: 07:51:11 SendData success（22 f1 89）后约 3.5s 记 communication failed（A2）
Note over FAS: 07:51:50–07:52:15 getInventoryResult 多次返回 code 51（多个离散记录，与诊断时段重叠）（A5）
Note over FAS: 07:51:53 SendData success（22 f1 87）后约 3.5s 记 communication failed（A3）
Note over FAS: 07:52:12 收到正响应；ParseUds0x22Response callback in 后未见 callback out（A4）
Note over FAS: 此后到文件结束无新的 RequestMessage 或 SendData（A4）
Note over FAS: 08:02:13 initialize 返回 Success（A6）
Note over FAS: 08:03:00 checkUpdateCondition 返回 Success（A7）
Note over FAS: 08:03:29 SetUDSData 进入并注册回调，没有返回（A8）
Note over FAS: 08:04:30 再次 SetUDSData，Server is busy（A8）
Note over FAS: 08:04:36 getUpdateModeProgress progress 100（非刷写进度）（A9）
Note over FAS: 08:04:36 SetDefaultSessionDiagData 后只见回调注册，没有返回（A10）
Note over FAS: 08:11:38 SetSilenceDiagData COMM 00，Server is busy（A10）
Note over FAS: 08:18:42 SetSilenceDiagData COMM 00，Server is busy（A10）
Note over FAS: 08:26:02 SetSilenceDiagData COMM 03，Server is busy（A10）
Note over CSM: 08:33:01 对 0x0761 诊断有收发；ParseUds0x22Response callback in/out 成对；独立对照，非 FAS 调用（A14）
Note over FAS: 08:33:05 SetSilenceDiagData COMM 03，Server is busy（A10）
Note over FAS: 08:33:05 getUpdateMode mode 1；install ×8 返回 code 0（A11）
Note over FAS: 08:33:05 注册 0x10 回调后未见 SendData（A11）
Note over FAS: 08:33:07 起 getUpdateProgress progress 0 与 can't find ecu_id 同窗（A12）
Note over FAS: 到 09:06:15.428 共 7209 条 progress 0；heartBeat 仍在；未见 ExecuteFinish/Activate is finished/ProcessSwpkg（A12、A13）
```

## B 推断

| 推断 | 规则 | 证据 | E | X | C | K | 档 |
|---|---|---|---|---|---|---|---|
| 禁言函数被调用并且当场拒绝。拒绝文本是 busy，不是无路由、也不是超时无正文 | R-GAP-03，D-BUSY，H-MUTE | A10、A8 | HIGH | HIGH | MED | MED | MED |
| 07:52:12 的回调没有完成，其后该进程的诊断发送停止。停住的方式不单指某一种锁 | R-GAP-06，D-PAIR | A4、A15 | HIGH | HIGH | MED | MED | MED |
| 忙标记更像被这条未退出的回调占住。仍可能是未返回的 SetUDSData 或默认会话占住 | R-GAP-06，D-BUSY，D-PAIR | A4、A8、A10 | MED | MED | MED | MED | MED |
| 八次安装只是接口接受，编程请求没有发出，不能据此说件已经刷完 | R-GAP-02，D-SILENCE，H-INSTALL | A11、A4、A17 | HIGH | HIGH | MED | MED | MED |
| 禁言返回忙之后，安装调用仍然出现。谁做的这个决定，日志里没有调用方策略 | R-GAP-01，D-SKIP | A10、A11 | MED | MED | MED | MED | MED |
| 到 09:06:15.428，进度仍为 0，重试仍为 0，窗口内没有看到刷写超时日志。这不等于产品没有超时 | R-GAP-14，D-PROG0，H-PROG | A11、A12、A13 | HIGH | MED | MED | MED | MED |
| 不是整车诊断传输全灭。FAS 停发的同时，CSM 仍能收发 | R-GAP-05，H-BUS-ALIVE | A4、A14 | HIGH | HIGH | MED | HIGH | MED |
| 任务在文件覆盖范围内没有结束记录。文件在下一次查询中途停下，不能说此后永远不结束 | D-PROG0，H-END | A12、A13 | MED | MED | MED | MED | MED |
| 07:49:59 的成组换进程是窗口前的背景，不是窗口内把任务打断的复位 | R-GAP-12 | A1、A4 | HIGH | HIGH | MED | MED | MED |

竞争说明：忙的占有者还有未返回的 SetUDSData 和四次默认会话。进度停住之后，捕获截断也留着「文件外才结束」这条可能。调用方继续安装，既可能是它看到失败仍继续，也可能是它的规则本来允许继续。

`COMM`、`Result`、库存 state 与进度 state 不互译。给这些数字另加含义的推断不做。

## C 缺口

导入文件是两段拼接：约前 46018 行是 CSM，从 2026-11-02 10:57:25 到 11-03 上午；其后是 FAS，从 11-03 06:47:02 到 09:06:15。各段内部按时间单调，只有 FAS 在 09:05:38 有一次约 10 毫秒的钟面回跳，同时 uptime 仍向前。跨进程顺序用的是同一 ECU 的日志钟面。按观测质量，全案对照维降一档。时长用 uptime，与钟面在本次用到的间隔上一致。

文件末尾截在索引 146288，最后一次进度查询没有返回体。另有 28 处查看器过长截断。被截断的请求尾巴不进入硬事实。

包内没有车外 OTA Master 或 OtaClient 进程。FAS 里的 OTAM 上下文是同一 pid 1816 的进度记录读取，不代替调用方策略。因此不能把重试间隔写成调用方的超时配置，也不能说明为何忙之后仍安装。

没有目标件日志，没有导入那份 08:03:28 记下来的 pcap（日志只写出路径 `/log/CCUA/app/FAS_02136_20261103_080328.pcap`）。没有车速、档位或电源信号被用在这次失败上。07:52:15 到 08:02:13 之间的库存结果没有逐条点完，所以不把 code 51 写成一直持续到新任务。

没有 callback out，也没有线程栈，所以不把停住写成死锁、空转或某一种锁。

## D 备选场景

「服务不通」与这包不符：四次禁言和一次诊断数据调用都在 1 毫秒内返回了忙文本（A8、A10）。

还开着的两种读法，都不超过 MED：

```text
进度停在 0，安装没有上总线
├── 07:52:12 的回调没有退出，之后的诊断发送都停了（A4）
└── 未返回的 SetUDSData 或默认会话自己占着忙，回调停滞是并行现象（A8、A10）
忙之后仍然出现安装调用
├── 调用方收到拒绝后仍继续
└── 调用方的规则本来就允许继续，这包看不到该规则
```

## E 天花板

| 范围 | 档 |
|---|---|
| 模块内 | MED |
| 跨模块 | MED |
| 整车 | LOW |

### 旁注

首句覆盖的是 FAS 上能闭合的局面：忙拒绝、安装未上总线、进度停在 0、文件结束前没有结束记录。模块内短板停在 MED，因为忙文本和进度回答都来自同一个 FAS 进程，回调停滞也只有这一处日志。跨模块同样是 MED：调用方不在包内，CSM 只能排除「整车诊断全灭」，不能替调用方决定。整车再低一档，因为没有目标件，也没有把车况信号接到这次失败上。

同文件里，07:51:11 的回调能成对返回，07:11 的禁言有返回体，更早的安装后面有会话发送。对照本来可以更高。文件是两段拼接并且末尾截断，对照维统一降一档，所以没有一条推断高于首句。

任务表，不跨战役相减：

| taskId | 窗口 | 这包里看到的结局 | 谁看见 |
|---|---|---|---|
| 938683028373109760 | 06:47:02–07:33:58 | 出现过安装、激活和收尾查询；不并进本次 | FAS |
| 938702029874658304 | 08:02:13–09:06:15 | 初始化成功；禁言为忙；八次安装被接受；进度保持 0；文件结束时无结束记录 | FAS。CSM 只提供同窗诊断对照 |

要点图是完整图的子集。两图泳道只保留项目组件 FAS 与 CSM；原 HWUM/UDSI/HWIM/FASotam 观察已收进 FAS 的 Note，未再画成泳道或父自调用箭头。图标签保留 A 中已有函数/日志符号原名。08:18 与 08:26 的两次 SetSilenceDiagData 忙拒绝留在完整图，没有画进要点图。A14 的 CSM 诊断收发与 ParseUds0x22Response callback in/out 成对按 08:33:01 排在 08:33:05 之前，图中标明同窗独立对照，不是 FAS 到 CSM 的调用；ParseUds0x22Response 不表示它负责发送。

## 下一包

1. 同一 taskId 的车外 OTA Master / OtaClient。它能打开的结论是：调用方是否收到忙，以及忙之后仍调用安装是规则还是漏判。没有它，就不能写调用方策略。
2. 日志点名的 `/log/CCUA/app/FAS_02136_20261103_080328.pcap`，或诊断代理。它能打开的结论是：07:52:12 之后总线上是否真的没有编程请求。没有它，进程内无发送仍只是这一进程的观察。
3. 八个节点在目标件上的版本读取。它能打开的结论是：件是否仍是旧版本。只有安装接受，不能下这个结论。
4. 07:52:12 之后 UDSI 回调线程的栈，或一条 callback out。它能打开的结论是：停住的方式。现在只能说回调进入后没有退出，发送也停止了。
5. 刷写进度的落盘记录。它能对照「找不到 ecu_id」是记录没写，还是写了但键不一致。

## 附录补注：时序参与方身份与观察映射（人工修正）

本表只服务两张时序图的泳道归一与标签追溯，不新增事实，不改 A1–A17 原文（含其中「采样点」字样）。

| 原图名称 | 类型 | 归入父组件 | 本包证据 | 对应 A |
|----------|------|------------|----------|--------|
| HWUM | 报告上下文名；是否独立子组件未知 | FAS | 与 FAS 同包叙述；禁言/会话调用写在 FAS 进程观察里 | A8、A10 |
| UDSI | 报告上下文名；另有样本 CTID 线索，仍未知是否独立子组件 | FAS | 诊断收发/回调写在 FAS 进程观察里；**不能**仅凭 CTID 立泳道 | A2、A3、A4、A11 |
| HWIM | 报告上下文名；是否独立子组件未知 | FAS | 库存/初始化/安装/进度写在 FAS 进程观察里 | A5、A6、A9、A11、A12 |
| FASotam | **报告别名**（进度上下文），不是已证实的 CTID 原字符串，也**不是**车外 OTA Master / OtaClient | FAS | 同 pid 进度读取上下文（见 C 缺口原文） | A12 |
| FAS | 项目组件（§1 拓扑 FA/FAS） | FAS | 包内模块表写明 CCUA 上的 FAS | A1–A13 |
| CSM | 项目组件 | CSM | 包内模块表；A14 同窗对照 | A1、A14 |

观察归并（完整图覆盖 A1–A14；要点图为真子集 A4/A10/A11/A12/A14；标签用 A 中原函数/日志符号）：

| A | 完整图 | 要点图 | 标签所用原名/短语 |
|---|--------|--------|-------------------|
| A1 | 有 | 无 | pid/uptime（无函数名） |
| A2 | 有 | 无 | SendData success；communication failed |
| A3 | 有 | 无 | SendData success；communication failed |
| A4 | 有 | 有 | ParseUds0x22Response；callback in/out；RequestMessage；SendData |
| A5 | 有 | 无 | getInventoryResult；code 51；07:51:50–07:52:15 多个离散记录 |
| A6 | 有 | 无 | initialize |
| A7 | 有 | 无 | checkUpdateCondition |
| A8 | 有 | 无 | SetUDSData |
| A9 | 有 | 无 | getUpdateModeProgress |
| A10 | 有 | 有 | SetDefaultSessionDiagData；SetSilenceDiagData |
| A11 | 有 | 有（要点仅 install ×8 / 注册回调后无 SendData；getUpdateMode 仅完整图） | getUpdateMode（仅完整）；install；SendData（回调注册无原函数名则不造） |
| A12 | 有 | 有（要点仅持续 progress 0；can't find ecu_id 仅完整图同窗） | getUpdateProgress；can't find ecu_id（仅完整） |
| A13 | 有（与 A12 合写） | 无单独节 | heartBeat；未见 ExecuteFinish/Activate is finished/ProcessSwpkg |
| A14 | 有 | 有 | 诊断收发与 ParseUds0x22Response callback in/out 分别观察；函数名不等于负责发送；08:33:01 独立对照 |
| A15–A17 | 省略（图前已点名） | 省略 | — |
