import type { Metrics } from "@vtask/shared";
import { formatClock } from "@/lib/format";

export function MetricsPanel({
  metrics,
  elapsedSeconds,
  onViewAll,
}: {
  metrics: Metrics;
  elapsedSeconds: number;
  onViewAll: () => void;
}) {
  const rows = [
    {
      label: "CPU Limit",
      value: `${metrics.cpu_limit.toFixed(1)} vCPU · Usage ${Math.round(metrics.cpu_usage * 100)}%`,
      pct: metrics.cpu_usage,
    },
    {
      label: "Memory Limit",
      value: `${metrics.memory_limit_gb.toFixed(1)} GB · Usage ${metrics.memory_used_gb.toFixed(2)} GB (${Math.round((metrics.memory_used_gb / metrics.memory_limit_gb) * 100)}%)`,
      pct: metrics.memory_used_gb / metrics.memory_limit_gb,
    },
    {
      label: "Time Limit",
      value: `${formatClock(metrics.time_limit_s)} · Elapsed ${formatClock(elapsedSeconds)}`,
      pct: metrics.time_limit_s === 0 ? 0 : elapsedSeconds / metrics.time_limit_s,
    },
    {
      label: "Max Tool Calls",
      value: `${metrics.max_tool_calls} · Used ${metrics.tool_calls} (${Math.round((metrics.tool_calls / metrics.max_tool_calls) * 100)}%)`,
      pct: metrics.tool_calls / metrics.max_tool_calls,
    },
    {
      label: "Output Size Limit",
      value: `${metrics.output_limit_mb.toFixed(1)} MB · Current ${metrics.output_used_mb.toFixed(2)} MB (${Math.round((metrics.output_used_mb / metrics.output_limit_mb) * 100)}%)`,
      pct: metrics.output_used_mb / metrics.output_limit_mb,
    },
  ];

  return (
    <section className="rounded-xl border border-line bg-card">
      <header className="border-b border-line px-3 py-2.5 text-[11px] font-semibold tracking-[0.14em] text-muted">
        CONSTRAINTS
      </header>
      <div className="space-y-3 px-3 py-3">
        {rows.map((row) => (
          <div key={row.label}>
            <div className="flex items-baseline justify-between gap-3 text-[11px]">
              <span className="text-faint">{row.label}</span>
            </div>
            <div className="mt-1 text-xs text-[#d5deea]">{row.value}</div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#132033]">
              <div
                className="h-full rounded-full bg-[#3b82f6]"
                style={{ width: `${Math.max(2, Math.min(100, row.pct * 100))}%` }}
              />
            </div>
          </div>
        ))}
        <button type="button" onClick={onViewAll} className="text-xs text-sky-300 hover:text-sky-200">
          View all constraints →
        </button>
      </div>
    </section>
  );
}
