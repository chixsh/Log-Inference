export const title = "一条验证任务";

export const colors = {
  开始前: "tan",
  执行中: "blue",
  轮次之间: "teal",
  失败: "orange",
  已结束: "purple",
};

export const group = (v) => {
  if (v.reaped_while_working) return "已结束";
  if (v.task === "absent") return "开始前";
  if (v.task === "stopped") return "已结束";
  if (v.task === "failed") return "失败";
  if (v.busy) return "执行中";
  return "轮次之间";
};

export const state = (v) => {
  if (v.task === "absent") return "还没有任务";
  if (v.reaped_while_working) return "执行途中被空闲回收";
  if (v.task === "stopped") return "已停止";
  if (v.task === "failed" && v.container === "up") return "失败但容器仍在运行";
  if (v.task === "failed") return "失败";
  if (v.failure_shown) return "本轮失败但仍显示进行中";
  if (v.busy && v.idle >= 2) return "代理仍在执行且空闲时间已到";
  if (v.busy && v.idle > 0) return "代理仍在执行但没有新日志";
  if (v.busy) return "代理正在执行";
  return "等待下一条指令";
};

const labels = {
  YouStart: "你开始任务",
  ContainerWontStart: "容器启动失败",
  ImportRejected: "日志导入被拒绝",
  FirstInstructionFails: "第一条指令发送失败",
  TheAgentFinishes: "代理完成本轮",
  TheAgentReportsTheTurnFailed: "代理报告本轮失败",
  YouSendAnother: "你发送下一条指令",
  YouEndTheTask: "你结束任务",
  TheContainerDies: "容器自己退出",
  IdleSweep: "空闲时间到了",
  QuietTick: "时间过去了但仍然没有新日志",
};

export const step = (action, from) => {
  if (action === "Done") return null;
  if (action === "QuietTick" && !from.busy) return null;
  if (from.busy && from.idle > 0 && action !== "QuietTick" && action !== "IdleSweep") return null;
  return labels[action] ?? action;
};
