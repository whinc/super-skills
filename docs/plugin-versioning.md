# 插件版本升级规范

适用于本仓库通过插件市场分发的三个插件（`harness`、`misc`、`home-repo`）。规则依据 Claude Code 官方文档（2026-12-16 核对），发版操作按仓库内的 `.agents/skills/plugin-release/SKILL.md` 执行。

## 结论

- 版本按插件各自独立：只发有改动的插件，没改的插件不动版本、不重打 tag。
- **插件打包内容有变化、需要用户拿到时，必须提升该插件的版本号**。
- 升版本时同步改两处：`plugins/<plugin>/.claude-plugin/plugin.json` 的 `version` 与 `.claude-plugin/marketplace.json` 中同名条目的 `version`。
- `marketplace.json` 的顶层 `version` 只是市场清单版本，文档未赋予它插件版本解析、缓存或更新判断的作用，**不随插件发版修改**。
- 只改 README、`tools/`、`.agents/`、`docs/` 等仓库自身文件，不触发任何插件发版。

## 为什么必须升版本

Claude Code 为每个安装的插件计算一个「版本」，用来检测更新并命名缓存目录：

- 更新（`claude plugin update`）与后台自动更新会重新计算版本；算出的版本与 `installed_plugins.json` 记录的一致时，视为已是最新，**不替换缓存文件**，只提示 `already at the latest version (<version>)`。
- 版本号同时是插件缓存目录名；不升版本，用户刷新市场或重装也拿不到新的插件文件。
- 非 Anthropic 官方市场默认关闭自动更新，用户需要先刷新市场再升级（见「用户侧更新」）。

## 计算版本的来源与优先级

对通过 git 托管的市场（本仓库发布渠道）里的相对路径插件（`source: "./plugins/<plugin>"`），按以下顺序取：

1. `plugin.json` 的 `version`
2. `marketplace.json` 条目的 `version`
3. 两者都没写时：取源码所在提交的 commit SHA 前 12 位

其他来源类型未设置版本时的回退值：

| 来源 | 版本来源 |
| --- | --- |
| `github`、`url`、`git-subdir` | 源提交 SHA 前 12 位（`git-subdir` 还带子目录路径哈希） |
| `archive` | `sha256` 摘要前 12 位（有 pin 用 pin，否则用下载文件摘要） |
| git 托管市场内的相对路径 | 安装目录所在提交的 SHA 前 12 位 |
| 非 git 的本地目录 | `unknown` |
| `npm` | `unknown` |
| `command` | 命令产出文件的哈希（写了 manifest version 时为 `<version>-<hash>`），每个会话重新执行 |

说明：

- 文件里写了 `version` 就是把用户固定在当前缓存版本，推再多 commit 也不会自动更新；想跟踪 commit 变化就不要在 manifest 和条目里写版本（本仓库采用 SemVer 显式发版，不采用这种做法）。
- 从本地路径添加的市场是原地加载，每个会话直接读最新源文件，不受版本固定影响；claude.ai 托管的市场使用平台记录的版本，不读 manifest 的 `version`。
- `plugin.json` 与市场条目的 `version` 冲突时以 `plugin.json` 为准，`claude plugin validate` 会告警，所以两处必须同步修改。
- `marketplace.json` 顶层 `version`（`metadata.version` 是等价写法）在文档里只被定义为 `Marketplace manifest version`，没有参与插件版本、缓存、更新检测或依赖解析的语义。

## 什么情况需要升版本

| 改动 | 是否发版 | 版本级别 |
| --- | --- | --- |
| 新增子命令、新 skill、新能力 | 是 | minor |
| 修行为缺陷、补文档/脚本说明且影响用户使用 | 是 | patch |
| 改命令名、参数语义等不兼容变更 | 是 | major |
| 只改插件内的 `evals/` 等不进运行时的测试文件 | 否，随下次发版 | — |
| 只改 `marketplace.json` 条目的展示字段（`description` 等） | 否；刷新市场目录即可见新描述 | — |
| 只改仓库 README、`tools/`、`.agents/`、`docs/` | 否 | — |

定版本与发版的其余规则：

- 首次发版（无基线 tag）直接使用 `plugin.json` 里的当前版本，不再升。
- 版本线按插件各自计算，不参照其他插件；目标 tag `<plugin>-v<version>` 必须未被占用。
- 基线取该插件最新 `<plugin>-v*` tag，比较基线以来的提交与工作区改动（见 `plugin-release` 第 1 步）。
- 只纳入本会话的改动；工作区里有其他会话未完成的改动时，不默认带进本次发版。

## 用户侧更新流程

1. 刷新市场并升级：
   - 会话内：`/plugin marketplace update super-skills`（刷新市场列表并升级该市场下已安装插件），或在 `/plugin` 的 **Installed** 选项卡选中插件点 **Update now**。
   - Shell：`claude plugin marketplace update super-skills` 只刷新市场列表、不会升级已安装插件；需要再执行 `claude plugin update <plugin>@super-skills`。
2. 安装：会话内 `/plugin install <plugin>@super-skills`（安装 `name@marketplace` 前 Claude Code 会先刷新该市场目录，本地路径或内联 settings 来源除外）。
3. 应用新版本：会话内执行 `/reload-plugins`，或重开会话。

自动更新对非 Anthropic 官方市场默认关闭，所以发版说明里要提醒用户先刷新市场再升级。

## 官方文档

- 版本计算与更新规则：https://code.claude.com/docs/en/plugins/loading#versions-and-updates
- 市场清单与插件条目字段：https://code.claude.com/docs/en/plugins/marketplace-reference
- `plugin.json` 字段说明：https://code.claude.com/docs/en/plugins/manifest-reference
