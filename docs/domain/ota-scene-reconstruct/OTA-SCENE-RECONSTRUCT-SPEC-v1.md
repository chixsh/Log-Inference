# OTA 全链场景重建规格 v1

| 字段 | 值 |
|------|-----|
| 状态 | **DRAFT v1.2.5** · 系统软件架构师 |
| 日期 | 2026-11-05 America/Ojinaga |
| 用途 | 残缺日志下做**有界场景重建**；产出硬事实 / 推断 / 缺口，禁止装作无损还原 |
| 站立约束 | 车云上下行格式不可改；IDC 协议不可改形态；外联经 OtaClient；模块间业务契约不 invent |
| 先验来源 | v1.2 起：客户 feature-map zip（ota-flow 无桩产品路径；IDC 仅交互 Field），见 §7.2 |
| 试点对照 | pv-093 禁言失败→progress 0（`RECONSTRUCT-pv093-mute-ccu-zh.md`） |

---

## 0. 目标与非目标

**目标**  
给定一次 OTA 任务的观测残片，重建：整车相关场景切片、各模块状态、关键配置/战役上下文；并给出**置信度**与**不可判定分叉**。

**非目标**  
- 不替代产品状态机设计  
- 不修改车云/IDC 协议字段  
- 不要求观测 100% 齐全才开工  
- 不把「最像的故事」写成真值

**输出合同（每次重建必须交）**

| 段 | 内容 |
|----|------|
| A 硬事实 | 观测直接支撑，附时间戳/索引 |
| B 推断 | 规则 ID + 证据指针 + 置信度档 |
| C 缺口 | 缺哪些最小观测；因此禁止了哪些结论 |
| D 备选场景 | ≥1 个与残片相容的分叉（若有） |
| E 天花板 | 本包对「FA 内 / 跨模块 / 整车」三档保真度 |

### 0.1 交付物形态（report.md · 客户 t1051；v1.2.4 起正文/附录版式；v1.2.5 补参与方身份）

v1.2.4 起，`report.md` 分两区阅读：**正文**先给业务可读结论与短时间线；**附录**保留完整证据（路径 diff、A–E、下一包）。A–E 认识论合同与 mermaid 硬语法（相对 v1.2.2）**不变**。v1.2.5 只收紧时序图**参与方身份**（见下表），不改业务五段与附录标题。v1.2.4 及更早的历史报告继续可读，**不追溯判失败**；本版生效后的新生成按本节合同。

**版式原则**

1. **先给结论**：首行 `# <一句话结论> · <HIGH|MED|LOW>`（盲样可先放 0 号前置表）。尾缀档位保留，供既有解析兼容；档按 §5 短板取，不得高于该句所涉范围的 §5.4 天花板；盲样整案 ≤ MED（R-GAP-18）。
2. **正文业务可读**：`## 正文` 五段只复述附录里已有的事实、判断与限制。不写新事实、不升档、不合并战役。正文不用 R-GAP、H-*、D-*、E/X/C/K 等内部规则词或评分堆砌；不拿长原始状态串代替解释。这五段**不是**新的认识论合同段（不是 F 段）。
3. **附录完整证据**：路径、A–E、下一包整段进 `## 附录`，字面 `##` 标题与认识论含义不变。禁止用「见原报告」代替附录正文。证据须可追溯到 A 编号；多战役仍分开写。
4. **图贴着话 / 最小视图**：可视块前只放 1–2 句导语。可选视图（stuck call-tree、fork tree）不强求。时序出图条件见下表；满足时**完整图必出**。
5. **载体不变**：只交 **`report.md`**（Markdown）；不出配套 HTML。下载路径不变；openapi / Orchestrator / JSON 字段不扩。结果页可用 Pele 1.13.0 渲染 mermaid（空 sandbox、CSP、坏图回退源码）。完整图须能展开为大视图或调整高度，不能只把固定矮框塞进折叠。
6. **可视词汇**（只许以下 fenced 块）：
   - **path diff**（` ```diff `）：期望跳变树对照本包观测。行首空格 = 期望且 A 中观测到；`-` = 期望但 A 中未观测到 / 未达成；`+` = A 中观测到的偏离（附 D-* ID）。跳变名用 SPEC hop 短名（H-*）或日志函数名。**禁止**把未观测的跳变写成空格行或 `+` 行。
   - **stuck call-tree**（` ```text `，可选）：A 有明确钉住点时画卡住帧；节点须对上 A 编号。
   - **mermaid `sequenceDiagram`**：v1.2.2 硬语法全部保留。整份报告可有 **0、1 或 2** 个 mermaid 围栏（完整图 ± 要点图）；每个图各自一个 fence。不再要求「全报告恰好一个围栏」。
   - **fork tree**（` ```text `，可选）：D 备选场景的浅树（≤2 层）；D 段标题与内容仍必交，各分叉档 ≤ MED（R-GAP-10）。
7. **禁止**：invent A 中没有的参与方或调用；把 B/C/D/E 推断画进 mermaid 或 path diff 的 `+` 行；删去中间节点后画成新的跨越调用；同窗无序串成确定先后；与可视块重复的大段散文；把 **APID / pid / CTID / 日志上下文别名** 直接当成项目组件泳道；在证据不足时把包内观察画成跨父组件调用或父组件自调用箭头。

**阅读区界标**：`## 正文` 与 `## 附录` 是阅读顺序界标。附录内原 `## 路径…` / `## A…E` / `## 下一包` 仍用字面 `##`（不降为 `###`）。Markdown 不会把同级 H2 嵌进 H2；靠界标与文档顺序界定「先读正文、证据在附录」。

**report.md 骨架（标为「字面」的标题必须一字不差）**

| 序 | 块 | 约定 |
|----|----|------|
| 0 | 盲样前置（仅盲样） | 质量表 + campaign/task 总表可放在 `#` 结论**之前**（R-GAP-18 / V6） |
| 1 | `# <一句话结论> · <HIGH\|MED\|LOW>` | 全文唯一 H1；档位词只许 HIGH/MED/LOW（§5.1） |
| 2 | 元信息表 | 紧随 H1，至少四行键名：`taskId / 战役`、`时间窗 + 时区依据`、`模式`（有题 / 盲样）、`包内模块`。单元格写最小可读信息 |
| 3 | `## 正文`（字面） | 阅读区界标。其下五段业务小节（字面 `###` 标题） |
| 3a | `### 结论` | 用业务语言复述 H1 与档位含义；不升档 |
| 3b | `### 关键时间线` | 短时间线，只含与结论直接相关的已观测步骤 |
| 3c | `### 要点时序图`（可选） | 紧跟关键时间线；至多一幅；不承担覆盖；显示节不是 F 推理段。见下表「要点图」 |
| 3d | `### 依据` | 复述支撑结论的硬事实要点（指向附录 A 编号，正文里不堆规则 ID） |
| 3e | `### 还不确定` | 复述缺口与未排他备选（对应附录 C/D），不新开假说 |
| 3f | `### 下一步` | 复述补齐清单（对应附录下一包），业务可读 |
| 4 | `## 附录`（字面） | 阅读区界标。完整证据从这里开始；不得省略或外链替代 |
| 5 | `## 路径（期望 vs 观测）`（字面） | ≤2 句导语 + 一个 ` ```diff `。无法断言偏离时只写跳过行 `（无足够跳变对照，跳过 path diff）`，不留空 diff |
| 6 | `## A 硬事实`（字面） | 可选 stuck call-tree；再列编号硬事实（时戳/索引；不用推断动词）。多战役分表，不混算 |
| 6a | `### 时序（完整）`（字面；A 内小节，不是新合同段） | 放在 A 列表末尾、`## B 推断` 之前。满足出图条件时**必须有且仅有这一幅覆盖图**；否则在本标题下写跳过行 |
| 7 | `## B 推断`（字面） | 规则 ID + 证据指针（A 编号）+ 档 |
| 8 | `## C 缺口`（字面） | 缺哪些最小观测；因此禁止了哪些结论 |
| 9 | `## D 备选场景`（字面） | 可选 fork tree + 各分叉一句；未排他则保留 |
| 10 | `## E 天花板`（字面） | FA 内 / 跨模块 / 整车三档 |
| 11 | `## 下一包`（字面） | §6 步骤 7 的补齐清单，按 §2.4 优先级 |

**时序图约定（完整图 + 可选要点图）**

| 项 | 约定 |
|----|------|
| 载体 | 最终结论写入任务产物 **`report.md`**；artifacts 单文件/zip 下载。不另开协议、不改 openapi |
| 出图条件 | **当且仅当** A 存在 ≥1 条带时间戳/索引的硬事实、且按**已确认项目组件身份归一后**能抽出 ≥2 个参与方。归一按本包证据把观察归到项目组件边界（如 §1 的 FA/FAS、CSM）；**不得**用 CTID/上下文别名凑人数。归一后仍 <2：沿用跳过句 |
| 完整图 | 条件满足时：在 `### 时序（完整）` 插入**一个** fenced `mermaid` `sequenceDiagram`，覆盖本重建主时间线上与结论相关的**全部** A 时序事件（可压缩措辞，不可只挑 1 条代表）。**默认**泳道只用已确认的项目组件。包内/子上下文观察画在对应父组件的 `Note over` 内，**不** invent 子泳道，也**不**把父内观察画成父自调用箭头。仅当同时具备代码/架构证据、且子模块处于可证父组件边界内时，才允许在该父边界内画内部泳道；父子不得平级并列。无关历史对照可省略，但须在图前一行点名省略了哪些 A 编号。这是唯一的覆盖义务承担者 |
| 跳过 | 条件不满足：**不画**完整图，也不画要点图。在 `### 时序（完整）` 下写 `（无足够 A 硬事实时序，跳过 mermaid）`。要点图不得越过此限制硬造边 |
| 要点图 | 条件已满足且完整图已出时：正文 `### 要点时序图` 至多一幅（显示节，不是 F 推理段）。**参与方**须是完整图参与方集合的子集（**可以相等**）。**消息/观察集合**须是完整图已有消息/观察的**真子集**；子集按事实比对（A 编号、时间、消息/观察性质、可证方向），不是原始标签字面相等——语义子集**不**允许改事实。**标签可缩短，但参与方、方向、时序和含义不得改变**；日志已明确标识的函数/接口/符号须保留原名与大小写，可简述可证行为/返回，不得用自造业务名或阶段名替换；无原函数名的观察保留原日志短语与已证状态，不猜函数名。不能因删中间节点而画成新的跨越调用；不能 invent 参与方或激活时段；同窗无序不串成确定先后；不把 B/C/D/E 推断画成 A 消息。若没有实际简化，**不画**第二幅 |
| 原名 | 时序图描述日志已明确标识的函数/接口/符号时，保留原名和大小写；可简述可证行为/返回，不能用自造业务名/阶段名替换；无原函数名的观察保留原日志短语和已证状态，不猜函数名。不是堆原始状态串，不要求每条观察强找函数；正文仍可用普通业务语言 |
| 无序 | 同戳/无法定序用 `Note over` 标「无序/同窗」，禁止为凑图假造先后 |
| 禁止 | 不把 B/C/D/E 推断画进任一时序图；不把客户措辞当消息；完整图与 A 列表须可对上；不把同窗独立对照画成跨组件因果边；**不得**把子模块与父组件画成平级泳道。真实子模块的内部泳道仅当有代码/架构证据且处于可证父组件边界内才允许（见「完整图」）；仅有上下文/CTID 线索时保留父泳道 + Note，不用 box 冒充已证归属 |
| 身份映射 | 两图共用同一份短映射（可放技术附录）：原日志名/别名、类型或未知、归入的父组件、本包证据、对应 A 编号。APID/pid/CTID 只作定位证据，**不是**组件定义；同 pid 不证明同组件或不同组件。映射不是新 API/schema 必填工程 |
| `autonumber` | 可选；只给图上已有消息加显示编号，不是 A 编号，也不是新事实 |
| 语法 | 每个 fence 必须是可解析的 mermaid `sequenceDiagram`（见硬语法表）。完整图画坏 = 未交 V11 |

**mermaid 硬语法（Skill 必守；客户 2026-11-04 复现炸图）**

| 规则 | 要求 |
|------|------|
| `Note over` 参与方数 | **只能 1 个或 2 个**。`Note over A,B:` 合法；`Note over A,B,C:` **非法**（mermaid.js：`Expecting 'TXT', got ','`）。≥3 角色同窗：拆成多条 `Note over`（两端或单角色），或只标首尾两端 |
| 消息文本 | 时间戳里的 `:`、中文标点、`/`、`×`、`–` 允许出现在 **冒号分隔符之后的整段文本**；不要在参与方名里塞这些字符 |
| 禁注释陷阱 | 消息/Note 正文 **禁止裸 `#`**（mermaid 会当行注释吃掉后半句）；需要井号时改写或去掉 |
| participant | 用已确认项目组件的稳定短名（如 `OtaClient`/`UCM`/`FA`/`FAS`/`CSM`）；`participant X as Y` 可选；不得 invent A 未支撑的项目组件；不得把 CTID/上下文别名直接列为泳道 |
| 自检 | 每个 `Note over` 逗号分隔的参与方 ≤2；**每个图**各自一个 ` ```mermaid ` 块；完整图与要点图合计至多两个 sequenceDiagram 围栏 |

实现落点：**Skill 约束即可**（写 `report.md` 时遵守 §0.1）。V1 已有 ARTIFACT/`report.md` 下载路径；Orchestrator **不做** mermaid 后处理；openapi **不扩**。Web 结果页可用 Pele 渲染围栏，并对 `### 时序（完整）` 提供默认可折叠与展开后的大视图/高度调整（最小前端变更，不改正文排版合同）。Stub 不执行 Skill 正文前，本条对真模型加载生效。Create 首轮 PROMPT 入口在仓内同步时须保留现行 v1.2.3 围栏键位，按本版改写约束句，不得用更旧的 v1.1 快照覆盖。

---

## 1. 链路拓扑（重建坐标）

```
Cloud ⇄ OtaClient(OTAM) ⇄ UCM Master
                ⇅              ⇅
               FA/FAS ⇄⇄⇄ CSM
                ⇅
         Diag/DPXY/总线 ⇄ 目标 ECU
OtaClient ⇄ IDC/HMI（车机交互，协议锁）
```

**两条主业务流（先验轨迹）**

| 流 | 正常跳变（摘要） |
|----|------------------|
| A 配置更新 | Cloud config → OtaClient（浅转发）→ FA |
| B 检查更新 | FA 采版本 → OtaClient→Cloud → 升级信息 → OtaClient 组 manifest → Master → CSM 前置条件（DriverApproval）→（后续）禁言/会话 → install → progress → 终态 |

扩展只靠**云下发配置**，不靠改协议。

---

## 2. 最小充分观测集（MSO）

### 2.1 定义

对断言 P，**最小充分观测集** MSO(P) = 使 P 可判定为真/假的最小字段集合。  
缺任一成员 → P 不得进入「硬事实」；至多按 §3 进「推断」或「缺口」。

### 2.2 公共字段（任何跨模块断言先看）

| ID | 字段 | 典型来源 |
|----|------|----------|
| G1 | 任务/战役 ID | OTAM / Master / FA taskId |
| G2 | 墙钟时间窗 + 时区依据 | DLT 时钟 vs 请求 epoch |
| G3 | 模块进程存活与 boot/uptime | 各 APID start / uptime 复位 |
| G4 | 当前跳变名（hop） | check / setMode / mute / install / progress / … |
| G5 | 调用→返回配对（或显式超时） | 同 correlation / 紧邻请求响应 |

### 2.3 按跳变的 MSO（核心表）

| 跳变 / 断言 | MSO 成员（缺一不可称硬事实） |
|-------------|------------------------------|
| **H-CLOUD** 车云往返成功/失败 | OtaClient 云请求；云响应码/体摘要；时戳。**禁止**用 FA 日志反推云格式对错 |
| **H-CFG→FA** 配置到达 FA | OtaClient 下发证据；FA 接收/应用证据 |
| **H-INV** 库存/版本采集 | FA 发 UDS/版本请求；应答或超时；`getInventoryResult` 终态 |
| **H-MANIFEST** manifest→Master | OtaClient 组包/发送；Master 接受侧证据（若有） |
| **H-PRECOND** 前置条件 | Master→CSM 下发；CSM 解析/结果；DriverApproval 相关态 |
| **H-MUTE** 禁言成败 | 调用方（OTAM）发出；FA `SetSilenceDiagData`（或等价）**返回值**；若判「不通」还需：超时/无路由 vs 显式拒（busy/reject）二选一证据 |
| **H-SESS** 诊断会话切换 | 请求；总线侧 0x10 等实际发送或明确未发；返回 |
| **H-INSTALL** 刷写已开始 | `install` Accept **且** 总线/UDS 出现刷写相关 Request（或目标 ECU 进入刷写会话证据）。**仅 Accept ≠ 已刷写** |
| **H-PROG** 进度语义 | `getUpdateProgress` 序列；state/progress/retry；是否触达配置超时 |
| **H-END** 任务终态 | 终态事件（成功/失败/取消）或明确「仍心跳、无终态」；相关模块 idle/非 idle |
| **H-BUS-ALIVE** 诊断传输存活 | **另一进程**同窗成功收发（如 CSM↔ECU），或 pcap 有他端流量 |
| **H-VEH** 车况切片 | 速度/档位/电源等与前置条件相关的信号源（CSM/车况通道） |

### 2.4 模块级「基线包」（捞日志优先级）

| 优先级 | 模块 | 基线要有 |
|--------|------|----------|
| P0 | FA/FAS | 全窗 DLT；含 UDS send/recv、callback in/out、busy、progress |
| P0 | OtaClient/OTAM | 同 taskId；禁言/install/progress 决策与错误 |
| P1 | CSM | 前置条件与同窗诊断对照 |
| P1 | Master | manifest/precond/战役态（consume 侧日志或状态文件） |
| P2 | Diag/DPXY + pcap | 判「进程内挂」vs「通道断」 |
| P2 | 目标 ECU | F187/F189 或刷写会话痕迹 |
| P3 | 状态落盘 | `ucm_*_state.json`、KVS 白名单键 |
| P3 | 车况 | 与 precond 相关信号 |

---

## 3. 缺口时允许的推断规则（闸门）

规则格式：`IF 缺口 THEN 允许/禁止 + 最高置信度档`。

| 规则 ID | 条件 | 允许 | 禁止 | 最高档 |
|---------|------|------|------|--------|
| R-GAP-01 | 有 FA 返回、无 OTAM | 描述 FA 被调与返回；推断「上游曾发起」 | 推断 OTAM 策略原因、重试预算、为何继续 install | MED |
| R-GAP-02 | 有 Accept、无总线 Request | 断言「接口层接受」；推断「未真正开刷」 | 「ECU 已刷成新版本」 | HIGH（未开刷）；LOW（版本） |
| R-GAP-03 | 有 busy/reject 正文 | 「可达但拒绝」 | 「服务不通/不可达」 | HIGH |
| R-GAP-04 | 仅超时、无正文 | 「调用方未在时限内得结果」 | 独断「对端死」或「忙」 | MED |
| R-GAP-05 | 同 ECU 同窗他进程诊断成功 | 「传输对部分进程可用」；支持「更像本进程故障」 | 「整车诊断总线全死」 | HIGH（排他总线全死） |
| R-GAP-06 | `callback in` 无 `out` 且此后零收发 | 「该回调路径未完成且 UDS 客户端停滞」 | 独断死锁 vs 空等 vs 锁类型 | HIGH（停滞）；MED（机制） |
| R-GAP-07 | 无 pcap / 无 DPXY | 可用 R-GAP-05/06 做进程内优先假设 | 「已证明通道层故障」 | MED |
| R-GAP-08 | 无车况信号 | 可列「前置条件可能相关」为缺口 | 「因车速/电源导致」作硬事实 | —（禁止作事实） |
| R-GAP-09 | 无 Master 日志 | 可从下游 FA/CSM 反推「曾有战役活动」 | 改写 Master 契约或内部态机细节 | LOW–MED |
| R-GAP-10 | 多场景相容同一残片 | **必须**输出备选场景集 | 只留一个故事且标 HIGH | 分叉各项 ≤MED，除非新观测排他 |
| R-GAP-11 | 协议字段语义不明（如 COMM=0/1/3） | 原样引用 | 发明字段含义 | — |
| R-GAP-12 | 窗内无重启、仅有历史重启 | 历史重启作背景 | 「窗内复位导致本次卡死」 | — |

**总闸**：任何推断必须能指回 ≥1 条硬事实时间点；不能只从「常理」起飞。

---

## 4. 异常偏离集（相对正常轨迹）

偏离 = 「正常 MSO 期望」−「本次观测」。用于定位与归类，不是根因标签本身。

### 4.1 通用偏离检测点

| 偏离 ID | 正常期望 | 异常观测 | 典型指向 |
|---------|----------|----------|----------|
| D-PAIR | 每个 `callback in` / 请求有 out/返回 | 未闭合配对 | 进程内挂起 |
| D-SILENCE | 跳变后应有总线 Request | Accept 后静默 | 发请求前阻塞 |
| D-BUSY | 禁言/诊断应处理或明确失败码 | 瞬时 busy | 会话被占用/未释放 |
| D-PROG0 | install 后 progress 上升或超时失败 | 长期 progress=0 + 心跳仍在 | 假安装 / 超时未开火 |
| D-SKIP | 禁言失败应停或降级策略显式化 | 失败后仍 install | 策略/配置/缺保护 |
| D-INV51 | 库存应收敛成功或明确失败后清场 | 长期 code 51 仍开新任务 | 带病进入战役 |
| D-CLOCK | 模块时钟单调一致 | 拼接乱序/双段未归并 | 观测质量问题先修 |
| D-REBOOT | 窗内 uptime 连续 | uptime 复位 | 重启切割上下文 |
| D-PRECOND | CSM 条件可解释 | 条件与车况矛盾或缺失 | 配置/车况/解析 |
| D-CLOUD | 云响应驱动下一跳 | 有下一跳无云证据 | 缺日志或旁路（旁路需强证） |

### 4.2 与 pv-093 的映射（示例，非特例规则）

| 客户现象 | 偏离 ID | 规格读法 |
|----------|---------|----------|
| 禁言失败 | D-BUSY + R-GAP-03 | 拒绝 ≠ 不通 |
| CCU progress 0 | D-PROG0 + D-SILENCE + R-GAP-02 | Accept≠开刷 |
| 任务无法结束 | D-PROG0（超时未触发） | 终态机未收敛 |
| 根因前移 | D-PAIR @ 07:52:12 | 窗前偏离致窗内连锁 |

---

## 5. 置信度可复用规格

### 5.1 三档定义（只许用这些词）

| 档 | 含义 | 写入许可 |
|----|------|----------|
| **HIGH** | 观测闭合且对主要竞争假说可排他 | 可进结论文首句 |
| **MED** | 观测部分闭合；≥1 个合理竞争假说未排他 | 进推断段，须列竞争 |
| **LOW** | 弱线索或强依赖缺失模块 | 仅作待验假设 / 复现建议 |
| **N/A** | 规则禁止断言 | 进缺口，不打分 |

### 5.2 计分维度（每条推断独立打）

对推断 I，打四维，再取**木桶短板**为最终档（禁止平均抬分）。

| 维 | HIGH | MED | LOW |
|----|------|-----|-----|
| **E 证据闭合** | MSO(I) 全满足 | 缺 1 个非关键成员，或仅下游反推 | 缺关键成员 |
| **X 排他性** | 主要竞争假说被观测否定 | 竞争仍在，但有偏向证据 | 多假说等价 |
| **C 对照轨迹** | 同包或同版本有成功对照，偏离可量化 | 有文档/契约对照，无同包对照 | 无对照 |
| **K 跨模块一致性** | ≥2 模块独立证据同向 | 单模块强证据 | 仅叙事拼凑 |

**短板规则**：最终档 = min(E,X,C,K)。任维 N/A → 整条 N/A。

### 5.3 上调 / 下调（显式，可审计）

| 条件 | 调整 |
|------|------|
| 同文件成功对照（如正常 `SetUDSData`） | C 可 → HIGH |
| 他进程同窗总线仍通 | 对「总线全死」X → HIGH 排他；对「本进程故障」E/X 上调一档（封顶 HIGH） |
| 仅单次异常无配对统计 | X 最高 MED |
| 日志截断 / 双段未按时间归并 | 全案 C 下调一档 |
| 依赖未进包的模块日志 | 涉该模块的 E 最高 MED |
| 协议字段未定义 | 相关语义 K=N/A |

### 5.4 场景级天花板（整案一句）

| 范围 | 计算 |
|------|------|
| 模块内（如仅 FA） | 该模块关键推断的最高短板档 |
| 跨模块链路 | 路径上各跳 min 档 |
| 整车场景 | 再与 H-VEH / 目标 ECU 可用性取 min；缺则整车天花板 ≤ LOW |

### 5.5 禁止事项

- 不用百分比冒充精度（对外可用「约 85–90%」仅作家内体感时，须同时给三档）  
- 不把「故事完整」当 HIGH  
- 不因客户描述与残片表面一致就抬档（描述只作假设入口）

---

## 6. 重建作业流程（可照做）

1. **鉴权观测质量**：格式、时区、是否拼接、截断、覆盖窗、模块清单 → 先写 C 缺口与质量对置信的下调。  
2. **对齐任务 ID 与时间窗**（± lead-in 允许为找 D-PAIR 根因前移）。  
3. **套正常先验轨迹**（流 A/B + 后续刷写链），标出期望跳变。  
4. **抽偏离集** D-* 。  
5. **对每个候选断言**：查 MSO → 硬事实或走 R-GAP-* → 按 §5 打短板档。  
6. **输出 A–E 五段**；备选场景未排他则保留。  
7. **补齐清单**：按 §2.4 优先级写「下一包要什么」。

---

## 7. 验收（本规格自身）

| 项 | 标准 |
|----|------|
| V1 | 任意新 OTA 残片可用 §6 跑完并产出 A–E |
| V2 | 每条推断能指到规则 ID + 四维短板 |
| V3 | pv-093 用本规格复述后，结论与试点报告同向（禁言=busy、未开刷、根因在窗前 D-PAIR） |
| V4 | 无 OTAM 日志时，不出现对 OTAM 策略的 HIGH 断言 |


---

## 7.1 三案压测补丁（v1.1 · 并入主规格）

来源：pv-093、A19-G、盲样四模块 DLT。下列条目**立即生效**，与上文冲突时以本节约为准。

### 跳变 / MSO 增补

| 跳变 | MSO 要点 |
|------|----------|
| **H-SWITCH** 切任务 | 旧/新 taskId；切任务发现时刻；派生 cancel 时刻与绑定对象（有则写 task 关联） |
| **H-CANCEL** 取消 | 调用方发出；UCM/FA 接受或失败码；**之后是否收敛到 IDLE/终态**（「返回成功 ≠ 已取消」） |
| **H-WAIT60** 策略等待 | 进入等待日志；等待时长（优先 uptime）；等待期内事件积压与出队 |
| **H-SWXFER** 软件包 TransferData 环 | 准备/块发送开始；下一次 `TransferData` 或显式失败/取消；同包成功对照 |
| **H-APPROVAL** 等安装确认 / 过期 | 进入 WaitForTrueRes 或等价；用户/IDC 确认或云端失效码（如 2001）；超时/取代 |

### 偏离增补

| ID | 含义 |
|----|------|
| D-ACCEPT-STALL | 命令被接受但状态不收敛 |
| D-POLL-NOTIMEOUT | 轮询等待无超时兜底（观察窗内） |
| D-STALE-CMD | 旧任务命令落到新任务会话 |
| D-LOG-CONTRADICT | 同函数先失败后「成功」打印（不采信成功行作唯一依据） |
| D-WAIT-BURST | 等待期事件积压后集中出队改变路径 |

### 闸门增补

| ID | 规则 |
|----|------|
| R-GAP-13 | 命令无 task/会话关联、仅靠时间归因 → 最高 **MED** |
| R-GAP-14 | 「观察窗内未触发超时」≠「系统无超时机制」→ 最高 **MED** |
| R-GAP-15 | 客户/工单状态名必须对齐日志状态名后才能进硬事实 |
| R-GAP-16 | 同源状态广播（如 Master→OTAM/CSM）在 K 维只算 **一份** 独立源 |
| R-GAP-17 | 有损抽取（strings/残缺 timeline）**不得**单独作硬事实；须无损解析或原始 Viewer 文本 |
| R-GAP-18 | **盲样模式**（无问题描述）：用样本内常模判异常；整案结论最高 **MED**；须先输出 campaign/task 总表 |

### 作业流修订（替换 §6 步骤 1–2 的强度）

0. 若抽取有损 → 先修解析（R-GAP-17）。  
1. **先列 taskId/campaign 总表**，再分析；禁止跨战役混算。  
1b. 时长与细顺序优先 **uptime**；存储时间若呈 batch flush，C 维下调。  
1c. 重启分类：整 ECU / 成组多进程 / 单进程退出 — 分列，勿混。  
4b. 有 ≥1 次同流程成功样本时，做**逐行断点 diff**（最强 C 维来源）。  
§2.4 基线包优先级改为：**按本断言涉及的跳变选 P0**（切任务案 P0=OTAM+Master，不必总是 FA）。

### 验收增补

| 项 | 标准 |
|----|------|
| V5 | A19-G 复述：卡在车辆包传输态、cancel 成功≠回 IDLE |
| V6 | 盲样：无标题时结论 ≤MED，且含 task 总表 |
| V7 | 矛盾「cancel 失败/成功」双日志不得仅采信成功行升至 HIGH |

## 7.2 feature-map 补丁（v1.2 · 并入主规格）

来源：客户 zip（`OTA Documents Base/feature-map/`、`Documents/OTA/Spec/IDC/`）。差异单：`log-inference-handoff/SPEC-v1.2-from-feature-map-delta.md`。
**排除**：一切 lab 桩（`/tmp/ota_lab_ecu_stub`、`OTA_LAB_CLOUD_BASE`、`OTA_LAB_PRECONDITION`、lab `POST /check|/install`、DMDiag 跳过、UDS `flag_` 置 1）——不进先验、不作 MSO 成员。站立约束不变；IDC 协议字段只引用不重定义。冲突时本节 > §7.1 > 正文，但不删除既有 H-*。

### 7.2.1 正常先验轨迹（细化流 A/B）

| 序 | 跳 | 正常期望（关键日志/状态） |
|----|----|--------------------------|
| 1 | 注册 | `CarRegister`→`/v50/vehicle/api/register` status 1000，secret/deviceId 非空；`****** 注册成功 *****`；内存 `OTAMASTER_CONFIGST`（KVS 此时**未**写 idlest） |
| 2 | 配置（流 A） | `/client/config` 1000 + `下行数据解析成功`→`UpdatePartConfigJson`(0x1)→FA 写 `FWLIST_MANIFEST.json`；KVS `MasterState=otamaster_idlest`；`****** 开始OTA轮巡检查*****` |
| 3 | 检查（流 B） | `CHECKNEWVERSION`→`/check`；新 taskId：`new task check result success,taskID:` + `****** 检查到新版本升级 ！！！*****:` → `CheckUpdateTask(Content).json`，`ApiDownload`，OtaClient→`OTAMASTER_SYNCINGST`；同 taskId：`****** 暂无新版本 ！！！*****:` |
| 4 | 软件包下载 | `TransferVehiclePackage/TransferStart/TransferData/TransferExit`；FA：`TransferStep::kTransferComplete`→`kCheckPackageIntegrity`→（非分段）`kMergePackage`→`kCheckIntegrityAfterMerge`→（加密）解密→`TransferPackageToFirware all complete` + `Report download progress and state all completion after transfer data complete.`；活动态**仍为 3** |
| 5 | 升级触发 | `CheckIfNeedNotifyDi(): notificationState: PROCESS`→`EnableApprovalRequiredAndWaitForTrueRes() begin`→`WaitForTrueRes() begin`；CSM `InstallTrigger`（`人机交互升级触发!`）→OtaClient `SWITCHINSTALL`→`OTAMASTER_INSTALLTRIGGER`；IDC Setter（installType=1）→提交→`SETUPDATEMODE`；`upgradeNow`→`调用ConditionCheckkStart`→kStart 准备→kStop 环境检查→`向Master发送DriverApproval(TURE)`→`WaitForTrueRes: receive approvalRequired is ok`→`SetMachineState(kProcessing)`（活动态 4） |
| 6 | ECU 刷写 | `ProcessSwPackage, subTransferId:`→`ProcessSwPackage initiated in fa`→`WaitForCSMRecoveryComplate`/`IsUpgradeEnvReady`→`EcuPowerOn`（+20s）→`31 01 2103`→`22 2104`→`22 F189` FinalCheck；失败支 `ExecuteRollback`（`DomainControllerRollback`）；同步（串行：`Do nothing in <Serial> upgrade mode.`）→`ProcessStep::ProcessSwpkg return true` |
| 7 | 激活/结束 | `UCMMASTER TURN TO ACTIVATING STATE`→`app->Activate begin`→`Activate is finished!`→kVehicleChecking→`Finalization of the Finish fa software package was successful`→`RolloutStep::ExecuteFinish wait_for`→活动态 0 `kIdle` |
| × | 新任务抢占 | 检查以新 taskId 返回成功，且 OtaClient 在 SYNCINGST…INSTALLTRIGGER：旧任务 `Install_Task_Invalid` → `StateCancelCallback` |

**三套状态值（读先验前必须标体系）**：活动态 `ucm_master_state.json currentState.uint8`（0 Idle/2 车辆包传输/3 软件包传输/4 Processing/5 Activating）；TransferStateType（Master→OtaClient，态 3 发 kTransferring，态 4 发 kUpdating=2）；OtaClient 状态（3=`OTAMASTER_CHECKST`）。CSM `campaign_state` 用活动态，`upgrade_state` 另一套。

### 7.2.2 H-期望 / MSO 增补与细化

| 跳变 | 类型 | MSO 要点 |
|------|------|----------|
| **H-REG** 注册 | ADD | 注册请求；status 1000；secret/deviceId 非空（空则对应「需要重新注册」日志）；`注册成功` 行。KVS idlest **不属于**本跳成功判据 |
| **H-CFG→FA** | REFINE | 在 v1 基础上：1000 **且** `下行数据解析成功`；`UpdatePartConfigJson` 返回（超时/`获取FA服务失败` 为失败）；FA 侧 manifest 写出。`ApiConfigUpdate=kSuccessed` 不保证零件文件写成（`GE_OTC_001`） |
| **H-CHECK** 检查更新 | ADD | 检查请求/返回码；新 taskId 双日志 + 任务文件 + `ApiDownload` 成功 + 非安装中。2001/3000/2003/3002/`kFileDownloadError` 各按其分支日志判，不互推 |
| **H-SWXFER** | REFINE | 增加 FA 侧子步完成日志与**两句完成日志**；判「下载完成」需两句齐全。`私有协议文件存在可以下载` 不是完成判据。`package file key is empty` = 失败 |
| **H-APPROVAL** | REFINE | 等待入口三行；确认判据 = `WaitForTrueRes: receive approvalRequired is ok`（或 `PROCESS Step EnableApprovalRequiredAndWaitForTrueRes false` = 拒/取消）；CSM 端 `DriverApproval(true,true)` 日志；活动态 3→4。CSM 五格（upgrade_state/campaign_state）按原表引用，`触发状态不满足`=`DriverApproval(false,false)` |
| **H-PRECOND-CSM** | ADD | `调用ConditionCheckkStart`；`upgradeState_==kInstallTrigger`（否则 `当前不是升级触发状态,不处理ConditionCheck请求!`）；kStart 准备结果；kStop 环境检查结果。补 v1 H-PRECOND（Master→CSM 下发）的执行侧 |
| **H-INSTALL** 刷写已开始 | REFINE | 保留 v1 定义（OTAM install Accept ∧ 总线/UDS Request）。Master/FA 侧等价证据：`ProcessSwPackage initiated in fa` **且** ≥1 条 `31 01 2103` 实际发送/应答证据。仅 `initiated` 无 UDS = D-SILENCE |
| **H-FLASH-OK** ECU 版本校验通过 | ADD | `22 F189` FinalCheck 应答 **且** 无 `0X22F189 FinalCheck rsp version format wrong` **且** 无 `DomainControllerRollback`；最好再有目标 ECU F189 读值。版本格式规则 17 字符（下标 12='S'，13='.'） |
| **H-METHOD-RET** 方法返回 | ADD | `ProcessStep::ProcessSwpkg return true` = FA future 完成并回 ready。**≠ 22F189 通过，≠ 未回滚**（任务 1016 回滚后仍有此行） |
| **H-ROLLBACK** | ADD | `format wrong` → `CheckOneTeamAndRollback` → `ExecuteRollback`/`DomainControllerRollback` |
| **H-ACT / H-FINISH** | ADD | 激活：`Activate is finished!`；Finish 成功：`Finalization of the Finish fa software package was successful` + `ExecuteFinish wait_for`。活动态回 0 本身**不是**成功（`ExecuteFinish failed` 亦回 0） |
| **H-PROG** | REFINE | 分两层，不互推：内部层 = v1 `getUpdateProgress`；IDC 层 = `UpdateProgressResult` Notifier/Getter 的 `progress`(0–100) 与 `installResult`（-1 无/0 成功/1 失败回滚失败/2 失败回滚成功/3 升级中）。失败结果在整任务结束后才设 |
| **H-CANCEL** | REFINE | 取消来源分三支，须标明：①云 2001（`处理云端2001错误码!!!`→`云端取消升级任务完成!!!`）②新 taskId 抢占（`Install_Task_Invalid`+`StateCancelCallback`）③IDC `installType=5`（`升级指令是取消升级`；Notifier 先 5、本地回 0 不再推送）。v1.1「返回成功≠已取消」仍生效 |

**H-APPROVAL · IDC Field 对齐注（只引用，不改协议）**  
IDC 侧可见 Field：`UpdateModeSelected`（Setter/Notifier；`taskId`、`installType` 1 立即 / 5 取消、`installTime` -1）、`SafeUpdateVerified`（`judgeState` 2 判断中 / 0 通过 / 1 不通过 / -1 不在判断；`conditions[].messageId`、`isSuccess`）、`UpdateProgressResult`、`PushNewVersionUpdate`（`isUpdate`、`upgradeMode`）。对齐关系：IDC Setter 写入只在 OtaClient `OTAMASTER_INSTALLTRIGGER` 生效（推断，标准无此名）；Setter 发出 ≠ ConditionCheck 通过 ≠ DriverApproval。条件不满足时 CCU 推送 `installType=0`（区别于取消后不推送的本地 0）。标准自相矛盾处（judgeState 结束值、isSuccess 失败值）按 R-GAP-11 原样引用。静默升级不推 IDC Field，缺 Field 不是异常。

### 7.2.3 偏离增补

| ID | 正常期望 | 异常观测 |
|----|----------|----------|
| D-APPROVAL-STALL | WaitForTrueRes 在确认后返回 | 停在 `WaitForTrueRes() begin`、活动态持续 3 |
| D-ROLLBACK-MASKED | `return true` 对应校验通过 | 同任务内 `format wrong` / `DomainControllerRollback` 且 `return true` |
| D-STATE-MIX | 状态数字注明体系 | 工单/报告把活动态、TransferState、OtaClient 态同数字混读 |
| D-DM-WAIT | DMDiagInterfaceClient 及时发现 | `Waiting for find DMDiagInterfaceClient instance...` 持续（上限 30min） |
| D-FINISH-FAIL | Finish 成功日志后回 Idle | `ExecuteFinish failed` 后回 0 |

### 7.2.4 闸门增补

| ID | 条件 | 允许 | 禁止 | 最高档 |
|----|------|------|------|--------|
| R-GAP-19 | 仅有 `ProcessSwpkg return true` | 「FA 方法完成、回 ready」 | 「22F189 通过 / ECU 已刷成 / 未回滚」 | HIGH（就绪）；N/A（刷成） |
| R-GAP-20 | 活动态回 0、无 Finish 成功行 | 「活动已收尾」 | 「Finish 成功」 | HIGH（收尾）；N/A |
| R-GAP-21 | TransferExit 返回 / FA state=0 | 「传输线程结束」 | 「已确认/已进入 Processing」 | HIGH |
| R-GAP-22 | 仅 IDC Setter / 提交入队证据 | 「用户指令已发出/已写入」 | 「DriverApproval 已发 / 已开刷」 | MED |
| R-GAP-23 | IDCUpdateMode installType=0（或 Getter 读到 0） | 列并发回写、取消后本地 0、条件不满足推 0 为备选 | 「从未提交 1」「取消未被接受」 | — |
| R-GAP-24 | 状态数字未标体系 | 原样引用 | 跨体系同数同读 | — |
| R-GAP-25 | IDC 侧超时显示（10s 无 judgeState=2、120s、三次 Getter 无果） | 「IDC 未在时限内收到」 | 当作 CCU `installResult`/失败码 | MED |
| R-GAP-26 | 仅 `22 2104` OK | 「安装结果读回 OK」 | 「版本格式检查通过」 | — |
| R-GAP-27 | 某接口 status 1000 | 该接口本义成功 | 跨接口推（注册 1000 ⇒ 配置成功等） | — |

### 7.2.5 作业流补注

步骤 3「套先验」改用 §7.2.1 七跳表；每条状态数字先标体系（R-GAP-24）。lab 包（出现 lab 桩标记/日志）须在 C 缺口注明「非产品路径」，其桩旁路跳不计为正常期望达成。

### 7.2.6 验收增补

| 项 | 标准 |
|----|------|
| V8 | 含 `return true` 且含 `format wrong` 的样本：结论写回滚，不写刷成（R-GAP-19） |
| V9 | IDC installType 0 不单独支撑「未提交/未取消」（R-GAP-23） |
| V10 | 重建文中无 lab 桩跳作为正常期望 |
| V11 | `report.md` 为可下载最终结论；**当且仅当** A 有时序硬事实**且**身份归一后 ≥2 参与方时，在 `### 时序（完整）` 含 **可解析** 覆盖用 mermaid sequenceDiagram（参与方为归一后的项目组件且 ⊆A；`Note over` ≤2；主时间线 A 覆盖；省略历史须点名 A 编号）；否则在该标题下写跳过注明，不因「仅有 A 事实」强制出图。可选 `### 要点时序图` 不计入覆盖：参与方 ⊆ 完整图；消息/观察为完整图真子集（按 A 编号/时间/性质/可证方向；标签可缩短但参与方、方向、时序和含义不得改变；日志已标明的函数/接口/符号保留原名，不自造替换）；无实际简化则不画第二幅（§0.1） |
| V12 | `report.md` 按 §0.1 正文/附录骨架：首个标题是 `#` 结论带 HIGH/MED/LOW（盲样 ≤ MED，且允许其前有质量 / task 总表）；紧随元信息表；有字面 `## 正文`（业务五段顺序：结论 → 关键时间线 → 依据 → 还不确定 → 下一步；可选 `### 要点时序图` 插在关键时间线之后、依据之前；只复述附录、不升档、无内部规则词堆砌）与字面 `## 附录`；附录内有 `## 路径（期望 vs 观测）`（diff 或跳过行）、字面 A–E 与 `## 下一包`；A 末有 `### 时序（完整）`；mermaid 规则同 V11；call-tree / fork tree 可选（fork 各分叉档 ≤ MED，R-GAP-10）。v1.2.3 及更早报告无正文/附录界标时不追溯失败 |

---

## 8. 修订

| 版本 | 变更 |
|------|------|
| v1 | 首版：MSO、缺口闸门、偏离集、置信度短板规则、作业流 |
| v1.1 | 三案压测并入：切任务/取消/等待/SW传输/审批跳变；D-ACCEPT-STALL 等；R-GAP-13…18；uptime/task总表/盲样MED；K维同源不计两份 |
| v1.2 | feature-map zip 并入（§7.2）：七跳先验+三套状态值；H-REG/CHECK/PRECOND-CSM/FLASH-OK/METHOD-RET/ROLLBACK/ACT-FINISH；细化 CFG/SWXFER/APPROVAL(+IDC Field 注)/INSTALL/PROG/CANCEL；D-APPROVAL-STALL 等 5；R-GAP-19…27；排除 lab 桩 |
| v1.2.1 | §0.1 交付物：`report.md` 可下载最终结论；有 A 硬事实时序则内嵌 mermaid `sequenceDiagram`（Skill-only；不动 openapi） |
| v1.2.2 | §0.1 mermaid 硬语法：`Note over` 仅 1–2 参与方；主时间线 A 全覆盖；禁止裸 `#`；V11 要求可解析 |
| v1.2.3 | §0.1 show-me 版式：`#` 一句结论+档打头、元信息表、`## 路径（期望 vs 观测）` path diff、可选 stuck call-tree / fork tree、`### 时序` 置于 A 末、`## 下一包`；A–E 与 mermaid 硬语法不变；新增 V12（Skill-only；不动 openapi / Orchestrator） |
| v1.2.4 | §0.1 正文/附录版式：`## 正文` 五段业务可读 + 可选 `### 要点时序图`；路径与 A–E、`## 下一包` 进 `## 附录`（字面 `##` 标题不变）；覆盖图固定 `### 时序（完整）`；取消「全报告恰好一个 mermaid 围栏」歧义；V11/V12 同步；推理规则与其它 V 不变（Skill-only；不动 openapi / Orchestrator） |
| v1.2.5 | §0.1 时序参与方身份：泳道须为已确认项目组件；包内观察用父组件 `Note over`；≥2 按归一后计；要点子集按事实比对；短身份映射附录；时序图保留日志已标明的函数/接口/符号原名（不自造业务名/阶段名替换）；V11 同步；V12/业务版式与 §1 起推理规则不变（Skill-only；不动 openapi / Orchestrator） |

下版候选：FA/OTAM API 附录码表；与 Log-Inference evidence schema（V1.x/V2）对齐字段名；Skill `ota-scene-reconstruct` 与本 SoT 同步机制。
