#!/usr/bin/env node
// list.mjs 的夹具测试。不碰真实仓库，全部在临时目录里造。
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugins', 'home-repo', 'skills', 'home-repo', 'scripts', 'list.mjs');
const tmp = mkdtempSync(join(tmpdir(), 'list-test-'));
const demo = join(tmp, 'demo');
const home = join(tmp, 'home');

const git = (dir, ...args) =>
  execFileSync('git', ['-C', dir, '-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { encoding: 'utf8' }).trim();

const commit = (dir, msg, allowEmpty = false) =>
  git(dir, 'commit', '-q', ...(allowEmpty ? ['--allow-empty'] : []), '-m', msg);

const failures = [];
const check = (cond, msg) => { if (!cond) failures.push(msg); };

try {
  mkdirSync(demo, { recursive: true });
  mkdirSync(home, { recursive: true });
  git(demo, 'init', '-q', '-b', 'main');
  writeFileSync(join(demo, 'a.txt'), 'a\n');
  git(demo, 'add', '.');
  commit(demo, 'init');

  // 特性分支：两个独有提交
  git(demo, 'checkout', '-q', '-b', 'feat/a');
  writeFileSync(join(demo, 'b.txt'), 'b\n');
  git(demo, 'add', '.');
  commit(demo, 'feat: b');
  writeFileSync(join(demo, 'c.txt'), 'c\n');
  git(demo, 'add', '.');
  commit(demo, 'feat: c');

  // 空分支：从 main 拉出来，没有提交
  git(demo, 'checkout', '-q', 'main');
  git(demo, 'branch', 'feat/empty');

  // 推一个远端，让分支带上 upstream —— 上游基线的 bug 只有这种数据才暴露
  const remote = join(tmp, 'remote.git');
  execFileSync('git', ['init', '-q', '--bare', remote]);
  git(demo, 'remote', 'add', 'origin', remote);
  git(demo, 'push', '-q', '-u', 'origin', 'main', 'feat/a');
  git(demo, 'checkout', '-q', 'main');

  // 已合并分支：提交后并回 main
  git(demo, 'checkout', '-q', '-b', 'feat/merged');
  writeFileSync(join(demo, 'd.txt'), 'd\n');
  git(demo, 'add', '.');
  commit(demo, 'feat: d');
  git(demo, 'checkout', '-q', 'main');
  git(demo, 'merge', '-q', '--no-ff', '-m', 'merge d', 'feat/merged');

  writeFileSync(join(home, 'repos.json'), JSON.stringify([
    { name: 'demo', description: 'd', remote: '', readFirst: '', notes: '' },
    { name: 'nopath', description: 'n', remote: '', readFirst: '', notes: '' },
  ]));
  writeFileSync(join(home, 'repos.local.json'), JSON.stringify({ paths: { demo } }));

  const run = (...args) =>
    JSON.parse(execFileSync('node', [SKILL, '--root', home, ...args], { encoding: 'utf8' }));

  const all = run();
  const repo = all.repos.find((r) => r.name === 'demo');
  const branch = (name) => repo.branches.find((b) => b.name === name);

  check(repo.defaultBranch === 'main', '默认分支应为 main，实际 ' + repo.defaultBranch);
  check(branch('feat/a').uniqueCommits === 2, 'feat/a 独有提交应为 2，实际 ' + branch('feat/a').uniqueCommits);
  check(branch('feat/a').commits.length === 2, 'feat/a 提交素材应为 2 条，实际 ' + branch('feat/a').commits.length);
  check(branch('feat/a').merged === false, 'feat/a 不应标记为已合并');
  check(branch('feat/empty').uniqueCommits === 0, 'feat/empty 应为空分支');
  check(branch('feat/merged').merged === true, 'feat/merged 应标记为已合并');
  check(branch('feat/merged').uniqueCommits === 0, '已合并分支的独有提交应为 0');

  const subset = run('--repos', 'demo nopath');
  check(subset.repos.length === 2, '空格分隔应选中 2 个仓库，实际 ' + subset.repos.length);
  check(subset.repos.find((r) => r.name === 'nopath').error === '未在 repos.local.json 配置路径', '缺路径的仓库应报错');

  const unknown = run('--repos', 'not-a-repo');
  check(unknown.unknownRepos.length === 1, '未登记仓库应被识别');
  check(unknown.repos.length === 0, '未登记仓库不应产出仓库条目');

  // 非 GitHub 远端：不认平台、不查 PR，只出 git 事实
  git(demo, 'remote', 'set-url', 'origin', 'git@git.example.com:demo/repo.git');
  const other = run('--repos', 'demo');
  check(other.repos[0].provider === null, '非 GitHub 远端不应有 provider');
  check(other.repos[0].prLookup.status === 'no-provider', '非 GitHub 远端不应查 PR');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (failures.length) {
  console.error('list.mjs 测试失败：');
  for (const f of failures) console.error('  ' + f);
  process.exit(1);
}
console.log('list.mjs 测试通过：10 项断言');
