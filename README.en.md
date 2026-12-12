# super-skills

[简体中文](./README.md) | [English](./README.en.md)

A skill collection for coding agents: conversation handoff, memory compaction, React anti-pattern fixes, WeChat Mini Programs, and external repository checks. Skills follow the [Skills spec](https://skills.sh/docs/cli).

The marketplace is split into three scenario plugins, versioned independently:

- `harness`: the lifecycle of conversation context — handoff and memory compaction.
- `misc`: on-demand technical skills — React anti-patterns and WeChat Mini Programs.
- `home-repo`: external repository checks.

## Skills

| Skill | Plugin | Command | What it does |
| --- | --- | --- | --- |
| [codebuddy-handoff](./plugins/harness/skills/codebuddy-handoff/SKILL.md) | `harness` | `/cbc-handoff` | Summarize the current conversation and launch a background agent with `codebuddy --bg`. |
| [memory-compact](./plugins/harness/skills/memory-compact/SKILL.md) | `harness` | — | Compact agent memory with keep/merge/delete/promote and hold the primary entry under 200 lines / 25 KB. |
| [react-effects](./plugins/misc/skills/react-effects/SKILL.md) | `misc` | — | Decide whether a `useEffect` is necessary and rewrite it when it is not. |
| [wechat-miniprogram](./plugins/misc/skills/wechat-miniprogram/SKILL.md) | `misc` | — | Build, preview, and upload Mini Programs and Mini Games, drive the simulator, and integrate CloudBase. |
| [home-repo](./plugins/home-repo/skills/home-repo/SKILL.md) | `home-repo` | `/home-repo` | List local branches and skills of external repositories. |

Only command names are listed. Skills without a command are triggered by their description. Inside a plugin, prefix the command with the plugin name: `/harness:cbc-handoff`, `/home-repo:home-repo`.

## home-repo

Requires a local home-repo repository, by default at `~/Projects/home-repo`. Set `HOME_REPO` to use another path. In that repository, `repos.json` records each repository's purpose and `repos.local.json` records local paths.

Input looks like `/home-repo [command] [description]`. Repository names follow the subcommand, separated by spaces.

| Input | Behavior |
| --- | --- |
| `/home-repo` | List subcommands. |
| `/home-repo branches` | Print a branch table for every repository. |
| `/home-repo branches openx super-skills` | Only handle these two repositories. |
| `/home-repo skills` | Print a skill table for every repository. |
| `/home-repo which branches can be deleted` | Route by description to `branches`. |

`branches` prints one table per repository: branch, description, state, recommendation. Field meanings are in [branches.md](./plugins/home-repo/skills/home-repo/references/branches.md).

`skills` prints one table per repository: skill, description. It only scans `.agents/skills` in the managed repositories, not `skills/`, `.claude/skills`, or `.codebuddy/skills`. Field meanings are in [skills.md](./plugins/home-repo/skills/home-repo/references/skills.md).


The skill is read-only: it never deletes branches or changes git state. The only write is registering a new repository after your confirmation.

## Install

Pick one method. Plugins are managed by Claude Code and are not written into your project. The Skills CLI copies files into your project, so you can edit them, but they do not auto-update. Installing both methods gives every skill two copies.

### Claude Code plugins

```text
/plugin marketplace add whinc/super-skills
/plugin install harness@super-skills
/plugin install misc@super-skills
/plugin install home-repo@super-skills
```

The first command adds the marketplace; the rest install plugins as needed. For repository checks only, install just `home-repo`.

When only the manifest is downloaded, Claude Code cannot resolve relative sources like `source: "./plugins/..."`. Add the marketplace from the Git source or a local directory, not from the `marketplace.json` URL.

Each plugin has its own `plugin.json` under `plugins/<plugin>/.claude-plugin/`. The three plugins have independent version lines; a release only bumps the plugins that changed. Steps are in [.agents/skills/plugin-release](./.agents/skills/plugin-release/SKILL.md), which serves this repository only and is not published.

### Skills CLI

See the [Skills CLI docs](https://skills.sh/docs/cli).

```bash
npx skills@latest add whinc/super-skills
```

The installer ignores plugin boundaries and lists all 5 skills. Pick the skills and target agent. To install one:

```bash
npx skills@latest add whinc/super-skills --skill home-repo
```

Add `--copy` if you get EPERM:

```bash
npx skills@latest add whinc/super-skills -a codebuddy --yes --copy
```

Pull new versions:

```bash
npx skills update
```
