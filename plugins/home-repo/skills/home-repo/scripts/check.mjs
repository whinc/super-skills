#!/usr/bin/env node
// 检查当前仓库相对 home-repo 的登记、本机路径、入口文档、技能目录与 harness 权限配置，输出 JSON 给 init 排版。
// cwd 是 home-repo 本身时额外输出 selfCheck：核验清单、本机路径、权限配置与自身入口文档。
// 只读。不做任何修改。
import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { basename, isAbsolute, join, relative, resolve } from 'node:path';
import { expandHome as expand, readJsonFile as readJson, resolveHomeRepo, samePath } from './root.mjs';

const argv = process.argv.slice(2);
const resolvedRoot = resolveHomeRepo(argv, { preferSelfOverFlag: true });
const { root, requestedRoot, source: rootSource, ignoredRoot, currentPath, cwdIsHomeRepo } = resolvedRoot;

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

// ---- cwd 是 home-repo 本身时的只读核验 ----
// cwd 自身带合法清单即算 home-repo，不要求传入的 root 与 cwd 相同；此时 resolveHomeRepo 已把 root 切回 cwd。
const currentIsHomeRepo = Boolean(
  currentPath && (cwdIsHomeRepo || samePath(currentPath, requestedRoot))
);
const normPath = (p) => {
  try {
    return realpathSync(resolve(expand(p)));
  } catch {
    return resolve(expand(p));
  }
};

const selfCheck = (() => {
  if (!currentIsHomeRepo) return null;
  const manifestList = manifest ?? [];
  const names = manifestList.map((r) => (r && typeof r === 'object' ? r.name : null));

  const invalidEntries = manifestList
    .map((r, index) => {
      if (!r || typeof r !== 'object') return { index, name: null, missingFields: [...REQUIRED] };
      const fields = REQUIRED.filter((k) => {
        if (!(k in r)) return true;
        if (k === 'remote') return false;
        if (k === 'notes') return r[k] === null || r[k] === undefined;
        return !String(r[k] ?? '').trim();
      });
      return fields.length ? { index, name: r.name ?? null, missingFields: fields } : null;
    })
    .filter(Boolean);
  const duplicates = [...new Set(names.filter((n) => n && names.filter((x) => x === n).length > 1))];
  const manifestNames = names.filter(Boolean);

  const localPaths =
    local.paths && typeof local.paths === 'object' && !Array.isArray(local.paths) ? local.paths : {};
  const rawPathOf = (name) => {
    const raw = localPaths[name];
    return typeof raw === 'string' && raw.trim() ? raw : null;
  };
  const missingPaths = manifestNames.filter((n) => !rawPathOf(n));
  const orphanPaths = Object.keys(localPaths).filter((n) => !manifestNames.includes(n));

  const entries = [];
  for (const r of manifestList) {
    const name = r && typeof r === 'object' ? r.name : null;
    if (!name) continue;
    const dir = dirOf(name);
    if (!dir) continue;
    const pathExists = existsSync(dir);
    const isGit = pathExists && git(dir, ['rev-parse', '--is-inside-work-tree']).out === 'true';
    const actualRemote = isGit ? git(dir, ['remote', 'get-url', 'origin']).out || null : null;
    const rf = typeof r.readFirst === 'string' && r.readFirst.trim() ? r.readFirst.trim() : null;
    entries.push({
      name,
      remote: r.remote ?? null,
      readFirst: rf,
      path: dir,
      pathExists,
      isGit,
      actualRemote,
      remoteMatches: isGit ? sameRemote(r.remote ?? null, actualRemote) : null,
      nameMatches: basename(dir) === name,
      readFirstExists: pathExists && rf ? existsSync(join(dir, rf)) : null,
    });
  }

  const readFirstMissing = entries
    .filter((e) => e.readFirstExists === false)
    .map((e) => ({ name: e.name, readFirst: e.readFirst }));
  const missingDirs = entries.filter((e) => !e.pathExists).map((e) => ({ name: e.name, path: e.path }));
  const notGit = entries
    .filter((e) => e.pathExists && !e.isGit)
    .map((e) => ({ name: e.name, path: e.path }));
  const remoteMismatch = entries
    .filter((e) => e.isGit && e.remoteMatches === false)
    .map((e) => ({ name: e.name, manifestRemote: e.remote, actualRemote: e.actualRemote }));

  // 期望进权限配置的是已 clone 的清单仓库，与 home-repo 的权限同步语义一致
  const desiredEntries = entries.filter((e) => e.isGit);
  const desiredPaths = desiredEntries.map((e) => e.path);
  const missingRead = desiredEntries.filter((e) => !coveredBy(readList, e.path)).map((e) => e.name);
  const missingWrite = desiredEntries.filter((e) => !coveredBy(writeList, e.path)).map((e) => e.name);
  const extraRead = readList.filter(
    (p) => typeof p === 'string' && !desiredPaths.some((d) => samePath(d, p))
  );
  const extraWrite = writeList.filter(
    (p) => typeof p === 'string' && !desiredPaths.some((d) => samePath(d, p))
  );
  const readSet = new Set(readList.filter((p) => typeof p === 'string').map(normPath));
  const writeSet = new Set(writeList.filter((p) => typeof p === 'string').map(normPath));
  const readWriteMismatch = [...new Set([...readSet, ...writeSet])]
    .filter((p) => readSet.has(p) !== writeSet.has(p))
    .map((p) => ({ path: p, read: readSet.has(p), write: writeSet.has(p) }));

  const rootRaw = typeof local.root === 'string' && local.root.trim() ? local.root : null;
  const rootPath = rootRaw ? resolve(expand(rootRaw)) : null;

  return {
    manifest: {
      file: manifestFile,
      exists: manifestRaw.exists,
      error: manifestError,
      count: manifest ? manifest.length : null,
      invalidEntries,
      duplicates,
      readFirstMissing,
      entries,
    },
    local: {
      file: localFile,
      exists: localRaw.exists,
      error: localRaw.exists ? localRaw.error : null,
      root: rootRaw ? { raw: rootRaw, path: rootPath, exists: existsSync(rootPath) } : null,
      missingPaths,
      orphanPaths,
      missingDirs,
      notGit,
      remoteMismatch,
    },
    permissions: {
      file: settingsFile,
      exists: settingsRaw.exists,
      error: settingsRaw.exists ? settingsRaw.error : null,
      readList,
      writeList,
      desired: desiredEntries.map((e) => e.name),
      missingRead,
      missingWrite,
      extraRead,
      extraWrite,
      readWriteMismatch,
    },
    entryDoc: {
      agentsMd: existsSync(join(root, 'AGENTS.md')),
      readme: existsSync(join(root, 'README.md')),
    },
    skillsLayout: {
      agentsSkills: existsSync(join(root, '.agents', 'skills')),
    },
  };
})();

// ---- 登记写入门槛 ----
const realPath = (p) => {
  try {
    return realpathSync(resolve(expand(p)));
  } catch {
    return resolve(expand(p));
  }
};
const isInside = (child, parent) => {
  const rel = relative(realPath(parent), realPath(child));
  return Boolean(rel) && !rel.startsWith('..') && !isAbsolute(rel);
};

const registerBlockers = [];
if (!currentIsGit) registerBlockers.push('当前目录不在 git 仓库内');
if (currentIsHomeRepo) registerBlockers.push('当前仓库自身就是 home-repo，不能登记成其他 home-repo 的外部仓库');
if (!manifestRaw.exists) registerBlockers.push('home-repo 根目录不存在或缺少清单：' + manifestFile);
else if (manifestError) registerBlockers.push('home-repo 清单无效：' + manifestError);
if (currentPath && !samePath(root, currentPath) && isInside(root, currentPath)) {
  registerBlockers.push('home-repo 根目录位于当前仓库内部：' + root);
}

const result = {
  homeRepo: root,
  requestedRoot,
  rootSource,
  ignoredRoot,
  homeRepoExists: existsSync(root),
  generatedAt: new Date().toISOString(),
  current: {
    isGit: currentIsGit,
    path: currentPath,
    name: currentName,
    remote: currentRemote,
    isHomeRepo: currentIsHomeRepo,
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
  guard: {
    canRegister: registerBlockers.length === 0,
    blockers: registerBlockers,
  },
  selfCheck,
};

console.log(JSON.stringify(result, null, 2));
