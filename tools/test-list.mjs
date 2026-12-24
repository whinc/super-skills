#!/usr/bin/env node
// list.mjs 的夹具测试。不碰真实仓库，全部在临时目录里造。
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync, realpathSync } from 'node:fs';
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

const staleDate = new Date(Date.now() - 200 * 864e5).toISOString();

const failures = [];
let checks = 0;
const check = (cond, msg) => { checks++; if (!cond) failures.push(msg); };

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

  // 本地未推送分支
  git(demo, 'checkout', '-q', '-b', 'feat/local', 'main');
  writeFileSync(join(demo, 'e.txt'), 'e\n');
  git(demo, 'add', '.');
  commit(demo, 'feat: e');
  git(demo, 'checkout', '-q', 'main');

  // 已推送、200 天没动的分支：交给 90 天规则
  git(demo, 'checkout', '-q', '-b', 'feat/stale', 'main');
  writeFileSync(join(demo, 'f.txt'), 'f\n');
  git(demo, 'add', '.');
  execFileSync('git', ['-C', demo, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '-m', 'feat: f'], {
    encoding: 'utf8',
    env: { ...process.env, GIT_AUTHOR_DATE: staleDate, GIT_COMMITTER_DATE: staleDate },
  });
  git(demo, 'push', '-q', '-u', 'origin', 'feat/stale');
  git(demo, 'checkout', '-q', 'main');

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
  check(Boolean(branch('main')), 'branches 应包含默认分支 main');
  check(branch('feat/a').uniqueCommits === 2, 'feat/a 独有提交应为 2，实际 ' + branch('feat/a').uniqueCommits);
  check(branch('feat/a').commits.length === 2, 'feat/a 提交素材应为 2 条，实际 ' + branch('feat/a').commits.length);
  check(branch('feat/a').merged === false, 'feat/a 不应标记为已合并');
  check(branch('feat/empty').uniqueCommits === 0, 'feat/empty 应为空分支');
  check(branch('feat/merged').merged === true, 'feat/merged 应标记为已合并');
  check(branch('feat/merged').uniqueCommits === 0, '已合并分支的独有提交应为 0');

  // 建议与状态列：顺序判定的结果由脚本给，agent 只照抄
  check(branch('main').advice === '别删（默认分支）', '默认分支应为别删，实际 ' + branch('main').advice);
  check(branch('feat/empty').advice === '可删除（已并入 main）', '空分支应为可删除，实际 ' + branch('feat/empty').advice);
  check(branch('feat/merged').advice === '可删除（已并入 main）', '已合并分支应为可删除，实际 ' + branch('feat/merged').advice);
  check(branch('feat/merged').status === '已被 main、feat/local、feat/stale 包含', '已合并分支的状态列应写明包含它的分支，实际 ' + branch('feat/merged').status);
  check(branch('feat/merged').containedBy.join(',') === 'main,feat/local,feat/stale', 'containedBy 应按默认分支优先排序，实际 ' + branch('feat/merged').containedBy.join(','));
  check(branch('feat/a').advice === '观察（90 天内有提交）', '已推送且 90 天内的分支应为观察，实际 ' + branch('feat/a').advice);
  check(branch('feat/a').status === '未被任何分支包含', '未被包含的分支状态列应写明，实际 ' + JSON.stringify(branch('feat/a').status));
  check(branch('feat/local').advice === '别删（未推送，会丢改动）', '未推送分支应为别删，实际 ' + branch('feat/local').advice);
  check(branch('feat/local').status === '未推送 · 未被任何分支包含', '未推送分支的状态列应含未推送与包含关系，实际 ' + branch('feat/local').status);
  check(!branch('main').status.includes('包含'), '默认分支状态列不应写包含关系，实际 ' + branch('main').status);
  check(branch('feat/stale').advice === '可删除（90 天未提交）', '200 天未提交的已推送分支应为可删除，实际 ' + branch('feat/stale').advice);
  check(branch('feat/stale').status === '未被任何分支包含', '旧分支状态列应写明未被包含，实际 ' + branch('feat/stale').status);

  // 只被特性分支包含、未并入默认分支：先观察，不判可删除
  git(demo, 'checkout', '-q', '-b', 'feat/base', 'main');
  writeFileSync(join(demo, 'g.txt'), 'g\n');
  git(demo, 'add', '.');
  commit(demo, 'feat: g');
  git(demo, 'checkout', '-q', '-b', 'feat/extends', 'feat/base');
  writeFileSync(join(demo, 'h.txt'), 'h\n');
  git(demo, 'add', '.');
  commit(demo, 'feat: h');
  git(demo, 'push', '-q', '-u', 'origin', 'feat/base');
  git(demo, 'checkout', '-q', '-b', 'feat/local-base', 'main');
  writeFileSync(join(demo, 'i.txt'), 'i\n');
  git(demo, 'add', '.');
  commit(demo, 'feat: i');
  git(demo, 'checkout', '-q', '-b', 'feat/local-extends', 'feat/local-base');
  writeFileSync(join(demo, 'j.txt'), 'j\n');
  git(demo, 'add', '.');
  commit(demo, 'feat: j');
  git(demo, 'checkout', '-q', 'main');
  const containedRepo = run('--repos', 'demo').repos[0];
  const base = containedRepo.branches.find((b) => b.name === 'feat/base');
  check(base.containedBy.join(',') === 'feat/extends', '被特性分支包含应记入 containedBy，实际 ' + base.containedBy.join(','));
  check(base.advice === '观察（未并入 main，仅被 feat/extends 包含）', '只被特性分支包含的分支应为观察，实际 ' + base.advice);
  check(base.status === '已被 feat/extends 包含', '状态列应写明包含它的特性分支，实际 ' + base.status);
  const localBase = containedRepo.branches.find((b) => b.name === 'feat/local-base');
  check(localBase.advice === '观察（未并入 main，仅被 feat/local-extends 包含）', '未推送但被特性分支包含的分支应为观察，实际 ' + localBase.advice);

  // 远程主干已包含、本地 main 未同步：仍判可删除，并写明是 origin/main 包含
  git(demo, 'checkout', '-q', '-b', 'feat/remote-merged', 'main');
  writeFileSync(join(demo, 'k.txt'), 'k\n');
  git(demo, 'add', '.');
  commit(demo, 'feat: k');
  git(demo, 'push', '-q', '-u', 'origin', 'feat/remote-merged');
  git(demo, 'checkout', '-q', 'main');
  const clone = join(tmp, 'clone');
  execFileSync('git', ['clone', '-q', remote, clone]);
  git(clone, 'checkout', '-q', '-b', 'main', 'origin/main');
  git(clone, 'merge', '-q', '--no-ff', '-m', 'merge remote', 'origin/feat/remote-merged');
  git(clone, 'push', '-q', 'origin', 'main');
  git(demo, 'fetch', '-q', 'origin', 'main');
  const remoteRepo = run('--repos', 'demo').repos[0];
  const remoteMerged = remoteRepo.branches.find((b) => b.name === 'feat/remote-merged');
  check(remoteMerged.merged === true, '仅被 origin/main 包含的分支应标记为已合并');
  check(remoteMerged.mergedInto === 'origin/main', '仅被远程主干包含时 mergedInto 应为 origin/main，实际 ' + remoteMerged.mergedInto);
  check(remoteMerged.advice === '可删除（已并入 origin/main）', '仅被远程主干包含时应写已并入 origin/main，实际 ' + remoteMerged.advice);
  check(remoteMerged.status === '已被 origin/main 包含', '远程主干包含应写进状态列，实际 ' + remoteMerged.status);
  const remoteEmpty = remoteRepo.branches.find((b) => b.name === 'feat/empty');
  check(remoteEmpty.mergedInto === 'main', '本地主干已包含时不再查远程，mergedInto 应为 main，实际 ' + remoteEmpty.mergedInto);
  check(!remoteEmpty.containedBy.includes('origin/main'), '本地主干已包含时 containedBy 不应带 origin/main，实际 ' + remoteEmpty.containedBy.join(','));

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

  // 软链路径：主 worktree 不该被当成挂载点写进状态列
  const link = join(tmp, 'demo-link');
  symlinkSync(demo, link);
  writeFileSync(join(home, 'repos.local.json'), JSON.stringify({ paths: { demo: link } }));
  const mainStatus = run('--repos', 'demo').repos[0].branches.find((b) => b.name === 'main').status;
  check(!mainStatus.includes('worktree'), '软链路径下的主 worktree 不应进状态列，实际 ' + mainStatus);

  // 未提交文件：按 git status 两位标识采集
  writeFileSync(join(demo, 'd.txt'), 'd changed\n');
  git(demo, 'mv', 'a.txt', 'renamed.txt');
  writeFileSync(join(demo, 'staged.txt'), 's\n');
  git(demo, 'add', 'staged.txt');
  writeFileSync(join(demo, 'new.txt'), 'n\n');
  const dirty = run('--repos', 'demo').repos[0].uncommitted;
  const entry = (p) => dirty.find((f) => f.path === p);
  check(dirty.length === 4, '未提交文件应为 4 项，实际 ' + dirty.length + ' ' + JSON.stringify(dirty));
  check(entry('d.txt')?.status === ' M', '未暂存修改的标识应为 " M"，实际 ' + JSON.stringify(entry('d.txt')));
  check(entry('renamed.txt')?.status === 'R ' && entry('renamed.txt')?.from === 'a.txt', '重命名应带 R  标识与 from，实际 ' + JSON.stringify(entry('renamed.txt')));
  check(entry('staged.txt')?.status === 'A ', '暂存新增的标识应为 "A "，实际 ' + JSON.stringify(entry('staged.txt')));
  check(entry('new.txt')?.status === '??', '未跟踪文件的标识应为 ??，实际 ' + JSON.stringify(entry('new.txt')));

  // 分支名里的 Markdown 特殊字符：分支列与状态列都转义，JSON 原始字段不转义
  git(demo, 'branch', 'feat/p|pe`x_y');
  const oddRepo = run('--repos', 'demo').repos[0];
  const odd = oddRepo.branches.find((b) => b.name === 'feat/p|pe`x_y');
  check(odd?.displayName === 'feat/p\\|pe\\`x\\_y', 'displayName 应转义 Markdown 特殊字符，实际 ' + JSON.stringify(odd?.displayName));
  const mergedOdd = oddRepo.branches.find((b) => b.name === 'feat/merged');
  check(mergedOdd.containedBy.includes('feat/p|pe`x_y'), 'containedBy 应保留未转义分支名');
  check(mergedOdd.status.includes('feat/p\\|pe\\`x\\_y'), '状态列包含列表应转义特殊字符，实际 ' + mergedOdd.status);

  // 可删除且有前置动作：原因与前置动作并进同一对括号
  git(demo, 'checkout', '-q', 'feat/merged');
  const onMerged = run('--repos', 'demo').repos[0].branches.find((b) => b.name === 'feat/merged');
  check(onMerged.advice === '可删除（已并入 main；先切到别的分支）', '当前分支可删除时应把前置动作并进括号，实际 ' + onMerged.advice);
  git(demo, 'checkout', '-q', 'main');

  // cwd 自身是 home-repo，HOME_REPO 指向另一个清单：以 cwd 为准
  const otherHome = join(tmp, 'other-home');
  mkdirSync(otherHome, { recursive: true });
  writeFileSync(join(otherHome, 'repos.json'), '[]');
  const fromCwd = JSON.parse(execFileSync('node', [SKILL], {
    cwd: home,
    env: { ...process.env, HOME_REPO: otherHome },
    encoding: 'utf8',
  }));
  check(fromCwd.homeRepo === realpathSync(home) && fromCwd.repos.length === 2, 'cwd 自身是 home-repo 时应忽略指向别处的 HOME_REPO，实际 ' + fromCwd.homeRepo + ' ' + fromCwd.repos.length);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (failures.length) {
  console.error('list.mjs 测试失败：');
  for (const f of failures) console.error('  ' + f);
  process.exit(1);
}
console.log('list.mjs 测试通过：' + checks + ' 项断言');
