"use client";

import { Box, CircleHelp, Code2, ExternalLink, List, Menu, Settings, SquarePen, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Create Task", icon: SquarePen },
  { href: "/history", label: "Task History", icon: List },
  { href: "/devices", label: "Devices", icon: Box },
  { href: "/skills", label: "Skills", icon: Code2 },
  { href: "/settings", label: "Settings", icon: Settings },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  if (href === "/history") return pathname === "/history" || pathname.startsWith("/tasks");
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <div className="flex h-screen overflow-hidden bg-bg text-text">
      <aside className="hidden w-[248px] shrink-0 flex-col border-r border-line bg-sidebar md:flex">
        <Brand />
        <Nav pathname={pathname} onNavigate={() => undefined} />
        <Help />
      </aside>

      {open ? (
        <div className="fixed inset-0 z-40 md:hidden">
          <button className="absolute inset-0 bg-black/60" aria-label="Close menu" onClick={() => setOpen(false)} />
          <aside className="relative flex h-full w-[260px] flex-col border-r border-line bg-sidebar">
            <button
              className="absolute right-3 top-4 rounded-md p-1 text-muted"
              aria-label="Close menu"
              onClick={() => setOpen(false)}
            >
              <X className="h-4 w-4" />
            </button>
            <Brand />
            <Nav pathname={pathname} onNavigate={() => setOpen(false)} />
            <Help />
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-3 border-b border-line px-4 py-3 md:hidden">
          <button className="rounded-md p-1 text-muted" aria-label="Open menu" onClick={() => setOpen(true)}>
            <Menu className="h-5 w-5" />
          </button>
          <div>
            <div className="text-sm font-semibold">OTA Lab</div>
            <div className="text-[11px] text-faint">Firmware Verification Platform</div>
          </div>
        </div>
        <main className="min-h-0 flex-1 overflow-auto">{children}</main>
      </div>
    </div>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-3 px-4 py-5">
      <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#1d4ed8] text-white">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
          <path d="M12 3 20 7.5v9L12 21l-8-4.5v-9L12 3Z" />
          <circle cx="12" cy="12" r="2.1" fill="currentColor" stroke="none" />
        </svg>
      </span>
      <div>
        <div className="text-[15px] font-semibold leading-5">OTA Lab</div>
        <div className="text-[11px] text-faint">Firmware Verification Platform</div>
      </div>
    </div>
  );
}

function Nav({ pathname, onNavigate }: { pathname: string; onNavigate: () => void }) {
  return (
    <nav className="flex flex-1 flex-col gap-1 px-3">
      {NAV.map((item) => {
        const active = isActive(pathname, item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm",
              active ? "bg-[#12315c] text-white" : "text-[#b7c3d7] hover:bg-white/5",
            )}
          >
            <Icon className={cn("h-4 w-4", active ? "text-[#8eb6ff]" : "text-[#7f8da8]")} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function Help() {
  return (
    <div className="px-4 py-4">
      <div className="text-xs text-faint">Need help?</div>
      <Link href="/docs" className="mt-1 inline-flex items-center gap-1 text-sm text-[#d5deee] hover:text-white">
        <CircleHelp className="h-3.5 w-3.5 text-faint" />
        View Documentation
        <ExternalLink className="h-3.5 w-3.5 text-faint" />
      </Link>
    </div>
  );
}
