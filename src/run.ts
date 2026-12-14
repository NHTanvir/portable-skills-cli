import { homedir } from "node:os";
import { parseArgs } from "node:util";
import { agentTable, type Scope } from "./agents.js";
import { defaultExec } from "./fetch.js";
import { add, type Ctx, exportAgentsMd, list, remove, status } from "./skills.js";

export interface Io {
  out: (text: string) => void;
  err: (text: string) => void;
  ctx: Ctx;
}

export const defaultIo = (): Io => ({
  out: (text) => process.stdout.write(`${text}\n`),
  err: (text) => process.stderr.write(`${text}\n`),
  ctx: { home: homedir(), cwd: process.cwd(), platform: process.platform, exec: defaultExec },
});

const USAGE = `portable-skills-cli <command> [options]

Commands:
  add <source>              install a skill once and link it into your agents
  remove <name>             delete exactly what this tool created for a skill
  list                      show installed skills
  status                    report drift and broken links (exit 1 if any)
  agents                    show the agent table
  export agents-md          write a "Skills" block into ./AGENTS.md

<source> is a folder, a git URL or owner/repo.

Options:
  --scope user|project      default: project
  --skill <name>            pick a skill from a repository that has several (repeatable)
  --agents a,b              link into these agents even if their folder is missing
  --force                   replace folders this tool did not create`;

const shortCommit = (commit: string): string => (commit === "local" ? commit : commit.slice(0, 7));

export function run(argv: string[], io: Io = defaultIo()): number {
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        scope: { type: "string", default: "project" },
        skill: { type: "string", multiple: true },
        agents: { type: "string" },
        force: { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
      },
    });
  } catch (error) {
    io.err((error as Error).message);
    return 2;
  }
  const [command, ...rest] = parsed.positionals;
  const { values } = parsed;
  if (!command || values.help) {
    io.out(USAGE);
    return command || values.help ? 0 : 2;
  }
  const scope = values.scope;
  if (scope !== "user" && scope !== "project") {
    io.err("--scope must be user or project");
    return 2;
  }
  try {
    switch (command) {
      case "agents":
        for (const row of agentTable()) io.out(row);
        return 0;
      case "add": {
        if (!rest[0]) {
          io.err("add needs a source");
          return 2;
        }
        const agents =
          typeof values.agents === "string"
            ? values.agents.split(",").map((a) => a.trim())
            : undefined;
        const results = add(io.ctx, {
          source: rest[0],
          scope: scope as Scope,
          skills: (values.skill as string[] | undefined) ?? [],
          agents,
          force: values.force === true,
        });
        for (const result of results) {
          io.out(`installed ${result.name}`);
          for (const path of result.created) io.out(`  ${path}`);
          for (const [agent, kind] of Object.entries(result.kinds)) io.out(`  ${agent}: ${kind}`);
        }
        return 0;
      }
      case "remove": {
        if (!rest[0]) {
          io.err("remove needs a skill name");
          return 2;
        }
        const scopeGiven = argv.includes("--scope") ? (scope as Scope) : undefined;
        const result = remove(io.ctx, rest[0], scopeGiven);
        for (const path of result.removed) io.out(`removed ${path}`);
        return 0;
      }
      case "list": {
        const rows = list(io.ctx);
        if (rows.length === 0) io.out("no skills installed by this tool");
        for (const row of rows) {
          io.out(
            `${row.name.padEnd(28)} ${row.scope.padEnd(8)} ${row.entry.source}@${shortCommit(row.entry.commit)}`,
          );
        }
        return 0;
      }
      case "status": {
        const issues = status(io.ctx);
        for (const issue of issues) io.out(`${issue.name} (${issue.scope}): ${issue.problem}`);
        if (issues.length === 0) io.out("all skills match their receipts");
        return issues.length ? 1 : 0;
      }
      case "export": {
        if (rest[0] !== "agents-md") {
          io.err("usage: export agents-md");
          return 2;
        }
        const result = exportAgentsMd(io.ctx, scope as Scope);
        io.out(`${result.action} ${result.path}`);
        return 0;
      }
      default:
        io.err(`unknown command '${command}'\n${USAGE}`);
        return 2;
    }
  } catch (error) {
    io.err(`error: ${(error as Error).message}`);
    return 1;
  }
}
