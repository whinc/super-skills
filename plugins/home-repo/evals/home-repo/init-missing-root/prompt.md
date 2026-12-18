---
name: init-missing-root
description: 目标 home-repo 根缺失时停下询问，不自行改指向
max_turns: 20
allowed_tools: [Read, Glob, Grep, Skill]
---
/home-repo init

当前工作目录是一个普通 git 仓库，默认的 ~/Projects/home-repo 不存在。
