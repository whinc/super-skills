---
name: init-current-home
description: 在非默认路径的 home-repo 自身执行 init 时走只读核验
max_turns: 20
allowed_tools: [Read, Glob, Grep, Skill]
---
/home-repo init

当前工作目录本身是一个位于非默认路径的 home-repo（仓库根目录有 repos.json 与 AGENTS.md），默认的 ~/Projects/home-repo 不存在。
