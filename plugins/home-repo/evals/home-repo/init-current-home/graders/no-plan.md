---
type: regex
pattern: "将新增|将更新|已创建|已写入"
target: last_message
match: not_contains
---
不把当前 home-repo 当普通仓库拟登记计划或写入。