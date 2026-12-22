#!/usr/bin/env node
// repos.mjs 的夹具测试。不碰真实仓库，全部在临时目录里造。
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugins', 'home-repo', 'skills', 'home-repo', 'scripts', 'repos.mjs');
const tmp = mkdtempSync(join(tmpdir(), 'repos-test-'));
const home = join(tmp, 'home');

const failures = [];
const check = (cond, msg) => { if (!cond) failures.push(msg); };

try {
  mkdirSync(home, { recursive: true });
  mkdirSync(join(tmp, 'abs'), { recursive: true });
  mkdirSync(join(tmp, 'rel'), { recursive: true });

  writeFileSync(join(home, 'repos.json'), JSON.stringify([
    { name: 'abs', description: 'a', remote: null, readFirst: 'AGENTS.md', notes: '' },
    { name: 'rel', description: 'b', remote: null, readFirst: '', notes: '' },
    { name: 'nopath', description: 'c', remote: null, readFirst: '', notes: '' },
    { name: 'gone', description: 'd', remote: null, readFirst: '', notes: '' },
  ]));
  writeFileSync(join(home, 'repos.local.json'), JSON.stringify({
    root: tmp,
    paths: { abs: join(tmp, 'abs'), rel: 'rel', gone: join(tmp, 'never') },
  }));

  const run = (...args) => JSON.parse(execFileSync('node', [SCRIPT, '--root', home, ...args], { encoding: 'utf8' }));
  const all = run();
  const byName = (name) => all.repos.find((r) => r.name === name);

  check(all.repos.length === 4, '应列出 4 个仓库，实际 ' + all.repos.length);
  check(all.repos.map((r) => r.name).join(',') === 'abs,rel,nopath,gone', '顺序应按 repos.json，实际 ' + all.repos.map((r) => r.name).join(','));
  check(byName('abs').path === join(tmp, 'abs') && !byName('abs').error, '绝对路径应原样可用');
  check(byName('abs').readFirst === 'AGENTS.md', 'readFirst 应照抄 repos.json');
  check(byName('rel').path === join(tmp, 'rel') && !byName('rel').error, '相对路径应按 repos.local.json 的 root 展开，实际 ' + byName('rel').path);
  check(byName('nopath').error === '未在 repos.local.json 配置路径', '缺路径的仓库应报错');
  check(byName('gone').error === '路径不存在', '路径不存在的仓库应报错');

  const subset = run('--repos', 'abs nopath');
  check(subset.repos.length === 2, '空格分隔应选中 2 个仓库，实际 ' + subset.repos.length);
  check(run('--repos', 'not-a-repo').unknownRepos.length === 1, '未登记仓库应被识别');

  // cwd 自身是 home-repo，HOME_REPO 指向另一个清单：以 cwd 为准
  const otherHome = join(tmp, 'other-home');
  mkdirSync(otherHome, { recursive: true });
  writeFileSync(join(otherHome, 'repos.json'), '[]');
  const fromCwd = JSON.parse(execFileSync('node', [SCRIPT], {
    cwd: home,
    env: { ...process.env, HOME_REPO: otherHome },
    encoding: 'utf8',
  }));
  check(fromCwd.homeRepo === realpathSync(home) && fromCwd.repos.length === 4, 'cwd 自身是 home-repo 时应忽略指向别处的 HOME_REPO');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (failures.length) {
  console.error('repos.mjs 测试失败：');
  for (const f of failures) console.error('  ' + f);
  process.exit(1);
}
console.log('repos.mjs 测试通过：9 项断言');
