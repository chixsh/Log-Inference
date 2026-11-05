export function selectAcpPrompt(options: {
  backend: string;
  skillName: string;
  text?: string;
  skillsRoot?: string;
  firstTurn?: boolean;
}): string;

export function buildAcpPrompt(options: { backend: string; skillName: string; text?: string }): string;

export function resolveProxyUrl(env?: NodeJS.ProcessEnv): string;

export function withProxyEnv(env?: NodeJS.ProcessEnv, proxyUrl?: string): Record<string, string>;

export function probeLocalHttpProxy(ports?: number[], host?: string): Promise<string>;

export function resolveGrokProxyUrl(env?: NodeJS.ProcessEnv): Promise<string>;

export function describeAgentNotification(message: unknown): { level: "INFO" | "WARN" | "ERROR"; message: string } | null;
