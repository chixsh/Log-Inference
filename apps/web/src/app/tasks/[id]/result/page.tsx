"use client";

import { Check, Copy, Download, FileText, FolderArchive, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { TaskDetail } from "@vtask/shared";
import { JsonView } from "@/components/json-view";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { displayTaskId, formatBytes, formatUtc, shortId } from "@/lib/format";

interface ResultFile {
  session_id?: string;
  task_id?: string;
  container_id?: string;
  status?: string;
  summary?: string;
  match?: boolean;
  duration_ms?: number;
  completed_at?: string;
  skill?: string;
  model_display?: string;
  execution_count?: number;
  model_injections?: number;
}

export default function ResultPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [task, setTask] = useState<TaskDetail | null>(null);
  const [raw, setRaw] = useState<string | null>(null);
  const [missingArtifact, setMissingArtifact] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [nowLabel, setNowLabel] = useState("");

  async function load() {
    setError(null);
    try {
      const detail = await api<TaskDetail>(`/api/v1/tasks/${id}`);
      setTask(detail);
      const response = await fetch(`/api/v1/tasks/${id}/artifacts/result.json`);
      if (!response.ok) {
        setRaw(null);
        setMissingArtifact(true);
        return;
      }
      setMissingArtifact(false);
      setRaw(await response.text());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the result");
    }
  }

  useEffect(() => {
    void load();
    // The result page reloads on demand; the initial fetch is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    const tick = () => setNowLabel(formatUtc(new Date().toISOString()));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  const parsed: ResultFile | null = raw
    ? (() => {
        try {
          return JSON.parse(raw) as ResultFile;
        } catch {
          return null;
        }
      })()
    : null;
  const success = parsed?.status === "success" || parsed?.match === true;
  const failed = parsed?.status === "failed" || task?.status === "failed";

  async function copyJson() {
    if (!raw) return;
    await navigator.clipboard.writeText(raw);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }

  return (
    <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-4 px-4 py-5 md:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
        <div className="flex items-center gap-2">
          <Link href="/history" className="hover:text-text">
            Tasks
          </Link>
          <span className="text-faint">/</span>
          <span className="font-mono text-xs">{task ? displayTaskId(task.task_id) : shortId(id)}</span>
          <span className="text-faint">/</span>
          <span className="text-text">Result</span>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span>{nowLabel}</span>
          <button type="button" onClick={() => void load()} className="inline-flex items-center gap-1 hover:text-text" aria-label="Refresh">
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {error ? <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">{error}</div> : null}

      <section
        className={`flex flex-wrap items-center gap-4 rounded-xl border px-4 py-4 ${
          success
            ? "border-emerald-500/30 bg-emerald-500/10"
            : failed
              ? "border-red-500/30 bg-red-500/10"
              : "border-line bg-card"
        }`}
      >
        <div className={`grid h-12 w-12 place-items-center rounded-full ${success ? "bg-emerald-500 text-white" : failed ? "bg-red-500 text-white" : "bg-white/10"}`}>
          <Check className="h-6 w-6" />
        </div>
        <div className="min-w-[220px] flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-wide">
              {success ? "MATCH SUCCESS" : failed ? "VERIFICATION FAILED" : "RESULT PENDING"}
            </h1>
            <span className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-muted">
              {success ? "Verification matched" : failed ? "Needs another look" : "Waiting for result.json"}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted">
            {parsed?.summary ??
              (missingArtifact
                ? "The agent has not written result.json yet."
                : "The observed result matches the expected verification outcome.")}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-6 text-sm">
          <div>
            <div className="text-[11px] uppercase tracking-[0.12em] text-faint">Session ID</div>
            <div className="mt-1 font-mono text-xs">{parsed?.session_id ?? "—"}</div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-[0.12em] text-faint">Duration</div>
            <div className="mt-1 text-lg font-semibold">
              {parsed?.duration_ms !== undefined ? `${(parsed.duration_ms / 1000).toFixed(2)}s` : "—"}
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <section className="overflow-hidden rounded-xl border border-line bg-[#0b1220]">
          <header className="flex items-center justify-between border-b border-line px-3 py-2">
            <div className="inline-flex items-center gap-2 text-sm">
              <FileText className="h-4 w-4 text-muted" />
              result.json
            </div>
            <button type="button" onClick={() => void copyJson()} className="inline-flex items-center gap-1 text-xs text-muted hover:text-text" disabled={!raw}>
              <Copy className="h-3.5 w-3.5" />
              {copied ? "Copied" : "Copy JSON"}
            </button>
          </header>
          {raw ? (
            <JsonView text={raw} boxedKey="artifacts" className="max-h-[640px] px-2 py-3" />
          ) : (
            <div className="px-4 py-16 text-center text-sm text-muted">
              {missingArtifact ? "No result.json yet. The live page still has the container output." : "Loading result.json…"}
              <div className="mt-3">
                <Link href={`/tasks/${id}`} className="text-sky-300">
                  Back to live execution
                </Link>
              </div>
            </div>
          )}
        </section>

        <div className="flex flex-col gap-4">
          <section className="rounded-xl border border-line bg-card p-3">
            <h2 className="text-sm font-semibold">Artifacts & Downloads</h2>
            <div className="mt-3 space-y-2">
              <a
                href={`/api/v1/tasks/${id}/bundle.zip`}
                className="flex items-center gap-3 rounded-lg border border-line bg-inset px-3 py-3 text-sm hover:border-[#35548a]"
              >
                <FolderArchive className="h-4 w-4 text-sky-300" />
                <span>
                  <span className="block">Download Artifacts</span>
                  <span className="text-[11px] text-faint">ZIP Bundle</span>
                </span>
              </a>
              <a
                href={`/api/v1/tasks/${id}/logs`}
                className="flex items-center gap-3 rounded-lg border border-line bg-inset px-3 py-3 text-sm hover:border-[#35548a]"
              >
                <Download className="h-4 w-4 text-sky-300" />
                <span>
                  <span className="block">Download Full Log</span>
                  <span className="text-[11px] text-faint">{task ? displayTaskId(task.task_id) : "task"}.log</span>
                </span>
              </a>
            </div>
            <ul className="mt-3 space-y-1 text-xs text-muted">
              {task?.artifacts.map((artifact) => (
                <li key={artifact.filename} className="flex items-center justify-between gap-2">
                  <a className="truncate text-sky-300 hover:text-sky-200" href={`/api/v1/tasks/${id}/artifacts/${encodeURIComponent(artifact.filename)}`}>
                    {artifact.filename}
                  </a>
                  <span className="text-faint">{formatBytes(artifact.size)}</span>
                </li>
              ))}
              {task && task.artifacts.length === 0 ? <li className="text-faint">No files yet.</li> : null}
            </ul>
          </section>

          <section className="rounded-xl border border-line bg-card p-3 text-sm">
            <h2 className="text-sm font-semibold">Session Summary</h2>
            <dl className="mt-3 space-y-2">
              <Row label="Environment" value="Long-lived container" />
              <Row label="Target" value={task ? `${task.skill} · ${task.model_display}` : "—"} />
              <Row label="Started At" value={formatUtc(task?.created_at)} />
              <Row label="Completed At" value={formatUtc(parsed?.completed_at ?? task?.updated_at)} />
              <Row label="Triggered By" value="Web console" />
              <Row label="Runner" value={task?.container_id || "—"} />
              <Row label="Injections" value={parsed?.model_injections !== undefined ? String(parsed.model_injections) : "—"} />
              <Row label="Executions" value={parsed?.execution_count !== undefined ? String(parsed.execution_count) : String(task?.execution_count ?? "—")} />
              <div className="flex items-center justify-between gap-3 pt-1">
                <dt className="text-faint">Result</dt>
                <dd className={success ? "text-emerald-300" : failed ? "text-red-300" : "text-muted"}>
                  {success ? "Success" : failed ? "Failed" : task?.status ?? "—"}
                </dd>
              </div>
            </dl>
            <Button asChild variant="outline" className="mt-4 w-full">
              <Link href={`/tasks/${id}`}>View Session Details →</Link>
            </Button>
          </section>
        </div>
      </div>
      <footer className="flex items-center justify-between text-[11px] text-faint">
        <span>All timestamps are UTC</span>
        <span>OTA Lab verification console</span>
      </footer>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-faint">{label}</dt>
      <dd className="max-w-[180px] text-right text-xs text-[#d5deea]">{value}</dd>
    </div>
  );
}
