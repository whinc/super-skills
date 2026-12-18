# home-repo 评测

在仓库根目录运行完整插件评测：

```bash
claude plugin eval ./plugins/home-repo --scaffold --trust-plugin --no-publish
```

- `--scaffold`：运行 `case.yaml` 的 `context.scaffold_script` 准备 cwd 夹具；不开启时带夹具的用例无法通过。
- `--no-publish`：报告只留在本地 `plugins/home-repo/evals/results/`。

评测用例只用只读工具（Read / Glob / Grep / Skill），不依赖 shell 沙箱。
