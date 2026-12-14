export type Scope = "user" | "project";

export interface Location {
  /** Folder the agent reads, relative to the home or project folder; null when it has none. */
  dir: string | null;
  /** True when the agent reads the shared .agents/skills folder itself, so no link is needed. */
  native: boolean;
}

export interface AgentInfo {
  id: string;
  name: string;
  user: Location;
  project: Location;
  docUrl: string;
}

const SKILLS_CLI = "https://github.com/vercel-labs/skills/blob/main/src/agents/definitions.ts";

export const AGENTS: AgentInfo[] = [
  {
    id: "claude-code",
    name: "Claude Code",
    user: { dir: ".claude/skills", native: false },
    project: { dir: ".claude/skills", native: false },
    docUrl: "https://github.com/vercel-labs/skills/blob/main/docs/commands.md",
  },
  {
    id: "codex",
    name: "Codex",
    user: { dir: ".agents/skills", native: true },
    project: { dir: ".agents/skills", native: true },
    docUrl: SKILLS_CLI,
  },
  {
    id: "cursor",
    name: "Cursor",
    user: { dir: ".agents/skills", native: true },
    project: { dir: ".agents/skills", native: true },
    docUrl: "https://cursor.com/docs/skills",
  },
  {
    id: "gemini-cli",
    name: "Gemini CLI",
    user: { dir: ".agents/skills", native: true },
    project: { dir: ".agents/skills", native: true },
    docUrl: "https://geminicli.com/docs/cli/skills/",
  },
  {
    id: "opencode",
    name: "OpenCode",
    user: { dir: ".agents/skills", native: true },
    project: { dir: ".agents/skills", native: true },
    docUrl: SKILLS_CLI,
  },
  {
    id: "github-copilot",
    name: "GitHub Copilot",
    user: { dir: ".copilot/skills", native: false },
    project: { dir: ".agents/skills", native: true },
    docUrl: SKILLS_CLI,
  },
  {
    id: "antigravity",
    name: "Antigravity",
    user: { dir: ".gemini/config/skills", native: false },
    project: { dir: ".agents/skills", native: true },
    docUrl: SKILLS_CLI,
  },
  {
    id: "openclaw",
    name: "OpenClaw",
    user: { dir: ".openclaw/skills", native: false },
    project: { dir: null, native: false },
    docUrl: SKILLS_CLI,
  },
];

export const agentIds = (): string[] => AGENTS.map((agent) => agent.id);

export function agentTable(): string[] {
  const rows = AGENTS.map((a) => {
    const where = (loc: Location): string =>
      loc.dir === null ? "-" : loc.native ? `${loc.dir} (reads it)` : `${loc.dir} (link)`;
    return `${a.id.padEnd(16)} user: ${where(a.user).padEnd(34)} project: ${where(a.project)}`;
  });
  return rows;
}
