---
name: home-repo
description: 外部仓库的统一入口，按子命令或描述路由；branches 输出本地分支表与处置建议，skills 列出各仓技能，each 对每个仓库派子代理执行同一动作并汇总，init 把当前仓库初始化成 home-repo 友好的仓库，在 home-repo 自身则只读核验清单与配置同步。
argument-hint: "[command] [description]"
---

# home-repo

外部仓库的统一入口。参数形如 `/home-repo [command] [description]`。

## 路由

1. 第一个词是下表里的子命令：读它的文件，末尾的「完成判据」就是验收标准；其余参数原样传给它。
2. 第一个词不是子命令，但参数非空：把整串参数当描述，按「说明」一列匹配。命中就执行对应子命令；一个都不命中，说明没有匹配的子命令，然后列出下表。
3. 没有任何参数：只列出下表。

| 子命令 | 说明 | 文件 |
| --- | --- | --- |
| `branches` | 列出外部仓库的本地分支、分支描述、状态、处置建议和未提交文件 | [references/branches.md](references/branches.md)：每仓一张「分支 / 描述 / 状态 / 建议」表，并列出未提交文件 |
| `skills` | 列出外部仓库 `.agents/skills` 下的技能名称与描述 | [references/skills.md](references/skills.md)：脚本直接出 Markdown，原样贴回 |
| `each` | 对每个外部仓库派一个子代理执行同一动作，再汇总结果 | [references/each.md](references/each.md)：每仓一行「仓库 / 结果 / 说明」 |
| `init` | 把当前仓库初始化成 home-repo 友好的仓库：登记、补入口文档、检查配置；在 home-repo 自身则只读核验清单与配置同步 | [references/init.md](references/init.md)：五行「步骤 / 结果 / 说明」，写前计划、写后复核；home-repo 自身走核验模式 |

路由只按描述里出现的事实判断：提到分支、合并、MR/PR、worktree、删分支、整理分支，都走 `branches`；提到技能、skill、SKILL.md、能力清单，走 `skills`；提到每个仓库、逐个、批量对仓库做同一件事（后面跟着动作），走 `each`，哪怕动作里带了「分支」「技能」也照走 `each`；提到初始化当前仓库、init、登记仓库、纳入 home-repo、补 AGENTS.md、让仓库对 home-repo 友好，或核验 home-repo 自身的清单与配置同步，走 `init`（只处理当前仓库，不按名字批量）。描述模糊，或一句话同时命中两个子命令时，列出子命令让用户选，不要猜。

## 根目录与身份

home-repo 根目录默认 `~/Projects/home-repo`，可用环境变量 `HOME_REPO` 覆盖。默认根或 `HOME_REPO` 不存在、指向别处时，不要自行改指向、搜索或新建 home-repo。

脚本按目录自身内容判定身份：当前仓库根带合法清单（`repos.json` 为 JSON 数组）时它就是 home-repo，默认根或 `HOME_REPO` 指向别处会被忽略，改用当前仓库自己的清单；`check.mjs` 此时进入只读核验模式，始终以当前仓库为准。其它只读脚本可用显式 `--root` 指向别的根。目标根不存在或清单不合法时不猜路径，停下问用户；任何子命令都不把一个自身是 home-repo 的仓库登记成另一个 home-repo 的外部仓库。
