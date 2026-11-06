# 禁言失败与 progress 0 同源：FAS 在窗前 07:52:12 卡在迟到 0x22 回调内，此后禁言被 busy 拒绝、8 个 install 仅被接受未开刷 · HIGH

| 字段 | 值 |
|------|-----|
| taskId / 战役 | `938702029874658304`（单任务，无跨战役混算） |
| 时间窗 + 时区依据 | 客户窗 2026-11-03 08:04:36 – 08:33:05；DLT 时钟 UTC+8；lead-in 前移到 07:52:12 找 D-PAIR |
| 模式 | 有题（禁言失败 → CCU progress 0） |
| 包内模块 | CCU（`CCUA`）FAS + CSM，两段导出拼接、未按时间归并；无 OTAM/OtaClient、Diag/DPXY、pcap、目标 ECU、车况 |

> 档位说明：HIGH 只覆盖本句的 FAS 内因果（E 天花板「FA 内」）；跨模块与整车结论见 E。

## 路径（期望 vs 观测）

按 §7.2.1 流 B + 刷写链套先验：库存采集未收敛，禁言/会话没拿到结果，install 被接受但总线无请求，进度不涨、没有终态。

```diff
  H-INV        startInventoryCollection                                            (A2)
- H-INV        getInventoryResult 收敛
+ D-PAIR       07:52:12.250 ParseUds0x22Response sa 0x1019 callback in 无 out        (A1)
+ D-INV51      state 1, code 51 Collect ECU information failed（至约 08:02）         (A2)
  H-SESS/UDS   08:03:29 SetUDSData 调用                                            (A3)
- H-SESS/UDS   SetUDSData 返回 + 总线 Request
+ D-BUSY       08:04:30 重试 → Server is busy!!!                                    (A3)
  H-MUTE       SetSilenceDiagData ×4                                               (A4)
- H-MUTE       禁言成功返回
+ D-BUSY       ×4 约 40µs 返回 Server is busy!!!                                    (A4)
  H-INSTALL    8× install 接口层 Success                                            (A5)
- H-INSTALL    总线出现刷写 RequestMessage
+ D-SILENCE    仅注册回调，无 RequestMessage 上路                                   (A5)
  H-PROG       getUpdateProgress 序列                                              (A6)
- H-PROG       progress 上升 或 15min 刷写超时失败
+ D-PROG0      约 7209 次 state 1, progress 0, retriedTimes 0                       (A6)
- H-END        任务终态
+ D-PROG0      至 09:06:15 仍心跳、无终态                                           (A6)
```

## A 硬事实

钉住点是 A1 那一次没闭合的回调；之后 FAS 的 UDS 客户端停住，所有后续入口都挂在它后面。

```text
FAS (CCUA)
└─ UDS client
   └─ ParseUds0x22Response sa 0x1019        07:52:12.250  callback in   (A1)
      └─ [无 callback out；全文件 4316 次回调中仅此一次]                  (A1)
         ├─ UDS send / recv = 0  直至 09:06:15                          (A2)
         ├─ SetUDSData 08:03:29  永不返回；08:04:30 重试 busy            (A3)
         ├─ SetSilenceDiagData ×4  busy                                 (A4)
         └─ install ×8  Success，但无 RequestMessage                     (A5)
```

1. **A1 · 07:52:12.250** ECU `0x1019` 迟到的 `0x22` 回复到达；`ParseUds0x22Response sa: 0x1019 callback in!` 之后无 `callback out!`（全文件 4316 次回调中仅此一次）。
2. **A2 · 07:52:12 → 09:06:15** FAS 零 UDS 请求、零 UDS 接收；库存采集停在 `state 1, code 51 "Collect ECU information failed!"`（至约 08:02）。
3. **A3 · 08:03:29** `SetUDSData` 调用后无返回、总线无对应请求；**08:04:30** 重试返回 `Server is busy!!!`。同文件对照：07:37 的 `SetUDSData` 立即发请求，约 10.5s 返回。
4. **A4 · 08:11:38 / 08:18:42 / 08:26:02 / 08:33:05** 4 次 `SetSilenceDiagData` 均约 40µs 返回 `Server is busy!!!`；间隔约 7 分 02 秒；其间 `SetDefaultSessionDiagData` 无输出。
5. **A5 · 08:33:05.904 – 08:33:06.260** 对 8 个 ECU（`0x765 / 0x63A / 0x67B / 0x63B / 0x632 / 0x71A / 0x724 / 0x741`）的 `install` 接口层均 `Success`；只注册回调，无 `RequestMessage`。
6. **A6 · 08:33:07 → 09:06:15** 约 7209 次进度回复均为 `state 1, progress 0, retriedTimes 0`，伴随 `can't find ecu_id`；配置的 15 分钟刷写超时未出现；心跳每 10s 刷新。
7. **A7 · 08:00 – 08:40 同窗** CSM 对 `0x0761` 持续读写并收到应答（164 次）。
8. **A8** 窗内无 CCU 重启；覆盖本窗的 boot 约 07:49:59。

### 时序

省略：A8（背景，无消息边）。

```mermaid
sequenceDiagram
    participant ECU1019 as ECU 0x1019
    participant FAS
    participant CSM
    participant ECU0761 as ECU 0x0761
    ECU1019->>FAS: 07:52:12.250 迟到 0x22 回复
    Note over FAS: A1 callback in，无 callback out
    Note over FAS: A2 此后 UDS 收发为 0，库存 code 51
    Note over FAS: A3 08:03:29 SetUDSData 不返回；08:04:30 重试 busy
    Note over FAS: A4 08:11:38–08:33:05 SetSilenceDiagData ×4 → busy
    Note over FAS: A5 08:33:05.904–06.260 install ×8 Success，无 RequestMessage
    Note over FAS: A6 08:33:07–09:06:15 progress 0 ×约7209，无终态
    CSM->>ECU0761: A7 08:00–08:40 诊断读写
    ECU0761-->>CSM: A7 应答（164 次）
    Note over FAS,CSM: A7 与 A2–A6 同窗
```

## B 推断

| 推断 | 规则 / 证据 | 档 |
|------|-------------|----|
| FAS UDS 层卡在迟到 `0x22` 回调内，阻塞后续诊断/禁言/刷写发请求 | R-GAP-06 · A1 A2 | HIGH（停滞）；MED（死锁 vs 无限等待） |
| 「禁言不通」实为「可达但 busy 拒绝」 | R-GAP-03 · A4 | HIGH |
| 钉住 busy 的是 08:03:29 未返回的 `SetUDSData` | A3 + 07:37 同文件对照（§5.3 C→HIGH） | HIGH |
| 问题在 FAS 进程内，不是整车总线全死 | R-GAP-05 · A7 | HIGH（排他「总线全死」） |
| 8 个 ECU 未真正开刷 | R-GAP-02 · A5 | HIGH（未开刷）；LOW（是否仍是旧版本） |
| 上游约 420s 节奏「切会话 → 禁言」重试，四败后仍 install | R-GAP-01 · A4 A5 时序 | MED |
| 任务无法结束：各 ECU 停在安装中、刷写超时未开火、心跳仍答 | R-GAP-14 · A6 | MED |

## C 缺口

- 无 OTAM/OtaClient 日志 → 禁止对上游策略（为何禁言失败仍 install、重试预算）作 HIGH（R-GAP-01、V4）。
- 无 FAS core/线程栈 → 死锁 vs 无限等待不可判（R-GAP-06 机制档 MED）。
- 无 Diag/DPXY、无 pcap → 不得写「已证明通道层故障」（R-GAP-07）。
- 无目标 ECU F187/F189 → 不得写「ECU 仍为旧版本」作事实（R-GAP-02 版本 LOW）。
- FAS 与 CSM 两段未按时间归并 → 全案 C 维下调一档（§5.3）。

## D 备选场景

```text
A1 回调未退出
├─ D1 回调内死锁（优先）              MED
├─ D2 回调内无限等待（外观同 D1）      MED
├─ D3 Diag Proxy 通道异常，卡回调是表象  LOW
└─ D4 上游对部分 ECU 配置跳过禁言       MED（不改变 FAS 已挂这一事实）
```

D1/D2 要靠 FAS 栈区分；D3 较弱，因为请求在进传输之前就已经没了（A2 A5）。

## E 天花板

| 范围 | 档 | 短板 |
|------|----|------|
| FA 内 | HIGH | 停滞闭合；机制 MED |
| 跨模块 | MED | 缺 OTAM/OtaClient |
| 整车 | LOW | 无车况、无目标 ECU、无 pcap |

## 下一包

1. 本任务 OTAM / OtaClient 日志（P0）
2. FAS core 或线程栈（P0）
3. `/log/CCUA/app/` 下 Diag / DPXY + pcap（P2）
4. 8 个目标 ECU 的 F187 / F189 读值（P2）
