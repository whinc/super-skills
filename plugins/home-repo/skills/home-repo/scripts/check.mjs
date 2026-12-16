#!/usr/bin/env node
// 检查当前仓库相对 home-repo 的登记、本机路径、入口文档、技能目录与 harness 权限配置，输出 JSON 给 init 排版。
// 只读。不做任何修改。
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';

const argv = process.argv.slice(2);
const flag = (name) => {
  const i = argv.indexOf(name);
  return i === -1 ? null : argv[i + 1] ?? null;
};

const expand = (p) => p.replace(/^~(?=$|\/)/, homedir());
const root = resolve(expand(flag('--root') || process.env.HOME_REPO || join(homedir(), 'Projects/home-repo')));

const readJson = (file) => {
  try {
    return { exists: true, value: JSON.parse(readFileSync(file, 'utf8')), error: null };
  } catch (e) {
    if (e.code === 'ENOENT') return { exists: false, value: null, error: '文件不存在' };
    return { exists: true, value: null, error: '不是合法 JSON' };
  }
};

const git = (dir, args) => {
  try {
    return {
      ok: true,
      out: execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(),
    };
  } catch {
    return { ok: false, out: '' };
  }
};

// /tmp 与 /private/tmp 这类软链会让同一目录看起来不同
const samePath = (a, b) => {
  const real = (p) => {
    try {
      return realpathSync(resolve(expand(p)));
    } catch {
      return resolve(expand(p));
    }
  };
  return real(a) === real(b);
};

const coveredBy = (list, target) =>
  Array.isArray(list) && list.some((p) => typeof p === 'string' && samePath(p, target));

// ssh 与 https 写法不同但指向同一仓库，比较时只看 host 与路径
const normRemote = (url) => {
  if (!url) return null;
  const m = String(url).trim().match(/^(?:git@|ssh:\/\/git@|https?:\/\/)([^:/]+)[:/](.+)$/);
  if (!m) return String(url).trim();
  return m[1].toLowerCase() + '/' + m[2].replace(/\.git$/, '').replace(/\/+$/, '');
};
const sameRemote = (a, b) => normRemote(a) === normRemote(b);

// ---- 当前仓库 ----
const top = git(process.cwd(), ['rev-parse', '--show-toplevel']);
const currentPath = top.ok && top.out ? top.out : null;
const currentIsGit = Boolean(currentPath) && git(currentPath, ['rev-parse', '--is-inside-work-tree']).out === 'true';
const currentName = currentPath ? basename(currentPath) : null;
const currentRemote = currentIsGit ? git(currentPath, ['remote', 'get-url', 'origin']).out || null : null;

// ---- 清单与本机路径 ----
const manifestFile = join(root, 'repos.json');
const manifestRaw = readJson(manifestFile);
const manifest = Array.isArray(manifestRaw.value) ? manifestRaw.value : null;
const manifestError = !manifestRaw.exists
  ? manifestRaw.error
  : Array.isArray(manifestRaw.value)
    ? null
    : '不是 JSON 数组';

const localFile = join(root, 'repos.local.json');
const localRaw = readJson(localFile);
const local = localRaw.value && typeof localRaw.value === 'object' && !Array.isArray(localRaw.value) ? localRaw.value : {};

const resolveLocalPath = (raw) => {
  if (!raw || typeof raw !== 'string') return null;
  const abs = expand(raw);
  return resolve(abs.startsWith('/') ? abs : join(expand(local.root ?? '~'), abs));
};
const dirOf = (name) => resolveLocalPath(local.paths?.[name]);

const entryByName = currentName && manifest ? manifest.find((r) => r && r.name === currentName) ?? null : null;
let entry = entryByName;
let matchBy = entryByName ? 'name' : null;
if (!entry && manifest && currentPath) {
  const byPath = manifest.find((r) => {
    const p = r && r.name ? dirOf(r.name) : null;
    return p && samePath(p, currentPath);
  }) ?? null;
  if (byPath) {
    entry = byPath;
    matchBy = 'path';
  }
}

const REQUIRED = ['name', 'description', 'remote', 'readFirst', 'notes'];
const missingFields = entry
  ? REQUIRED.filter((k) => {
      if (!(k in entry)) return true;
      if (k === 'remote') return false;
      if (k === 'notes') return entry[k] === null || entry[k] === undefined;
      return !String(entry[k] ?? '').trim();
    })
  : [];
const remoteMatches = entry ? sameRemote(entry.remote ?? null, currentRemote ?? null) : null;

// ---- 本机路径与清单是否对得上 ----
const lookupName = entry?.name ?? currentName;
const rawLocalPath = lookupName ? local.paths?.[lookupName] ?? null : null;
const localPath = rawLocalPath ? resolveLocalPath(rawLocalPath) : null;
const localPathExists = Boolean(localPath) && existsSync(localPath);
const localIsGit = localPathExists && git(localPath, ['rev-parse', '--is-inside-work-tree']).out === 'true';
const localTargetName = localPath ? basename(localPath) : null;
const localTargetRemote = localIsGit ? git(localPath, ['remote', 'get-url', 'origin']).out || null : null;
const localNameMatches = Boolean(localTargetName && lookupName && localTargetName === lookupName);
const localRemoteMatches = entry ? sameRemote(entry.remote ?? null, localTargetRemote ?? null) : null;
const localMatchesCurrent = Boolean(localPath && currentPath && samePath(localPath, currentPath));
const localMatchesManifest = Boolean(
  localPathExists && localIsGit && localNameMatches && localRemoteMatches !== false
);

// ---- 入口文档与技能布局 ----
const agentsMd = Boolean(currentPath) && existsSync(join(currentPath, 'AGENTS.md'));
const codebuddyMd = Boolean(currentPath) && existsSync(join(currentPath, 'CODEBUDDY.md'));
const entryReadFirst = entry && typeof entry.readFirst === 'string' && entry.readFirst.trim() ? entry.readFirst.trim() : null;
const readFirst = entryReadFirst ?? (agentsMd ? 'AGENTS.md' : codebuddyMd ? 'CODEBUDDY.md' : null);
const readFirstExists = Boolean(currentPath && readFirst && existsSync(join(currentPath, readFirst)));
const agentsSkills = Boolean(currentPath) && existsSync(join(currentPath, '.agents', 'skills'));

// ---- harness 权限配置 ----
const settingsFile = join(root, '.codebuddy', 'settings.local.json');
const settingsRaw = readJson(settingsFile);
const settings = settingsRaw.value && typeof settingsRaw.value === 'object' ? settingsRaw.value : {};
const readList = Array.isArray(settings.permissions?.additionalDirectories) ? settings.permissions.additionalDirectories : [];
const writeList = Array.isArray(settings.sandbox?.filesystem?.allowWrite) ? settings.sandbox.filesystem.allowWrite : [];

const localEntries = Object.entries(local.paths ?? {})
  .map(([name]) => {
    const p = dirOf(name);
    if (!p) return null;
    return { name, path: p, read: coveredBy(readList, p), write: coveredBy(writeList, p) };
  })
  .filter(Boolean);

const currentPermissions = {
  path: currentPath,
  read: currentPath ? coveredBy(readList, currentPath) : null,
  write: currentPath ? coveredBy(writeList, currentPath) : null,
};

const result = {
  homeRepo: root,
  homeRepoExists: existsSync(root),
  generatedAt: new Date().toISOString(),
  current: {
    isGit: currentIsGit,
    path: currentPath,
    name: currentName,
    remote: currentRemote,
    isHomeRepo: Boolean(currentPath && samePath(currentPath, root)),
    error: currentIsGit ? null : '当前目录不在 git 仓库内',
  },
  manifest: {
    file: manifestFile,
    exists: manifestRaw.exists,
    error: manifestError,
    registered: Boolean(entry),
    matchBy,
    entry: entry ?? null,
    missingFields,
    remoteMatches,
  },
  local: {
    file: localFile,
    exists: localRaw.exists,
    error: localRaw.exists ? localRaw.error : null,
    configured: Boolean(rawLocalPath),
    rawPath: rawLocalPath,
    path: localPath,
    pathExists: localPathExists,
    isGit: localIsGit,
    targetName: localTargetName,
    targetRemote: localTargetRemote,
    matchesCurrent: localMatchesCurrent,
    nameMatches: localNameMatches,
    remoteMatches: localRemoteMatches,
    matchesManifest: localMatchesManifest,
  },
  entryDoc: {
    readFirst,
    exists: readFirstExists,
    agentsMd,
    codebuddyMd,
  },
  skillsLayout: {
    agentsSkills,
  },
  permissions: {
    file: settingsFile,
    exists: settingsRaw.exists,
    error: settingsRaw.exists ? settingsRaw.error : null,
    current: currentPermissions,
    paths: localEntries,
    missingRead: localEntries.filter((e) => !e.read).map((e) => e.name),
    missingWrite: localEntries.filter((e) => !e.write).map((e) => e.name),
  },
};

console.log(JSON.stringify(result, null, 2));
