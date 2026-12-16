# super-skills

[简体中文](./README.md) | English

A skill collection for coding agents, distributed through a plugin marketplace. Skills follow the [Skills spec](https://skills.sh/docs/cli).

One section per plugin, listing the skills it contains. The command column only shows commands you type by hand; when installed as a plugin, prefix them with the plugin name, e.g. `/harness:cbc-handoff`. An empty cell means the agent triggers the skill by description.

## harness

The lifecycle of conversation context: hand work off to a fresh agent, or compact the agent's memory.

| Skill | Command | Description |
| --- | --- | --- |
| cbc-handoff | `/cbc-handoff` | Summarize the current conversation and start a background agent to continue it. |
| memory-compact |  | Clean up the agent's long-term memory and hold the primary entry under 200 lines / 25 KB. |

## misc

Two independent jobs: audit React `useEffect`, and build WeChat Mini Programs.

| Skill | Command | Description |
| --- | --- | --- |
| react-effects |  | Decide whether a `useEffect` is necessary and rewrite it when it is not. |
| wechat-miniprogram |  | Compile, preview, and upload Mini Programs and Mini Games; drive the simulator; integrate CloudBase. |

## home-repo

Manage a set of local repositories as one: branch checks, skill inventory, and running the same action in every repository.

| Skill | Command | Description |
| --- | --- | --- |
| home-repo | `/home-repo` | List each repository's local branches and skills, run one action in every repository, or initialize the current repository as home-repo friendly; a plain-language request routes too. |

Needs a home-repo directory holding the repository list; set its path with the `HOME_REPO` environment variable.

Input looks like `/home-repo [command] [description]`. Without a subcommand it matches your description, e.g. `/home-repo which branches can be deleted`.

| Subcommand | What it does |
| --- | --- |
| `branches` | List each repository's local branches (including the default branch) with containment, uncommitted files, description, state, and recommendation. |
| `skills` | List the skills under each repository's `.agents/skills`. |
| `each` | Run your action in every repository through one subagent per repository, then report each result. |
| `init` | Initialize the repository in the current session as a home-repo friendly repository: register it, add its local path and entry doc, and check config; inside home-repo itself, verify the manifest and config sync read-only. |

`branches` and `skills` are read-only: they never delete branches or change git state. The only write is registering a new repository after your confirmation. `each` runs your action inside each repository, so whether it writes is up to the action; irreversible steps such as pushes and releases only get a command, pending your confirmation. `init` shows a plan first and writes only after your confirmation: the current repository's entry doc plus the home-repo repository list and local-path file. It does not commit or push; index rebuilds and permission sync only get commands. Inside home-repo itself it only verifies the manifest, local paths, and permission config for sync, without changing files.

## Install

Pick one method. Claude Code manages plugins and does not write them into your project; the Skills CLI copies files into your project, so you can edit them, but they do not auto-update. Installing both gives every skill two copies.

### Claude Code plugins

```text
/plugin marketplace add whinc/super-skills
/plugin install harness@super-skills
/plugin install misc@super-skills
/plugin install home-repo@super-skills
```

The first command adds the marketplace; install the rest as needed. For repository checks only, install just `home-repo`.

Add the marketplace from the Git source or a local directory: with only the manifest downloaded, relative sources like `source: "./plugins/..."` cannot be resolved.

### Skills CLI

See the [Skills CLI docs](https://skills.sh/docs/cli).

```bash
npx skills@latest add whinc/super-skills
```

The installer ignores plugin boundaries and lists all 5 skills. To install one:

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
