# portable-skills-cli — install an agent skill once and use it in Claude Code, Codex, Cursor and Gemini CLI

`npx portable-skills-cli add <repo>` puts a skill in `.agents/skills` once and makes every agent on your machine see it.

- **Zero runtime dependencies.** Node's standard library and the `git` you already have. The whole CLI is small enough to read in an hour.
- **One canonical copy, linked.** Skills land once in `.agents/skills/<name>` (project) or `~/.agents/skills/<name>` (user). Codex, Cursor, Gemini CLI and OpenCode read that folder directly. Only agents with their own folder get a link. Directory junctions on Windows (no admin needed), with a copy as a last resort.
- **AGENTS.md router.** `export agents-md` writes a marked "Skills" block (name, description, path), so any agent that reads `AGENTS.md` can open a skill on demand. No format translation.
- **Receipts with hashes.** Every install records the source, the commit and a sha256. `status` shows drift and broken links, and `remove` deletes exactly what was created.

## Use

```bash
# one skill from a repository that holds many
npx portable-skills-cli add anthropics/skills --skill pdf

# for you, in every project (default scope is project)
npx portable-skills-cli add anthropics/skills --skill pdf --scope user

# from a local folder or any git URL
npx portable-skills-cli add ./my-skill
npx portable-skills-cli add https://github.com/owner/repo.git

npx portable-skills-cli list
npx portable-skills-cli status           # exit 1 on drift or broken links
npx portable-skills-cli export agents-md # for agents without native skill support
npx portable-skills-cli remove pdf
npx portable-skills-cli agents           # the agent table
```

| Option | Meaning |
|---|---|
| `--scope user\|project` | `~/.agents/skills` or `./.agents/skills` (default `project`) |
| `--skill <name>` | pick a skill from a repository that has several; repeat for more |
| `--agents a,b` | link into these agents even if their folder does not exist yet |
| `--force` | replace a folder this tool did not create |

A repository with several skills is never installed whole by accident: without `--skill` the command lists the choices and stops. `add` never overwrites a folder it did not create.

## Agents

| Agent | User scope | Project scope |
|---|---|---|
| Codex | `~/.agents/skills` (reads it) | `.agents/skills` (reads it) |
| Cursor | `~/.agents/skills` (reads it) | `.agents/skills` (reads it) |
| Gemini CLI | `~/.agents/skills` (reads it) | `.agents/skills` (reads it) |
| OpenCode | `~/.agents/skills` (reads it) | `.agents/skills` (reads it) |
| Claude Code | `~/.claude/skills` (link) | `.claude/skills` (link) |
| GitHub Copilot | `~/.copilot/skills` (link) | `.agents/skills` (reads it) |
| Antigravity | `~/.gemini/config/skills` (link) | `.agents/skills` (reads it) |
| OpenClaw | `~/.openclaw/skills` (link) | none documented |

Links are made when the agent's folder already exists (for example `~/.claude`) or when you name the agent with `--agents`. Each row has a documentation link in `src/agents.ts`; an agent whose skill folder is not documented is not in the table.

## Receipts

`~/.agents/.portable-skills.json` (or `./.agents/.portable-skills.json` for project scope):

```json
{
  "version": 1,
  "skills": {
    "pdf": {
      "source": "https://github.com/anthropics/skills.git",
      "path": "skills/pdf",
      "commit": "<40-char sha>",
      "sha256": "sha256-<base64>",
      "scope": "user",
      "created": ["~/.agents/skills/pdf", "~/.claude/skills/pdf"]
    }
  }
}
```

## For coding agents

```
Shared skills live in .agents/skills/<name>/SKILL.md (one copy; other agent folders are links).
Add: npx portable-skills-cli add <git-url|path> --scope project   Remove: npx portable-skills-cli remove <name>
If this agent has no native skills, read the "Skills" block in AGENTS.md and open the listed SKILL.md when relevant.
```

## Docs

- [Use the same skill in Claude Code and Codex](docs/same-skill-claude-code-and-codex.md)
- [Do I need one copy of a skill per agent?](docs/one-copy-per-agent.md)
- [Skills for an agent with no skill support](docs/agent-without-skill-support.md)
- [Why does my agent show a skill twice?](docs/skill-shown-twice.md)
- [Remove a skill from all agents](docs/remove-a-skill.md)
- [portable-skills-cli vs SkillKit](docs/vs-skillkit.md)

## What this is not

No marketplace, search, ratings or recommendations. No translation of skills into other formats such as `.mdc`. No lockfiles or frozen team installs. No telemetry, accounts or session learning. No interactive prompts: flags only. No agents whose skill folder is not documented.

## Development

```bash
npm ci
npm run check    # biome, tsc, vitest
npm run build    # tsup -> lib/
```

Requires Node 22 or newer, and `git` for remote sources. MIT licensed.
