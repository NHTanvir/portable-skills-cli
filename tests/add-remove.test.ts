import { lstatSync, mkdirSync, readlinkSync, symlinkSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { readReceipt } from "../src/receipt.js";
import { add, list, remove, status } from "../src/skills.js";
import { exists, gitRepo, makeSkill, put, read, sandbox, skillText } from "./helpers.js";

const opts = { scope: "project" as const, skills: [] as string[], force: false };

describe("add", () => {
  test("add local path creates the canonical copy and a receipt", () => {
    const { ctx, cwd, src } = sandbox();
    makeSkill(src, "pdf", { "scripts/run.py": "print(1)" });
    const [result] = add(ctx, { ...opts, source: join(src, "pdf") });
    expect(result?.name).toBe("pdf");
    expect(read(join(cwd, ".agents/skills/pdf/SKILL.md"))).toContain("name: pdf");
    expect(exists(join(cwd, ".agents/skills/pdf/scripts/run.py"))).toBe(true);
    const entry = readReceipt(ctx, "project").skills.pdf;
    expect(entry?.created).toEqual([".agents/skills/pdf"]);
    expect(entry?.commit).toBe("local");
    expect(entry?.sha256).toMatch(/^sha256-/);
  });

  test("links only for agents not reading the agents dir", () => {
    const { ctx, home, src } = sandbox();
    mkdirSync(join(home, ".claude"));
    mkdirSync(join(home, ".gemini/config"), { recursive: true });
    makeSkill(src, "pdf");
    const [result] = add(ctx, { ...opts, scope: "user", source: join(src, "pdf") });
    expect(Object.keys(result?.kinds ?? {}).sort()).toEqual(["antigravity", "claude-code"]);
    expect(lstatSync(join(home, ".claude/skills/pdf")).isSymbolicLink()).toBe(true);
    expect(readlinkSync(join(home, ".claude/skills/pdf"))).toBe(join(home, ".agents/skills/pdf"));
    expect(exists(join(home, ".openclaw"))).toBe(false);
    expect(exists(join(home, ".copilot"))).toBe(false);
  });

  test("project scope links claude-code only when .claude exists", () => {
    const first = sandbox();
    makeSkill(first.src, "pdf");
    add(first.ctx, { ...opts, source: join(first.src, "pdf") });
    expect(exists(join(first.cwd, ".claude"))).toBe(false);
    const second = sandbox();
    mkdirSync(join(second.cwd, ".claude"));
    makeSkill(second.src, "pdf");
    add(second.ctx, { ...opts, source: join(second.src, "pdf") });
    expect(lstatSync(join(second.cwd, ".claude/skills/pdf")).isSymbolicLink()).toBe(true);
  });

  test("--agents creates links even when the agent folder is missing and rejects unknown ids", () => {
    const { ctx, home, src } = sandbox();
    makeSkill(src, "pdf");
    add(ctx, { ...opts, scope: "user", source: join(src, "pdf"), agents: ["openclaw"] });
    expect(exists(join(home, ".openclaw/skills/pdf/SKILL.md"))).toBe(true);
    expect(() => add(ctx, { ...opts, source: join(src, "pdf"), agents: ["vim"] })).toThrow(
      /unknown agent: vim/,
    );
  });

  test("windows uses a junction", () => {
    const calls: string[] = [];
    const { ctx, src } = sandbox({
      platform: "win32",
      symlink: (_target, _path, type) => {
        calls.push(type);
      },
    });
    makeSkill(src, "pdf");
    const [result] = add(ctx, { ...opts, source: join(src, "pdf"), agents: ["claude-code"] });
    expect(calls).toEqual(["junction"]);
    expect(result?.kinds["claude-code"]).toBe("junction");
  });

  test("copy fallback when symlink fails", () => {
    const { ctx, cwd, src } = sandbox({
      symlink: () => {
        throw new Error("EPERM");
      },
    });
    makeSkill(src, "pdf");
    const [result] = add(ctx, { ...opts, source: join(src, "pdf"), agents: ["claude-code"] });
    expect(result?.kinds["claude-code"]).toBe("copy");
    expect(lstatSync(join(cwd, ".claude/skills/pdf")).isSymbolicLink()).toBe(false);
    expect(exists(join(cwd, ".claude/skills/pdf/SKILL.md"))).toBe(true);
    expect(status(ctx)).toEqual([]);
  });

  test("refuses to overwrite an unmanaged folder unless forced", () => {
    const { ctx, cwd, src } = sandbox();
    makeSkill(src, "pdf");
    put(join(cwd, ".agents/skills/pdf/SKILL.md"), "mine");
    expect(() => add(ctx, { ...opts, source: join(src, "pdf") })).toThrow(
      /not installed by this tool/,
    );
    expect(read(join(cwd, ".agents/skills/pdf/SKILL.md"))).toBe("mine");
    add(ctx, { ...opts, source: join(src, "pdf"), force: true });
    expect(read(join(cwd, ".agents/skills/pdf/SKILL.md"))).toContain("name: pdf");
  });

  test("adding again updates a managed skill", () => {
    const { ctx, cwd, src } = sandbox();
    const folder = makeSkill(src, "pdf");
    add(ctx, { ...opts, source: folder });
    put(join(folder, "SKILL.md"), skillText("pdf", "New text."));
    add(ctx, { ...opts, source: folder });
    expect(read(join(cwd, ".agents/skills/pdf/SKILL.md"))).toContain("New text.");
    expect(list(ctx)).toHaveLength(1);
  });

  test("multi-skill repo requires selection", () => {
    const { ctx, cwd, src } = sandbox();
    makeSkill(join(src, "skills"), "alpha");
    makeSkill(join(src, "skills"), "beta");
    expect(() => add(ctx, { ...opts, source: src })).toThrow(
      /holds 2 skills \(alpha, beta\); choose with --skill/,
    );
    add(ctx, { ...opts, source: src, skills: ["beta"] });
    expect(exists(join(cwd, ".agents/skills/beta/SKILL.md"))).toBe(true);
    expect(exists(join(cwd, ".agents/skills/alpha"))).toBe(false);
    expect(() => add(ctx, { ...opts, source: src, skills: ["gamma"] })).toThrow(
      /no skill named 'gamma'/,
    );
  });

  test("a source without SKILL.md and an unsafe skill name are rejected", () => {
    const { ctx, src } = sandbox();
    expect(() => add(ctx, { ...opts, source: src })).toThrow(/no SKILL.md found/);
    put(join(src, "evil/SKILL.md"), "---\nname: ../../escape\ndescription: x\n---\n");
    expect(() => add(ctx, { ...opts, source: join(src, "evil") })).toThrow(/unsafe skill name/);
  });

  test("receipt has commit hash and paths for a git source", () => {
    const { ctx, home, src } = sandbox();
    const sha = gitRepo(join(src, "repo"), {
      "skills/pdf/SKILL.md": skillText("pdf"),
      "README.md": "r",
    });
    mkdirSync(join(home, ".claude"));
    add(ctx, { ...opts, scope: "user", source: `file://${join(src, "repo")}`, skills: ["pdf"] });
    const entry = readReceipt(ctx, "user").skills.pdf;
    expect(entry?.commit).toBe(sha);
    expect(entry?.path).toBe("skills/pdf");
    expect(entry?.created).toEqual(["~/.agents/skills/pdf", "~/.claude/skills/pdf"]);
    expect(exists(join(home, ".agents/skills/pdf/.git"))).toBe(false);
  });
});

describe("remove, list and status", () => {
  test("remove deletes only receipt paths", () => {
    const { ctx, cwd, src } = sandbox();
    mkdirSync(join(cwd, ".claude"));
    makeSkill(src, "pdf");
    makeSkill(src, "other");
    add(ctx, { ...opts, source: join(src, "pdf") });
    add(ctx, { ...opts, source: join(src, "other") });
    put(join(cwd, ".claude/skills/mine/SKILL.md"), "mine");
    const result = remove(ctx, "pdf");
    expect(result.removed).toHaveLength(2);
    expect(exists(join(cwd, ".agents/skills/pdf"))).toBe(false);
    expect(exists(join(cwd, ".claude/skills/pdf"))).toBe(false);
    expect(exists(join(cwd, ".agents/skills/other/SKILL.md"))).toBe(true);
    expect(exists(join(cwd, ".claude/skills/mine/SKILL.md"))).toBe(true);
    expect(Object.keys(readReceipt(ctx, "project").skills)).toEqual(["other"]);
    expect(() => remove(ctx, "pdf")).toThrow(/was not installed by this tool/);
  });

  test("list shows both scopes", () => {
    const { ctx, src } = sandbox();
    makeSkill(src, "a");
    makeSkill(src, "b");
    add(ctx, { ...opts, source: join(src, "a") });
    add(ctx, { ...opts, scope: "user", source: join(src, "b") });
    expect(list(ctx).map((r) => `${r.name}:${r.scope}`)).toEqual(["a:project", "b:user"]);
  });

  test("status reports drift and broken links", () => {
    const { ctx, cwd, src } = sandbox();
    mkdirSync(join(cwd, ".claude"));
    makeSkill(src, "pdf");
    add(ctx, { ...opts, source: join(src, "pdf") });
    expect(status(ctx)).toEqual([]);
    put(join(cwd, ".agents/skills/pdf/SKILL.md"), "edited");
    expect(status(ctx)[0]?.problem).toMatch(/drift/);
    const link = join(cwd, ".claude/skills/pdf");
    unlinkSync(link);
    expect(status(ctx).some((i) => i.problem.startsWith("link missing"))).toBe(true);
    symlinkSync(join(cwd, "nowhere"), link, "dir");
    expect(status(ctx).some((i) => i.problem.startsWith("broken link"))).toBe(true);
  });

  test("status reports a missing shared copy", () => {
    const { ctx, cwd, src } = sandbox();
    makeSkill(src, "pdf");
    add(ctx, { ...opts, source: join(src, "pdf") });
    remove(ctx, "pdf");
    put(
      join(cwd, ".agents/.portable-skills.json"),
      JSON.stringify({
        version: 1,
        skills: {
          pdf: {
            source: "x",
            path: "",
            commit: "local",
            sha256: "sha256-x",
            scope: "project",
            created: [".agents/skills/pdf"],
          },
        },
      }),
    );
    expect(status(ctx)[0]?.problem).toBe("shared copy is missing");
  });
});
