# TaskLife

TLC reached 18 states and 59 steps. The chart draws 10 states and 20 arrows.
The view hides 17 steps, so the chart does not draw them.

## FailedReleasesContainer breaks
The shortest path has 1 step:
0. 还没有任务
1. 第一条指令发送失败: 失败但容器仍在运行

## ReportedFailureIsFailed breaks
The shortest path has 2 steps:
0. 还没有任务
1. 你开始任务: 代理正在执行
2. 代理报告本轮失败: 本轮失败但仍显示进行中

## NotReapedWhileWorking breaks
The shortest path has 4 steps:
0. 还没有任务
1. 你开始任务: 代理正在执行
2. 时间过去了但仍然没有新日志: 代理仍在执行但没有新日志
3. 时间过去了但仍然没有新日志: 代理仍在执行且空闲时间已到
4. 空闲时间到了: 执行途中被空闲回收

## Rules that hold
TypeOK, StoppedMeansContainerDown, CompletedKeepsContainer, BusyMeansWorkingContainer, InjectedAtMostOnce, LiveContainerWasInjected, NoDeadlock
