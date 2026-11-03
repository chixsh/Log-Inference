# Docker 迁移内存预算（验证任务系统）

## 1. 背景

验证任务系统 **V1** 当前用 **Node 子进程** 模拟 Long-lived Container（假 ACP：stdin/stdout JSON-line），不是 Docker。任务元数据在内存；产物可落盘。

`Architecture.md` 的目标运行时是 **Docker / Podman / K8s**（预构建镜像 + Orchestrator 动态创建容器）。用户侧设备 **物理内存不足 4GB**（或刚好 4GB）时，迁移前必须按本清单做内存预算，避免把「架构选项」和「并发/堆」混为一谈。

相关评估基线（Linux 原生引擎，非 Docker Desktop）：

| 项 | 典型量级 |
|----|----------|
| `dockerd` RSS | ~70–110 MB |
| `containerd` RSS | ~50–65 MB |
| 引擎合计（无业务容器） | ~120–170 MB（预算按 **~150–200 MB**） |
| 每容器 shim / proxy | ~4–12 MB（`userland-proxy: false` 可压到约 4–6 MB） |
| 镜像层 | 主要占磁盘；页缓存可回收 |

**引擎本身不会单独吃垮 4GB**；真正吃内存的是 **Agent 进程**（以及本机 Orchestrator）。

## 2. 迁移触发条件（何时该迁 Docker）

满足任一即可启动迁移（仍受第 3 节预算约束）：

1. 需要 **镜像级复现**（同一 Agent CLI + Skill 基线跨机一致）。
2. 需要 **强隔离 / cgroup 硬限**（防 Agent 拖垮主机；`--memory` 可杀容器而不必杀整机关键进程）。
3. 需要对接 **Podman / K8s** 或实验室统一容器运行时，与 Architecture 部署章对齐。
4. 需要多机/多人共用同一套容器镜像，而不是本机 Node 依赖树。

**暂不迁移**（继续 V1 子进程）当：

- 仍在 V1 验收 / 假 ACP stub 阶段；
- 设备 ≤4GB 且优先保证可跑通单任务链路；
- 尚未需要隔离与镜像分发。

## 3. 内存预算表（单机 4GB、单 Agent）

物理内存按 **4096 MB**；数字为**预留/上限**，不是实测均值。

| 预算槽 | 建议 | 说明 |
|--------|------|------|
| **Docker 栈预留** | **200 MB** | dockerd + containerd + 1× shim + 余量 |
| **Agent 容器 `--memory`** | stub：**256 MB**；真 Agent：**1024–1536 MB** | 先单任务实测再定硬上限 |
| **Orchestrator** | **512 MB** 软上限 | API/Web（若同机 Node） |
| **OS 保护** | **≥1 GB** | 不给容器抢；含 ssh/日志/驱动等 |
| **并发** | **默认 1** | 第二容器仅在实测空闲 >800 MB 时考虑 |

粗算占用（迁移后、一任务）：

- OS ≥1 GB + Docker 栈 ~0.2 GB + Orchestrator ≤0.5 GB + Agent 上限 0.25–1.5 GB ≈ **接近或顶满 4GB**（真 Agent 取高档时必须压 Orchestrator 或禁用并发）。

## 4. 迁移步骤建议

1. **保持 V1 契约不变**：同 `task_id` → 同 `container_id`；模型只注入一次；stop / idle → 后续 execute **409**。
2. **先单 Agent 实测**：在目标 4GB（或同规格）机器上跑一条完整 create → SSE → execute → result → stop，记录：
   - 主机 `free -m` / cgroup `memory.current`
   - 容器内 Agent RSS（anon）
   - Orchestrator RSS  
   用实测值改写第 3 节的 Agent `--memory`，不要直接抄 1536。
3. **daemon 调优（Linux）**：
   - `"userland-proxy": false`（降低每容器 proxy 开销）
   - 明确日志驱动与磁盘上限，避免 json-file 撑爆盘
4. **硬限**：`docker run --memory=...`（或等价 Compose/K8s limit）；**禁止**无限制 Agent 上 4GB 机。
5. **并发闸门**：Orchestrator 默认 `maxConcurrentContainers = 1`；满员时拒绝或排队（与「砍并发」一致）。
6. **验收**：复跑 V1 smoke（同 container_id/pid 语义改为同 container_id；stop→409；idle 回收）。
7. **回滚路径**：保留 Node 子进程 runtime 适配层，切换失败可退回 V1。

## 5. 折中方案：containerd / Podman

若只要「容器运行时」、不一定要 Docker CLI 生态：

| 方案 | 相对 Docker 全栈 | 备注 |
|------|------------------|------|
| **仅 containerd**（+ nerdctl 等） | 约省 **`dockerd` ~70 MB** | 仍有 containerd + shim |
| **Podman**（常 rootless） | 无常驻 dockerd 模型；开销视实现 | 更贴近「省守护进程」 |
| 完整 Docker（dockerd+containerd） | 预算 **200 MB** 栈预留 | 与 Architecture 原文最直接对齐 |

4GB 上优先考虑 **Podman 或 containerd**，把省下的 ~70 MB 留给 Agent。

## 6. 缺内存时砍什么（硬规则）

> **缺内存时优先砍 Agent 并发与 Agent 堆，不是砍 Docker 这个架构选项。**

含义：

- 先降 **`maxConcurrentContainers`**（默认已是 1 则保持 1 / 拒绝新任务）。
- 再降 **Agent `--memory` / 模型侧上下文 / 工具并行**，必要时换更轻 Agent 镜像。
- **不要**因为 4GB 紧张就从 Architecture 里删掉容器运行时目标；引擎常驻税约 **150–200 MB**，相对真 Agent 堆通常是次要项。
- 仅当设备连「引擎 200 MB + 最小 stub Agent」都跑不动、且无隔离需求时，才继续用 Node 子进程作为**部署形态**，架构文档仍保留 Docker/Podman/K8s 为目标运行时。

## 7. 文档关系

- SoT：`/workspace/docs/PRD.md`、`Architecture.md`、`openapi.yaml`
- V1 实现缺口（进程 ≠ Docker）见云端 V1 完成报告 Gaps；本文件是**迁移预算与触发条件**，不是否定 V1 子进程验收。


## 8. Next：大日志文件 ingest + 路径引用（V1 之后）

### 8.1 背景（V1 现状）

V1 把用户导入的 BUG / 日志当作 **≤ 10000 字符** 的 `description` / `prompt` 字符串，经 ACP `prompt.text` **直送** Agent 子进程；超过该上限会被 Zod 校验拦住，无法创建或继续执行。

执行过程日志另存于 **MemoryStore** 内存：

- `logBuffers` 与 `task.logs` 各保留最近 **5000 行**（环形截断）
- SSE（`GET .../logs/stream`）先回放快照再按 `seq` 增量推送

因此：**大外部日志文件**既进不了 prompt，也没有「落盘再引用」路径；当前实现只适合短粘贴文本。

### 8.2 方案

1. **Ingest**：外部日志文件先写入该任务的 **workdir**（本地目录，与现有 `dataDir/<task_id>/` 一致），例如 `workdir/imports/<safe_name>.log`。
2. **Prompt 契约**：Orchestrator 发往 ACP 的 `prompt.text` **只含绝对路径引用**（及必要元数据：字节数、校验和），**不**内嵌日志正文。
3. **Agent 读取**：本机运行的 Agent 子进程按路径 **自己流式读取** 该文件；Orchestrator **不**实时转发文件内容。
4. **执行日志通道不变**：Agent 打出的运行日志仍经现有 ACP `log` 事件 → MemoryStore → SSE 增量推送（5000 行缓冲策略可另议，本条不改）。

示意：

```
用户上传大日志
    → API 落盘到 task workdir/imports/...
    → Orchestrator: prompt = "Read log at /.../workdir/imports/xxx.log (N bytes)"
    → Agent: 流式 open/read 该路径 → 分析
    → Agent log 事件 → SSE（快照+增量）
```

### 8.3 约束

| 约束 | 要求 |
|------|------|
| **沙箱路径** | 解析后的绝对路径必须落在该任务 `workdir` 之下（canonicalize 后 `startswith(workdir + sep)`）；禁止 `..`、符号链接逃逸、任意系统路径 |
| **禁止全量读入** | Agent **必须流式**读取（按块 / 按行）；禁止 `readFileSync` / 一次 `read()` 整文件进内存 |
| **大小与配额** | 实现侧应设单文件与任务 imports 总配额（具体数字在实现波次锁定；验收至少覆盖 >10KB） |
| **权限** | Agent 进程仅对 workdir 有读（imports）/ 写（artifacts）权限模型；Orchestrator 不把宿主机其他路径注入 prompt |

### 8.4 建议验收标准

1. 上传一份 **> 10KB** 的日志文件（明显超过 V1 的 10000 字符 prompt 上限）。
2. 文件出现在任务 **workdir** 下（路径可核对），且 create/execute 的 ACP prompt **仅含路径引用**、不含整段正文。
3. Agent（本机子进程）通过该路径 **读到内容**（可用 stub：流式读前 N 行并写入 `report.md` / 打 INFO log 证明）。
4. 执行过程日志仍走现有 **SSE**：**连接时快照 + 之后按 seq 增量**；不因文件 ingest 改为全量正文推送。
5. 负面用例：指向 workdir 外的路径被拒绝；Agent 侧对超大文件不得一次全读进内存（可用测试夹具或审查强制流式 API）。

### 8.5 文档关系

- 本节约为 **V1 之后** 的产品/架构 backlog，**不**改变 V1 验收范围。
- 与第 1–7 节 Docker 迁移独立：ingest 可在仍用 Node 子进程时实现；切 Docker 后同契约（路径在容器内 workdir 挂载点）。

## 9. Web 上传日志文件的链路

### 9.1 链路

```
Web 端选择/上传日志文件
    → Orchestrator API 接收
    → 校验（大小 / 类型 / 内容策略）
    → 落盘到该任务 workdir（如 workdir/imports/<safe_name>）
    → 生成 workdir 内绝对路径
    → ACP prompt 只携带该路径（+ 可选字节数 / 校验和）
    → Agent 子进程按路径流式读取
    → 执行过程日志仍经 MemoryStore → SSE（快照 + seq 增量）
```

要点：正文**不**经 Web→Agent 直传；Orchestrator 是唯一写 workdir、唯一拼 ACP 路径引用的一方。

### 9.2 为什么必须经过 Orchestrator

| 原因 | 说明 |
|------|------|
| **无 workdir 写权限** | 浏览器 / Web 前端不能直接写入任务 workdir；落盘只能由 Orchestrator（或同进程 API）完成。 |
| **边界校验** | 大小、类型、内容策略在 Orchestrator 层拦截；非法或超配额请求不到盘、不到 Agent。 |
| **沙箱路径生成** | 绝对路径由 Orchestrator 按 **任务 ID** 挂到该任务 `dataDir/<task_id>/`（imports 子目录）；保证 canonicalize 后仍在 workdir 内，避免前端自造路径逃逸。 |

### 9.3 与 §8 的关系

- **§8**：大日志 ingest + 路径引用的**总体方案**（落盘、prompt 契约、流式读、沙箱、验收轮廓）。
- **§9**：上传入口的**具体链路**——Web 如何把文件交到 Orchestrator，再进入 §8 的落盘与路径引用。

实现时先满足 §8 契约，再接本节约的 Web→API 入口；二者同一 workdir / ACP / SSE 通道。

### 9.4 验收标准

1. Web 上传一份 **> 10KB** 的日志文件。
2. Orchestrator **校验通过**后文件出现在该任务 **workdir**（路径可核对）。
3. 发往 Agent 的 ACP prompt **只含路径引用**（不含整段正文）。
4. Agent 通过该路径 **读到内容**（流式；可用 stub 证据）。
5. 执行过程日志仍走现有 **SSE**（连接快照 + 按 seq 增量），不因上传改为全量正文推送。
