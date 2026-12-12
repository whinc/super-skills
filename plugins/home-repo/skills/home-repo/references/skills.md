# skills

列出 home-repo 登记的托管仓库 `.agents/skills` 下的技能，每个仓库一张表。

只读：不改任何文件，不 clone，不登记仓库。

## 1 定位仓库

home-repo 根目录默认 `~/Projects/home-repo`，可用环境变量 `HOME_REPO` 覆盖。

仓库清单来自 `repos.json`，本机路径来自 `repos.local.json`（gitignored）。参数规则：

- 没有仓库名：处理 `repos.json` 里的全部仓库。
- 给了仓库名：只处理这些。多个名字用空格分开，例如 `/home-repo skills openx super-skills`。
- 名字不在 `repos.json` 里：说明该名字不在清单中，列出可用仓库名，结束。不找路径、不 clone、不登记。

只扫 `.agents/skills`。`skills/`、`.claude/skills`、`.codebuddy/skills` 不扫，所以用 `skills/` 布局的仓库（例如 super-skills）会显示「未发现技能」。

## 2 采集

```bash
node <本 skill 目录>/scripts/skills.mjs
node <本 skill 目录>/scripts/skills.mjs --repos openx,super-skills
```

输出 JSON：`unknownRepos`、`repos[]`（`path`、`error`、`skills[]` 的 `name`、`description`、`dir`）。技能名取 frontmatter 的 `name`，目录名可能不同；描述已折成单行、去掉外层引号；没有 `SKILL.md` 的目录不算技能。

`description` 字段是描述的唯一来源。终端把输出截断时，重新取出该字段的值，不要用记忆里的版本补全。

## 3 排版

每个仓库一段：仓库名做二级标题，标题下紧跟这张表，两列的每一格都是脚本 JSON 的原文。

| 技能 | 描述 |
| --- | --- |
| <name> | <description> |

- 仓库按脚本输出的顺序，技能按脚本输出的顺序（按名字排序），不重排，也不合并成一张总表。
- 技能列照抄 `name`，可能和目录名不同。
- 描述列照抄 `description`：整段搬进格子，原语言、原顺序、原长度；长描述一行写完也不截断。概括、翻译、删掉末尾的触发条件、把长描述改写成「等图表」都算改写。描述里的 `|` 写成 `\|`。
- `skills` 为空：标题下写「未发现技能」，不画空表。
- `error` 非空：标题下写原因，不画表。`未在 repos.local.json 配置路径` 与 `路径不存在` 各补一句怎么修。
- `unknownRepos` 非空：说明这些名字不在 `repos.json` 里，列出可用仓库名。参数原样传给脚本，拼写不改写；脚本不认的名字走这一条，不做模糊匹配。

正文只有仓库标题、这张表、「未发现技能」与出错原因四类内容：不写开场句、技能总数、拼写容错说明、结尾风险提示。

完成判据：每个涉及的仓库都落在表格、「未发现技能」、出错原因三者之一；表格每行的 `name` 与 `description` 和脚本 JSON 逐字相同。交回前逐行比对一次，不一致就重贴该格原文。

表格文字按 technical-writing 规范：删掉不干活的词，每格只放一个事实，写真实符号，不用形容词。
