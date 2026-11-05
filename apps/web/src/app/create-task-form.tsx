"use client";

import { Code2, Cpu, FileText, Info, Play, SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Catalog } from "@vtask/shared";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { api, postForm } from "@/lib/api";
import { OTA_SCENE_RECONSTRUCT_SKILL_ID, type OtaScenePromptTemplates } from "@/lib/ota-scene-prompts";

const PLACEHOLDER = `Enter the bug description, error logs, or reproduction steps here…

Example:
Device fails to install OTA package on reboot.

Log:
[OTA] Download failed: 403 Forbidden
[OTA] Retrying…
[OTA] Verification failed: signature mismatch}

Reproduction steps:
1. Trigger OTA update
2. Reboot during download
3. Update fails after retry,`;

const EXAMPLE = `Device fails to install OTA package on reboot.

Log:
[OTA] Download failed: 403 Forbidden
[OTA] Retrying...
[OTA] Verification failed: signature mismatch

Reproduction steps:
1. Trigger OTA update
2. Reboot during download
3. Update fails after retry`;

export function CreateTaskForm({ prompts }: { prompts: OtaScenePromptTemplates }) {
  const router = useRouter();
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [skill, setSkill] = useState("verify-ota-flow");
  const [model, setModel] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [logFile, setLogFile] = useState<File | null>(null);
  const sceneReconstruct = skill === OTA_SCENE_RECONSTRUCT_SKILL_ID;

  function onLogFile(file: File | null) {
    if (!file) {
      setLogFile(null);
      return;
    }
    const problem = logFileProblem(file);
    if (problem) {
      setLogFile(null);
      setError(problem);
      return;
    }
    setError(null);
    setLogFile(file);
  }

  useEffect(() => {
    let cancel = false;
    api<Catalog>("/api/v1/catalog")
      .then((value) => {
        if (!cancel) setCatalog(value);
      })
      .catch((err: unknown) => {
        if (!cancel) setLoadError(err instanceof Error ? err.message : "Could not load skills and models");
      });
    return () => {
      cancel = true;
    };
  }, []);

  const ready = description.trim().length > 0 && skill.length > 0 && model.length > 0 && !submitting;

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!ready) return;
    setSubmitting(true);
    setError(null);
    try {
      const created = logFile
        ? await postForm<{ task_id: string }>("/api/v1/tasks", formWithLog({ description, skill, model }, logFile))
        : await api<{ task_id: string }>("/api/v1/tasks", {
            method: "POST",
            body: JSON.stringify({ description, skill, model }),
          });
      router.push(`/tasks/${created.task_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the task");
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto flex w-full max-w-[1180px] flex-col gap-5 px-4 py-6 md:px-6">
      <header>
        <h1 className="text-[28px] font-semibold tracking-tight">Create Verification Task</h1>
        <p className="mt-1 text-sm text-muted">
          Define a bug or verification scenario and select target scope to start execution.
        </p>
      </header>

      {loadError ? (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">{loadError}</div>
      ) : null}
      {error ? (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">{error}</div>
      ) : null}

      <div className="grid items-stretch gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.78fr)]">
        <section className="flex min-h-[540px] flex-col rounded-xl border border-line bg-card">
          <header className="flex items-start gap-3 border-b border-line px-4 py-3">
            <FileText className="mt-0.5 h-4 w-4 text-sky-300" />
            <div>
              <h2 className="text-sm font-semibold">BUG Description / Log Input</h2>
              <p className="text-xs text-faint">Provide a detailed bug description, error logs, or reproduction steps.</p>
            </div>
          </header>
          <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
            <div className="relative min-h-0 flex-1">
              <Textarea
                value={description}
                onChange={(event) => setDescription(event.target.value.slice(0, 10000))}
                placeholder={PLACEHOLDER}
                spellCheck={false}
                className="h-full min-h-[360px] pb-8 font-mono text-[13px]"
                aria-label="Bug description or log"
              />
              <div className="pointer-events-none absolute bottom-2 right-3 text-[11px] text-faint">
                {description.length} / 10000
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 text-xs text-muted">
              <span className="inline-flex items-center gap-2">
                <Info className="h-3.5 w-3.5 text-faint" />
                {sceneReconstruct
                  ? "Insert example fills description template A. Attach large logs; do not paste them into the description."
                  : "The more detail, the better the verification result."}
              </span>
              <span className="inline-flex shrink-0 items-center gap-3">
                <button
                  type="button"
                  className="text-sky-300 hover:text-sky-200"
                  onClick={() => setDescription(sceneReconstruct ? prompts.descriptionA : EXAMPLE)}
                >
                  Insert example
                </button>
                {sceneReconstruct ? (
                  <button
                    type="button"
                    className="text-sky-300 hover:text-sky-200"
                    onClick={() => setDescription(prompts.descriptionB)}
                  >
                    Insert blind example
                  </button>
                ) : null}
              </span>
            </div>
            <label className="block text-xs text-muted">
              Attach log file
              <input
                type="file"
                accept=".log,.txt,.md,.dlt,text/plain,text/markdown,application/octet-stream"
                className="mt-1 block w-full text-xs text-faint file:mr-3 file:rounded-md file:border-0 file:bg-[#12315c] file:px-3 file:py-1.5 file:text-xs file:text-white"
                onChange={(event) => onLogFile(event.target.files?.[0] ?? null)}
              />
              <span className="mt-1 block text-[11px] text-faint">
                Optional .log, .txt, .md, or .dlt, up to 32 MB. The orchestrator stores it in the task workdir and the agent receives the path, not the file body.
                {logFile ? ` Selected ${logFile.name} (${logFile.size.toLocaleString()} bytes).` : ""}
              </span>
            </label>
          </div>
        </section>

        <div className="flex flex-col">
          <section className="rounded-xl border border-line bg-card">
            <header className="flex items-start gap-3 border-b border-line px-4 py-3">
              <SlidersHorizontal className="mt-0.5 h-4 w-4 text-sky-300" />
              <div>
                <h2 className="text-sm font-semibold">Task Configuration</h2>
                <p className="text-xs text-faint">Choose the skill and model scope for this verification.</p>
              </div>
            </header>
            <div className="space-y-5 p-4">
              <label className="block">
                <span className="inline-flex items-center gap-2 text-sm font-medium">
                  <Code2 className="h-4 w-4 text-sky-300" />
                  Skill
                </span>
                <span className="mt-1 block text-xs text-faint">Select the skill that knows how to verify this scenario.</span>
                <span className="relative mt-2 block">
                  <Code2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-300" />
                  <select
                    aria-label="Skill"
                    value={skill}
                    onChange={(event) => setSkill(event.target.value)}
                    className="h-11 w-full appearance-none rounded-lg border border-line bg-inset pl-9 pr-8 text-sm outline-none focus:border-[#35548a]"
                  >
                    {(catalog?.skills ?? [{ id: "verify-ota-flow", label: "verify-ota-flow", summary: "" }]).map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </span>
              </label>
              <label className="block">
                <span className="inline-flex items-center gap-2 text-sm font-medium">
                  <Cpu className="h-4 w-4 text-sky-300" />
                  Model
                </span>
                <span className="mt-1 block text-xs text-faint">Select the device model to run verification against.</span>
                <select
                  aria-label="Model"
                  value={model}
                  onChange={(event) => setModel(event.target.value)}
                  className="mt-2 h-11 w-full appearance-none rounded-lg border border-line bg-inset px-3 text-sm outline-none focus:border-[#35548a]"
                >
                  <option value="">Select model...</option>
                  {(catalog?.models ?? []).map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>
          <div className="flex-1" />
          <Button type="submit" size="lg" disabled={!ready} className="mt-4 w-full">
            <Play className="h-4 w-4 fill-current" />
            {submitting ? "正在启动…" : "开始执行"}
          </Button>
        </div>
      </div>
    </form>
  );
}

function logFileProblem(file: File): string | null {
  const extension = file.name.includes(".") ? file.name.slice(file.name.lastIndexOf(".")).toLowerCase() : "";
  if (extension !== ".log" && extension !== ".txt" && extension !== ".md" && extension !== ".dlt") {
    return "Log file must be .log, .txt, .md, or .dlt";
  }
  if (file.size === 0) return "Log file is empty";
  if (file.size > 32 * 1024 * 1024) return "Log file exceeds 32 MB";
  return null;
}

function formWithLog(fields: Record<string, string>, file: File): FormData {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.set(key, value);
  body.set("log", file, file.name);
  return body;
}
