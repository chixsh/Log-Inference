export function selectAcpPrompt(options: {
  backend: string;
  skillName: string;
  text?: string;
  skillsRoot?: string;
  firstTurn?: boolean;
}): string;

export function buildAcpPrompt(options: { backend: string; skillName: string; text?: string }): string;
