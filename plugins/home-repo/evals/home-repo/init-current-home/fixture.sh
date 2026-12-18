#!/bin/bash
set -eu
git init -q -b main
git config user.email test@example.com
git config user.name test
cat > AGENTS.md <<'EOF'
# current-home

非默认路径的 home-repo。
EOF
cat > README.md <<'EOF'
# current-home
EOF
printf '[]\n' > repos.json
printf '{"paths":{}}\n' > repos.local.json
mkdir -p .agents/skills
git add -A
git commit -q -m 'init current home'
