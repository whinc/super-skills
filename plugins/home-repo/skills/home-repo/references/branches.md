# branches

列出 home-repo 登记的外部仓库的本地分支，每个仓库一张表，给出处置建议。

只读：不删除分支，不改配置，不改 git 状态。唯一的写操作是用户确认后把新仓库登记进 home-repo。

## 1 定位仓库

home-repo 根目录默认 `~/Projects/home-repo`，可用环境变量 `HOME_REPO` 覆盖。当前仓库自身带合法清单（`repos.json`）时脚本以当前仓库为准，忽略指向别处的 `HOME_REPO`；显式 `--root` 仍可指向别的根。默认根或 `HOME_REPO` 缺失、清单不合法时不要自行改指向，停下问用户。

仓库清单来自 `repos.json`，本机路径来自 `repos.local.json`（gitignored）。参数规则：

- 没有仓库名：处理 `repos.json` 里的全部仓库。
- 给了仓库名：只处理这些。多个名字用空格分开，例如 `/home-repo branches openx super-skills`。名字必须在 `repos.json` 里出现过，否则走第 6 步。

## 2 检查远端 CLI

只有 GitHub 仓库查 PR，用 `gh`；其他托管平台只出 git 事实，不查 PR。

先跑采集脚本（第 3 步）。它把 `gh` 的可用性和登录状态写进 `cli`，每个仓库的 `provider` 说明是不是 GitHub。

只检查本次涉及的仓库真正用到的 CLI。没有 GitHub 仓库时，`gh` 未登录不是问题，不要提。某个 GitHub 仓库的 `gh` 不可用或未登录时：

1. 停下，告诉用户哪条命令能修：`gh auth login`。
2. 等用户回复。用户说登录好了，就重跑脚本。
3. 用户说跳过，或者重试后仍不可用：这些仓库的 PR 状态写「未检测」，继续出表。

git 事实不依赖登录，任何情况下都要出。

## 3 采集事实

```bash
node <本 skill 目录>/scripts/list.mjs
node <本 skill 目录>/scripts/list.mjs --repos openx,super-skills
```

脚本输出 JSON，字段：`cli`、`repos[]`（`path`、`provider`、`defaultBranch`、`currentBranch`、`worktrees`、`uncommitted[]`、`prLookup`、`branches[]`）。每个分支带 `name`、`displayName`（`name` 的 Markdown 转义文本）、`lastCommit`、`upstream`、`ahead`、`behind`、`upstreamGone`、`merged`、`mergedInto`、`containedBy`、`uniqueCommits`、`commits`、`worktree`、`current`、`pr`，以及拼好的 `status` 和 `advice`。`merged` 表示是否被主干包含；`mergedInto` 写明是被哪个主干包含：本地 `<默认分支>`、远程 `origin/<默认分支>`，都没有包含为 `null`。判定先看本地主干，本地已包含就不再查远程主干。`containedBy` 是包含该分支的其他本地分支名，以及（仅在本地主干未包含、远程主干包含时）`origin/<默认分支>`（默认分支排最前，其余按名字；原始分支名不做转义），为空表示没有其他分支包含它。`status` 里的包含列表已对分支名做 Markdown 转义。`uncommitted` 是本地未提交文件，每项带两位 git porcelain `status` 与 `path`，重命名或复制另带 `from`。

默认分支也在 `branches` 里，照常进表；默认分支与 origin 不一致时的提示见第 7 步。

## 4 写分支描述

描述回答一个问题：这个分支比基线多做了什么。

素材是 `commits`：默认分支的 merge-base 到分支之间的提交标题，脚本已算好，最多 20 条。

上游分支不能当基线。`origin/<同名分支>` 和分支的 merge-base 就是分支自己，算出来的永远是空。

- 一句，40 字以内。
- 默认分支写 `默认分支`，不按下面的 `uniqueCommits` 规则概括。
- 说改了什么，不说为什么。`新增登录失败重试` 而不是 `优化登录体验`。
- 多块改动用分号接两截：`登录加失败重试；修掉 token 过期不刷新的问题`。
- 提交是 `wip`、`fix`、`update` 这类没有信息量的词，就据实写「提交信息无描述」，不要编。
- `uniqueCommits` 为 0：`mergedInto` 非空说明已并入主干（`mergedInto` 写明是 `main` 还是 `origin/main`），用 `lastCommit.subject` 概括（标题也没信息量时写「已并入默认分支」）；`mergedInto` 为 `null` 才是真空分支，写 `空分支`。

## 5 处置建议

`advice` 字段由脚本判定，直接照抄，不要自己重算或改写措辞。每条建议都是「结论（原因）」，多个原因用分号接在同一对括号里（如 `可删除（已并入 main；先移除 worktree）`）。是否收尾看分支有没有并入默认分支（主干），只被特性分支包含不算收尾。判定顺序是默认分支 > 空分支 > 有未推送提交（未被其他分支包含时） > 有 opened 的 MR/PR > 已并入默认分支 > PR 已合并 > 90 天未提交 > 仅被其他分支包含 > 其余。被主干包含写 `可删除（已并入 main）` 或 `可删除（已并入 origin/main）`，区分是被本地主干还是远程主干包含；只被其他分支包含、90 天内写 `观察（未并入 main，仅被 X 包含）`，超过 90 天写 `可删除（90 天未提交，未并入 main）`；没有分支包含、90 天内写 `观察（90 天内有提交）`。未推送但已被其他分支包含时，不按会丢改动拦。`可删除` 的分支若挂着 worktree 或就是当前分支，脚本已在同一对括号里跟上 `；先移除 worktree` / `；先切到别的分支`。

`uniqueCommits` 为 `null` 表示算不出基线，脚本按 90 天规则处理，不要当 0 解释给用户。

## 6 未登记的仓库

用户给的仓库名不在 `repos.json` 里：

1. 请用户给出本地路径，或给远端地址让你 clone。
2. 用这个仓库单独跑一次采集和出表，格式同其他仓库。
3. 出表后问一句是否纳入外部仓库管理。用户说要，且 home-repo 根有合法清单、待登记仓库自身不是 home-repo（自身带 `repos.json` 清单时说明原因并结束，不把它登记进另一个 home-repo），才做下面三件事，做完不提交：
   - 在 `repos.json` 追加条目，`name`、`description`、`remote`、`readFirst`、`notes` 填全。
   - 在 `repos.local.json` 的 `paths` 里加绝对路径。
   - 在 home-repo 根目录跑 `node scripts/build.mjs`，确认打印的仓库数比之前多 1。

用户说不用，就只出表。

## 7 排版

每个仓库一张分支表，按 `repos.json` 的顺序。仓库名做二级标题，表格四列，默认分支也在表里：

| 分支 | 描述 | 状态 | 建议 |
| --- | --- | --- | --- |

分支列照抄 `displayName`，不要用原始 `name`。状态列照抄 `status` 字段，它是脚本拼好的 ` · ` 序列（`未推送 +2`、`PR #34 opened`、`已被 main 包含`、`已被 origin/main 包含`、`未被任何分支包含`、`worktree: ~/w/openx-fix`、`落后 3`、`当前分支`），不要增删事实；其中的包含列表已把分支名里的 Markdown 特殊字符转义，照抄不要还原。非默认分支的状态列一定带包含关系：`已被 X 包含` 或 `未被任何分支包含`；默认分支不写包含关系。建议列照抄 `advice`。没有事实就留空，不要填「正常」。

分支表下空一行列本地未提交文件：`uncommitted` 为空写 `工作区干净`；有文件时写 `未提交文件：`，下一行起一张两列表：

| 标识 | 文件 |
| --- | --- |
| ` M` | `a.txt` |
| `??` | `new.txt` |

标识列照抄 `status`，用行内代码包住以保留空格；文件列用行内代码写 `path`，带 `from` 时写 `from → path`。

仓库的 `error` 非空时不画表，标题下写一行原因：`未在 repos.local.json 配置路径`、`路径不存在`、`不是 git 仓库`。前两种补一句怎么修。

默认分支和 origin 不一致时（本地领先或落后），在表末单独说一句，例如：`openx main 领先 origin/main 1 个提交`。

表末最后一行只写真正缺检测的项和修复命令：`gh` 未登录时写 `gh 未登录，openx 的 PR 状态未检测；修复：gh auth login`；`prLookup.status` 为 `partial` 时写 PR 数到达上限、可能有漏项。远端不是 GitHub（`no-provider`）时 PR 本来就不适用，不算未检测，不要写。

表格文字按 technical-writing 规范：

- 删掉不干活的词。用 `可删除`，不用 `建议可以删除`；原因写在结论后的括号里，不拆成两句。
- 每格只放一个事实，不写完整句子。
- 写真实符号：分支名、编号、路径都保持原样，不改写、不翻译。
- 不用形容词：不写「重要的分支」「较旧」，写 `90 天未提交`。

完成判据：每个仓库按 `repos.json` 顺序只出现一次，要么一张表、要么一句说明；表内四列齐全，分支列照抄 `displayName`，状态与建议照抄脚本字段；默认分支在表里，描述写 `默认分支`；非默认分支状态列带包含关系（`已被 X 包含` 或 `未被任何分支包含`），默认分支不写包含关系；表下按 `uncommitted` 列出未提交文件或写 `工作区干净`；缺检测项在表末点名，没有就不写这一行。
