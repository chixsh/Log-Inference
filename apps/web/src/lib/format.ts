export function displayTaskId(id: string): string {
  return `task_${id.replaceAll("-", "_")}`;
}

export function shortId(id: string): string {
  return id.slice(0, 8);
}

export function formatUtc(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const day = String(date.getUTCDate()).padStart(2, "0");
  const hours = String(date.getUTCHours()).padStart(2, "0");
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");
  const seconds = String(date.getUTCSeconds()).padStart(2, "0");
  return `${months[date.getUTCMonth()]} ${day}, ${date.getUTCFullYear()} ${hours}:${minutes}:${seconds} UTC`;
}

export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remain = seconds % 60;
  return [hours, minutes, remain].map((part) => String(part).padStart(2, "0")).join(":");
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function timeAgo(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "—";
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return "—";
  const seconds = Math.max(0, Math.floor((now - then) / 1000));
  if (seconds < 5) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  return `${Math.floor(minutes / 60)}h ago`;
}

export function statusClass(status: string): string {
  switch (status) {
    case "running":
      return "bg-sky-400/15 text-sky-300 ring-1 ring-sky-400/30";
    case "completed":
      return "bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-400/30";
    case "failed":
      return "bg-red-400/15 text-red-300 ring-1 ring-red-400/30";
    case "stopped":
      return "bg-slate-400/10 text-slate-300 ring-1 ring-slate-400/25";
    default:
      return "bg-amber-400/15 text-amber-200 ring-1 ring-amber-400/30";
  }
}

export function formatSeconds(value: number | undefined): string {
  if (value === undefined) return "";
  if (value < 10) return `${value.toFixed(1)}s`;
  return `${Math.round(value)}s`;
}
