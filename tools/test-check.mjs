#!/usr/bin/env node
// check.mjs 的夹具测试。不碰真实仓库，全部在临时目录里造。
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync } from 'node:fs';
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
  check(ok.selfCheck === null, '普通仓库不应输出 selfCheck');
  check(ok.guard.canRegister === true && ok.guard.blockers.length === 0, '普通仓库指向合法 home-repo 应允许登记');
  check(ok.requestedRoot === home && ok.rootSource === 'flag' && ok.ignoredRoot === false, '应记录传入的根与来源');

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
  check(Boolean(self.selfCheck), '在 home-repo 内应输出 selfCheck');
  const sc = self.selfCheck;
  check(sc.manifest.count === 1 && sc.manifest.invalidEntries.length === 0 && sc.manifest.duplicates.length === 0, 'selfCheck 清单应 1 条且无缺字段/重名');
  check(sc.manifest.readFirstMissing.length === 0 && sc.manifest.entries.length === 1 && sc.manifest.entries[0].remoteMatches === true, 'selfCheck 清单条目 remote 与 readFirst 应一致');
  check(sc.local.missingPaths.length === 0 && sc.local.orphanPaths.length === 0, 'selfCheck 本机路径应无缺失或清单外条目');
  check(sc.local.missingDirs.length === 0 && sc.local.notGit.length === 0 && sc.local.remoteMismatch.length === 0, 'selfCheck 本机路径应存在且 remote 一致');
  check(sc.permissions.desired.join(',') === 'alpha', 'selfCheck desired 应为已 clone 的清单仓库');
  check(sc.permissions.missingRead.length === 0 && sc.permissions.missingWrite.length === 0 && sc.permissions.extraRead.length === 0 && sc.permissions.extraWrite.length === 0 && sc.permissions.readWriteMismatch.length === 0, 'selfCheck 权限配置应对齐');
  check(sc.entryDoc.agentsMd === false && sc.skillsLayout.agentsSkills === false, 'selfCheck 应报告 home-repo 自身入口文档与技能目录现状');

  // 6b home-repo 自身 drift：清单、路径、权限各类不一致
  const homeBad = join(tmp, 'home-bad');
  initRepo(homeBad);
  writeFileSync(join(homeBad, 'repos.json'), JSON.stringify([
    { name: 'alpha', description: '夹具仓库', remote: 'git@github.com:whinc/wrong.git', readFirst: 'MISSING.md', notes: '' },
    { name: 'alpha2', remote: 'git@github.com:whinc/alpha2.git', readFirst: 'AGENTS.md', notes: '' },
    { name: 'alpha2', description: '重复条目', remote: 'git@github.com:whinc/alpha2.git', readFirst: 'AGENTS.md', notes: '' },
    { name: 'ghost', description: '未配路径', remote: null, readFirst: 'AGENTS.md', notes: '' },
  ]));
  const missingDir = join(tmp, 'missing-dir');
  writeFileSync(join(homeBad, 'repos.local.json'), JSON.stringify({
    paths: { alpha, alpha2: missingDir, ghost2: gamma },
    root: missingDir,
  }));
  mkdirSync(join(homeBad, '.codebuddy'), { recursive: true });
  writeFileSync(join(homeBad, '.codebuddy', 'settings.local.json'), JSON.stringify({
    permissions: { additionalDirectories: [alpha2] },
    sandbox: { filesystem: { allowWrite: [gamma] } },
  }));
  const drift = JSON.parse(execFileSync('node', [SCRIPT, '--root', homeBad], { cwd: homeBad, encoding: 'utf8' }));
  const ds = drift.selfCheck;
  check(ds.manifest.invalidEntries.some((e) => e.name === 'alpha2' && e.missingFields.includes('description')), 'selfCheck 应报缺 description 的条目');
  check(ds.manifest.duplicates.includes('alpha2'), 'selfCheck 应报重复的 name');
  check(ds.manifest.readFirstMissing.some((e) => e.name === 'alpha' && e.readFirst === 'MISSING.md'), 'selfCheck 应报 readFirst 文件不存在');
  check(ds.local.missingPaths.includes('ghost'), 'selfCheck 应报清单条目缺本机路径');
  check(ds.local.orphanPaths.includes('ghost2'), 'selfCheck 应报清单外的本机路径');
  check(ds.local.missingDirs.some((e) => e.name === 'alpha2'), 'selfCheck 应报路径不存在');
  check(ds.local.root && ds.local.root.exists === false, 'selfCheck 应报 root 不存在');
  check(ds.local.remoteMismatch.some((e) => e.name === 'alpha' && e.manifestRemote === 'git@github.com:whinc/wrong.git'), 'selfCheck 应报 remote 与清单不一致');
  check(ds.permissions.desired.join(',') === 'alpha', 'selfCheck desired 只含已 clone 的清单仓库，实际 ' + ds.permissions.desired.join(','));
  check(ds.permissions.missingRead.includes('alpha') && ds.permissions.missingWrite.includes('alpha'), 'selfCheck 应报缺读写权限的仓库');
  check(ds.permissions.extraRead.some((p) => p.endsWith('/alpha2')) && ds.permissions.extraWrite.some((p) => p.endsWith('/gamma')), 'selfCheck 应报配置多出的路径');
  check(ds.permissions.readWriteMismatch.some((e) => e.path.endsWith('/alpha2') && e.read && !e.write) && ds.permissions.readWriteMismatch.some((e) => e.path.endsWith('/gamma') && !e.read && e.write), 'selfCheck 应报读写列表不对应的路径');
  check(ds.entryDoc.agentsMd === false && ds.entryDoc.readme === false, 'selfCheck 应报 home-repo 自身缺 AGENTS.md/README.md');

  // 7 home-repo 缺文件不中断
  const bareHome = join(tmp, 'bare-home');
  mkdirSync(bareHome);
  const bare = JSON.parse(execFileSync('node', [SCRIPT, '--root', bareHome], { cwd: alpha, encoding: 'utf8' }));
  check(bare.homeRepoExists && bare.manifest.exists === false && bare.local.exists === false && bare.permissions.exists === false, '缺文件时对应 exists 应为 false');
  check(bare.current.isGit === true, '缺文件时仍应给出当前仓库事实');
  check(bare.guard.canRegister === false && bare.guard.blockers.length > 0, '目标根缺清单时应阻止登记');

  // 8 cwd 自身是 home-repo，HOME_REPO 或 --root 指向另一个 home-repo：仍以 cwd 为准核验
  const homeC = join(tmp, 'home-c');
  initRepo(homeC);
  writeFileSync(join(homeC, 'AGENTS.md'), '# home-c\n');
  writeFileSync(join(homeC, 'repos.json'), JSON.stringify([
    { name: 'gamma', description: '夹具', remote: null, readFirst: 'AGENTS.md', notes: '' },
  ]));
  const envRun = JSON.parse(execFileSync('node', [SCRIPT], {
    cwd: homeC,
    env: { ...process.env, HOME_REPO: home },
    encoding: 'utf8',
  }));
  check(envRun.homeRepo === realpathSync(homeC) && envRun.current.isHomeRepo === true, 'cwd 自身是 home-repo 时应以 cwd 为准，不看 HOME_REPO');
  check(envRun.requestedRoot === home && envRun.rootSource === 'env' && envRun.ignoredRoot === true, '应记录被忽略的 HOME_REPO 根');
  check(Boolean(envRun.selfCheck) && envRun.selfCheck.manifest.count === 1, '应进入核验模式并输出 cwd 的 selfCheck');
  check(envRun.guard.canRegister === false && envRun.guard.blockers.some((b) => b.includes('home-repo')), '当前仓库是 home-repo 时应阻止登记');

  const flagRun = JSON.parse(execFileSync('node', [SCRIPT, '--root', home], { cwd: homeC, encoding: 'utf8' }));
  check(flagRun.homeRepo === realpathSync(homeC) && flagRun.rootSource === 'flag' && flagRun.ignoredRoot === true, 'cwd 是 home-repo 时显式 --root 指向别处也应忽略');
  check(flagRun.guard.canRegister === false, '显式 --root 指向别处也不能把当前 home-repo 当外部仓库');

  // 9 普通仓库指向不存在的 home-repo 根：阻止登记
  const missingRoot = join(tmp, 'missing-home');
  const missing = JSON.parse(execFileSync('node', [SCRIPT, '--root', missingRoot], { cwd: alpha, encoding: 'utf8' }));
  check(missing.guard.canRegister === false && missing.guard.blockers.some((b) => b.includes('清单') || b.includes('根目录')), '目标根不存在时应阻止登记');

  // 10 目标根位于当前仓库内部：阻止登记
  const outer = join(tmp, 'outer');
  initRepo(outer);
  const innerHome = join(outer, 'home-repo');
  initRepo(innerHome);
  writeFileSync(join(innerHome, 'repos.json'), '[]');
  const nested = JSON.parse(execFileSync('node', [SCRIPT, '--root', innerHome], { cwd: outer, encoding: 'utf8' }));
  check(nested.guard.canRegister === false && nested.guard.blockers.some((b) => b.includes('内部')), '目标根位于当前仓库内部时应阻止登记');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (failures.length) {
  console.error('check.mjs 测试失败：');
  for (const f of failures) console.error('  ' + f);
  process.exit(1);
}
console.log('check.mjs 测试通过：' + count + ' 项断言');
