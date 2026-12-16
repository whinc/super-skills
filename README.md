# super-skills

简体中文 | [English](./README.en.md)

编码 agent 的 skill 集合，按插件市场分发。skill 遵循 [Skills 规范](https://skills.sh/docs/cli)。

每个插件一节，节内是它包含的 skill。命令列只列需要手动输入的命令；装成插件后加插件前缀，如 `/harness:cbc-handoff`。留空的由 agent 按描述自动触发。

## harness

会话上下文的生命周期：把工作交给下一个 agent，或压缩 agent 的记忆。

| Skill | 命令 | 描述 |
| --- | --- | --- |
| cbc-handoff | `/cbc-handoff` | 把当前会话压成交接摘要，起一个后台 agent 接着干。 |
| memory-compact |  | 清理 agent 长期记忆，主入口控制在 200 行 / 25 KB 内。 |

## misc

两件相对独立的事：审查 React `useEffect`、开发微信小程序。

| Skill | 命令 | 描述 |
| --- | --- | --- |
| react-effects |  | 判断 `useEffect` 是否必要，不必要就改写。 |
| wechat-miniprogram |  | 编译、预览、上传小程序和小游戏，驱动模拟器，联调云开发。 |

## home-repo

把本地多个仓库当一套东西管：分支巡检、技能清点，以及按仓库批量做同一件事。

| Skill | 命令 | 描述 |
| --- | --- | --- |
| home-repo | `/home-repo` | 按子命令列出各仓的本地分支与技能、给每个仓库派子代理执行同一动作，或把当前仓库初始化成 home-repo 友好的仓库；一句话描述也能路由。 |

需要一份登记了仓库清单的 home-repo 目录，路径用环境变量 `HOME_REPO` 指定。

输入形如 `/home-repo [command] [description]`；不给子命令时按描述匹配，例如 `/home-repo 哪些分支能删`。

| 子命令 | 作用 |
| --- | --- |
| `branches` | 列出各仓本地分支（含默认分支）及包含关系、未提交文件、描述、状态与处置建议。 |
| `skills` | 列出各仓 `.agents/skills` 下的技能。 |
| `each` | 每个仓库派一个子代理执行你给的动作，最后汇总每仓结果。 |
| `init` | 把当前会话所在的仓库初始化成 home-repo 友好的仓库：登记进清单、补本机路径与入口文档、检查配置；在 home-repo 自身只读核验清单与配置同步。 |

`branches`、`skills` 只读：不删分支、不改 git 状态；唯一的写操作是经你确认后把新仓库登记进清单。`each` 会照你给的动作在各仓执行，写不写由动作决定，推送、发布这类不可逆步骤只给命令、等你确认。`init` 先出计划、经你确认后才写当前仓库的入口文档和 home-repo 的清单与本机路径文件，不提交、不推送，重建索引与权限同步只给命令；在 home-repo 自身则只读核验清单、本机路径与权限配置是否同步，不改文件。

## 安装

两种方式选一种。Claude Code 插件由 Claude Code 管理，不写入你的项目；Skills CLI 把文件复制进项目，可以修改，但不会自动更新。两种都装，每个 skill 会有两份。

### Claude Code 插件

```text
/plugin marketplace add whinc/super-skills
/plugin install harness@super-skills
/plugin install misc@super-skills
/plugin install home-repo@super-skills
```

第一条添加市场，其余按需安装。只做仓库巡检就只装 `home-repo`。

添加市场用 Git 源或本地目录：只拿到 manifest 时，`source: "./plugins/..."` 这类相对路径解析不了。

### Skills CLI

命令参考 [Skills CLI 文档](https://skills.sh/docs/cli)。

```bash
npx skills@latest add whinc/super-skills
```

安装器不区分插件，会列出全部 5 个 skill。只装一个：

```bash
npx skills@latest add whinc/super-skills --skill home-repo
```

报 EPERM 时加 `--copy`：

```bash
npx skills@latest add whinc/super-skills -a codebuddy --yes --copy
```

拉取新版本：

```bash
npx skills update
```
