"use client";

import { useMemo, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function JsonView({
  text,
  boxedKey,
  className,
}: {
  text: string;
  boxedKey?: string;
  className?: string;
}) {
  const pretty = useMemo(() => {
    try {
      return JSON.stringify(JSON.parse(text), null, 2);
    } catch {
      return text;
    }
  }, [text]);
  const lines = pretty.split("\n");
  const boxed = useMemo(() => boxLines(lines, boxedKey), [lines, boxedKey]);

  return (
    <div className={cn("overflow-auto font-mono text-[12.5px] leading-6", className)}>
      {lines.map((line, index) => (
        <div
          key={`${index}-${line}`}
          className={cn(
            "grid grid-cols-[2.5rem_minmax(0,1fr)]",
            boxed[index] && "bg-rose-500/10",
            boxed[index] && !boxed[index - 1] && "rounded-t-md ring-1 ring-rose-400/70",
            boxed[index] && !boxed[index + 1] && "rounded-b-md",
          )}
        >
          <span className="select-none pr-3 text-right text-[#52627a]">{index + 1}</span>
          <span className="whitespace-pre text-[#d5deea]">{colorize(line)}</span>
        </div>
      ))}
    </div>
  );
}

function boxLines(lines: string[], key: string | undefined): boolean[] {
  const flags = lines.map(() => false);
  if (!key) return flags;
  let active = false;
  let depth = 0;
  for (let index = 0; index < lines.length; index += 1) {
    if (!active && lines[index].includes(`"${key}"`)) active = true;
    if (!active) continue;
    flags[index] = true;
    for (const char of lines[index]) {
      if (char === "[" || char === "{") depth += 1;
      if (char === "]" || char === "}") depth -= 1;
    }
    if (depth <= 0 && lines[index].includes("]")) active = false;
  }
  return flags;
}

function colorize(line: string) {
  const parts: ReactNode[] = [];
  const pattern = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?/g;
  let last = 0;
  let key = 0;
  for (const match of line.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > last) parts.push(line.slice(last, index));
    if (match[1]) {
      parts.push(
        <span key={key} className={match[2] ? "text-sky-300" : "text-emerald-300"}>
          {match[1]}
        </span>,
      );
      key += 1;
      if (match[2]) parts.push(match[2]);
    } else if (match[3]) {
      parts.push(
        <span key={key} className="text-violet-300">
          {match[3]}
        </span>,
      );
      key += 1;
    } else {
      parts.push(
        <span key={key} className="text-amber-300">
          {match[0]}
        </span>,
      );
      key += 1;
    }
    last = index + match[0].length;
  }
  if (last < line.length) parts.push(line.slice(last));
  return parts;
}
