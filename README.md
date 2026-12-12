# super-skills

编码 agent 的 skill 集合，覆盖五件事：React 反模式修正、会话交接、微信小程序开发与验证、agent memory 压缩、外部仓库分支巡检。

所有 skill 遵循 [Skills 规范](https://skills.sh/docs/cli)。

## Skill 一览

| Skill | 命令 | 用途 |
| --- | --- | --- |
| [react-effects](./skills/react-effects/SKILL.md) | — | 写或改带 `useEffect` 的组件时，按 12 种场景判断是否真需要它，并给出替代写法。 |
| [codebuddy-handoff](./skills/codebuddy-handoff/SKILL.md) | `/cbc-handoff` | 把当前会话压成摘要，用 `codebuddy --bg` 起一个后台 agent 接续。 |
| [wechat-miniprogram](./skills/wechat-miniprogram/SKILL.md) | — | 小程序与小游戏的编译、预览、上传、模拟器自动化、云开发联调。 |
| [memory-compact](./skills/memory-compact/SKILL.md) | — | 按 keep/merge/delete/promote 清理 agent memory，主入口保持在 200 行 / 25 KB 内。 |
| [home-repo](./skills/home-repo/SKILL.md) | `/home-repo` | 外部仓库的统一入口。`branches` 列出每个仓库的本地分支、状态与处置建议。 |

另外三个 skill 由 agent 按描述自动触发。`/cbc-handoff` 和 `/home-repo` 需要你手动输入。装在插件里时命令带插件前缀，形如 `/super-skills:home-repo`。

## home-repo

`home-repo` 读 home-repo 仓库的 `repos.json` 与 `repos.local.json`，两者合起来给出每个外部仓库的用途和本机路径。

输入形如 `/home-repo [command] [description]`：

| 输入 | 行为 |
| --- | --- |
| `/home-repo` | 列出子命令。 |
| `/home-repo branches` | 处理 `repos.json` 里的全部仓库。 |
| `/home-repo branches openx super-skills` | 只处理这两个仓库。 |
| `/home-repo 哪些分支能删` | 没有子命令时，按描述路由到 `branches`。 |

`branches` 给每个仓库出一张表，四列：分支、描述、状态、建议。描述取自分支相对默认分支的提交；状态写已推送、MR/PR 编号、worktree 挂载；建议在「可删除 / 观察 / 别删」里取一个。


skill 只读。它不删分支，不改 git 状态。唯一的写操作是经你确认后，把指定的新仓库登记进 home-repo。

## 安装

两条路线，选一条。插件把仓库当只读包托管，随仓库更新；Skills CLI 把 skill 文件复制进你的项目，可以改，不会自己更新。两个都装，每个 skill 会出现两份。

### Claude Code 插件

```text
/plugin marketplace add whinc/super-skills
/plugin install super-skills@super-skills
```

通过 Git 源或本地目录添加市场。不要直接用 `marketplace.json` 的 URL：只下载 manifest 时，Claude Code 解析不了相对路径 `source: "./"`。

发版时同时改 `.claude-plugin/plugin.json` 和 `.claude-plugin/marketplace.json` 的 `version`。两处必须一致，`claude plugin tag` 会校验。

### Skills CLI

命令参考见 [Skills CLI 文档](https://skills.sh/docs/cli)。

```bash
npx skills@latest add whinc/super-skills
```

安装器列出全部 skill，由你选装哪些、装到哪个 agent。只装一个：

```bash
npx skills@latest add whinc/super-skills --skill react-effects
```

仓库更新后拉取最新版本：

```bash
npx skills update
```
