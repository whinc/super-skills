#!/usr/bin/env node
// 采集 home-repo 登记仓库的本地分支事实，输出 JSON 给 agent 排版。
// 只读。不删除分支，不改 git 状态。
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { argOf, expandHome as expand, resolveHomeRepo } from './root.mjs';

const argv = process.argv.slice(2);
const root = resolveHomeRepo(argv).root;
const only = argOf(argv, '--repos');

const readJson = (file) => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

const run = (cmd, args) => {
  try {
    return { ok: true, out: execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim() };
  } catch (e) {
    const parts = [String(e.stdout ?? '').trim(), String(e.stderr ?? '').trim()].filter(Boolean);
    return { ok: false, out: parts.join('\n') };
  }
};

const git = (dir, args) => run('git', ['-C', dir, ...args]);
const gitRaw = (dir, args) => {
  try {
    return { ok: true, out: execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) };
  } catch {
    return { ok: false, out: '' };
  }
};

const manifest = readJson(join(root, 'repos.json'));
if (!Array.isArray(manifest)) {
  console.error('读不到 ' + join(root, 'repos.json') + '；用 --root 指定 home-repo 根目录。');
  process.exit(1);
}
const local = readJson(join(root, 'repos.local.json')) ?? {};

const dirOf = (repo) => {
  const p = local.paths?.[repo.name];
  if (!p) return null;
  const abs = expand(p);
  return abs.startsWith('/') ? abs : join(expand(local.root ?? '~'), abs);
};

const splitRemote = (url) => {
  if (!url) return null;
  const m = url.match(/^(?:git@|ssh:\/\/git@|https?:\/\/)([^:/]+)[:/](.+)$/);
  if (!m) return null;
  return { host: m[1], slug: m[2].replace(/\.git$/, '') };
};

const providerOf = (host) => (host === 'github.com' ? 'gh' : null);

// ---- CLI 可用性 ----
const cli = {};
const cliCheck = (name, authArgs, signedOutPattern) => {
  const present = run('which', [name]).ok;
  const entry = { present, loggedIn: null, detail: '' };
  if (!present) {
    entry.detail = '未安装';
    return entry;
  }
  if (authArgs) {
    const r = run(name, authArgs);
    entry.loggedIn = r.ok && !(signedOutPattern && signedOutPattern.test(r.out));
    entry.detail = entry.loggedIn ? '' : r.out.split('\n')[0] || '未登录';
  }
  return entry;
};
cli.gh = cliCheck('gh', ['auth', 'status']);

// ---- PR / MR ----
// 只认明确的取值。unmerged / can_be_merged 这类词不能读成已合并。
const STATES = {
  open: 'opened', opened: 'opened', active: 'opened',
  merged: 'merged',
  closed: 'closed', declined: 'closed', rejected: 'closed',
};
const normState = (s) => {
  const v = String(s ?? '').toLowerCase().trim();
  return STATES[v] ?? (v || 'unknown');
};

const PR_LIMIT = 100;

const partial = (list, map) => (list.length >= PR_LIMIT
  ? { status: 'partial', detail: 'PR 数达到 ' + PR_LIMIT + ' 条上限，可能有漏项', map }
  : { status: 'ok', detail: '', map });

const loadPrs = (provider, slug) => {
  if (provider !== 'gh') return { status: 'no-provider', detail: '远端不是 GitHub，未查 PR', map: {} };
  const r = run('gh', ['pr', 'list', '--repo', slug, '--state', 'all', '--limit', String(PR_LIMIT), '--json', 'number,state,headRefName,url']);
  if (!r.ok) return { status: 'error', detail: r.out.split('\n')[0] || 'gh 调用失败', map: {} };
  try {
    const list = JSON.parse(r.out);
    const map = {};
    // 同一分支可能有多条 PR；保留 opened，其次编号最大的。gh 的返回顺序不保证。
    for (const pr of list) {
      const head = pr.headRefName;
      if (!head) continue;
      const next = { number: pr.number, state: normState(pr.state), url: pr.url };
      const prev = map[head];
      const better = !prev
        || (prev.state !== 'opened' && next.state === 'opened')
        || (prev.state === next.state && next.number > prev.number);
      if (better) map[head] = next;
    }
    return partial(list, map);
  } catch {
    return { status: 'error', detail: 'gh 输出不是 JSON', map: {} };
  }
};

// ---- 单仓采集 ----
const defaultRef = (dir) => {
  const head = git(dir, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']);
  if (head.ok && head.out) return head.out.replace(/^origin\//, '');
  for (const b of ['main', 'master']) {
    if (git(dir, ['show-ref', '--verify', '--quiet', 'refs/remotes/origin/' + b]).ok) return b;
    if (git(dir, ['show-ref', '--verify', '--quiet', 'refs/heads/' + b]).ok) return b;
  }
  return null;
};

// /tmp 与 /private/tmp 这类软链会让主 worktree 看起来像挂载点
const samePath = (a, b) => {
  const real = (p) => {
    try {
      return realpathSync(p);
    } catch {
      return p;
    }
  };
  return real(a) === real(b);
};

// git status 的两位 XY 标识原样保留（含空格），-z 避免路径被转义。
const uncommittedOf = (dir) => {
  const r = gitRaw(dir, ['status', '--porcelain=v1', '-z']);
  if (!r.ok) return [];
  const parts = r.out.split('\0');
  const files = [];
  for (let i = 0; i < parts.length; i++) {
    if (!parts[i]) continue;
    const status = parts[i].slice(0, 2);
    const file = { status, path: parts[i].slice(3) };
    if (status[0] === 'R' || status[0] === 'C') {
      const from = parts[++i];
      if (from) file.from = from;
    }
    files.push(file);
  }
  return files;
};

const worktreeMap = (dir) => {
  const r = git(dir, ['worktree', 'list', '--porcelain']);
  const map = {};
  const paths = [];
  if (!r.ok) return { map, paths };
  let current = null;
  for (const line of r.out.split('\n')) {
    if (line.startsWith('worktree ')) current = line.slice(9);
    else if (line.startsWith('branch refs/heads/') && current) map[line.slice(18)] = current;
  }
  for (const line of r.out.split('\n')) if (line.startsWith('worktree ')) paths.push(line.slice(9));
  return { map, paths };
};

// ---- 状态与建议 ----
// 状态列与建议都由脚本判定：规则固定，交给 agent 复述只会漂移。
const DAY = 86400000;

// 状态列会原样进 Markdown 表格单元格，分支名里的这些字符要转义。
const escapeMarkdown = (s) => String(s).replace(/[\\`*_{}\[\]<>|~&]/g, (m) => '\\' + m);

// 其他本地分支里，哪些已经包含了该分支（默认分支排最前，其余按名字）。
const byDefaultFirst = (def) => (a, b) => (a === def ? -1 : b === def ? 1 : a.localeCompare(b));

const containedByOf = (dir, name, def) => {
  const r = git(dir, ['for-each-ref', '--format=%(refname:short)', '--contains', 'refs/heads/' + name, 'refs/heads']);
  if (!r.ok) return [];
  return r.out.split('\n')
    .map((s) => s.trim())
    .filter((n) => n && n !== name)
    .sort(byDefaultFirst(def));
};

const statusOf = (b, def, repoPath) => {
  const facts = [];
  if (b.ahead > 0) facts.push('未推送 +' + b.ahead);
  else if (!b.upstream && b.uniqueCommits > 0) facts.push('未推送');
  if (b.upstreamGone) facts.push('upstream 已删除');
  if (b.pr) facts.push('PR #' + b.pr.number + ' ' + b.pr.state);
  if (b.name !== def) facts.push(b.containedBy.length ? '已被 ' + b.containedBy.map(escapeMarkdown).join('、') + ' 包含' : '未被任何分支包含');
  if (b.worktree && !samePath(b.worktree, repoPath)) facts.push('worktree: ' + b.worktree);
  if (b.behind > 0) facts.push('落后 ' + b.behind);
  if (b.current) facts.push('当前分支');
  return facts.join(' · ');
};

// 顺序判定，命中即停：默认分支 > 空分支 > 未推送（未被其他分支包含时） > opened 的 PR > 已并入默认分支 > PR 已合并 > 90 天 > 仅被其他分支包含 > 其余。
// 判定看是否并入默认分支（b.merged）：只被特性分支包含不算收尾，先观察；每条结论都带一句原因。
const adviceOf = (b, def) => {
  const trunk = def ? escapeMarkdown(def) : '主干';
  if (b.name === def) return '别删（默认分支）';
  if (b.uniqueCommits === 0) return b.mergedInto ? '可删除（已并入 ' + escapeMarkdown(b.mergedInto) + '）' : '可删除（无独有提交）';
  if ((b.ahead > 0 || !b.upstream || b.upstreamGone) && !b.containedBy.length) return '别删（未推送，会丢改动）';
  if (b.pr?.state === 'opened') return '别删（等合并 #' + b.pr.number + '）';
  if (b.mergedInto) return '可删除（已并入 ' + escapeMarkdown(b.mergedInto) + '）';
  if (b.pr?.state === 'merged') return '可删除（PR #' + b.pr.number + ' 已合并）';
  const days = (Date.now() - Date.parse(b.lastCommit.date)) / DAY;
  if (days > 90) return '可删除（90 天未提交' + (b.containedBy.length ? '，未并入 ' + trunk : '') + '）';
  if (b.containedBy.length) return '观察（未并入 ' + trunk + '，仅被 ' + b.containedBy.map(escapeMarkdown).join('、') + ' 包含）';
  return '观察（90 天内有提交）';
};

// 可删除但有前置动作时并进同一对括号，免得用户删完报错。
const withPrereq = (advice, b, repoPath) => {
  if (!advice.startsWith('可删除')) return advice;
  const pre = b.worktree && !samePath(b.worktree, repoPath)
    ? '先移除 worktree'
    : b.current ? '先切到别的分支' : null;
  return pre ? advice.replace(/）$/, '；' + pre + '）') : advice;
};

const collect = (repo) => {
  const dir = dirOf(repo);
  const out = { name: repo.name, path: dir, provider: null, defaultBranch: null, currentBranch: null, worktrees: [], uncommitted: [], prLookup: null, branches: [], error: null };
  if (!dir) return { ...out, error: '未在 repos.local.json 配置路径' };
  if (!existsSync(dir)) return { ...out, error: '路径不存在' };
  const inside = git(dir, ['rev-parse', '--is-inside-work-tree']);
  if (!inside.ok || inside.out !== 'true') return { ...out, error: '不是 git 仓库' };

  const remote = git(dir, ['remote', 'get-url', 'origin']);
  const remoteInfo = remote.ok ? splitRemote(remote.out) : null;
  out.remote = remote.ok ? remote.out : null;
  out.provider = providerOf(remoteInfo?.host);

  const def = defaultRef(dir);
  out.defaultBranch = def;
  // 基线用本地默认分支：本地 main 若已并入但未推送，用 origin/<def> 会把已合并的提交算成独有
  const baseRef = def;
  out.currentBranch = git(dir, ['rev-parse', '--abbrev-ref', 'HEAD']).out || null;
  const wt = worktreeMap(dir);
  out.worktrees = wt.paths;
  out.uncommitted = uncommittedOf(dir);

  const prs = remoteInfo ? loadPrs(out.provider, remoteInfo.slug) : { status: 'no-provider', detail: '没有 origin 远端', map: {} };
  out.prLookup = { status: prs.status, detail: prs.detail };

  const refs = git(dir, ['for-each-ref', '--format=%(refname:short)%00%(committerdate:iso-strict)%00%(subject)%00%(upstream:short)%00%(upstream:track)', 'refs/heads']);
  if (!refs.ok) {
    out.error = refs.out.split('\n')[0] || 'git for-each-ref 失败';
    return out;
  }

  out.branches = refs.out.split('\n').filter(Boolean).map((line) => {
    const [name, date, subject, upstream, track] = line.split('\0');
    const ahead = Number(track?.match(/ahead (\d+)/)?.[1] ?? 0);
    const behind = Number(track?.match(/behind (\d+)/)?.[1] ?? 0);
    const gone = Boolean(track && track.includes('gone'));

    const mb = baseRef ? git(dir, ['merge-base', baseRef, name]).out : '';
    const counted = mb ? git(dir, ['rev-list', '--count', mb + '..' + name]) : null;
    const unique = counted?.ok ? Number(counted.out) : null;
    // 本地主干先判；本地没包含才查 origin/<def>，避免本地主干未同步时误判
    const localMerged = def ? git(dir, ['merge-base', '--is-ancestor', name, def]).ok : false;
    const remoteRef = def ? 'refs/remotes/origin/' + def : null;
    const remoteMerged = !localMerged && remoteRef && git(dir, ['show-ref', '--verify', '--quiet', remoteRef]).ok
      && git(dir, ['merge-base', '--is-ancestor', name, remoteRef]).ok;
    const mergedInto = localMerged ? def : remoteMerged ? 'origin/' + def : null;
    const merged = mergedInto !== null;
    const containedBy = containedByOf(dir, name, def);
    if (remoteMerged && !containedBy.includes('origin/' + def)) {
      containedBy.push('origin/' + def);
      containedBy.sort(byDefaultFirst(def));
    }
    const commitList = mb ? git(dir, ['log', '--format=%s', '--no-merges', '-n', '20', mb + '..' + name]).out : '';

    const branch = {
      name,
      displayName: escapeMarkdown(name),
      lastCommit: { date: date || null, subject: subject || null },
      upstream: upstream || null,
      ahead,
      behind,
      upstreamGone: gone,
      merged,
      mergedInto,
      containedBy,
      uniqueCommits: unique,
      commits: commitList ? commitList.split('\n') : [],
      worktree: wt.map[name] ?? null,
      current: name === out.currentBranch,
      pr: prs.map[name] ?? null,
    };
    branch.status = statusOf(branch, def, dir);
    branch.advice = withPrereq(adviceOf(branch, def), branch, dir);
    return branch;
  });
  return out;
};

const wanted = only ? only.split(/[,\s]+/).filter(Boolean) : null;
const unknown = wanted ? wanted.filter((n) => !manifest.some((r) => r.name === n)) : [];
const repos = manifest.filter((r) => !wanted || wanted.includes(r.name));

const result = {
  homeRepo: root,
  generatedAt: new Date().toISOString(),
  cli,
  unknownRepos: unknown,
  repos: repos.map(collect),
};
console.log(JSON.stringify(result, null, 2));
