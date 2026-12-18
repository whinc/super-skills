#!/bin/bash
set -eu
git init -q -b main
git config user.email test@example.com
git config user.name test
printf '# plain\n\n普通仓库，不是 home-repo。\n' > README.md
git add -A
git commit -q -m 'init plain'
