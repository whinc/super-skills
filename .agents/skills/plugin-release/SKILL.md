---
name: plugin-release
description: 发布 super-skills 的插件版本：定插件、升版、同步市场清单、推 main、打 annotated tag、建 GitHub Release。
disable-model-invocation: true
argument-hint: "[plugin] [version]"
---

# plugin-release

在 super-skills 仓库里发一个版本。一次只发一个插件；市场顶层版本和另一个插件保持不动。

## 1 定插件

看改动落在哪：

```bash
git status --short
git log --oneline "$(git tag --sort=-creatordate | head -1)"..HEAD --name-only
```

| 改动路径 | 插件 |
| --- | --- |
| `skills/**` | `super-skills` |
| `plugins/home-repo/**` | `home-repo` |

两个插件都改了：先发一个，再发另一个，各自升版。只改 `.agents/`、`tools/`、`docs/`、README 时不发版——没有用户可见的版本变化。

工作区里还有别的会话的未完成改动时，只发布本会话的；需要一并发布就先问。

完成判据：写下本次发布的插件名，以及它改了哪些用户可见的行为。

## 2 定版本

`git tag -l 'v*'` 列出已用的号。版本号在仓内唯一，一个号一个 tag：

- 新增能力 → minor：`1.1.0 → 1.2.0`
- 只修行为缺陷 → patch：`1.1.0 → 1.1.1`
- 改子命令名、参数语义等不兼容变更 → major

目标号已被另一个插件占用时，继续往上取到未用的号。

完成判据：`git tag -l v<version>` 输出为空。

## 3 改两处版本

| 文件 | 改什么 |
| --- | --- |
| `.claude-plugin/plugin.json`（`home-repo` 是 `plugins/home-repo/.claude-plugin/plugin.json`） | `version` |
| `.claude-plugin/marketplace.json` | 同名条目的 `version` |

完成判据：`git diff` 里只有这两个文件的版本行。

## 4 刷新安装副本

改了 `skills/**` 才需要：

```bash
npx skills@latest add . -a codebuddy --yes --copy
node tools/check-install.mjs
```

报 EPERM 是沙箱挡了写入，关沙箱重跑。

完成判据：打印「安装副本一致」。

## 5 提交

```bash
git add .claude-plugin/marketplace.json <插件的 plugin.json> [本次的 skill 改动]
git commit -m "chore(release): <plugin> <version>"
```

pre-commit 会跑 `tools/check.sh`；失败就修到通过，再看提交是否成立。

完成判据：`git log -1` 是这次提交，`git status --short` 里没有本会话的文件。

## 6 推 main

```bash
git push origin main
git ls-remote origin refs/heads/main
```

完成判据：远端 sha 等于 `git rev-parse HEAD`。

## 7 打 tag

```bash
git tag -a v<version> -m "<plugin> <version>：<一句话变化>"
git push origin v<version>
```

完成判据：`git cat-file -t v<version>` 输出 `tag`，`git rev-parse v<version>^{commit}` 等于发布提交。

## 8 建 Release

```bash
gh release create v<version> --title "v<version>" --notes-file -
```

说明写三段：本版行为变化（一条一行，写用户看得见的变化）、安装命令、已装插件需重新拉市场。

```text
/plugin marketplace add whinc/super-skills
/plugin install <plugin>@super-skills
```

完成判据：`gh release view v<version> --json isDraft,url` 显示非 draft，正文含安装命令。

## 9 汇报

给版本号、tag、Release 链接，说明本次没发的另一个插件和未纳入的文件。
