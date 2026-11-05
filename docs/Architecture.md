# 系统架构设计

## 1. 总体架构

```
[Web 前端]
      ↓
[Backend Orchestrator]
  ├── 任务与会话管理
  ├── Container 生命周期管理
  └── 指令下发 / 结果回收
        ↓
[Model Provider Layer]  ← 仅在 Container 创建时注入一次
        ↓
[Long-lived Container]
  ├── Agent Process（持续运行）
  ├── Session State（内存）
  ├── Working Directory / Artifacts
  └── ACP / stdin-stdout Channel
        ↓
[目标环境 / 设备]（由 Skill 通过工具访问）
```

## 2. 组件职责

| 组件 | 职责 |
|------|------|
| **Web 前端** | 任务表单、实时进度、结果展示、会话控制 |
| **Backend Orchestrator** | 任务调度、Container 注册表（task_id → container_id）、指令路由、产物同步、超时回收 |
| **Model Provider Layer** | 根据用户选择生成模型配置（环境变量、config.toml、API Key），仅在创建 Container 时注入 |
| **Long-lived Container** | 运行 Agent 进程，持有会话状态与工作目录，通过 ACP/管道与 Orchestrator 双向通信 |
| **Skill** | 由 Agent 加载并执行，包含具体验证逻辑；用户在创建任务时选择 |

## 3. 关键流程

1. 用户提交任务（BUG 描述 + Skill + 模型）→ Orchestrator 创建 Container。
2. 调用 Model Provider Layer 生成并注入模型配置，启动 Agent 进程并加载所选 Skill。
3. 通过 ACP / stdin-stdout 发送首个提示。
4. 后续步骤复用同一 Container，持续发送指令。
5. Agent 执行 Skill，产物写入 Container 工作目录。
6. Orchestrator 实时将输出与产物同步到前端。
7. 任务结束或空闲超时 → 收集最终结果 → 销毁 Container。

## 4. 状态与生命周期策略

- **主状态**：保留在 Long-lived Container 内（进程内存 + 工作目录）。
- **备份**：关键产物同步到外部存储，用于审计与故障参考。
- **生命周期**：创建 → 保持存活 → 复用 → 销毁。
- **资源控制**：空闲超时自动销毁；异常退出时标记任务失败。

## 5. 设计原则

- Model Provider Layer 与 Container 解耦，模型切换不影响 Skill。
- Container 以可靠性优先，状态不频繁外迁。
- 前端与后端通过任务 ID 关联，不直接感知 Container。
- Skill 选择在任务创建时确定，由 Agent 在 Container 内加载执行。

## 6. OpenAPI 接口定义

（完整 OpenAPI 规范见单独的 openapi.yaml 文件，这里保留架构相关说明）

接口覆盖：创建任务、列出任务、获取详情、删除任务（同时删除该 taskId 的 workdir 文件）、继续执行、结束任务、产物管理、实时日志流（SSE）。任务存储最多保留最新 3 条；创建将超出该上限时，按删除任务的同一路径清掉最旧的记录和文件。

详细 schema 与参数已在 openapi.yaml 中定义。

## 7. 时序图

### 7.1 创建任务并启动

```mermaid
sequenceDiagram
    participant User as 用户/前端
    participant Orch as Backend Orchestrator
    participant MPL as Model Provider Layer
    participant Cont as Long-lived Container
    participant Agent as Agent Process

    User->>Orch: POST /api/v1/tasks (description, skill, model)
    Orch->>MPL: 请求生成模型配置
    MPL-->>Orch: 返回 env / config.toml / API Key
    Orch->>Cont: 创建并启动 Container（注入配置）
    Cont->>Agent: 启动 Agent 并加载 Skill
    Agent-->>Cont: 就绪
    Cont-->>Orch: Container 就绪
    Orch-->>User: 返回 task_id + container_id
```

当 `skills/<skill-id>/PROMPT-TEMPLATE.md` 含标题为「首轮 execute」或 `execute-template` 的围栏时，Orchestrator 在 create 时只用该文件作第一条 ACP `prompt` 的主干：描述段加上首轮 execute 硬约束，并注入 skill id、任务 description（假设入口，R-GAP-15）以及 `IMPORT path=… bytes=… sha256=…` 行。没有该文件的技能仍把 description（有导入时再追加 IMPORT 行）原样下发。这条路径不读取 `docs/Prompt-Templates.md`。继续执行仍接受调用方自己的 `prompt` 并追加本轮 IMPORT。请求/响应形状不变。V1 stub 只记录 skill id，不加载、不执行 `SKILL.md`。

### 7.2 继续执行指令

```mermaid
sequenceDiagram
    participant User as 用户/前端
    participant Orch as Backend Orchestrator
    participant Cont as Long-lived Container
    participant Agent as Agent Process

    User->>Orch: POST /api/v1/tasks/{id}/execute (prompt)
    Orch->>Cont: 通过 ACP/stdin 下发指令
    Cont->>Agent: 转发 prompt
    Agent->>Agent: 执行 Skill（调用工具等）
    Agent-->>Cont: 输出与产物
    Cont-->>Orch: 实时回传日志/产物
    Orch-->>User: SSE 推送或轮询获取结果
```

### 7.3 结束任务

```mermaid
sequenceDiagram
    participant User as 用户/前端
    participant Orch as Backend Orchestrator
    participant Cont as Long-lived Container

    User->>Orch: POST /api/v1/tasks/{id}/stop
    Orch->>Cont: 发送停止信号
    Cont->>Cont: 收集最终产物
    Cont-->>Orch: 产物与最终状态
    Orch->>Cont: 销毁 Container
    Orch-->>User: 返回 stopped
```

## 8. 数据模型

### Task
| 字段 | 类型 | 说明 |
|------|------|------|
| task_id | UUID | 主键 |
| description | Text | BUG 描述 / 日志 |
| skill | String | 选择的 Skill |
| model | String | 选择的模型 |
| status | Enum | created / running / completed / failed / stopped |
| container_id | String | 关联的 Container |
| timeout_minutes | Integer | 空闲超时时间 |
| metadata | JSON | 自定义元数据 |
| created_at | DateTime | 创建时间 |
| updated_at | DateTime | 更新时间 |
| last_activity | DateTime | 最后活动时间（用于超时） |
| stopped_at | DateTime | 结束时间（可空） |

### Artifact
| 字段 | 类型 | 说明 |
|------|------|------|
| artifact_id | UUID | 主键 |
| task_id | UUID | 外键 |
| filename | String | 文件名 |
| path | String | 存储路径 |
| size | Integer | 文件大小（字节） |
| content_type | String | MIME 类型 |
| created_at | DateTime | 生成时间 |

### ContainerMapping
| 字段 | 类型 | 说明 |
|------|------|------|
| task_id | UUID | 主键 |
| container_id | String | Container ID |
| status | Enum | running / stopped |
| started_at | DateTime | 启动时间 |
| stopped_at | DateTime | 停止时间（可空） |

## 9. 部署说明

### 9.1 组件部署
- **Web 前端**：静态资源，Nginx 或 CDN 托管
- **Backend Orchestrator**：容器化部署（Docker / Kubernetes），连接 Container 运行时（Docker / Podman / K8s）
- **Model Provider Layer**：作为 Orchestrator 内模块或独立服务
- **Long-lived Container**：由 Orchestrator 动态创建，基于预构建镜像（内含 Agent CLI 与常用 Skill）
- **存储**：
  - 任务元数据：PostgreSQL / MySQL
  - 产物与日志：对象存储（S3 兼容）或共享卷

### 9.2 推荐部署拓扑
```
[Load Balancer]
     ↓
[Frontend (Nginx)]
     ↓
[Backend Orchestrator (replicas)]
     ↓
[Container Runtime]
     ↓
[Long-lived Containers]
     ↓
[External Storage / DB]
```

### 9.3 配置项
- 空闲超时时间（默认 30 分钟）
- 最大并发 Container 数量
- 模型配置源（环境变量或密钥管理服务）
- Skill 预置路径
- 日志保留天数

### 9.4 监控与运维
- Container 存活状态
- 任务执行时长与失败率
- 资源使用（CPU / 内存）
- 日志集中收集
- SSE 连接数

## 10. 视觉架构图

归档：`docs/prototypes/04-system-architecture.jpg`

示意：Create → Keep Alive → Reuse → Destroy；Model Provider Layer 仅创建时注入配置；Backend Orchestrator 经 ACP/stdin-stdout 与 Long-lived Container 内 Agent 持续通信。
