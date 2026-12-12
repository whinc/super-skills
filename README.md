# super-skills

编码 agent 的 skill 集合，覆盖 React 反模式修正、会话交接、微信小程序、memory 压缩和分支巡检。所有 skill 遵循 [Skills 规范](https://skills.sh/docs/cli)。

市场里有两个插件：`super-skills` 装 4 个通用 skill，`home-repo` 只装分支巡检。两者独立安装、独立发版。

## Skill 一览

| Skill | 插件 | 命令 | 用途 |
| --- | --- | --- | --- |
| [react-effects](./skills/react-effects/SKILL.md) | `super-skills` | — | 判断 `useEffect` 是否必要，不必要就改写成替代写法。 |
| [codebuddy-handoff](./skills/codebuddy-handoff/SKILL.md) | `super-skills` | `/cbc-handoff` | 把当前会话压成摘要，用 `codebuddy --bg` 起后台 agent 接续。 |
| [wechat-miniprogram](./skills/wechat-miniprogram/SKILL.md) | `super-skills` | — | 小程序与小游戏的编译、预览、上传、模拟器自动化与云开发联调。 |
| [memory-compact](./skills/memory-compact/SKILL.md) | `super-skills` | — | 按 keep/merge/delete/promote 清理 agent memory，主入口保持在 200 行 / 25 KB 内。 |
| [home-repo](./plugins/home-repo/skills/home-repo/SKILL.md) | `home-repo` | `/home-repo` | 外部仓库的统一入口，`branches` 列出每个仓库的本地分支、状态与建议。 |

表里只写命令名，不带插件前缀。没有命令的 skill 由 agent 按描述自动触发。装在插件里时，命令前加插件名：`/super-skills:cbc-handoff`、`/home-repo:home-repo`。

## home-repo

前提：本机有 home-repo 仓库，默认在 `~/Projects/home-repo`。放在别处时，用环境变量 `HOME_REPO` 指向它。`repos.json` 登记用途，`repos.local.json` 登记本机路径。

输入形如 `/home-repo [command] [description]`。仓库名接在子命令后面，多个用空格分开。

| 输入 | 行为 |
| --- | --- |
| `/home-repo` | 列出子命令。 |
| `/home-repo branches` | 处理 `repos.json` 里的全部仓库。 |
| `/home-repo branches openx super-skills` | 只处理这两个仓库。 |
| `/home-repo 哪些分支能删` | 没有子命令时，按描述路由到 `branches`。 |

`branches` 给每个仓库一张表：分支、描述、状态、建议。字段含义见 [branches.md](./plugins/home-repo/skills/home-repo/references/branches.md)。


skill 只读：不删分支，不改 git 状态。唯一的写操作，是经你确认后把指定的新仓库登记进 home-repo。

## 安装

两种方式，选一种。插件由 Claude Code 管理，不写入你的项目；Skills CLI 把 skill 文件复制进项目，你可以改，它不会自动更新。两种都装，每个 skill 会有两份。

### Claude Code 插件

```text
/plugin marketplace add whinc/super-skills
/plugin install super-skills@super-skills
/plugin install home-repo@super-skills
```

三行按需执行：第一条加市场，后两条各装一个插件。只做分支巡检，装 `home-repo` 即可。

只下载 manifest 时，Claude Code 解析不了相对路径 `source: "./"`。所以用 Git 源或本地目录添加市场，不要直接用 `marketplace.json` 的 URL。

两个插件各自有 `plugin.json`：主插件在 `.claude-plugin/`，home-repo 在 `plugins/home-repo/.claude-plugin/`。发版时改对应文件里的 `version`，并同步 `.claude-plugin/marketplace.json` 中同一条目的 `version`。

### Skills CLI

命令参考见 [Skills CLI 文档](https://skills.sh/docs/cli)。

```bash
npx skills@latest add whinc/super-skills
```

安装器会列出全部 5 个 skill（插件边界对它不生效），你选择要装的 skill 和目标 agent。只装一个：

```bash
npx skills@latest add whinc/super-skills --skill home-repo
```

本机刷新安装副本时默认的链接模式会报 EPERM，加 `--copy`：

```bash
npx skills@latest add whinc/super-skills -a codebuddy --yes --copy
```

仓库有新版本后拉取：

```bash
npx skills update
```
