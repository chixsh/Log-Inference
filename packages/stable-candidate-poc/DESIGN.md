# H-INSTALL 稳定待验证集 · PoC 设计

| 字段 | 值 |
|------|-----|
| 状态 | 实现映射。不是形式证明，不是全合同验收 |
| 父级设计 | `ALGORITHM-DESIGN` sha256 `37888fa7e84dac961817ec691e26f21e23fa7fec9d733b23287d08234d01770e` |
| 合同 | SPEC DRAFT v1.2.5 sha256 `2860242f86260d2739dda841d9148c7764827bafd42cd058229d9560051494fc`（与本仓 `docs/domain/ota-scene-reconstruct/OTA-SCENE-RECONSTRUCT-SPEC-v1.md` 字节一致） |
| 入口 | `GenerateCandidates(bundle, explicitScope?, logicalBudget?)` |
| 规则包 | `src/rulepack.ts`，`h-install-poc@0.3.0`。P、叶子、适用条件和证据谓词只从这里来 |

总体目标仍是：同一规范化日志、同一规则/解析/配置/关联政策，得到同一待验证集和稳定未决。本 PoC 只编译 **H-INSTALL「刷写已开始」** 及其证据子项、活动边界和两条 D-SILENCE / R-GAP-02。其余 H-* 在 `catalog_not_compiled` 中列出，`full_catalog_covered = false`，`full_check_pass = false`。未编译不等于正常，也不等于 not_applicable。

## 1. 输入、投影、重放

\[
I = (B,\Pi,\rho,\kappa,\sigma,\Lambda)
\]

| 符号 | 含义 | 限制 | 来源 |
|------|------|------|------|
| \(B\) | 文件字节序列。身份是 `sha256(bytes)`，不是路径 | 不把宿主路径或规则包哈希写进断言实例 ID | OCI 内容寻址，research S8；BRIEF rubric 1 |
| \(\Pi\) | 规则包 `h-install-poc@0.2.0`。运行摘要单独写 `rulepack_sha256` | 在线模型不得增删 P。改叶子或配对语义就升版本 | ALGORITHM-DESIGN §1；pm-brief §7 |
| \(\rho\) | `dlt-text-export-v1` | 只解析 DLT Viewer 文本导出。魔数 `DLT\x01` 返回 `err` | pv093/a19g 交接；blind1 NOT RUN |
| \(\kappa\) | `{ipdsBatteryEarlyStop?, disableAllCompiled?}` | PoC 配置，不是已批准产品 schema | pm-brief：电池低则 IPDS 不执行 |
| \(\sigma\) | 显式 task/target/window，或缺省 \(\bot\) | 每个已授权的 `(task,target)` 格都保留；不是「任务出现过就不再补目标」 | ALGORITHM-DESIGN §4.1 |
| \(\Lambda\) | `{maxExpansions, allowLosslessEnvelope}`。缺省为展开上限 100000 且允许无损封套 | 只限制槽展开，不跳过发现和对账。它进 `run_input_digest`，不进断言实例 ID | ALGORITHM-DESIGN §7 |

\[
U = \mathrm{Parse}_\rho(B)
\]

每条记录的发生身份是 `(rank, ordinal)`。`rank` 按文件内容哈希排序，`ordinal` 是该文件内已解析记录序号。续行并入同一条，不新开活动。相同正文不合并；两条同文是两个 ordinal。

\[
\mathrm{Replay}(I)=\mathrm{Replay}(I')
\quad\text{当}\quad
\mathrm{sha}(B)=\mathrm{sha}(B')\ \text{且}\ \Pi,\rho,\kappa,\sigma\ \text{相同}
\]

文件枚举顺序不进入上式，因为先按内容哈希排序。单文件末尾追加未分类行会改变 `run_input_digest` 和未分类计数，不改变已有 ordinal，因此语义投影不变。插入到中间会改 ordinal，那是另一次输入。

语义投影不含原文 payload。`run_input_digest` 含文件字节哈希、规则包哈希、\(\rho,\kappa,\sigma\) 和逻辑预算。

## 2. 根

边界类只由 \(\Pi\) 的谓词给出。`spawn_activity` 对检查谓词为假。

| 观测 | 根 | 不做什么 |
|------|----|----------|
| `****** 检查到新版本升级 ！！！*****` 或 `****** 暂无新版本 ！！！*****` | `CheckInvocation` | 不新建 ActivityEpisode，不把既有活动标 not_applicable。后一句才是「暂无新版本」；`暂无新版本的内容` 不匹配 |
| `ProcessSwPackage, subTransferId:` 且抽出 id | `ActivityEpisode` BOUND，键 `activity:id#life` | 仅 task 相等不并 |
| 同一 id，显式 `TURN TO IDLE STATE` 之后再次 BEGIN | `life+1` 的新 episode | 跨 boot 且未终态则 life 不变 |
| 有 id 的 STEP / Accept / `initiated` / retry，但该 id 尚未 BEGIN | 无头包络，PARTIAL/SYMBOLIC | 不补一个 BOUND episode |
| 无 id | 包络键 `(status, boundary, task, target)` | 不按行编号硬拆 |
| uptime 下降 | `DeviceEpoch` | 不切 episode |
| 同一 ECU 上的 pid | `ProcessEpoch = device:pid` | 不把模块交错当成重启 |
| 同一 activity 上同时有硬相等和 `HARD_NEQ` | 整类 `CONFLICT` | 不删边、不挑成功 |

\[
\mathrm{HardEq}^* = \text{activity id 的等价闭包}
\]

弱键 `task:` / `target:` 只进 `weak_domains`（至少两个根才列出）。它们不参与 \(\mathrm{HardEq}^*\)，也不能单独把叶子合成 \(\alpha/\beta\)。

同戳、跨 APID 不产生先后边：`cross_module_precedence_edges = []`。同进程的文件序只用于 InstallReq/InstallRes 配对和 BEGIN/END 的 life，不当跨模块因果。

## 3. 全集、适用性、判定

槽

\[
s = (\mathrm{node}, \mathrm{root}, \mathrm{task}, \mathrm{target}, \mathrm{attempt?})
\]

全集是这些槽，加上根 id。检查根和 epoch 根在 `universe_root_ids` 里，不另做旁账。\(\sigma\) 里有任务但 \(U\) 里没有时，补 `sym:unobserved|task|target`，适用性 `unknown`，不先和可见日志相交删掉。

适用性只有 `applicable | not_applicable | unknown`。`MUST/MAY` 在 `obligation`。缺证据不删 P。`not_applicable` 只来自 \(\kappa\)：`disableAllCompiled`，或 `ipdsBatteryEarlyStop` 排除 H-INSTALL 成功槽并保留 `H-INSTALL-FAIL-RETURN`。

UDS 正叶子只认导出调用头，不认载荷里随便出现的函数名和字节。pv093 上 44 条 `10 02` 与 44 条 `50 02` 都是 `| SendData|ReceiveProxyMessage sa: 0x… ta: 0x… size: N payload:`；另外约 1.2 万条 `SendData register!` / `failed` 没有这个头，不记成调用。InstallReq / InstallRes 只认 `[DEBUG] install : N # …`。叙述句不构成事件。`ProcessSwPackage initiated in fa`、检查横幅和 `TURN TO IDLE STATE` 仍是整句锚，不是这次调用头；一句说明如果原样包含这些句子，仍会命中，这是残余。

叶子先分已证明的 attempt 与缺归属。Accept、刷写 Request、已进入会话、2103 发送和应答是 attempt 侧。两边都有 attempt id 时必须相等。业务 `correlator:` 保留，不用请求 occurrence 覆盖它。缺一边的 attempt id 时，只有该 episode 的 attempt 数 ≤ 1 才把缺的那边归到这一次；这是唯一调用前提，不是时间最近。已经有第二个 attempt 时，无 correlator 的 2103 留在证据里，但不闭合 α。`InitiatedInFa` 是 episode 级句子：它可以对上一条已经带 attempt 的 2103；无归属的 2103 在多个 attempt 下仍不闭合 β。

\[
\begin{aligned}
\alpha &= \mathrm{Accept}\land(\mathrm{RealFlashRequest}\lor\mathrm{EcuProgSession})\\
\beta &= (\mathrm{target}\in\mathrm{NON\_CCU})\land\mathrm{InitiatedInFa}\land(|\mathrm{Uds2103Request}\cup\mathrm{Uds2103Response}|\ge 1)
\end{aligned}
\]

同一条 `SendData` 的 `31 01 2103` / `31 01 21 03` 同时是 `RealFlashRequest` 和 `Uds2103Request`。这是一条观测服务两个叶子，不是把应答改名成请求。`ReceiveProxyMessage` 上的 `71 01 21 03` 只是 `Uds2103Response`，只参与 \(\beta\)。`SendData` 的 `10 02` 只是 `SessionControlRequest`。`ReceiveProxyMessage` 的 `50 02` 才是 `EcuProgSession`。`31 01 21 01/21 02` 与 `Cancel initiated in fa` 都不进这些叶子。

父命题在活动层。任一 attempt 上有完整的 \(\alpha\) 或 \(\beta\) 就可以 TRUE。Accept 在一个 attempt、2103 只在另一个 attempt，不能拼成一支。

\[
\mathrm{Judge}(\text{flash\_started})=
\begin{cases}
\mathrm{TRUE} & \text{根 BOUND，无冲突，且存在相容 attempt 使 }\alpha\lor\beta\\
\mathrm{UNKNOWN} & \text{其余。仅 Accept、仅 10 02、Accept 加未确认 10 02、Accept 加仅 71 应答、叶子分属两个 attempt、根不是 BOUND}\\
\mathrm{FALSE} & \text{本 PoC 没有父命题硬否定合同，不产出}
\end{cases}
\]

\(\alpha\) 已经由 Accept 加实际 `31 01 21 03` 发送闭合之后，后面的 `7F 31` 不把判定打回 UNKNOWN，也不是父 FALSE。`7F 31` 本身不加叶子。

InstallReq/InstallRes 只在同 file、同 pid、同 APID 上配对，并且不按到达顺序挑一条。未完成请求数等于 1 时，这一对是唯一的。响应自己带有 task、target 或 activity，且只命中一条未完成请求时，也是唯一的。否则响应不继承任何一条请求的字段，`install_pairing_ambiguous` 记下候选请求 occurrence，不能据此把某一活动判成已开刷。

子命题 `iface_accepted`：同一调用上 \(\Pi\) 的示意互斥码 `POC_REJECT` 且没有 Accept → `FALSE`。这不否定「已开始」。Accept 与 Reject 同时在则冲突，判定 `UNKNOWN`。

R-GAP-02：有 Accept 且该槽没有 `RealFlashRequest` 也没有 `EcuProgSession` 时登记闸门。允许有档推断「未开刷」，判定仍是 `UNKNOWN`，不是硬 FALSE。

D-SILENCE 两条分开记：`D-SILENCE:ACCEPT`，`D-SILENCE:INITIATED`。它们是检测，不是成功断言。

CCU 地址 `0x004f` 不套 \(\beta\)。登记 `RULE_GAP:CCU-H-INSTALL-UDS`，`rule_coverage_complete = false`。\(\alpha\) 仍可单独为 TRUE。

逻辑预算只数槽展开。发现和全集对账在预算之前做完。预算耗尽且 `allowLosslessEnvelope` 时，剩余槽 id 原样进入 `unexpanded_slot_ids`：`representation_complete = true`，`expansion_complete = false`。不允许封套则 `status = incomplete`，`representation_complete = false`。墙钟不参与语义；异常只返回 `err`。

\[
\begin{aligned}
\mathrm{representation\_complete} &\iff \text{每个槽都在 active、excluded 或无损封套中}\\
\mathrm{expansion\_complete} &\iff \text{封套为空}\\
\mathrm{rule\_coverage\_complete} &\iff \text{范围内没有未编译被点名的合同、没有 CCU 缺口、没有 UNKNOWN/冲突目标}\\
\mathrm{accounting\_complete} &\iff \text{槽 id 与上述三类集合恰好互斥且并上}
\end{aligned}
\]

显式 GAP 只说明有账。`rule_coverage_complete` 不因「登记了 GAP」而变 true。日志缺模块、截断、窗未关写在 `quality`，用 `coverage_complete` 另记，不拿来冒充规则覆盖。

断言实例 id 是

\[
\mathrm{sha256}(\mathrm{node}\,\|\,\mathrm{task}\,\|\,\mathrm{target}\,\|\,\mathrm{episode}\,\|\,\mathrm{attempt}\,\|\,\mathrm{dep}(\mathrm{node}))
\]

的前 32 个十六进制字符。`episode` 对 BOUND 根是 `activity:id#life`，不含证据，不含整包哈希。同一锚上补一条 2103 不换 id。SYMBOLIC 根的 id 含包络键；边界证据若以后把根改成 BOUND，id 会变，这是重键，不是补证。

## 4. 实现映射

| 设计 | 代码 | 取舍 |
|------|------|------|
| `GenerateCandidates` | `src/pipeline.ts` | 唯一入口。CLI 只读文件、核哈希、写投影 |
| `Normalize` | `parseTextExport` | 文本导出列：idx、日期、时间、uptime、cnt、ECU、APID、CTID、pid、type、level、mode、nargs、payload。解析失败的行留 unparsed 摘要，不丢计数 |
| `ClassifyAnchors` | `classify` + `rulepack.predicates` | 一条记录可命中多叶。2103 同时是请求叶和 UDS 叶 |
| InstallReq/Res | `pairInstall` | 只在同文件、同 pid、同 APID 的程序序上配对。`retryTimes` 不另计 attempt |
| `Associate` | activity 闭包；`weakDomains`；`pairInstall` | 同 target 只进弱域。并发 Install 所有权不唯一时不硬绑 |
| `DiscoverRoots` | `discover` | 见 §2。无硬 id 则不编号硬拆 |
| `FiniteSlots` | `instantiateSlots` / `admit` | 显式 scope 的每个 `(task,target)` 未见格都补符号槽，不并进已见活动 |
| `EvalGuard` / `Judge` | `expand` / `evaluateSlot` | 生成层 binding 与判定层 TRUE/FALSE/UNKNOWN 分字段 |
| 预算 | `LogicalBudget` | 见 §3 |
| 二进制 DLT | 魔数检测后 `err` | blind1 四文件哈希已核，解析 NOT RUN |

`nodeAddress` 在 FA JSON 里是十进制。PoC 把它当成 0..65535 的整数再写成 `0x` 四位。`ta:` 仍按已经带 `0x` 的十六进制。SPEC 没有规定这个 JSON 字段。

`10 02` / `50 02` 的方向来自 pv093 全文：44 条 `SendData` 的 `ta` 是目标，44 条 `ReceiveProxyMessage` 的 `sa` 与这些 `ta` 相同，`ta` 固定是测试仪 `0x0e02`。所以发送取 `ta`，接收取 `sa`。这不是新的 MSO 字段，只是把 SPEC 已经分开的「发送」和「返回」落到这两类行上。

## 5. 未实现

- 其余 H-* 的义务、MSO 和判定。点名到的检查句只产生 CheckInvocation，并让 `rule_coverage_complete = false`（牵出未编译的 H-CHECK）。
- 父命题「活动从未开始」的硬否定句。缺 2103、2103 失败应答、仅 Accept，都不是父 FALSE。
- CCU `0x004f` 的等价 UDS。不套 2103，不套 IPDS。
- 二进制 DLT、strings、timeline。
- 批准过的 scope schema、产品 API、Web/ACP。
- 把弱域或同戳升成因果。

旧重建报告只作差异对照，不是本投影的预期。预期在 `test/oracle.ts`，标签是独立核读、待客户确认，不是人工金标，也不是生成器回写。
