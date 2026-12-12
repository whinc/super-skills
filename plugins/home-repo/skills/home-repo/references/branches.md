# branches

列出 home-repo 登记的外部仓库的本地分支，每个仓库一张表，给出处置建议。

只读：不删除分支，不改配置，不改 git 状态。唯一的写操作是用户确认后把新仓库登记进 home-repo。

## 1 定位仓库

home-repo 根目录默认 `~/Projects/home-repo`，可用环境变量 `HOME_REPO` 覆盖。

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

脚本输出 JSON，字段：`cli`、`repos[]`（`path`、`provider`、`defaultBranch`、`currentBranch`、`worktrees`、`prLookup`、`branches[]`）。每个分支带 `lastCommit`、`upstream`、`ahead`、`behind`、`merged`、`uniqueCommits`、`commits`、`worktree`、`current`、`pr`。

默认分支不进表。默认分支与 origin 不一致时的提示见第 7 步。

## 4 写分支描述

描述回答一个问题：这个分支比基线多做了什么。

素材是 `commits`：默认分支的 merge-base 到分支之间的提交标题，脚本已算好，最多 20 条。

上游分支不能当基线。`origin/<同名分支>` 和分支的 merge-base 就是分支自己，算出来的永远是空。

- 一句，40 字以内。
- 说改了什么，不说为什么。`新增登录失败重试` 而不是 `优化登录体验`。
- 多块改动用分号接两截：`登录加失败重试；修掉 token 过期不刷新的问题`。
- 提交是 `wip`、`fix`、`update` 这类没有信息量的词，就据实写「提交信息无描述」，不要编。
- `uniqueCommits` 为 0 写 `空分支`。

## 5 判定处置建议

按顺序命中即停：

1. 默认分支 → `别删`（受保护）。
2. `uniqueCommits` 为 0（空分支，或提交已全部进默认分支）→ `可删除`。没有独有提交，删了不丢东西，未推送也不拦。
3. 有未推送提交（`ahead` > 0，或 `upstream` 为空，或 upstream 已消失）→ `别删`（会丢改动）。
4. MR/PR 状态是 opened → `别删`（等合并，附编号）。
5. 已并入默认分支（`merged` 为真，或 MR/PR 状态是 merged）→ `可删除`。
6. 其余：全部已推送、无 MR、最后提交超过 90 天 → `可删除`；90 天以内 → `观察`。

`uniqueCommits` 为 `null` 表示算不出来，不要当 0 处理，按第 6 条走。

worktree 和当前分支不参与判定。它们写进状态列，命中的建议照常给：`可删除（先移除 worktree）`、`可删除（先切到别的分支）`。

## 6 未登记的仓库

用户给的仓库名不在 `repos.json` 里：

1. 请用户给出本地路径，或给远端地址让你 clone。
2. 用这个仓库单独跑一次采集和出表，格式同其他仓库。
3. 出表后问一句是否纳入外部仓库管理。用户说要，才做下面三件事，做完不提交：
   - 在 `repos.json` 追加条目，`name`、`description`、`remote`、`readFirst`、`notes` 填全。
   - 在 `repos.local.json` 的 `paths` 里加绝对路径。
   - 在 home-repo 根目录跑 `node scripts/build.mjs`，确认打印的仓库数比之前多 1。

用户说不用，就只出表。

## 7 排版

每个仓库一张表，按 `repos.json` 的顺序。仓库名做二级标题，表格三列之外只加一个状态列：

| 分支 | 描述 | 状态 | 建议 |
| --- | --- | --- | --- |

状态列放事实，多个用 ` · ` 连：`未推送 +2`、`PR #34 opened`、`worktree: ~/w/openx-fix`、`落后 3`、`当前分支`。worktree 只写主仓库之外的挂载路径，分支就检出在主仓库里时不写。没有可写的事实就留空，不要填「正常」。

只有默认分支的仓库不画空表，写一句「只有 main，无其他本地分支」。

仓库的 `error` 非空时不画表，标题下写一行原因：`未在 repos.local.json 配置路径`、`路径不存在`、`不是 git 仓库`。前两种补一句怎么修。

默认分支和 origin 不一致时（本地领先或落后），在表末单独说一句，例如：`openx main 领先 origin/main 1 个提交`。

表末最后一行，列出未检测的项目和修复命令，例如：`gh 未登录，openx 的 PR 状态未检测；修复：gh auth login`。

表格文字按 technical-writing 规范：

- 删掉不干活的词。用 `可删除`，不用 `建议可以删除`。
- 每格只放一个事实，不写完整句子。
- 写真实符号：分支名、编号、路径都保持原样，不改写、不翻译。
- 不用形容词：不写「重要的分支」「较旧」，写 `90 天未提交`。
