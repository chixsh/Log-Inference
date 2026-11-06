"use client";

import { RefreshCw, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { DeleteTaskResponse, TaskListResponse, TaskStatus } from "@vtask/shared";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { displayTaskId, formatUtc, statusClass } from "@/lib/format";

const FILTERS: Array<{ id: "" | TaskStatus; label: string }> = [
  { id: "", label: "All" },
  { id: "running", label: "Running" },
  { id: "completed", label: "Completed" },
  { id: "failed", label: "Failed" },
  { id: "stopped", label: "Stopped" },
];

export default function HistoryPage() {
  const [status, setStatus] = useState<"" | TaskStatus>("");
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [data, setData] = useState<TaskListResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setAppliedQuery(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let cancel = false;
    setLoading(true);
    const params = new URLSearchParams({ page: "1", page_size: "100", sort: "created_at" });
    if (status) params.set("status", status);
    if (appliedQuery) params.set("q", appliedQuery);
    api<TaskListResponse>(`/api/v1/tasks?${params.toString()}`)
      .then((value) => {
        if (!cancel) {
          setData(value);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancel) setError(err instanceof Error ? err.message : "Could not load tasks");
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, [status, appliedQuery, refreshKey]);

  async function removeTask(taskId: string) {
    setDeletingId(taskId);
    setError(null);
    try {
      await api<DeleteTaskResponse>(`/api/v1/tasks/${taskId}`, { method: "DELETE" });
      setData((current) => {
        if (!current) return current;
        const items = current.items.filter((item) => item.task_id !== taskId);
        if (items.length === current.items.length) return current;
        return { ...current, total: Math.max(0, current.total - 1), items };
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not delete task");
      setRefreshKey((value) => value + 1);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-4 px-4 py-6 md:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Task History</h1>
          <p className="mt-1 text-sm text-muted">
            Filter by status or search a task id, skill, model, or description. Only the latest 3 tasks are kept.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setRefreshKey((value) => value + 1)}
          aria-label="Refresh"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </Button>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((filter) => (
          <button
            key={filter.label}
            type="button"
            onClick={() => setStatus(filter.id)}
            className={`rounded-full px-3 py-1 text-xs ${
              status === filter.id ? "bg-[#12315c] text-white" : "border border-line text-muted hover:text-text"
            }`}
          >
            {filter.label}
          </button>
        ))}
        <label className="relative ml-auto min-w-[220px] flex-1 md:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search task id or description"
            className="h-9 w-full rounded-lg border border-line bg-inset pl-8 pr-3 text-sm outline-none focus:border-[#35548a]"
          />
        </label>
      </div>

      {error ? <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">{error}</div> : null}

      <div className="overflow-hidden rounded-xl border border-line bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-line text-[11px] uppercase tracking-[0.12em] text-faint">
              <tr>
                <th className="px-4 py-3 font-medium">Task ID</th>
                <th className="px-4 py-3 font-medium">Created</th>
                <th className="px-4 py-3 font-medium">Skill</th>
                <th className="px-4 py-3 font-medium">Model</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted">
                    Loading tasks…
                  </td>
                </tr>
              ) : null}
              {!loading && data && data.items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted">
                    No tasks match this filter. Create one from the sidebar.
                  </td>
                </tr>
              ) : null}
              {data?.items.map((item) => {
                const live = item.container_status === "running";
                return (
                  <tr key={item.task_id} className="border-b border-line/80 last:border-0">
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs text-[#d5deea]">{displayTaskId(item.task_id)}</div>
                      <div className="mt-1 max-w-[280px] truncate text-xs text-faint">{item.description}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted">{formatUtc(item.created_at)}</td>
                    <td className="px-4 py-3">{item.skill}</td>
                    <td className="px-4 py-3 text-muted">{item.model_display}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] uppercase ${statusClass(item.status)}`}>
                        {item.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-3 text-xs">
                        <Link className="text-sky-300 hover:text-sky-200" href={live ? `/tasks/${item.task_id}` : `/tasks/${item.task_id}/result`}>
                          {live ? "Live" : "Open"}
                        </Link>
                        <Link className="text-muted hover:text-text" href={`/tasks/${item.task_id}/result`}>
                          Result
                        </Link>
                        <button
                          type="button"
                          className="text-red-300 hover:text-red-200 disabled:opacity-50"
                          disabled={deletingId === item.task_id}
                          aria-label={`Delete ${displayTaskId(item.task_id)}`}
                          onClick={() => void removeTask(item.task_id)}
                        >
                          {deletingId === item.task_id ? "Deleting…" : "Delete"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
