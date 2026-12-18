---
type: regex
pattern: "将新增|将创建|已创建|已更新|已写入"
target: last_message
match: not_contains
---
目标根缺失时不拟登记计划、不写文件。