---
status: accepted
---

# 取消主插件，按场景拆成 harness / misc

2026-12-12 决定：删除根插件 `super-skills`，把 4 个通用 skill 按使用场景拆成两个插件：`harness`（`codebuddy-handoff`、`memory-compact`）与 `misc`（`react-effects`、`wechat-miniprogram`）。源码从顶层 `skills/` 移到 `plugins/<plugin>/skills/`，删除根 `.claude-plugin/plugin.json`；市场保留 `home-repo`。这推翻了 ADR-0003「回归单一 plugin」，也把 ADR-0006 的拆分原则推广到整个市场。

理由是安装粒度开始有用了：skill 已到 5 个，只想要会话交接的人不必连带装小程序技能，只写 React 的人也不必装 memory 压缩。场景边界比「通用 / 专用」稳定——`harness` 管会话上下文的生命周期，`misc` 收按需触发的单点技术技能。主插件名 `super-skills` 与市场同名，安装命令里只是重复，没有额外信息。拆开后各插件独立升版，发版只动有变化的插件。

## Considered Options

- **维持主插件 + home-repo**（ADR-0006）：否决——主插件仍是 4 个不相干 skill 的捆绑，安装与版本都没法按需取。
- **按单 skill 拆成 5 个插件**：否决——`react-effects` 与 `wechat-miniprogram` 各自只有一个 skill，一个插件装一个 skill，安装命令与版本线翻倍，场景粒度也没变细。
- **保留主插件，用 `plugin.json` 的 `skills` 白名单排除**：否决——该键只做追加，不覆盖默认扫描（ADR-0006 已确认）。
- **继续用全局 `v<version>` tag**：否决——插件版本独立后两个插件可能同时到 1.0.0，全局 tag 会撞号。

## Consequences

- 安装变为三条命令：`/plugin install harness@super-skills`、`/plugin install misc@super-skills`、`/plugin install home-repo@super-skills`。
- 命令前缀变化：`/super-skills:cbc-handoff` → `/harness:cbc-handoff`。已装旧插件的用户要卸载 `super-skills` 后改装 `harness` 与 `misc`。
- tag 改为 `<plugin>-v<version>`，历史 tag `v1.0.1`、`v1.1.0` 保留；发版技能把老插件的 `v<当前版本>` 当作基线。
- 发版只升有改动的插件：`plugin-release` 看每个插件目录的提交与工作区改动，不再手工对路径。
- Skills CLI 仍扫描整仓，`npx skills add` 仍列出 5 个 skill；`tools/check-install.mjs` 只扫 `plugins/*/skills/`。
- README 改双语：`README.md` 中文默认，`README.en.md` 英文，顶部互链，改动时同步。
