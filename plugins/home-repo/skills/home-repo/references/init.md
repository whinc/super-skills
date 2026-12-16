# init

把当前仓库初始化成 home-repo 友好的仓库：登记进 home-repo、补齐入口文档、检查本机路径与 harness 权限配置。

只改三处文件：当前仓库的入口文档（通常 `AGENTS.md`），以及 home-repo 的清单文件（如 `repos.json`）与本机路径文件（如 `repos.local.json`）。不提交，不推送，不跑 home-repo 自己的脚本；文档里写明的重建索引、权限同步命令列给用户执行。

## 1 确定当前仓库

当前仓库是会话 cwd 的 git 根目录。以下情况说明用法并结束，不改任何文件：

- cwd 不在 git 仓库里。
- cwd 就是 home-repo 本身（`check.mjs` 输出 `current.isHomeRepo` 为 true）。

home-repo 根目录默认 `~/Projects/home-repo`，可用环境变量 `HOME_REPO` 覆盖。

## 2 先读 home-repo 的文档

读 home-repo 的 `AGENTS.md` 与 `README.md`（有哪个读哪个），按它写明的约定确认三件事：仓库清单文件与字段、本机路径文件、重建索引与权限同步的命令。

换个机器的 home-repo 布局可能不同，以它自己的文档为准。本文件里举的 `repos.json`、`repos.local.json` 只是当前 home-repo 的形状；文档没写到的步骤在汇报里注明「文档未说明」，不猜命令。

## 3 采集事实

```bash
node <本 skill 目录>/scripts/check.mjs
```

只读，输出 JSON：

- `current`：`path`、`name`、`remote`、`isGit`、`isHomeRepo`。
- `manifest`：`exists`、`registered`、`entry`、`matchBy`（`name` / `path`）、`missingFields`、`remoteMatches`。
- `local`：`configured`、`path`、`pathExists`、`isGit`、`targetName`、`targetRemote`、`matchesCurrent`、`nameMatches`、`remoteMatches`、`matchesManifest`。
- `entryDoc`：`readFirst`、`exists`、`agentsMd`、`codebuddyMd`。
- `skillsLayout`：`agentsSkills`。
- `permissions`：`current`（`read` / `write`）、`paths[]`（repos.local.json 每条路径的读写覆盖）、`missingRead`、`missingWrite`。

home-repo 缺文件或缺某一项时对应字段为 `false` / `null` / `error`，不中断其它项。

## 4 出计划等确认

根据事实拟出改动计划，先按第 6 步格式出计划表发给用户，**停下等确认**；用户确认后才写入。用户否决某一行就只跳过那一行。

登记（清单文件）：

- 未登记：追加一条，`name` 用当前仓库目录名（与已有条目重名时停下问用户，不自动改名）；`description` 读仓库 README / 入口文档提炼一句用途说明，提炼不出问用户；`remote` 用当前 origin，没有写 `null`；`readFirst` 见「入口文档」；`notes` 写空字符串。
- 已登记：补全 `missingFields` 里缺的字段，并更新已有信息——`remote` 与当前 origin 不一致时改成当前值；`readFirst` 跟入口文档对齐；`description` 有新提炼的一句就替换旧值（计划里写 `description: 旧值 → 新值`，这次确认同时确认描述更新）；`notes` 原样保留不碰；`name` 不自动改（`matchBy` 为 `path` 或目录名对不上时说明并问用户）。`remoteMatches` 为 true 且无缺失字段时该项写「已一致」，不碰条目其它字段。

入口文档：

- 已有 `AGENTS.md`：一字不改。
- 没有 `AGENTS.md` 但有 `CODEBUDDY.md` 等现有入口文档：照用它，不新建。
- 都没有：创建 `AGENTS.md` 最小骨架——仓库名一级标题 + 三节占位（`## 用途`、`## 常用命令`、`## 约定`），语言跟仓库现有文档（中文文档写中文，否则英文），不写 home-repo 自己的约定。

本机路径（`repos.local.json`）：

- 在 `paths` 里按登记的 `name` 写入当前仓库绝对路径。已有路径不存在，或 `matchesCurrent` / `matchesManifest` 为 false 时改成当前 git 根。
- 文件不存在时只写 `paths` 这一条，不覆盖其它键。写之前按 home-repo 文档确认字段形状。

权限与技能目录：

- 权限只检查不修改：`permissions.current.read` / `.write` 为 false，或 `missingRead` / `missingWrite` 非空时，把缺的路径与 home-repo 文档给出的同步命令列进表下「待人工」。
- `skillsLayout.agentsSkills` 为 false 只在说明里提示「缺 `.agents/skills`」，不创建。

索引重建：不跑 home-repo 自己的脚本，把文档写明的重建索引命令列进「待人工」。

## 5 写入并复核

只用文件编辑工具改约定三处文件；不要用 shell 命令写 home-repo（从当前仓库会话的沙箱里通常写不进去，会 EPERM）。

写完重跑一次 `check.mjs` 复核，按复核结果出结果表：登记齐全、路径指向当前仓库且与清单匹配、入口文档存在。写入前已经一致就什么都不改，结果表写「已一致」。

## 6 排版

计划表与结果表同格式，步骤列固定五行（清单文件不叫 `repos.json` 时括号里写实际文件名）：

| 步骤 | 结果 | 说明 |
| --- | --- | --- |
| 登记（repos.json） |  |  |
| 本机路径（repos.local.json） |  |  |
| 入口文档（AGENTS.md） |  |  |
| 读/写权限（harness 配置） |  |  |
| 索引重建 / 技能目录布局 |  |  |

结果列只取下面的词：计划表用「将更新」「将创建」「将新增」「已一致」「需人工」「仅提示」，结果表用「已完成」「已一致」「待人工」「跳过」。说明列只写事实：改了哪个字段（`remote: 旧值 → 新值`）、追加了新条目、创建了哪个文件、缺哪条路径或哪项权限；不写「已处理完成」这类空话。

表下单独一段「待人工」，逐条列 home-repo 文档给出的重建索引、权限同步等命令，原样照抄；文档没写的写「文档未说明」。没有待人工项就省略整段。

完成判据：不是 git 仓库或 cwd 是 home-repo 本身时未改任何文件；写入前出过计划表并等到用户确认；只改了约定三处文件，未执行 home-repo 自己的脚本，未提交未推送；结果表五行齐全、结果列只取规定词、说明是具体事实；表下已列全部待人工命令或「文档未说明」，没有则整段省略；写入后重跑过 `check.mjs`。
