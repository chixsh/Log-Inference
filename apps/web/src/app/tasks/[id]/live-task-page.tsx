"use client";

import { CheckCircle2, Copy, Play, Square } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { LogEvent, TaskDetail } from "@vtask/shared";
import { JsonView } from "@/components/json-view";
import { LogConsole, type LogFilter } from "@/components/log-console";
import { MetricsPanel } from "@/components/metrics-panel";
import { Timeline } from "@/components/timeline";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { api, postForm } from "@/lib/api";
import { displayTaskId, formatBytes, formatClock, timeAgo } from "@/lib/format";
import { OTA_SCENE_RECONSTRUCT_SKILL_ID } from "@/lib/ota-scene-prompts";

const GENERIC_CONTINUE = "Continue on the same container and summarize what changed.";

export function LiveTaskPage({ executePrompt }: { executePrompt: string }) {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const [task, setTask] = useState<TaskDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lines, setLines] = useState<LogEvent[]>([]);
  const [connected, setConnected] = useState(false);
  const [paused, setPaused] = useState(false);
  const [filter, setFilter] = useState<LogFilter>("all");
  const [clearedThrough, setClearedThrough] = useState(0);
  const [preview, setPreview] = useState<string | null>(null);
  const [continueOpen, setContinueOpen] = useState(false);
  const [stopOpen, setStopOpen] = useState(false);
  const [constraintsOpen, setConstraintsOpen] = useState(false);
  const [prompt, setPrompt] = useState(GENERIC_CONTINUE);
  const [promptEdited, setPromptEdited] = useState(false);
  const [followFile, setFollowFile] = useState<File | null>(null);
  const [acting, setActing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    // GENERIC_CONTINUE is the stock sentence, not text the user typed.
    if (promptEdited) return;
    if (task?.skill !== OTA_SCENE_RECONSTRUCT_SKILL_ID) return;
    if (!executePrompt) return;
    setPrompt(executePrompt);
  }, [executePrompt, promptEdited, task?.skill]);

  useEffect(() => {
    let cancel = false;
    const load = async () => {
      try {
        const next = await api<TaskDetail>(`/api/v1/tasks/${id}`);
        if (!cancel) {
          setTask(next);
          setError(null);
        }
      } catch (err) {
        if (!cancel) setError(err instanceof Error ? err.message : "Could not load the task");
      }
    };
    void load();
    const timer = setInterval(() => void load(), 1500);
    return () => {
      cancel = true;
      clearInterval(timer);
    };
  }, [id]);

  useEffect(() => {
    const source = new EventSource(`/api/v1/tasks/${id}/logs/stream`);
    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);
    source.onmessage = (event) => {
      try {
        const entry = JSON.parse(event.data) as LogEvent;
        setLines((current) => (current.some((item) => item.seq === entry.seq) ? current : [...current, entry]));
      } catch {
        // Ignore a malformed keepalive.
      }
    };
    return () => source.close();
  }, [id]);

  const artifactStamp = task?.artifacts.map((item) => `${item.filename}:${item.size}:${item.created_at}`).join("|") ?? "";
  const hasResult = artifactStamp.includes("result.json");

  useEffect(() => {
    if (!hasResult) return;
    let cancel = false;
    fetch(`/api/v1/tasks/${id}/artifacts/result.json`)
      .then((response) => (response.ok ? response.text() : null))
      .then((text) => {
        if (!cancel && text) setPreview(text);
      })
      .catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [hasResult, id, artifactStamp]);

  const containerUp = task?.container_status === "running";
  const previewUpdated = useMemo(
    () => task?.artifacts.find((item) => item.filename === "result.json")?.created_at,
    [task],
  );

  async function copyId() {
    await navigator.clipboard.writeText(id);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }

  async function submitContinue() {
    setActing(true);
    setActionError(null);
    try {
      if (followFile) {
        const body = new FormData();
        body.set("prompt", prompt);
        body.set("stream", "true");
        body.set("log", followFile, followFile.name);
        await postForm(`/api/v1/tasks/${id}/execute`, body);
      } else {
        await api(`/api/v1/tasks/${id}/execute`, {
          method: "POST",
          body: JSON.stringify({ prompt, stream: true }),
        });
      }
      setFollowFile(null);
      setContinueOpen(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Execute failed");
    } finally {
      setActing(false);
    }
  }

  async function submitStop() {
    setActing(true);
    setActionError(null);
    try {
      await api(`/api/v1/tasks/${id}/stop`, {
        method: "POST",
        body: JSON.stringify({ reason: "stopped from the console" }),
      });
      router.push(`/tasks/${id}/result`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Stop failed");
      setActing(false);
    }
  }

  if (error && !task) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <h1 className="text-xl font-semibold">Task unavailable</h1>
        <p className="mt-2 text-sm text-muted">{error}</p>
        <Link href="/history" className="mt-4 inline-block text-sm text-sky-300">
          Back to history
        </Link>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-[760px] flex-col gap-3 p-3">
      <header className="flex flex-wrap items-stretch divide-x divide-line overflow-hidden rounded-xl border border-line bg-card">
        <div className="flex items-center gap-2 px-4 py-3">
          <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_#22c55e]" />
          <span className="text-sm font-semibold">Live Task Execution</span>
        </div>
        <Meta label="Task ID">
          <span className="inline-flex items-center gap-2 font-mono text-xs">
            {task ? displayTaskId(task.task_id) : "…"}
            <button type="button" onClick={() => void copyId()} aria-label="Copy task id" className="text-faint hover:text-text">
              {copied ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </span>
        </Meta>
        <Meta label="Current Stage">{task?.current_stage ?? "Starting container"}</Meta>
        <Meta label="Model">{task?.model_display ?? "…"}</Meta>
        <div className="ml-auto flex items-center gap-3 px-4 py-2">
          <span className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs ${containerUp ? "bg-emerald-400/10 text-emerald-300" : "bg-slate-400/10 text-slate-300"}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${containerUp ? "bg-emerald-400" : "bg-slate-400"}`} />
            Container Status: {task?.container_status ?? "unknown"}
          </span>
          <span className="text-xs text-faint">{timeAgo(task?.last_heartbeat, now)}</span>
          <Link href={`/tasks/${id}/result`} className="text-xs text-sky-300 hover:text-sky-200">
            Result
          </Link>
        </div>
      </header>

      {actionError ? (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">{actionError}</div>
      ) : null}

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 xl:grid-cols-[250px_minmax(0,1fr)_300px]">
        <Timeline stages={task?.stages ?? []} active={Boolean(task?.busy) || lines.length > 0} />
        <LogConsole
          lines={lines}
          paused={paused}
          filter={filter}
          clearedThrough={clearedThrough}
          connected={connected}
          onPause={() => setPaused((value) => !value)}
          onFilter={setFilter}
          onClear={() => setClearedThrough(lines.at(-1)?.seq ?? 0)}
          onDownload={() => {
            window.location.href = `/api/v1/tasks/${id}/logs`;
          }}
        />
        <div className="flex min-h-0 flex-col gap-3 overflow-auto">
          {task ? (
            <MetricsPanel
              metrics={task.metrics}
              elapsedSeconds={task.uptime_seconds}
              onViewAll={() => setConstraintsOpen(true)}
            />
          ) : (
            <section className="rounded-xl border border-line bg-card px-3 py-6 text-sm text-muted">Loading constraints…</section>
          )}
          <section className="rounded-xl border border-line bg-card">
            <header className="flex items-center justify-between border-b border-line px-3 py-2.5">
              <div className="text-[11px] font-semibold tracking-[0.14em] text-muted">ARTIFACT PREVIEW</div>
              <div className="text-[11px] text-emerald-300">
                {previewUpdated ? `Updated ${timeAgo(previewUpdated, now)}` : "Waiting"}
              </div>
            </header>
            <div className="px-3 py-2 text-xs text-faint">result.json · JSON</div>
            <div className="max-h-52 overflow-auto border-y border-line bg-[#070d18]">
              {preview ? (
                <JsonView text={preview} className="max-h-52 px-1 py-1" />
              ) : (
                <div className="px-3 py-6 text-center text-xs text-faint">result.json appears when the agent finishes this turn.</div>
              )}
            </div>
            <div className="px-3 py-2">
              <Link href={`/tasks/${id}/result`} className="text-xs text-sky-300 hover:text-sky-200">
                View full artifact (result.json) →
              </Link>
            </div>
          </section>
          <section className="rounded-xl border border-line bg-card p-3">
            <div className="mb-2 text-[11px] font-semibold tracking-[0.14em] text-muted">ACTIONS</div>
            <div className="space-y-2">
              <Button type="button" className="w-full" disabled={!containerUp || task?.busy || acting} onClick={() => setContinueOpen(true)}>
                <Play className="h-4 w-4 fill-current" />
                {task?.busy ? "执行中…" : "继续执行"}
              </Button>
              <Button type="button" variant="danger" className="w-full" disabled={!containerUp || acting} onClick={() => setStopOpen(true)}>
                <Square className="h-3.5 w-3.5 fill-current" />
                结束任务
              </Button>
              <p className="text-[11px] leading-4 text-faint">Terminates the task immediately and cleans up resources.</p>
            </div>
          </section>
        </div>
      </div>

      <footer className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-line bg-card px-4 py-2 text-[11px] text-muted">
        <span>
          <span className="mr-2 text-faint">INTERRUPT STATUS</span>
          {acting && stopOpen ? "Stop requested" : "No interrupt requested"}
        </span>
        <span>Last Heartbeat {task?.last_heartbeat ? task.last_heartbeat.slice(11, 19) : "—"} · {timeAgo(task?.last_heartbeat, now)}</span>
        <span>Container Uptime {formatClock(task?.uptime_seconds ?? 0)}</span>
        <span>Logs Size {formatBytes(task?.log_bytes ?? 0)}</span>
        <span className="ml-auto inline-flex items-center gap-2 text-emerald-300">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          {containerUp ? "All systems normal" : "Container stopped"}
        </span>
      </footer>

      <Dialog open={continueOpen} onOpenChange={setContinueOpen}>
        <DialogContent>
          <DialogTitle>继续执行</DialogTitle>
          <DialogDescription>
            This prompt goes to container {task?.container_id || "—"}. The model config stays the one injected at creation.
            {task?.skill === OTA_SCENE_RECONSTRUCT_SKILL_ID
              ? " The first-round text is filled from the ota-scene-reconstruct template; edit it before sending. Attach further logs instead of pasting them."
              : ""}
          </DialogDescription>
          <Textarea
            value={prompt}
            onChange={(event) => {
              setPromptEdited(true);
              setPrompt(event.target.value);
            }}
            className="mt-4 min-h-32"
            aria-label="Continue prompt"
          />
          <label className="mt-3 block text-xs text-muted">
            Attach log file
            <input
              type="file"
              accept=".log,.txt,.md,.dlt,text/plain,text/markdown,application/octet-stream"
              className="mt-1 block w-full text-xs text-faint file:mr-3 file:rounded-md file:border-0 file:bg-[#12315c] file:px-3 file:py-1.5 file:text-xs file:text-white"
              onChange={(event) => {
                const next = event.target.files?.[0] ?? null;
                if (next && !/\.(log|txt|md|dlt)$/i.test(next.name)) {
                  setFollowFile(null);
                  setActionError("Log file must be .log, .txt, .md, or .dlt");
                  return;
                }
                if (next && next.size > 32 * 1024 * 1024) {
                  setFollowFile(null);
                  setActionError("Log file exceeds 32 MB");
                  return;
                }
                setActionError(null);
                setFollowFile(next);
              }}
            />
            <span className="mt-1 block text-[11px] text-faint">
              Optional .log, .txt, or .md, up to 32 MB. Stored under this container&apos;s workdir and referenced by path.
              {followFile ? ` Selected ${followFile.name}.` : ""}
            </span>
          </label>
          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setContinueOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={acting || prompt.trim().length === 0} onClick={() => void submitContinue()}>
              <Play className="h-4 w-4 fill-current" />
              Send
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={stopOpen} onOpenChange={setStopOpen}>
        <DialogContent>
          <DialogTitle>结束任务</DialogTitle>
          <DialogDescription>
            The container is destroyed and a later execute returns 409. Artifacts and logs stay available on the result page.
          </DialogDescription>
          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setStopOpen(false)}>
              Keep running
            </Button>
            <Button type="button" variant="danger" disabled={acting} onClick={() => void submitStop()}>
              <Square className="h-3.5 w-3.5 fill-current" />
              结束任务
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={constraintsOpen} onOpenChange={setConstraintsOpen}>
        <DialogContent>
          <DialogTitle>Constraints</DialogTitle>
          <DialogDescription>Limits reported for this container. Usage numbers come from the agent stub.</DialogDescription>
          <pre className="mt-4 max-h-80 overflow-auto rounded-lg bg-inset p-3 font-mono text-xs text-[#d5deea]">
            {JSON.stringify(task?.metrics ?? {}, null, 2)}
          </pre>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Meta({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-[160px] px-4 py-2">
      <div className="text-[10px] font-medium uppercase tracking-[0.14em] text-faint">{label}</div>
      <div className="mt-1 truncate text-sm">{children}</div>
    </div>
  );
}
