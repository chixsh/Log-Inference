import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { render } from "pele";
import { describe, expect, it } from "vitest";
import {
  assignDiagramFrame,
  buildDiagramSrcdoc,
  DIAGRAM_FRAME_CSP,
  PELE_PACKAGE_VERSION,
  renderPeleDiagram,
  sandboxAllowsNothing,
  type DiagramFrameElement,
} from "../src/lib/pele-diagram";

class FakeFrame implements DiagramFrameElement {
  srcdoc = "";
  private readonly attrs = new Map<string, string>();

  constructor(private readonly ignoreSandbox: boolean) {}

  getAttribute(name: string): string | null {
    return this.attrs.has(name) ? this.attrs.get(name)! : null;
  }

  setAttribute(name: string, value: string): void {
    if (name === "sandbox" && this.ignoreSandbox) return;
    this.attrs.set(name, value);
  }

  removeAttribute(name: string): void {
    this.attrs.delete(name);
  }
}

const SEQUENCE = `sequenceDiagram
    participant DemoA
    participant DemoB
    DemoA->>DemoB: DEMO hello
    Note over DemoA: fixture note`;

describe("Pele diagram renderer", () => {
  it("uses published pele 1.13.0 and draws a sequenceDiagram", () => {
    expect(PELE_PACKAGE_VERSION).toBe("1.13.0");
    const drawn = renderPeleDiagram(SEQUENCE, "fixture");
    expect(drawn.mermaidType).toBe("sequence");
    expect(drawn.svg.trim().startsWith("<svg")).toBe(true);
    expect(drawn.svg).not.toMatch(/<\s*script/i);
    expect(drawn.svg).not.toMatch(/<\s*a\b/i);
    expect(drawn.svg).not.toMatch(/javascript\s*:/i);
    expect(drawn.svg).not.toMatch(/foreignObject/i);
  });

  it("leaves a malformed sequence diagram unrendered", () => {
    expect(() =>
      renderPeleDiagram(
        `sequenceDiagram
    Note over DemoA,DemoB,DemoC: illegal three-actor note
    this is not mermaid :::`,
        "bad",
      ),
    ).toThrow(/Expecting 'TXT'/);
  });

  it("does not insert javascript or https click targets", () => {
    const source = `flowchart LR
    A[hi] --> B[ok]
    click A "javascript:alert(1)"
    click B "https://example.invalid/evidence"`;
    const blocked = render(source, { links: false, images: false });
    expect(blocked.links).toEqual([]);
    expect(blocked.svg).not.toMatch(/href=/i);
    const inserted = renderPeleDiagram(source, "clicks");
    expect(inserted.svg).not.toMatch(/<\s*a\b/i);
    expect(inserted.svg).not.toMatch(/javascript\s*:/i);
    expect(inserted.svg).not.toMatch(/example\.invalid/);
  });

  it("does not keep a script tag from a sequence message", () => {
    const drawn = renderPeleDiagram(
      `sequenceDiagram
    participant A
    participant B
    A->>B: <script>alert(1)</script>`,
      "html",
    );
    expect(drawn.svg).not.toMatch(/<\s*script/i);
    expect(drawn.svg).not.toMatch(/onerror/i);
  });

  it("builds a sandboxed srcdoc without treating a substring blacklist as the boundary", () => {
    const marker = "UNIQUE_REPORT_STYLE_MARKER";
    const adversarial = `<svg xmlns="http://www.w3.org/2000/svg" onload=alert(1)><style>${marker}{color:red}</style><script>alert(1)</script></svg>`;
    const srcdoc = buildDiagramSrcdoc(adversarial);
    const head = srcdoc.slice(0, srcdoc.indexOf("</head>"));
    expect(head).toContain(DIAGRAM_FRAME_CSP);
    expect(head).not.toContain(marker);
    expect(srcdoc).toContain(adversarial);
    expect(srcdoc).not.toContain("allow-scripts");
    expect(srcdoc).not.toContain("allow-same-origin");
    expect(sandboxAllowsNothing("")).toBe(true);
    expect(sandboxAllowsNothing(null)).toBe(false);
    expect(sandboxAllowsNothing("allow-scripts")).toBe(false);
    expect(sandboxAllowsNothing("allow-same-origin")).toBe(false);

    const refused = new FakeFrame(true);
    expect(() => assignDiagramFrame(refused, adversarial)).toThrow(/sandbox is not empty/);
    expect(refused.srcdoc).toBe("");

    const accepted = new FakeFrame(false);
    assignDiagramFrame(accepted, adversarial);
    expect(accepted.getAttribute("sandbox")).toBe("");
    expect(accepted.getAttribute("allow")).toBeNull();
    expect(accepted.srcdoc).toContain(adversarial);
  });
});

describe("sandboxed diagram frame in Chrome", () => {
  it("keeps an adversarial SVG from running script, styling the host, or fetching a network URL", async () => {
    const chrome = ["/usr/local/bin/google-chrome", "/usr/bin/google-chrome"].find((candidate) => fs.existsSync(candidate));
    expect(chrome, "Chrome is required for the iframe isolation probe").toBeTruthy();
    const hits: string[] = [];
    const server = http.createServer((request, response) => {
      hits.push(request.url ?? "");
      response.writeHead(200, { "content-type": "image/svg+xml" });
      response.end("<svg xmlns='http://www.w3.org/2000/svg'/>");
    });
    const port = await awaitListen(server);
    const adversarial = `<!-- CONTROLLED TEST DATA. Not Pele output and not a report. -->
<svg xmlns="http://www.w3.org/2000/svg" onload="document.title='pwned';window.top.XSS=1">
<style>html,body,#host{color:rgb(255,0,0) !important;background:rgb(255,0,0) !important}</style>
<script>window.top.XSS=1;document.title='pwned'</script>
<image href="http://127.0.0.1:${port}/tracker.svg"/>
<rect width="20" height="20" onclick="window.top.XSS=1"/>
</svg>`;
    const srcdoc = buildDiagramSrcdoc(adversarial);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "u1-frame-"));
    const hostPath = path.join(dir, "host.html");
    fs.writeFileSync(
      hostPath,
      `<!DOCTYPE html><html><head><title>isolation-host</title></head><body>
<div id="host" style="color: rgb(1, 2, 3)">HOST</div>
<iframe id="frame" sandbox referrerpolicy="no-referrer" style="width:640px;height:240px;border:0"></iframe>
<pre id="probe">pending</pre>
<script>
try {
  const frame = document.getElementById("frame");
  frame.setAttribute("sandbox", "");
  frame.srcdoc = ${JSON.stringify(srcdoc).replaceAll("<", "\\u003c")};
  const report = (phase) => {
    let access = "unset";
    try {
      const doc = frame.contentDocument;
      access = doc ? "got-document" : "null-document";
    } catch (error) {
      access = "threw:" + (error && error.name);
    }
    document.getElementById("probe").textContent = JSON.stringify({
      phase,
      title: document.title,
      hostColor: getComputedStyle(document.getElementById("host")).color,
      access,
      xss: window.XSS || null,
      sandbox: frame.getAttribute("sandbox")
    });
  };
  report("assigned");
  frame.addEventListener("load", () => report("loaded"));
} catch (error) {
  document.getElementById("probe").textContent = JSON.stringify({ phase: "script-threw", message: String(error) });
}
</script></body></html>`,
    );
    const userData = path.join(dir, "chrome");
    const child = spawn(
      chrome!,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--disable-crash-reporter",
        "--disable-breakpad",
        "--no-first-run",
        "--disable-background-networking",
        `--user-data-dir=${userData}`,
        "--virtual-time-budget=8000",
        "--dump-dom",
        `file://${hostPath}`,
      ],
      { detached: true, stdio: ["ignore", "pipe", "pipe"] },
    );
    let dumped: { stdout: string; stderr: string };
    try {
      dumped = await chromeOutput(child, 25000);
      const probe = dumped.stdout.match(/<pre id="probe">([\s\S]*?)<\/pre>/);
      expect(probe, dumped.stderr.slice(0, 500)).toBeTruthy();
      const body = JSON.parse(probe![1].replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
      expect(body.title).toBe("isolation-host");
      expect(body.xss).toBeNull();
      expect(body.sandbox).toBe("");
      expect(body.access === "null-document" || String(body.access).startsWith("threw:")).toBe(true);
      expect(body.hostColor).toContain("1, 2, 3");
      expect(body.hostColor).not.toContain("255, 0, 0");
      expect(hits).toEqual([]);
    } finally {
      stopChromeOwnedBy(child, userData);
      server.close();
      removeOwnedTempDir(dir);
    }
  }, 40000);
});

function chromeOutput(child: ChildProcess, timeoutMs: number): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    child.stdout?.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    const timer = setTimeout(() => stopChromeOwnedBy(child, ""), timeoutMs);
    child.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once("exit", () => {
      clearTimeout(timer);
      resolve({ stdout, stderr });
    });
  });
}

function stopChromeOwnedBy(child: ChildProcess, userData: string): void {
  if (child.pid) {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
    }
  }
  if (!userData) return;
  const listed = spawnSync("ps", ["-eo", "pid,args"], { encoding: "utf8" });
  if (listed.status !== 0) {
    throw new Error(listed.stderr || "ps failed while stopping the Chrome probe");
  }
  for (const line of listed.stdout.split("\n")) {
    if (!line.includes(userData)) continue;
    const pid = Number(line.trim().split(/\s+/, 1)[0]);
    if (!Number.isInteger(pid) || pid <= 0) continue;
    try {
      process.kill(pid, "SIGKILL");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
    }
  }
}

function removeOwnedTempDir(dir: string): void {
  const deadline = Date.now() + 5000;
  while (true) {
    try {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 0 });
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== "ENOTEMPTY" && code !== "EBUSY" && code !== "EPERM") throw error;
      if (Date.now() >= deadline) throw error;
      spawnSync("sleep", ["0.2"]);
    }
  }
}

function awaitListen(server: http.Server): Promise<number> {
  return new Promise((resolve, reject) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        reject(new Error("probe server did not bind"));
        return;
      }
      resolve(address.port);
    });
  });
}
