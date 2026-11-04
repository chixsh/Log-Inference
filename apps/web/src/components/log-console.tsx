"use client";

import { Pause, Play, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import type { LogEvent } from "@vtask/shared";
import { prepareLogLines } from "@/lib/live-display";
import { cn } from "@/lib/utils";

const FILTERS = [
  { id: "all", label: "All Logs" },
  { id: "info", label: "INFO" },
  { id: "tool", label: "Tool calls" },
  { id: "error", label: "Errors" },
] as const;

export type LogFilter = (typeof FILTERS)[number]["id"];

export function LogConsole({
  lines,
  paused,
  filter,
  clearedThrough,
  connected,
  onPause,
  onFilter,
  onClear,
  onDownload,
}: {
  lines: LogEvent[];
  paused: boolean;
  filter: LogFilter;
  clearedThrough: number;
  connected: boolean;
  onPause: () => void;
  onFilter: (filter: LogFilter) => void;
  onClear: () => void;
  onDownload: () => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const visible = useMemo(
    () => prepareLogLines(lines).filter((line) => line.seq > clearedThrough && matches(line.line, filter)),
    [lines, clearedThrough, filter],
  );
  const toolCard = useMemo(() => latestOpenTool(visible), [visible]);

  useEffect(() => {
    if (paused) return;
    const node = scroller.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [visible, paused]);

  return (
    <section className="flex min-h-[420px] min-w-0 flex-col rounded-xl border border-line bg-card xl:min-h-0">
      <header className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <div className="mr-auto flex items-center gap-2 text-[11px] font-semibold tracking-[0.14em] text-muted">
          <span className={cn("h-2 w-2 rounded-full bg-emerald-400", connected && !paused && "pulse-dot")} />
          LIVE AGENT OUTPUT
          <span className="font-normal normal-case tracking-normal text-faint">
            {connected ? "Streaming" : "Reconnecting"}
          </span>
        </div>
        <button
          type="button"
          onClick={onPause}
          className="inline-flex h-7 items-center gap-1 rounded-md border border-line px-2 text-xs text-muted hover:text-text"
        >
          {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
          {paused ? "Resume Scroll" : "Pause Scroll"}
        </button>
        <select
          aria-label="Log filter"
          value={filter}
          onChange={(event) => onFilter(event.target.value as LogFilter)}
          className="h-7 rounded-md border border-line bg-inset px-2 text-xs text-muted"
        >
          {FILTERS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={onDownload}
          className="h-7 rounded-md border border-line px-2 text-xs text-muted hover:text-text"
        >
          Download
        </button>
        <button
          type="button"
          onClick={onClear}
          className="inline-flex h-7 items-center gap-1 rounded-md border border-line px-2 text-xs text-muted hover:text-text"
        >
          <Trash2 className="h-3 w-3" />
          Clear
        </button>
      </header>
      <div ref={scroller} className="min-h-0 flex-1 overflow-auto bg-[#070d18] px-3 py-2 font-mono text-[12.5px] leading-6">
        {visible.length === 0 ? (
          <div className="py-8 text-center text-sm text-faint">Waiting for agent output…</div>
        ) : (
          visible.map((entry) => <LogLine key={entry.seq} line={entry.line} />)
        )}
        {toolCard ? (
          <div className="mt-3 rounded-lg border border-[#24385c] bg-[#0c1628] px-3 py-2">
            <div className="text-[11px] uppercase tracking-wider text-violet-300">Tool call</div>
            <div className="mt-1 text-[13px] text-[#d6e4ff]">{toolCard}</div>
            <div className="mt-1 text-xs text-faint">Waiting for the tool result on this container…</div>
          </div>
        ) : null}
      </div>
      <footer className="flex items-center justify-between border-t border-line px-3 py-1.5 text-[11px] text-faint">
        <span>{paused ? "Scroll paused" : "Streaming · Auto-scroll enabled"}</span>
        <span>Buffer: {lines.length.toLocaleString()} lines</span>
      </footer>
    </section>
  );
}

function LogLine({ line }: { line: string }) {
  const match = /^(\d{2}:\d{2}:\d{2}\.\d{3})\s+(\S+)\s+([\s\S]*)$/.exec(line);
  if (!match) return <div className="whitespace-pre-wrap text-[#c5d0e0]">{line}</div>;
  const [, stamp, level, message] = match;
  return (
    <div className="whitespace-pre-wrap">
      <span className="text-[#64748f]">{stamp}</span>{" "}
      <span className={levelClass(level)}>{level.padEnd(10, " ")}</span>{" "}
      <span className="text-[#d5deea]">{message}</span>
    </div>
  );
}

function levelClass(level: string): string {
  if (level === "INFO") return "text-sky-300";
  if (level === "TOOL_CALL") return "text-amber-300";
  if (level === "TOOL_RESULT") return "text-emerald-300";
  if (level === "ERROR") return "text-red-300";
  if (level === "WARN") return "text-orange-300";
  return "text-muted";
}

function matches(line: string, filter: LogFilter): boolean {
  if (filter === "all") return true;
  if (filter === "info") return line.includes("  INFO");
  if (filter === "tool") return line.includes("TOOL_CALL") || line.includes("TOOL_RESULT");
  return line.includes("  ERROR") || line.includes("  WARN");
}

function latestOpenTool(lines: LogEvent[]): string | null {
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const text = lines[index].line;
    if (text.includes("TOOL_RESULT")) return null;
    if (text.includes("TOOL_CALL")) {
      return text.replace(/^.*TOOL_CALL\s+/, "");
    }
  }
  return null;
}
