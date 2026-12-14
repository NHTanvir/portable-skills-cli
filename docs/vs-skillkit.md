# portable-skills-cli vs SkillKit

[rohitg00/skillkit](https://github.com/rohitg00/skillkit) is a much larger tool with a marketplace, recommendations and many agent adapters. This one does one thing.

| | portable-skills-cli | SkillKit |
|---|---|---|
| Runtime dependencies | None | Many |
| Where skills go | One shared copy, links for agents with their own folder | Written to each selected agent |
| Integrity | sha256 and commit in a receipt, `status` shows drift | Signing requested in an open issue |
| Agents | 8, each with a documentation link | Many more |
| Marketplace and recommendations | No | Yes |
| Format translation | No, plus an AGENTS.md router | Yes |

Use portable-skills-cli for one copy of each skill shared by all your agents through a tiny tool. Use SkillKit for its marketplace, recommendations and wide adapter list.
