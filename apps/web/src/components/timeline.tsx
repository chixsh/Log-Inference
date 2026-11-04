import { Check, Circle } from "lucide-react";
import type { Stage } from "@vtask/shared";
import { lightStages } from "@/lib/live-display";
import { cn } from "@/lib/utils";
import { formatSeconds } from "@/lib/format";

export function Timeline({ stages, active = false }: { stages: Stage[]; active?: boolean }) {
  const shown = lightStages(stages, active);
  return (
    <section className="flex min-h-0 flex-col rounded-xl border border-line bg-card">
      <header className="flex items-center gap-2 border-b border-line px-3 py-2.5 text-[11px] font-semibold tracking-[0.14em] text-muted">
        <Circle className="h-3.5 w-3.5" />
        TASK TIMELINE
      </header>
      <ol className="min-h-0 flex-1 space-y-1 overflow-auto px-2 py-2">
        {shown.map((stage, index) => (
          <li key={stage.id} className="rounded-lg px-2 py-1.5">
            <div className="flex items-start gap-2">
              <StageMark status={stage.status} index={index + 1} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className={cn("text-sm", stage.status === "pending" ? "text-faint" : "text-text")}>
                    {index + 1}. {stage.label}
                  </div>
                  {stage.duration_s ? (
                    <span className="text-[11px] text-faint">{formatSeconds(stage.duration_s)}</span>
                  ) : stage.status === "running" ? (
                    <span className="text-[11px] text-sky-300">Running</span>
                  ) : null}
                </div>
                <div className="text-[11px] leading-4 text-faint">{stage.detail}</div>
              </div>
            </div>
            {stage.substeps && stage.status !== "pending" ? (
              <ul className="mt-1 space-y-1 pl-8">
                {stage.substeps.map((sub) => (
                  <li key={sub.id} className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="flex items-center gap-2 text-muted">
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          sub.status === "done" && "bg-emerald-400",
                          sub.status === "running" && "bg-sky-400",
                          sub.status === "pending" && "bg-[#334155]",
                          sub.status === "failed" && "bg-red-400",
                        )}
                      />
                      {sub.id} {sub.label}
                    </span>
                    <span className="text-[11px] text-faint">
                      {sub.status === "running" ? "Running" : sub.duration_s ? formatSeconds(sub.duration_s) : sub.status === "pending" ? "Pending" : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ol>
      <footer className="border-t border-line px-3 py-2 text-[11px] text-faint">Timeline updates every 1.5s</footer>
    </section>
  );
}

function StageMark({ status, index }: { status: Stage["status"]; index: number }) {
  if (status === "done") {
    return (
      <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-500/20 text-emerald-300">
        <Check className="h-3.5 w-3.5" />
      </span>
    );
  }
  if (status === "running") {
    return (
      <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-sky-500/20 text-[10px] text-sky-200 ring-1 ring-sky-400/50">
        {index}
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-red-500/20 text-[10px] text-red-200">
        {index}
      </span>
    );
  }
  return (
    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white/5 text-[10px] text-faint">
      {index}
    </span>
  );
}
