## Agent skills

### Issue tracker

Issues and specs live as Local Markdown files under `.scratch/`. See `docs/agents/issue-tracker.md`.

### Domain docs

This is a single-context repository. See `docs/agents/domain.md`.

### Skill packaging

Skill 以自包含目录分发：Skills CLI 只复制 skill 目录本身，仓库根路径引用安装后必然失效；Claude Code 插件渠道打包整个插件根，但 skill 同样不得依赖插件根文件。引用必须落在本 skill 目录内；跨 skill 共享的文档在每个 skill 内各存一份，改动时同步全部副本。

两处 skill 目录，用途不同：`skills/` 与 `plugins/*/skills/` 随插件发布，给别人安装；`.agents/skills/` 只服务本仓（例如发版流程 `plugin-release`），`.codebuddy/skills`、`.claude/skills` 下放指向它的软链。仓库自用的 skill 放 `.agents/`，不要混进 `skills/`。

两个插件：`super-skills`（根即仓库根，skill 在顶层 `skills/`）与 `home-repo`（插件根 `plugins/home-repo/`，skill 在其 `skills/` 下）。Skills CLI 扫描整个仓库，两条渠道都能装到 5 个 skill。本地 CodeBuddy 刷新用 `npx skills add . -a codebuddy --yes --copy`（默认链接模式在本机报 EPERM），改完 skill 后刷新安装副本，并运行该 skill 的 `evals/` 验证。
