# Web 原型设计说明

## 1. 创建任务页
- 左侧：大文本框，输入 BUG 描述 / 日志（支持 Markdown，带示例占位）
- 右侧配置区：
  - Skill 下拉选择（示例：verify-ota-flow）
  - Model 下拉选择
- 底部：主要按钮「开始执行」
- 侧边栏导航：创建任务、任务历史、设备、Skills、设置
- 整体：深色主题，卡片式布局，工程工具风格

## 2. 任务执行详情页
- 顶部栏：任务 ID、当前阶段/状态、模型、Container 状态（Running）
- 左侧：任务时间线（步骤列表，当前步骤高亮）
- 中间：实时 Agent 输出控制台（带暂停滚动、清空、下载日志按钮）
- 右侧：
  - 约束/资源信息（可选）
  - 产物预览（result.json 片段）
  - 操作按钮：继续执行、结束任务
- 底部状态栏：心跳、运行时长、日志大小、interrupt 状态

## 3. 结果详情页

U1 记录在 `docs/UX-U1.md`（本次交接范围，不是事先另有的已批准视觉稿）。参考图 `01-result-detail.jpg` 仍只是版式参考。

- 顶部标题是「入口未由接口记录」。模型名只用来说明当前代码规则会对应哪个入口，不是本任务的执行记录。运行态（completed / stopped / failed 等）不等于验证 PASS。系统核验结论固定显示「未提供」。
- 可选摘要只认报告首行字面 `# <结论> · HIGH|MED|LOW`。认不出则结论和置信档都是「未提供」，不从正文、任务状态或 result.json 猜测。不依赖未合并的 v1.2.3 路径标题。
- 主区域优先渲染**本任务**已有的 `report.md`（既有 `GET /api/v1/tasks/{id}/artifacts/report.md`）。v1.2.2 的 A–E 报告整篇可读、可下载。原文切换和下载走同一产物 URL。没有 `report.md` 时写明 not generated，不把它当成通过或失败。
- Markdown 按不可信内容渲染：不执行原始 HTML。围栏语言仍是 `mermaid`。图由本 PR 新增的 Pele 1.13.0 画出（`links`/`images` 关闭），只放在空 sandbox 的 srcdoc iframe 里，不插入宿主 DOM。画失败或隔离失败时留下原文。`main` 上原先没有 Mermaid.js 渲染器。证据链接只指向本文已有标题，或本任务产物列表里的文件名。
- `result.json` 传统查看器保留，报告缺失、损坏或读取失败时也不收起。
- 侧边仍是产物 ZIP、完整日志、产物列表、会话摘要。摘要里的结果行是任务运行态。

## 4. 任务列表页
- 表格列：任务 ID、创建时间、Skill、模型、状态、操作
- 支持按状态筛选、关键词搜索
- 点击进入执行详情或结果页

## 5. 交互要点
- 创建成功后自动跳转到执行详情页
- 执行详情页通过 SSE / WebSocket 实时推送输出
- 「继续执行」复用同一 Long-lived Container
- 结果页明确展示产物与下载入口

## 6. 视觉原型归档

图片目录：`docs/prototypes/`

| 文件 | 页面 |
|------|------|
| `03-create-task.jpg` | 创建任务页（OTA Lab） |
| `02-task-execution.jpg` | 任务执行详情页（Live Task Execution） |
| `01-result-detail.jpg` | 结果详情页（MATCH SUCCESS / Interrupt Tester 风格参考） |
