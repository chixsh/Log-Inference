"use client";

import { useEffect, useState } from "react";
import type { Catalog } from "@vtask/shared";
import { api } from "@/lib/api";

export default function SettingsPage() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Catalog>("/api/v1/catalog")
      .then(setCatalog)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load settings"));
  }, []);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
      <p className="mt-2 text-sm leading-6 text-muted">
        Model configuration is injected once, when the container is created. A follow-up execute reuses the same
        process and does not call the model provider again. V1 writes a placeholder key and does not call a real model.
      </p>
      {error ? <div className="mt-4 text-sm text-red-200">{error}</div> : null}
      <section className="mt-6 rounded-xl border border-line bg-card p-4">
        <h2 className="text-sm font-semibold">Idle timeout</h2>
        <p className="mt-1 text-sm text-muted">
          Default {catalog?.defaults.timeout_minutes ?? "…"} minutes with no task activity. The reaper then destroys
          the container. Set <code className="text-xs text-sky-200">IDLE_TIMEOUT_MINUTES</code> on the API to change
          the default. A create request can also pass <code className="text-xs text-sky-200">timeout_minutes</code>.
        </p>
      </section>
      <section className="mt-4 rounded-xl border border-line bg-card p-4">
        <h2 className="text-sm font-semibold">Models</h2>
        <ul className="mt-3 divide-y divide-line">
          {(catalog?.models ?? []).map((model) => (
            <li key={model.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span>{model.displayName}</span>
              <span className="font-mono text-xs text-faint">{model.id}</span>
            </li>
          ))}
          {!catalog && !error ? <li className="py-2 text-sm text-muted">Loading models…</li> : null}
        </ul>
      </section>
    </div>
  );
}
