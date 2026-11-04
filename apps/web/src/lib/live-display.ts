import type { LogEvent, Stage } from "@vtask/shared";

const LINE = /^(\d{2}:\d{2}:\d{2}\.\d{3})\s+(\S+)\s+([\s\S]*)$/;

function parts(line: string): { stamp: string; level: string; message: string } | null {
  const match = LINE.exec(line);
  if (!match) return null;
  return { stamp: match[1], level: match[2], message: match[3] };
}

function rewrite(line: string, message: string): string {
  const parsed = parts(line);
  if (!parsed) return message;
  return `${parsed.stamp}  ${parsed.level.padEnd(10, " ")} ${message}`;
}

const TOOL_NAME = /^(?:grep|read|list|write|execute|edit|run)/i;

export function isHiddenToolLine(message: string): boolean {
  const match = message.trim().match(/^tool_call(?:_update)?:\s*(.*)$/i);
  if (!match) return false;
  const name = match[1].trim();
  return /^call[-_]/i.test(name) || TOOL_NAME.test(name);
}

export function isCallIdNoise(message: string): boolean {
  return isHiddenToolLine(message);
}

function isProse(message: string): boolean {
  return !message.startsWith("tool_call");
}

export function prepareLogLines(lines: LogEvent[]): LogEvent[] {
  const shown: LogEvent[] = [];
  for (const entry of lines) {
    const parsed = parts(entry.line);
    if (parsed && isHiddenToolLine(parsed.message)) continue;
    const previous = shown.at(-1);
    const previousParts = previous ? parts(previous.line) : null;
    if (
      parsed &&
      previous &&
      previousParts &&
      parsed.level === "INFO" &&
      previousParts.level === "INFO" &&
      isProse(parsed.message) &&
      isProse(previousParts.message) &&
      !parsed.message.startsWith("结论")
    ) {
      shown[shown.length - 1] = {
        ...previous,
        line: rewrite(previous.line, previousParts.message + parsed.message),
      };
      continue;
    }
    shown.push(entry);
  }
  return shown;
}

const DONE_BEFORE_EXECUTION = new Set(["init", "context", "planning"]);

export function lightStages(stages: Stage[], active: boolean): Stage[] {
  if (!active || stages.some((stage) => stage.status !== "pending")) return stages;
  return stages.map((stage) => {
    if (stage.id === "execution") {
      return {
        ...stage,
        status: "running" as const,
        substeps: stage.substeps?.map((sub) =>
          sub.id === "4.2" ? { ...sub, status: "running" as const } : sub,
        ),
      };
    }
    if (DONE_BEFORE_EXECUTION.has(stage.id)) return { ...stage, status: "done" as const };
    return stage;
  });
}
