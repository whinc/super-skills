---
status: accepted
---

# home-repo 拆成独立插件，主插件只保留通用 skill

2026-12-12 决定：把 `home-repo` 从主插件 `super-skills` 中移出，成为本市场的第二个插件。源码移 到 `plugins/home-repo/skills/home-repo/`，插件根为 `plugins/home-repo/`，marketplace 里 `source: "./plugins/home-repo"`。这与 ADR-0003「回归单一 plugin」相反，但只针对这一个 skill。

理由是依赖面不同：`home-repo` 运行时要求本机存在 home-repo 数据仓（`repos.json` + `repos.local.json`），还要按仓库远端登录 `gh`。其余 4 个 skill 无外部依赖。捆在同一个插件里，不用分支巡检的人也要承担常驻描述和一次额外的登录排查；拆开后两边可以各自发版，主插件回归「通用 skill 集合」。

## Considered Options

- **维持单插件**（ADR-0003）：否决——把「需要外部数据仓和远端 CLI 登录」的 skill 与无依赖 skill 绑在同一版本线上，安装成本和发布节奏都被最重的那个拖住。
- **迁到 home-repo 仓库，由该仓当市场**：否决——分发边界拆开就够了，没必要把 skill 的维护也迁走；skill 与 `repos.json` 的字段契约仍需同一批改动，跨仓反而多一层同步。
- **留在顶层 `skills/`，marketplace 加一条指向 skill 目录的条目**：否决——主插件根即仓库根，`skills/` 下的一切都会被主插件加载，做不到「主插件不含它」。
- **留在顶层 `skills/` 并在 `plugin.json` 里写 `skills` 白名单**：否决——该键只做追加，不覆盖默认扫描。

## Consequences

- 装主插件（`/plugin install super-skills@super-skills`）只得到 4 个通用 skill；分支巡检单独装 `/plugin install home-repo@super-skills`。
- 插件名与 skill 名相同，命令是 `/home-repo:home-repo`；装在项目级 skills 目录里时仍是 `/home-repo`。
- Skills CLI 不识别插件边界，`npx skills add .` 仍列出 5 个 skill（实测），安装 home-repo 用 `--skill home-repo`；`tools/check-install.mjs` 同时扫两个来源。本机默认的链接模式报 EPERM，刷新加 `--copy`。
- 主插件的打包范围仍是整个仓库，`plugins/home-repo/` 的文件会一起复制进缓存，但不会被当作 skill 加载。
- `evals/home-repo/` 随插件移到 `plugins/home-repo/evals/`，`claude plugin eval ./plugins/home-repo` 运行。
- 两个插件各有 `plugin.json` 与 marketplace 条目，版本号要成对维护。
