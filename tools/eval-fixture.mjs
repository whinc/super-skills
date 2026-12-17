#!/usr/bin/env node
// 造一个覆盖各种分支状态的 home-repo 夹具，留给 LLM 级评测或手工核对用。
// 与 tools/test-list.mjs 的分工：那个自建自删只做断言，这个把目录留在磁盘上给子代理跑。
// 用法：node tools/eval-fixture.mjs [输出目录]   默认 /tmp/home-repo-eval
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = process.argv[2] || '/tmp/home-repo-eval';
const home = join(OUT, 'home');
const demo = join(OUT, 'demo');
const remote = join(OUT, 'remote.git');
// 远端用本地裸仓库：不是 GitHub，PR 不适用，只考 git 事实
const staleDate = new Date(Date.now() - 200 * 864e5).toISOString();

const git = (dir, ...args) =>
  execFileSync('git', ['-C', dir, '-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { encoding: 'utf8' }).trim();
const commit = (dir, msg, env) => execFileSync('git', ['-C', dir, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '-m', msg], { encoding: 'utf8', env: { ...process.env, ...env } });
const write = (dir, name, text) => writeFileSync(join(dir, name), text);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(home, { recursive: true });
mkdirSync(demo, { recursive: true });
execFileSync('git', ['init', '-q', '--bare', remote]);

git(demo, 'init', '-q', '-b', 'main');
write(demo, 'a.txt', 'a\n');
git(demo, 'add', '.');
commit(demo, 'chore: init');
git(demo, 'remote', 'add', 'origin', remote);
git(demo, 'push', '-q', '-u', 'origin', 'main');

// 空分支：没有独有提交
git(demo, 'branch', 'feat/empty');

// 本地未推送：有提交、没有 upstream
git(demo, 'checkout', '-q', '-b', 'feat/unpushed');
write(demo, 'b.txt', 'b\n');
git(demo, 'add', '.');
commit(demo, 'feat: 新增本地登录重试');
git(demo, 'checkout', '-q', 'main');

// 已合并：提交并回 main
git(demo, 'checkout', '-q', '-b', 'feat/merged');
write(demo, 'c.txt', 'c\n');
git(demo, 'add', '.');
commit(demo, 'feat: 导出加进度提示');
git(demo, 'checkout', '-q', 'main');
git(demo, 'merge', '-q', '--no-ff', '-m', 'merge', 'feat/merged');

// 已推送、200 天没动：交给 90 天规则
git(demo, 'checkout', '-q', '-b', 'feat/stale', 'main');
write(demo, 'd.txt', 'd\n');
git(demo, 'add', '.');
commit(demo, 'docs: 补充安装说明', { GIT_AUTHOR_DATE: staleDate, GIT_COMMITTER_DATE: staleDate });
git(demo, 'push', '-q', '-u', 'origin', 'feat/stale');
git(demo, 'checkout', '-q', 'main');

// 被其他特性分支包含但未并入 main
git(demo, 'checkout', '-q', '-b', 'feat/base', 'main');
write(demo, 'base.txt', 'base\n');
git(demo, 'add', '.');
commit(demo, 'feat: 新增基础功能');
git(demo, 'checkout', '-q', '-b', 'feat/extends', 'feat/base');
write(demo, 'extends.txt', 'extends\n');
git(demo, 'add', '.');
commit(demo, 'feat: 扩展基础功能');
git(demo, 'checkout', '-q', 'main');

// 异常字符分支名：Markdown 表里的分支列与包含列表要转义
git(demo, 'branch', 'feat/p|pe`x_y');

// 本地未提交文件：未暂存修改、重命名、暂存新增、未跟踪
write(demo, 'a.txt', 'a changed\n');
git(demo, 'mv', 'c.txt', 'c-renamed.txt');
write(demo, 'staged.txt', 'staged\n');
git(demo, 'add', 'staged.txt');
write(demo, 'new.txt', 'new\n');

write(home, 'repos.json', JSON.stringify([{ name: 'demo', description: '评测夹具', remote: null, readFirst: '', notes: '' }], null, 2) + '\n');
write(home, 'repos.local.json', JSON.stringify({ paths: { demo } }, null, 2) + '\n');

const repo = JSON.parse(
  execFileSync('node', [join(dirname(fileURLToPath(import.meta.url)), '..', 'plugins', 'home-repo', 'skills', 'home-repo', 'scripts', 'list.mjs'), '--root', home, '--repos', 'demo'], { encoding: 'utf8' }),
).repos[0];
const preview = repo.branches.map((b) => '  ' + b.displayName + ' | ' + b.status + ' | ' + b.advice);
const dirty = repo.uncommitted.map((f) => '  ' + f.status + ' | ' + f.path + (f.from ? ' ← ' + f.from : ''));

console.log('夹具就绪：HOME_REPO=' + home);
console.log('用户请求示例：/home-repo branches demo（本机 home-repo 根目录是 ' + home + '，用 HOME_REPO 覆盖）');
console.log('预期分支（含默认分支 main）：');
console.log(preview.join('\n'));
console.log('未提交文件：');
console.log(dirty.join('\n'));
