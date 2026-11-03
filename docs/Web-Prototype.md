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
- 顶部：成功/失败横幅（如 MATCH SUCCESS / Interrupt Matched）
- 主区域：格式化 result.json 查看器（高亮关键字段）
- 侧边：
  - 下载产物包（ZIP）
  - 下载完整日志
  - 会话摘要（环境、时长、结果状态）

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
