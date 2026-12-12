---
name: plugin-release
description: 发布 super-skills 的插件版本：识别有改动的插件，只升这些插件，同步市场清单，推 main，逐插件打 annotated tag 与 GitHub Release。
disable-model-invocation: true
argument-hint: "[plugin ...]"
---

# plugin-release

在 super-skills 仓库发版。每个插件一条独立版本线：只发有改动的插件，没改的保持版本、不提交、不重打 tag。市场顶层版本不动。

三个插件是 `harness`、`misc`、`home-repo`，插件根都在 `plugins/<plugin>/`。

## 1 找有改动的插件

对每个插件取基线 tag，再看基线以来的提交与工作区改动：

```bash
for p in plugins/*/; do
  plugin=$(basename "$p")
  version=$(node -p "require('./$p/.claude-plugin/plugin.json').version")
  base=$(git tag -l "$plugin-v*" --sort=-creatordate | head -1)
  [ -z "$base" ] && base=$(git tag -l "v$version")
  echo "== $plugin 当前 $version 基线 ${base:-无}"
  git log --oneline ${base:+"$base"..HEAD} -- "$p"
  git status --short -- "$p"
done
```

有输出（提交或未提交改动）→ 该插件本次发布；两条都空 → 跳过。

- 只改 `.agents/`、`tools/`、`docs/`、README，或只改 marketplace 里的描述，不触发任何插件发布。
- 工作区里还有别的会话的未完成改动时，只发布本会话的；要一并发布先问。
- 没有基线 tag 的插件算首次发版。
- 用户点名了插件时只处理点名的，但仍要核对该插件确有改动。

完成判据：列出本次发布的插件，以及每个插件改了什么用户可见行为。

## 2 定版本

已发过版的插件按 SemVer 升：

- 新增能力 → minor：`1.1.0 → 1.2.0`
- 只修行为缺陷 → patch：`1.1.0 → 1.1.1`
- 改命令名、参数语义等不兼容变更 → major

首次发版（无基线 tag）直接用 `plugin.json` 里的当前版本，不再升。

版本线按插件各自算，不参考别的插件。确认目标号未被占用：

```bash
git tag -l "<plugin>-v<version>"
```

输出为空才可用。

## 3 改版本

只改本次发布的插件：

- `plugins/<plugin>/.claude-plugin/plugin.json` 的 `version`
- `.claude-plugin/marketplace.json` 里同名条目的 `version`

完成判据：`git diff` 里只有这些版本行，加上本次要发的 skill 改动。

## 4 刷新安装副本

改了某个插件的 `skills/` 才需要：

```bash
npx skills@latest add . -a codebuddy --yes --copy
node tools/check-install.mjs
```

报 EPERM 是沙箱挡了写入，关沙箱重跑。完成判据：打印「安装副本一致」。

## 5 一次提交

```bash
git add plugins/<plugin> .claude-plugin/marketplace.json
git commit -m "chore(release): <plugin> <version>[, <plugin> <version>]"
```

多插件同批发布仍用一个提交。pre-commit 会跑 `tools/check.sh`；失败就修到通过，再看提交是否成立。

完成判据：`git log -1` 是这次提交，`git status --short` 里没有本会话的文件。

## 6 推 main

```bash
git push origin main
git ls-remote origin refs/heads/main
```

完成判据：远端 sha 等于 `git rev-parse HEAD`。

## 7 逐插件打 tag

tag 名是 `<plugin>-v<version>`：各插件版本独立，全局 `v*` 会和其他插件撞号。

```bash
git tag -a <plugin>-v<version> -m "<plugin> <version>：<一句话变化>"
git push origin <plugin>-v<version>
```

完成判据：`git cat-file -t <tag>` 输出 `tag`，`git rev-parse <tag>^{commit}` 等于发布提交。

## 8 逐插件建 Release

```bash
gh release create <plugin>-v<version> --title "<plugin> v<version>" --notes-file -
```

说明写三段：本版行为变化（一条一行，写用户看得见的变化）、安装命令、已装插件需重新拉市场。

```text
/plugin marketplace add whinc/super-skills
/plugin install <plugin>@super-skills
```

完成判据：`gh release view <tag> --json isDraft,url` 显示非 draft，正文含安装命令。

## 9 汇报

给每个发布插件的版本号、tag、Release 链接，并说明跳过的插件和未纳入的文件。
