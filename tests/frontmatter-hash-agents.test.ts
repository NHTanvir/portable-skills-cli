import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { AGENTS, agentIds, agentTable } from "../src/agents.js";
import { readFrontmatter } from "../src/frontmatter.js";
import { hashDir } from "../src/hash.js";
import { put, tmp } from "./helpers.js";

describe("frontmatter", () => {
  test("plain values", () => {
    expect(readFrontmatter("---\nname: pdf\ndescription: Reads PDFs.\n---\nbody")).toEqual({
      name: "pdf",
      description: "Reads PDFs.",
    });
  });

  test("quoted values with escapes", () => {
    const text = "---\nname: \"a-b\"\ndescription: 'It''s fine: really'\n---\n";
    expect(readFrontmatter(text)).toEqual({ name: "a-b", description: "It's fine: really" });
    expect(readFrontmatter('---\nname: x\ndescription: "say \\"hi\\""\n---\n').description).toBe(
      'say "hi"',
    );
  });

  test("folded description", () => {
    const text = "---\nname: x\ndescription: >\n  First line\n  second line\n---\nbody";
    expect(readFrontmatter(text).description).toBe("First line second line");
    const literal = "---\nname: x\ndescription: |-\n  one\n  two\n---\n";
    expect(readFrontmatter(literal).description).toBe("one\ntwo");
  });

  test("plain value continued on indented lines, and a quoted value that wraps", () => {
    expect(
      readFrontmatter("---\nname: x\ndescription: Starts here\n  and goes on\n---\n").description,
    ).toBe("Starts here and goes on");
    expect(readFrontmatter('---\nname: x\ndescription: "wrapped\n  text"\n---\n').description).toBe(
      "wrapped text",
    );
  });

  test("other keys are ignored and missing frontmatter gives nothing", () => {
    expect(readFrontmatter("---\nlicense: MIT\nname: x\n---\n")).toEqual({ name: "x" });
    expect(readFrontmatter("# no frontmatter")).toEqual({});
    expect(readFrontmatter("---\r\nname: crlf\r\n---\r\n")).toEqual({ name: "crlf" });
  });
});

describe("hash", () => {
  test("is stable and sensitive to content and file names", () => {
    const a = tmp();
    const b = tmp();
    put(join(a, "SKILL.md"), "x");
    put(join(b, "SKILL.md"), "x");
    expect(hashDir(a)).toBe(hashDir(b));
    expect(hashDir(a)).toMatch(/^sha256-[A-Za-z0-9+/]+=*$/);
    put(join(b, "SKILL.md"), "y");
    expect(hashDir(a)).not.toBe(hashDir(b));
    const c = tmp();
    put(join(c, "OTHER.md"), "x");
    expect(hashDir(c)).not.toBe(hashDir(a));
  });
});

describe("agent table", () => {
  test("has the eight documented agents", () => {
    expect(agentIds()).toEqual([
      "claude-code",
      "codex",
      "cursor",
      "gemini-cli",
      "opencode",
      "github-copilot",
      "antigravity",
      "openclaw",
    ]);
    expect(agentTable()).toHaveLength(8);
  });

  test("only agents that read their own folder need links", () => {
    const linked = AGENTS.filter((a) => a.user.dir !== null && !a.user.native).map((a) => a.id);
    expect(linked).toEqual(["claude-code", "github-copilot", "antigravity", "openclaw"]);
    const nativeUser = AGENTS.filter((a) => a.user.native).map((a) => a.id);
    expect(nativeUser).toEqual(["codex", "cursor", "gemini-cli", "opencode"]);
  });

  test("every agent has a doc link", () => {
    for (const agent of AGENTS) expect(agent.docUrl).toMatch(/^https:\/\//);
  });
});
