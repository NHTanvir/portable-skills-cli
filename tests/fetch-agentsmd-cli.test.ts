import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { END, removeBlock, renderBlock, START, upsertBlock } from "../src/agentsmd.js";
import { type Exec, findSkills, resolveSource } from "../src/fetch.js";
import { run } from "../src/run.js";
import { add, exportAgentsMd } from "../src/skills.js";
import { exists, io, makeSkill, put, read, sandbox, tmp } from "./helpers.js";

const listed = [
  { name: "b-skill", description: "Second.", path: ".agents/skills/b-skill/SKILL.md" },
  { name: "a-skill", description: "First.", path: ".agents/skills/a-skill/SKILL.md" },
];

describe("fetch", () => {
  test("git clone uses argv not shell", () => {
    const calls: { file: string; args: string[] }[] = [];
    const exec: Exec = (file, args) => {
      calls.push({ file, args });
      return args.includes("rev-parse") ? "abc123\n" : "";
    };
    const url = "https://example.com/x/y.git;touch pwned";
    const resolved = resolveSource(url, exec, tmp());
    expect(calls[0]?.file).toBe("git");
    expect(calls[0]?.args.slice(0, 5)).toEqual(["clone", "--depth", "1", "--quiet", "--"]);
    expect(calls[0]?.args[5]).toBe(url);
    expect(resolved.commit).toBe("abc123");
    resolved.cleanup();
  });

  test("owner/repo shorthand becomes a github https url", () => {
    const calls: string[][] = [];
    const exec: Exec = (_file, args) => {
      calls.push(args);
      return "sha\n";
    };
    resolveSource("anthropics/skills", exec, tmp()).cleanup();
    expect(calls[0]?.[5]).toBe("https://github.com/anthropics/skills.git");
  });

  test("option-looking and unknown sources are rejected", () => {
    expect(() => resolveSource("--upload-pack=evil")).toThrow(/not a source/);
    expect(() => resolveSource("not a thing")).toThrow(/not a folder, a git URL or owner\/repo/);
  });

  test("a failed clone cleans up and reports the url", () => {
    const exec: Exec = () => {
      throw new Error("fatal: repository not found\nmore");
    };
    expect(() => resolveSource("o/r", exec, tmp())).toThrow(
      /could not clone https:\/\/github.com\/o\/r.git: fatal/,
    );
  });

  test("findSkills walks four levels and does not descend into a skill", () => {
    const root = tmp();
    makeSkill(join(root, "a/b"), "deep");
    makeSkill(root, "top", { "inner/SKILL.md": "---\nname: inner\n---\n" });
    makeSkill(join(root, "a/b/c/d/e"), "too-deep");
    expect(
      findSkills(root)
        .map((s) => s.name)
        .sort(),
    ).toEqual(["deep", "top"]);
  });

  test("a source that is itself a skill uses its frontmatter name", () => {
    const root = tmp();
    put(join(root, "SKILL.md"), "---\nname: solo\ndescription: d\n---\n");
    expect(findSkills(root)).toMatchObject([{ name: "solo", path: "" }]);
  });
});

describe("agents-md block", () => {
  test("agents md block upsert idempotent", () => {
    const once = upsertBlock("# Mine\n", renderBlock(listed));
    expect(upsertBlock(once, renderBlock(listed))).toBe(once);
    expect(once.indexOf("a-skill")).toBeLessThan(once.indexOf("b-skill"));
    expect(once).toContain(START);
    expect(once).toContain(END);
  });

  test("keeps user text and removal restores it", () => {
    const user = "# Mine\n\nKeep this.\n";
    const merged = upsertBlock(user, renderBlock(listed));
    expect(merged.startsWith(user.trimEnd())).toBe(true);
    expect(removeBlock(merged)).toBe(user);
    expect(removeBlock(upsertBlock("", renderBlock(listed)))).toBe("");
  });

  test("crlf is preserved", () => {
    const crlf = "# Mine\r\n\r\nText.\r\n";
    const merged = upsertBlock(crlf, renderBlock(listed));
    expect(merged.replace(/\r\n/g, "")).not.toContain("\n");
    expect(removeBlock(merged)).toBe(crlf);
  });

  test("export agents-md lists installed skills and removes the block when none are left", () => {
    const { ctx, cwd, src } = sandbox();
    makeSkill(src, "pdf");
    put(join(cwd, "AGENTS.md"), "# Mine\n");
    add(ctx, { source: join(src, "pdf"), scope: "project", skills: [], force: false });
    expect(exportAgentsMd(ctx, "project").action).toBe("written");
    expect(read(join(cwd, "AGENTS.md"))).toContain(
      "- **pdf**: Does a thing. (`.agents/skills/pdf/SKILL.md`)",
    );
    expect(exportAgentsMd(ctx, "project").action).toBe("unchanged");
    expect(run(["remove", "pdf"], io(ctx).io)).toBe(0);
    expect(exportAgentsMd(ctx, "project").action).toBe("removed");
    expect(read(join(cwd, "AGENTS.md"))).toBe("# Mine\n");
  });

  test("export creates and deletes AGENTS.md when it did not exist", () => {
    const { ctx, cwd, src } = sandbox();
    makeSkill(src, "pdf");
    add(ctx, { source: join(src, "pdf"), scope: "project", skills: [], force: false });
    exportAgentsMd(ctx, "project");
    expect(exists(join(cwd, "AGENTS.md"))).toBe(true);
    run(["remove", "pdf"], io(ctx).io);
    exportAgentsMd(ctx, "project");
    expect(exists(join(cwd, "AGENTS.md"))).toBe(false);
  });
});

describe("cli", () => {
  test("add, list, status and remove end to end", () => {
    const { ctx, src } = sandbox();
    makeSkill(src, "pdf");
    const t = io(ctx);
    expect(run(["add", join(src, "pdf")], t.io)).toBe(0);
    expect(t.out[0]).toBe("installed pdf");
    expect(run(["list"], t.io)).toBe(0);
    expect(t.out.join("\n")).toContain("pdf");
    expect(run(["status"], t.io)).toBe(0);
    expect(run(["remove", "pdf"], t.io)).toBe(0);
    expect(run(["list"], t.io)).toBe(0);
    expect(t.out.at(-1)).toBe("no skills installed by this tool");
  });

  test("agents prints the table and status exits 1 on drift", () => {
    const { ctx, cwd, src } = sandbox();
    const t = io(ctx);
    expect(run(["agents"], t.io)).toBe(0);
    expect(t.out).toHaveLength(8);
    makeSkill(src, "pdf");
    run(["add", join(src, "pdf")], t.io);
    put(join(cwd, ".agents/skills/pdf/SKILL.md"), "edited");
    expect(run(["status"], t.io)).toBe(1);
  });

  test("usage errors exit 2 and runtime errors exit 1", () => {
    const { ctx } = sandbox();
    const t = io(ctx);
    expect(run([], t.io)).toBe(2);
    expect(run(["--help"], t.io)).toBe(0);
    expect(run(["add"], t.io)).toBe(2);
    expect(run(["remove"], t.io)).toBe(2);
    expect(run(["frobnicate"], t.io)).toBe(2);
    expect(run(["export", "nope"], t.io)).toBe(2);
    expect(run(["list", "--scope", "galaxy"], t.io)).toBe(2);
    expect(run(["--bogus"], t.io)).toBe(2);
    expect(run(["add", "/definitely/not/here"], t.io)).toBe(1);
    expect(run(["remove", "ghost"], t.io)).toBe(1);
  });
});
