# How can an agent without skill support use SKILL.md?

Many agents read `AGENTS.md`. Run:

```bash
npx portable-skills-cli export agents-md
```

This writes a block between `<!-- portable-skills:start -->` and `<!-- portable-skills:end -->` that lists each installed skill with its description and path. An agent that reads `AGENTS.md` sees the list and can open a `SKILL.md` when its description matches the task. Text you wrote outside the block is not touched, and running the command again changes nothing.
