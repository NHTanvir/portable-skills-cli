# How do I use the same skill in Claude Code and Codex?

Codex reads skills from `.agents/skills` (project) and `~/.agents/skills` (user). Claude Code reads `.claude/skills` and `~/.claude/skills`. A skill is the same folder with a `SKILL.md` in both.

Install once and link:

```bash
mkdir -p .claude   # so the Claude Code link is created
npx portable-skills-cli add anthropics/skills --skill pdf
```

The skill is copied to `.agents/skills/pdf`, and `.claude/skills/pdf` is a link to it. Codex reads the first, Claude Code reads the second, and they never drift apart. Use `--scope user` to do the same for every project.
