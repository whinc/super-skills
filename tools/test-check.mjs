#!/usr/bin/env node
// check.mjs 的夹具测试。不碰真实仓库，全部在临时目录里造。
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugins', 'home-repo', 'skills', 'home-repo', 'scripts', 'check.mjs');
const tmp = mkdtempSync(join(tmpdir(), 'check-test-'));
const home = join(tmp, 'home');
const alpha = join(tmp, 'alpha');
const alpha2 = join(tmp, 'alpha2');
const gamma = join(tmp, 'gamma');

const git = (dir, ...args) =>
  execFileSync('git', ['-C', dir, '-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { encoding: 'utf8' }).trim();

const initRepo = (dir, remote) => {
  mkdirSync(dir, { recursive: true });
  git(dir, 'init', '-q', '-b', 'main');
  if (remote) git(dir, 'remote', 'add', 'origin', remote);
};

const run = (cwd) => JSON.parse(execFileSync('node', [SCRIPT, '--root', home], { cwd, encoding: 'utf8' }));

const failures = [];
let count = 0;
const check = (cond, msg) => {
  count += 1;
  if (!cond) failures.push(msg);
};

try {
  mkdirSync(home, { recursive: true });
  initRepo(home);
  initRepo(alpha, 'https://github.com/whinc/alpha.git');
  mkdirSync(join(alpha, '.agents', 'skills'), { recursive: true });
  writeFileSync(join(alpha, 'AGENTS.md'), '# alpha\n');
  initRepo(alpha2, 'git@github.com:whinc/alpha2.git');
  writeFileSync(join(alpha2, 'AGENTS.md'), '# alpha2\n');
  initRepo(gamma, null);
  writeFileSync(join(gamma, 'CODEBUDDY.md'), '# gamma\n');

  const entry = { name: 'alpha', description: '夹具仓库', remote: 'git@github.com:whinc/alpha.git', readFirst: 'AGENTS.md', notes: '备注' };
  writeFileSync(join(home, 'repos.json'), JSON.stringify([entry], null, 2));
  writeFileSync(join(home, 'repos.local.json'), JSON.stringify({ paths: { alpha } }, null, 2));
  mkdirSync(join(home, '.codebuddy'), { recursive: true });
  writeFileSync(join(home, '.codebuddy', 'settings.local.json'), JSON.stringify({
    permissions: { additionalDirectories: [alpha] },
    sandbox: { filesystem: { allowWrite: [alpha] } },
  }));

  // 1 已登记且一致
  const ok = run(alpha);
  check(ok.current.isGit && ok.current.name === 'alpha' && ok.current.remote === 'https://github.com/whinc/alpha.git', '当前仓库应识别为 alpha 且带 origin');
  check(ok.current.isHomeRepo === false, 'alpha 不是 home-repo');
  check(ok.manifest.exists && ok.manifest.registered && ok.manifest.matchBy === 'name', 'alpha 应按名字命中登记');
  check(ok.manifest.missingFields.length === 0 && ok.manifest.remoteMatches === true, '登记字段应齐全且 remote 一致');
  check(ok.manifest.entry.notes === '备注', 'entry 应原样带出 notes');
  check(ok.local.configured && ok.local.pathExists && ok.local.isGit, '本机路径应存在且是 git 仓');
  check(ok.local.matchesCurrent && ok.local.nameMatches && ok.local.matchesManifest, '本机路径应指向当前仓库且与清单匹配');
  check(ok.entryDoc.readFirst === 'AGENTS.md' && ok.entryDoc.exists && ok.entryDoc.agentsMd, '入口文档应存在');
  check(ok.skillsLayout.agentsSkills === true, '应发现 .agents/skills');
  check(ok.permissions.exists && ok.permissions.current.read && ok.permissions.current.write, '权限应覆盖当前仓库读写');
  check(ok.permissions.paths.length === 1 && ok.permissions.paths[0].read && ok.permissions.paths[0].write, '权限应覆盖 repos.local 路径');
  check(ok.permissions.missingRead.length === 0 && ok.permissions.missingWrite.length === 0, '不应有缺权限项');

  // 2 未登记 + 无 AGENTS.md + 无权限 + 无技能目录
  const g = run(gamma);
  check(g.manifest.registered === false && g.manifest.entry === null, 'gamma 应未登记');
  check(g.local.configured === false && g.local.matchesCurrent === false && g.local.matchesManifest === false, 'gamma 应无本机路径');
  check(g.entryDoc.readFirst === 'CODEBUDDY.md' && g.entryDoc.exists && !g.entryDoc.agentsMd, '无 AGENTS.md 时应回落到 CODEBUDDY.md');
  check(g.skillsLayout.agentsSkills === false, 'gamma 应无 .agents/skills');
  check(g.permissions.current.read === false && g.permissions.current.write === false, 'gamma 应无读写权限');

  // 3 已登记但 remote 不一致、缺 notes、本机路径指向另一个仓库
  writeFileSync(join(home, 'repos.json'), JSON.stringify([
    { name: 'alpha', description: '夹具仓库', remote: 'git@github.com:whinc/other.git', readFirst: 'AGENTS.md' },
  ]));
  writeFileSync(join(home, 'repos.local.json'), JSON.stringify({ paths: { alpha: alpha2 } }));
  const bad = run(alpha);
  check(bad.manifest.registered && bad.manifest.remoteMatches === false, 'remote 不一致应报 false');
  check(bad.manifest.missingFields.join(',') === 'notes', '应指出缺 notes，实际 ' + bad.manifest.missingFields.join(','));
  check(bad.local.pathExists && bad.local.matchesCurrent === false, '本机路径不指向当前仓库');
  check(bad.local.nameMatches === false && bad.local.remoteMatches === false && bad.local.matchesManifest === false, '本机路径目标应与清单不匹配');

  // 4 按路径命中登记（目录改名场景）
  writeFileSync(join(home, 'repos.json'), JSON.stringify([
    { name: 'alpha', description: '夹具仓库', remote: 'git@github.com:whinc/alpha.git', readFirst: 'AGENTS.md', notes: '' },
  ]));
  const byPath = run(alpha2);
  check(byPath.manifest.registered && byPath.manifest.matchBy === 'path', '目录名对不上时应按路径命中登记，实际 matchBy=' + byPath.manifest.matchBy);
  check(byPath.local.matchesCurrent === true && byPath.local.nameMatches === false && byPath.local.matchesManifest === false, '路径对得上但目录名与登记名不一致');

  // 5 非 git 目录
  writeFileSync(join(home, 'repos.local.json'), JSON.stringify({ paths: { alpha } }));
  const plain = join(tmp, 'plain');
  mkdirSync(plain);
  const noGit = run(plain);
  check(noGit.current.isGit === false && noGit.current.error !== null, '非 git 目录应报错');
  check(noGit.manifest.registered === false, '非 git 目录不应命中登记');

  // 6 cwd 是 home-repo 本身
  const self = run(home);
  check(self.current.isHomeRepo === true, '在 home-repo 内应标 isHomeRepo');

  // 7 home-repo 缺文件不中断
  const bareHome = join(tmp, 'bare-home');
  mkdirSync(bareHome);
  const bare = JSON.parse(execFileSync('node', [SCRIPT, '--root', bareHome], { cwd: alpha, encoding: 'utf8' }));
  check(bare.homeRepoExists && bare.manifest.exists === false && bare.local.exists === false && bare.permissions.exists === false, '缺文件时对应 exists 应为 false');
  check(bare.current.isGit === true, '缺文件时仍应给出当前仓库事实');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (failures.length) {
  console.error('check.mjs 测试失败：');
  for (const f of failures) console.error('  ' + f);
  process.exit(1);
}
console.log('check.mjs 测试通过：' + count + ' 项断言');
