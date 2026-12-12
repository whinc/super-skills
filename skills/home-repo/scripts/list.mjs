#!/usr/bin/env node
// 采集 home-repo 登记仓库的本地分支事实，输出 JSON 给 agent 排版。
// 只读。不删除分支，不改 git 状态。
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const flag = (name) => {
  const i = argv.indexOf(name);
  return i === -1 ? null : argv[i + 1] ?? null;
};

const expand = (p) => p.replace(/^~(?=$|\/)/, homedir());
const root = expand(flag('--root') || process.env.HOME_REPO || join(homedir(), 'Projects/home-repo'));
const only = flag('--repos');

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

const providerOf = (host) => {
  if (!host) return null;
  if (host === 'github.com') return 'gh';
  return null;
};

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
const FIRST = (obj, keys) => {
  for (const k of keys) {
    const v = k.split('.').reduce((acc, part) => (acc == null ? acc : acc[part]), obj);
    if (v != null && typeof v !== 'object') return v;
  }
  return null;
};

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
  if (provider === 'gh') {
    const r = run('gh', ['pr', 'list', '--repo', slug, '--state', 'all', '--limit', String(PR_LIMIT), '--json', 'number,state,headRefName,url']);
    if (!r.ok) return { status: 'error', detail: r.out.split('\n')[0] || 'gh 调用失败', map: {} };
    try {
      const list = JSON.parse(r.out);
      const map = {};
      for (const pr of list) {
        const head = pr.headRefName;
        if (!head) continue;
        map[head] = { number: pr.number, state: normState(pr.state), url: pr.url };
      }
      return partial(list, map);
    } catch {
      return { status: 'error', detail: 'gh 输出不是 JSON', map: {} };
    }
  }
  const r = run(cmd, args);
  if (!r.ok) return { status: 'error', detail: r.out.split('\n')[0] || cmd + ' 调用失败', map: {} };
  try {
    const raw = JSON.parse(r.out);
    const list = Array.isArray(raw) ? raw : raw.list ?? raw.items ?? raw.data ?? [];
    const map = {};
    for (const it of list) {
      const head = FIRST(it, ['source_branch', 'sourceBranch', 'source_branch_name', 'head.ref', 'head', 'source.ref', 'ref']);
      if (!head) continue;
      map[String(head).replace(/^refs\/heads\//, '')] = {
        number: FIRST(it, ['number', 'iid', 'id', 'pull_number', 'mr_number']),
        state: normState(FIRST(it, ['state', 'status', 'mr_status', 'merge_status'])),
        url: FIRST(it, ['url', 'web_url', 'html_url']),
      };
    }
    return list.length ? partial(list, map) : { status: 'ok', detail: '没有合并请求', map };
  } catch {
    return { status: 'error', detail: cmd + ' 输出不是 JSON', map: {} };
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

const collect = (repo) => {
  const dir = dirOf(repo);
  const out = { name: repo.name, path: dir, provider: null, defaultBranch: null, currentBranch: null, worktrees: [], prLookup: null, branches: [], error: null };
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
  const baseRef = def
    ? (git(dir, ['rev-parse', '--verify', '--quiet', 'origin/' + def + '^{commit}']).ok ? 'origin/' + def : def)
    : null;
  out.currentBranch = git(dir, ['rev-parse', '--abbrev-ref', 'HEAD']).out || null;
  const wt = worktreeMap(dir);
  out.worktrees = wt.paths;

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
    const merged = def ? git(dir, ['merge-base', '--is-ancestor', name, def]).ok : false;
    const commitList = mb ? git(dir, ['log', '--format=%s', '--no-merges', '-n', '20', mb + '..' + name]).out : '';

    return {
      name,
      lastCommit: { date: date || null, subject: subject || null },
      upstream: upstream || null,
      ahead,
      behind,
      upstreamGone: gone,
      merged,
      uniqueCommits: unique,
      commits: commitList ? commitList.split('\n') : [],
      worktree: wt.map[name] ?? null,
      current: name === out.currentBranch,
      pr: prs.map[name] ?? null,
    };
  });
  return out;
};

const wanted = only ? only.split(',').map((s) => s.trim()).filter(Boolean) : null;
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
