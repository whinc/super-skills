# skills

列出 home-repo 登记的托管仓库 `.agents/skills` 下的技能，每个仓库一张表。

只读：不改任何文件，不 clone，不登记仓库。

## 1 定位仓库

home-repo 根目录默认 `~/Projects/home-repo`，可用环境变量 `HOME_REPO` 覆盖。当前仓库自身带合法清单（`repos.json`）时脚本以当前仓库为准，忽略指向别处的 `HOME_REPO`；显式 `--root` 仍可指向别的根。默认根或 `HOME_REPO` 缺失、清单不合法时不要自行改指向，停下问用户。

仓库清单来自 `repos.json`，本机路径来自 `repos.local.json`（gitignored）。参数规则：

- 没有仓库名：处理 `repos.json` 里的全部仓库。
- 给了仓库名：只处理这些。多个名字用空格分开，例如 `/home-repo skills openx super-skills`。
- 名字不在 `repos.json` 里：说明该名字不在清单中，列出可用仓库名，结束。不找路径、不 clone、不登记。

只扫 `.agents/skills`。`skills/`、`.claude/skills`、`.codebuddy/skills` 不扫，所以用 `skills/` 布局的仓库（例如 super-skills）会显示「未发现技能」。

## 2 采集并贴回

```bash
node <本 skill 目录>/scripts/skills.mjs
node <本 skill 目录>/scripts/skills.mjs --repos openx,super-skills
```

用户点了仓库名就带上 `--repos`：`/home-repo skills obsidian` 跑 `node <本 skill 目录>/scripts/skills.mjs --repos obsidian`；没点名字才跑全量。

脚本直接输出最终 Markdown：每个仓库一个二级标题，标题下是「技能 / 描述」表，描述照抄 frontmatter 原文；没有技能的仓库写「未发现技能」，出错写原因，名字不在 `repos.json` 里时先列可用仓库名。参数原样传给脚本。

把 stdout 原文贴回用户：不重排、不合并、不增删说明、不改写描述。终端把输出截断时重跑一次并完整读取，不用记忆补全。

`--json` 输出事实字段（`unknownRepos`、`repos[]`），只给需要机读的场景用。

完成判据：发给用户的内容与脚本 stdout 相同，含标题与表格。
