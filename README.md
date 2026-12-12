# super-skills

编码 agent 的 skill 集合：React 反模式修正、会话交接、微信小程序、memory 压缩、外部仓库巡检、插件发版。skill 遵循 [Skills 规范](https://skills.sh/docs/cli)。

市场包含两个插件。`super-skills` 提供 5 个通用 skill，`home-repo` 提供仓库巡检。两个插件分开安装，分开发版。

## Skill 一览

| Skill | 插件 | 命令 | 用途 |
| --- | --- | --- | --- |
| [react-effects](./skills/react-effects/SKILL.md) | `super-skills` | — | 判断 `useEffect` 是否必要，不必要就改写。 |
| [codebuddy-handoff](./skills/codebuddy-handoff/SKILL.md) | `super-skills` | `/cbc-handoff` | 把当前会话压成摘要，用 `codebuddy --bg` 起后台 agent 接续。 |
| [wechat-miniprogram](./skills/wechat-miniprogram/SKILL.md) | `super-skills` | — | 编译、预览、上传小程序与小游戏，驱动模拟器，联调云开发。 |
| [memory-compact](./skills/memory-compact/SKILL.md) | `super-skills` | — | 按 keep/merge/delete/promote 清理 agent memory，主入口保持在 200 行 / 25 KB 内。 |
| [plugin-release](./skills/plugin-release/SKILL.md) | `super-skills` | `/plugin-release` | 发布本仓插件版本：升版、同步市场清单、推 tag、建 Release。 |
| [home-repo](./plugins/home-repo/skills/home-repo/SKILL.md) | `home-repo` | `/home-repo` | 列外部仓库的本地分支与技能。 |

表里只写命令名。没有命令的 skill 由 agent 按描述自动触发。装在插件里时，命令前加插件名：`/super-skills:cbc-handoff`、`/home-repo:home-repo`。

## home-repo

前提：本机有 home-repo 仓库，默认在 `~/Projects/home-repo`。换路径时用环境变量 `HOME_REPO`。仓库里 `repos.json` 登记用途，`repos.local.json` 登记本机路径。

输入形如 `/home-repo [command] [description]`。仓库名接在子命令后面，多个用空格分开。

| 输入 | 行为 |
| --- | --- |
| `/home-repo` | 列出子命令。 |
| `/home-repo branches` | 列全部仓库的分支表。 |
| `/home-repo branches openx super-skills` | 只处理这两个仓库。 |
| `/home-repo skills` | 列全部仓库的技能表。 |
| `/home-repo 哪些分支能删` | 按描述路由到 `branches`。 |

`branches` 每仓一张表：分支、描述、状态、建议。字段含义见 [branches.md](./plugins/home-repo/skills/home-repo/references/branches.md)。

`skills` 每仓一张表：技能、描述。它只扫托管仓库的 `.agents/skills`，不扫 `skills/`、`.claude/skills`、`.codebuddy/skills`。字段含义见 [skills.md](./plugins/home-repo/skills/home-repo/references/skills.md)。


skill 只读：不删分支，不改 git 状态。唯一的写操作，是经你确认后把新仓库登记进 home-repo。

## 安装

两种方式选一种。插件由 Claude Code 管理，不写入你的项目。Skills CLI 把文件复制进项目，可以修改，但不会自动更新。两种方式都装，每个 skill 会有两份。

### Claude Code 插件

```text
/plugin marketplace add whinc/super-skills
/plugin install super-skills@super-skills
/plugin install home-repo@super-skills
```

第一条添加市场，后两条各装一个插件。只做仓库巡检，只装 `home-repo`。

只下载 manifest 时，Claude Code 解析不了相对路径 `source: "./"`。用 Git 源或本地目录添加市场，不要直接用 `marketplace.json` 的 URL。

两个插件各有 `plugin.json`：主插件在 `.claude-plugin/`，home-repo 在 `plugins/home-repo/.claude-plugin/`。发版时改该文件的 `version`，同步 `.claude-plugin/marketplace.json` 里同一条目，再推 tag 和 Release。步骤见 [plugin-release](./skills/plugin-release/SKILL.md)。

### Skills CLI

命令参考见 [Skills CLI 文档](https://skills.sh/docs/cli)。

```bash
npx skills@latest add whinc/super-skills
```

安装器不区分插件，会列出全部 6 个 skill。选择要装的 skill 和目标 agent。只装一个：

```bash
npx skills@latest add whinc/super-skills --skill home-repo
```

安装时报 EPERM，加 `--copy`：

```bash
npx skills@latest add whinc/super-skills -a codebuddy --yes --copy
```

仓库有新版本后拉取：

```bash
npx skills update
```
