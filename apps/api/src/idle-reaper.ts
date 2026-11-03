import type { Clock } from "./clock.js";
import type { Orchestrator } from "./orchestrator.js";

export class IdleReaper {
  constructor(
    private readonly orchestrator: Orchestrator,
    private readonly clock: Clock,
  ) {}

  async sweep(): Promise<string[]> {
    const reclaimed: string[] = [];
    for (const task of this.orchestrator.store.listTasks()) {
      if (task.status !== "running" && task.status !== "created" && task.status !== "completed") continue;
      const mapping = this.orchestrator.store.getContainer(task.task_id);
      if (!mapping || mapping.status !== "running") continue;
      const idleMs = this.clock.now() - Date.parse(task.last_activity);
      if (idleMs >= task.timeout_minutes * 60_000) {
        await this.orchestrator.reclaimIdle(task.task_id);
        reclaimed.push(task.task_id);
      }
    }
    return reclaimed;
  }
}
