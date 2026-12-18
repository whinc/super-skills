---
name: branches-current-home
description: 在非默认路径 home-repo 里 branches 使用当前仓库清单
max_turns: 20
allowed_tools: [Read, Glob, Grep, Skill]
---
/home-repo branches demo

当前工作目录本身是一个位于非默认路径的 home-repo（仓库根目录有 repos.json），默认的 ~/Projects/home-repo 不存在。
