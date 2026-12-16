#!/bin/sh
# 提交前检查：脚本语法、相对链接、安装副本、插件清单。
set -e
cd "$(git rev-parse --show-toplevel)"

fail=0
for f in skills/*/scripts/*.mjs plugins/*/skills/*/scripts/*.mjs; do
  [ -e "$f" ] || continue
  node --check "$f" || fail=1
done

node tools/check-hosts.mjs || fail=1
node tools/check-links.mjs || fail=1
node tools/check-install.mjs || fail=1
node tools/test-list.mjs || fail=1
node tools/test-repos.mjs || fail=1
node tools/test-skills.mjs || fail=1
node tools/test-check.mjs || fail=1

if command -v claude >/dev/null 2>&1; then
  if ! claude plugin validate . >/tmp/super-skills-validate.log 2>&1; then
    echo "插件清单校验失败，详情见 /tmp/super-skills-validate.log"
    fail=1
  fi
fi

exit $fail
