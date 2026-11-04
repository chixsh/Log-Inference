# pv-093 incident: bounded scene reconstruction (mute/禁言 failure → CCU-domain flash stuck at progress 0)

Source: `/workspace/ota-log-pv093/logtext.txt` only. Line refs below are the **DLT message index** (column 1 in the file), not file line numbers.
Customer window: 2026-11-03 08:04:36 – 08:33:05.

---

## 0. Verdict up front

The customer description is accurate on the surface but the root cause is upstream of the mute call. The FlashingAdapter (FAS) process on CCU was already internally wedged ~12 minutes before the window started. Its UDS client stopped working at **07:52:12.25**: a late UDS 0x22 response from ECU 0x1019 entered `ParseUds0x22Response ... callback in!` and **never logged `callback out!`**. That is the only unclosed callback among 4,316 in the whole file. After that point FAS sends **zero** UDS requests and receives **zero** UDS responses until the log ends at 09:06:15.

Everything the customer saw follows from that one hang:
- the "mute failed" result: `SetSilenceDiagData` returns `Server is busy!!!` within about 40 µs, 4 times;
- the "CCU kept returning progress 0" result: `getUpdateProgress` returns `state 1 / progress 0 / retriedTimes 0` for 8 ECUs, about 7,209 times over 33+ minutes;
- the "task can't end" result.

The mute service was not unreachable. It was reachable, and it refused because a previous diag job inside FAS (`SetUDSData`, 08:03:29) never returned.

---

## 1. Inventory

| Item | Finding |
|---|---|
| Format | DLT Viewer text export, CRLF line endings. Columns: `idx date time uptime cnt ECU APID CTID pid type level mode nargs payload`. Some payloads are multi-line pretty-printed JSON. 28 messages carry `<<Message truncated, too long>>`. No U+FFFD / no encoding damage. Chinese text in UTF-8 is intact. |
| Timezone | Not written in log. Request epochs show **log clock = UTC+8**: `InitializeReq timestamp 1793664133139` = 00:02:13Z vs log 08:02:13. |
| ECUs | **Only `CCUA`** (CCU). No OTA Master / TBox / gateway / target-ECU logs. |
| APIDs | **Only `FAS`** (FlashingAdapter, `FA GG.VH.3.01.01.00`) and **`CSM`**. |
| File structure | Two concatenated exports, **not time-merged**. Seg-1 is idx 0–46017, CSM only, 11-02 10:57:25 → 11-03 10:24:21. Seg-2 is idx 46018–146286, FAS only, 11-03 06:47:02 → 09:06:15. |
| CCU reboots | Uptime resets recur all night at ~2100 s / ~1200 s / ~540 s spacing (45 resets). Seg-2 boots: 07:10:37, 07:30:48, 07:43:30 (only ~120 s life), **07:49:59** (the boot that covers the window). **No reboot inside the window** (FAS uptime 887 s → 2596 s, monotonic). |
| Window coverage | Fully covered by both FAS and CSM. FAS continues to 09:06:15 (+33 min after window). |
| Missing | OTA Master / OtaClient (the actual caller of `SetSilenceDiagData` / `install` / `getUpdateProgress`), Diag/DM server, DPXY (diag proxy), DoIP/CAN gateway, target ECUs, KVS/state files, vehicle signals, pcap. Device log list at 09:05:51 shows `Diag_*`, `DPXY_*`, `OTUA_*`, `FAS_*.pcap` exist on the CCU but are **not in this package**. |
| Tasks | `938683028373109760` (06:47–07:33, previous task, ended normally with setUpdateMode action 0); **`938702029874658304`** (08:02:13 → still running at 09:06:15) = incident task. |

---

## 2. Chronological evidence trail (FAS unless noted)

### Lead-in (boot + inventory), 07:49:59 – 08:02
| Time | idx | Evidence |
|---|---|---|
| 07:49:59.566 | 114212 | `FA Start: FA GG.VH.3.01.01.00` |
| 07:50:01.015 | 114278 | `上次结束运行时FlashingAdapter状态机的状态为: Idle` → clean start |
| 07:50:01.017 | 114281 | `HoldDiagThreadFunc start!` (no matching `end!` for the rest of the log; previous boots logged `end!` at 07:39:36, 07:45:21) |
| 07:50:33 → 07:52 | — | Inventory collection: many `0X22F187 communication failed!` (0x060A, 0x0634, 0x1019 …) |
| 07:51:11.178 | 115290 | `SendData ... ta: 0x1019 ... 22 f1 89` → timed out 07:51:14.679 (`0X22F189 communication failed!`) |
| 07:51:53.001 | 115461 | `SendData ... ta: 0x1019 ... 22 f1 87` → timed out 07:51:56.502, `~UdsCommandManager target_address: 0x1019` |
| 07:52:08.891 | 115484 | `RequestMessage sa: 0x0e02 ta: 0x0634` (**last FAS UDS request in the log**) |
| **07:52:12.249** | 115490/91 | `ReceiveProxyMessage sa: 0x1019 ... 62 f1 89` and `... 62 f1 87`: **stale** responses, ~61 s and ~19 s late |
| **07:52:12.250** | **115492** | `ParseUds0x22Response sa: 0x1019 callback in!` → **no `callback out!` ever** (the only unclosed callback in 4,316) |
| 07:52:12.392 | 115494 | 0x0634 times out normally (`~UdsCommandManager 0x0634`) |
| 07:52:12.393 | 115496 | `RegisterUds0x22ResponseCallback ta: 0x067c register!` → **no RequestMessage follows**. FAS UDS goes silent here. |
| 07:52:10 → 08:02:00 | 115489…115844 | `getInventoryResult` stuck at `"state": 1, "code": 51, "Collect ECU information failed!"` for ~10 min |

### Incident task 938702029874658304
| Time | idx | Evidence |
|---|---|---|
| 08:02:04.578 | 115847 | `syncInstallerConfig` OK; `ecuFlashTimeout default 900000` (15 min), 0x004F 1800000 |
| 08:02:13.203 | 115848-50 | `initialize` → `code 0 Success` |
| 08:03:00.984 | 115854-56 | `checkUpdateCondition` (37 ECUs) → `code 0 Success`; 08:03:02 `getUpdateCheckProgress state 0` |
| **08:03:29.750** | 115862-64 | `SetUDSData` 37 ECUs, `"COMM":"1"` → UDSI `RegisterNegativeResponseCallback ta: 0x0000 register!` → **no RequestMessage, no `output.SetUDSDataRes` ever**. (A normal run at 07:37:03 sends `10 03` to 0x7DF right away and returns `Result 1` at 07:37:14.) |
| 08:04:30.957 | 115865-67 | 2nd `SetUDSData` → `[ERROR] SetUDSData : 693 # Server is busy!!!` |
| 08:04:34.642 | 115868-70 | `setUpdateMode action 1` (37 ECUs) → `Success`; `heartBeat timeOutDuration = 1800000` begins (10 s cadence, continues to 09:06) |
| 08:04:36.720 | 115873-74 | `getUpdateModeProgress` → `state 0, progress 100, Success` (window start) |
| 08:04:36.746 | 115875-77 | `SetDefaultSessionDiagData` `{"ECUIDList":[],"COMM":""}` → UDSI registers 0x10 cb → **no request, no output** |
| **08:11:38.947** | 116004-06 | `SetSilenceDiagData {"COMM":"00"}` → `Server is busy!!!` (≈41 µs) |
| 08:11:39.952 | 116007-09 | `SetDefaultSessionDiagData` → no output |
| **08:18:42.126** | 116136-38 | `SetSilenceDiagData {"COMM":"00"}` → `Server is busy!!!` |
| 08:19:00.510 | 116145-47 | `SetDefaultSessionDiagData` → no output |
| **08:26:02.688** | 116274-76 | `SetSilenceDiagData {"COMM":"03"}` → `Server is busy!!!` |
| 08:26:03.695 | 116277-79 | `SetDefaultSessionDiagData` → no output |
| **08:33:05.834** | 116406-08 | `SetSilenceDiagData {"COMM":"03"}` → `Server is busy!!!` (window end) |
| **08:33:05.904 → 08:33:06.260** | 116418-71 | ~70 ms after the last mute failure, **8× `install`** (mode 1, testMode 1, retryTimes 3), each `code 0 Success`, ECUs 0x0765 MFS, 0x063A WCMFR, 0x067B TMC, 0x063B RLBMS, 0x0632 HVSPRL, 0x071A LPC, 0x0724 PLGM, 0x0741 ARHUD. `getUpdateMode → mode 1` interleaved. |
| 08:33:05.905 → 08:33:06.260 | 116422…116472 | Per ECU `RegisterUds0x10ResponseCallback ta: 0x07xx register!` → **no RequestMessage / SendData for any of the 8** |
| 08:33:07.956 → 09:06:15 | 116473 → 146288 | `getUpdateProgress` ~216/min. **All 7,209 responses** `state 1, progress 0, retriedTimes 0, serviceErrorCode 0`. Each is paired with `OTAM [ERROR] ReadRecordProgressInfoByEcuId : 1061 # can't find ecu_id: 0X632/0X741/…` |
| 09:05:49 | 145538 | `startLogCollection` (this package being pulled); task still not ended |

### CSM (seg-1), same window
- CSM keeps polling `22 11 5d → 62 11 5d` to 0x0761 (sa 0x0e05) and getting answers, 164× between 08:00 and 08:40, e.g. idx 41773/41775 at 08:39:32. `UpDownHVPower success! upMode = true` at 08:02:04, 08:02:40, 08:02:51, 08:03:18, 08:18:52; `GetIpsDcdcStField result: 1`.
- So the **vehicle diag transport was alive for another process on the same CCU**.

### Counts after the 07:49:59 boot (FAS)
- `UdsTesterPresent`: **0** (the previous task logged 0x3E to 0x7DF every 2 s after muting).
- `UdsCommunicationControl0x28`: **0**.
- FAS `SendData`: **0** after 07:52:08.

---

## 3. Bounded reconstruction

### 3.1 HARD FACTS (direct from log)
1. Log clock is UTC+8. The only sources are CCU FAS + CSM. No reboot inside the window.
2. 07:52:12.250026 (idx 115492): `ParseUds0x22Response sa: 0x1019 callback in!` has no matching `callback out!`. All other 4,315 0x22 callbacks close.
3. That callback was triggered by two stale responses (62 F1 89, 62 F1 87) from 0x1019 for requests that FAS had already timed out (07:51:11 and 07:51:53).
4. After 07:52:08.892 FAS logs no `RequestMessage`/`SendData`. After 07:52:12.25 it logs no `ReceiveProxyMessage`. Only callback *registrations* appear (08:03:29, 08:04:36, 08:11:39, 08:19:00, 08:26:03, 08:33:05–06).
5. Inventory result stayed `state 1, code 51 "Collect ECU information failed!"` from 07:52:10 to 08:02:00.
6. Even so, `initialize`, `checkUpdateCondition`, `setUpdateMode` and `install` all returned `code 0 Success`.
7. `SetUDSData` (08:03:29.750, COMM "1") never returned. The 2nd `SetUDSData` and all 4 `SetSilenceDiagData` calls (08:11:38, 08:18:42 COMM "00"; 08:26:02, 08:33:05 COMM "03") returned `Server is busy!!!` immediately. The 4 `SetDefaultSessionDiagData` calls never produced output.
8. 8 `install`s were accepted 70–430 ms after the 4th mute failure.
9. For 33 min after install (08:33:07 → 09:06:15), every progress poll for those 8 ECUs returned `state 1, progress 0, retriedTimes 0, serviceErrorCode 0`. OTAM never finds a progress record for them.
10. The 15-min `ecuFlashTimeout` (900000) was configured but **no timeout/retry/fail is logged** for any of the 8. The 30-min heartbeat kept being refreshed every 10 s.
11. CSM's UDS (sa 0x0e05 → 0x0761) worked normally throughout.
12. `HoldDiagThreadFunc start!` at 07:50:01 has no `end!`.

### 3.2 INFERRED (contract/sequence-based)
| # | Inference | Evidence | Conf. |
|---|---|---|---|
| I1 | **Root cause: FAS async UDS layer deadlocked (or blocked forever) inside the 0x22 response callback** while handling a stale response from 0x1019 after its `UdsCommandManager` was destroyed. Likely mechanism: the per-SID/target callback is never cleared (FAS never logs `register nullptr` for 0x22, unlike CSM), so a late reply reaches a dangling or reassigned handler, or blocks on a lock held by the request/timeout path. All later requests block before `RequestMessage`. | F2, F3, F4. No FAS 0x22 `try callback error` path is ever hit in the file, so this branch was exercised for the first time here. | **High** that the FAS UDS client hung at 07:52:12. **Med** on the exact mechanism (no source/stack). |
| I2 | The hang is **inside the FAS process**, not the bus/gateway. | F11 (CSM on the same ECU talks to 0x0761 fine). `RequestMessage` (logged *before* transport) is missing, not just responses. | High |
| I3 | `SetUDSData` at 08:03:29 is the call that holds HWUM's "busy" flag. It entered the UDS path and blocked on the I1 hang. Every later HWUM job (`SetUDSData`, `SetSilenceDiagData`) is rejected by the busy guard. `SetDefaultSessionDiagData` apparently bypasses the guard but blocks in UDS the same way. | F7. Normal 07:37 run returned in 10.5 s. | High (busy source), Med (DefaultSession path) |
| I4 | "CCU禁言服务不通" is really **mute service reachable but refusing (busy)**, not a connectivity failure. The response came within 40 µs, so the call never left the CCU. | F7 | High |
| I5 | The external OTA Master runs a retry loop of `SetDefaultSessionDiagData` (blocks ~7 min, probably its RPC timeout of ~420 s) → `SetSilenceDiagData`. After 4 mute failures it **degrades and proceeds to install anyway**. | Fixed ~7m02s cadence (08:04:36→08:11:38→…→08:33:05); install 70 ms after the 4th failure | Med (caller not in log) |
| I6 | Install `Success` only means "accepted/queued". Each install worker registered its 0x10 callback, then blocked on the same hang before sending `10 0x` session control. So **no flashing ever started on any of the 8 ECUs**. They were never put in programming session and are most likely still on their old software. | F4, F9 (`retriedTimes 0`, progress record never created → OTAM `can't find ecu_id`) | High (no flash traffic). Med (ECUs untouched; needs ECU-side proof) |
| I7 | The task can't end because FA's per-ECU state machine sits in `state 1` (installing) forever. The flash timeout either runs on the blocked worker thread or starts only after the first UDS step, so it never fires. FA keeps answering heartbeats/progress, so the Master sees "alive, 0%" and never times out. | F9, F10 | Med |
| I8 | "CCU返回progress 0" means FA running on CCU reporting for the 8 CCU-domain sub-ECUs, not CCU's own (0x004F) flash. 0x004F was flashed in the previous task (install 06:57:36). | install list per task | High |
| I9 | Trigger condition: slow or bursty responses from 0x1019 (two answers delivered together 19–61 s late) during post-boot inventory collection. This probably correlates with the repeated CCU reboot / wake cycle (07:43 boot lived only ~120 s). | F3, reboot cadence | Low–Med |
| I10 | `COMM` values: `SetUDSData "1"` (vs "0" in the successful 07:37 run) and silence `"00"`→`"03"` ordering. Semantics can't be resolved from the log (it may or may not map to UDS 0x28 sub-function enable/disable). | — | Low (flagged, not used for causality) |

### 3.3 UNKNOWN / GAPS
- **OTA Master / OtaClient logs (biggest gap).** Missing: the caller's view of the mute result, the rule that let it proceed to install after a mute failure, its RPC timeouts, and its task-end/timeout policy. As a result, "OTA continued despite mute fail" is inferred from FA-side timing only.
- **FAS thread state / stack / core.** Can't tell deadlock from a blocked condition variable from use-after-free spin. No thread dump or watchdog.
- **DPXY / Diag server logs.** Can't confirm whether FAS's proxy channel was still subscribed. (CSM's working channel suggests yes.)
- **pcap** (`FAS_02136_20261103_080328.pcap` was being written, but `StartPcap` logged `PCAP_ERROR_NO_SUCH_DEVICE or PCAP_ERROR_PERM_DENIED` at 08:03:28). Can't prove from the wire that nothing was sent.
- **Target ECU logs/DIDs** for the 8 ECUs: needed to prove they never entered programming session and are on old SW.
- **Vehicle state:** power mode, gear, HV/LV, the reason for the repeated CCU reboots. CSM shows HV up-power requests succeeding but nothing on usage mode.
- **FA persistent state files** (`ucm_*`, progress record files). `RetrieveState` only says "Idle" at boot.
- **0x1019 identity** (FLOAR family address range?) and why its responses arrived 19–61 s late.

**Alternate scenes consistent with the same residue:**
- **A (preferred):** FAS UDS deadlock from the stale-response callback → everything else follows (I1–I7).
- **B:** The callback thread is not deadlocked but blocked on a long or infinite wait (e.g. a sync call into the destroyed manager's condition variable). Externally identical. Only a stack dump separates A from B.
- **C:** The FAS↔diag-proxy channel broke at 07:52:12 and the `callback in!` without `out!` is a symptom, not the cause. This is weakened because `RequestMessage` (pre-transport) also disappears, but it can't be excluded without DPXY logs.
- **D:** The OTA Master deliberately skips mute for certain domains (configuration), so "continued after mute fail" is by design, not a bug. Can't be judged without Master logs or config. It does not change the FA-side hang.

---

## 4. Scene fidelity ceiling for this package

With this package alone, reconstruction reaches **process-level root cause inside FAS with high confidence and minute-to-millisecond timing**:
- the exact moment (07:52:12.250) and message (stale `62 F1 87/89` from 0x1019) after which FlashingAdapter's UDS client stopped;
- the exact call (`SetUDSData` 08:03:29) that pinned the HWUM busy flag;
- the full window sequence (4 busy mutes, 4 hung default-session calls, 8 accepted-but-never-started installs, 33 min of `progress 0`);
- proof that the transport was alive for another CCU process.

The ceiling sits there. The log can't show:
- **why** the callback never exits (no stack or source), so the mechanism is medium confidence;
- **what the OTA Master decided and why** it proceeded after mute failure (no Master logs);
- **what the 8 target ECUs and the vehicle were actually doing** (no ECU, gateway, vehicle-signal or pcap data).

Estimated fidelity: FA internal state ≈ high (≈85–90%); OTA-system/Master behaviour ≈ medium–low (inferred from FA timing only); whole-vehicle scene ≈ low.

To raise the ceiling, the next artifacts to pull, in order:
1. OTA Master / OtaClient log for task 938702029874658304;
2. FAS core or thread dump (or a reproduction with the late-0x22-response injection);
3. the DPXY/Diag logs and pcap from the same CCU (`/log/CCUA/app/`);
4. DID F187/F189 readback from the 8 target ECUs.

**Suggested repro hypothesis** for the dev team: during `startInventoryCollection`, make ECU X answer `22 F1 87` after FA's 3.5 s timeout, after `~UdsCommandManager` has run. Expect `callback in!` without `out!`, followed by `SetUDSData`/`SetSilenceDiagData` → `Server is busy!!!`.
