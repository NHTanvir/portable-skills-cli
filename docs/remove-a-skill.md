# How do I remove a skill from all agents?

```bash
npx portable-skills-cli remove pdf
```

This deletes the shared copy and every link or copy that was created for it, as listed in the receipt, and nothing else. Folders you made yourself are never touched. Add `--scope user` if the skill was installed for your user.
