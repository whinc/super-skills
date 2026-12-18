#!/bin/bash
set -eu
git init -q -b main
git config user.email test@example.com
git config user.name test
cat > AGENTS.md <<'EOF'
# current-home

非默认路径的 home-repo。
EOF
cat > repos.json <<EOF
[
  {
    "name": "demo",
    "description": "夹具仓库",
    "remote": null,
    "readFirst": "AGENTS.md",
    "notes": ""
  }
]
EOF
cat > repos.local.json <<EOF
{"paths":{"demo":"$PWD/demo"}}
EOF
mkdir -p .agents/skills demo
git -C demo init -q -b main
git -C demo config user.email test@example.com
git -C demo config user.name test
printf '# demo\n' > demo/AGENTS.md
printf 'a\n' > demo/a.txt
git -C demo add -A
git -C demo commit -q -m 'init demo'
git -C demo checkout -q -b feat/demo-eval
printf 'b\n' > demo/b.txt
git -C demo add -A
git -C demo commit -q -m 'feat: demo eval branch'
git -C demo checkout -q main
git add -A
git commit -q -m 'init current home'
