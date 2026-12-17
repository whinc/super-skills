// home-repo 根目录解析与身份判断，所有子命令共用。
// 当前仓库自身带合法清单时就是 home-repo：默认根或 HOME_REPO 指向别处也不改变这个身份。
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

export const argOf = (argv, name) => {
  const i = argv.indexOf(name);
  return i === -1 ? null : argv[i + 1] ?? null;
};

export const expandHome = (p) => p.replace(/^~(?=$|\/)/, homedir());

export const samePath = (a, b) => {
  const real = (p) => {
    try {
      return realpathSync(resolve(expandHome(p)));
    } catch {
      return resolve(expandHome(p));
    }
  };
  return real(a) === real(b);
};

export const readJsonFile = (file) => {
  try {
    return { exists: true, value: JSON.parse(readFileSync(file, 'utf8')), error: null };
  } catch (e) {
    if (e.code === 'ENOENT') return { exists: false, value: null, error: '文件不存在' };
    return { exists: true, value: null, error: '不是合法 JSON' };
  }
};

// 清单是 JSON 数组即视为 home-repo 根，判断只看目录自身内容。
export const isHomeRepoDir = (dir) =>
  Array.isArray(readJsonFile(join(dir, 'repos.json')).value);

const gitTop = (dir) => {
  try {
    const out = execFileSync('git', ['-C', dir, 'rev-parse', '--show-toplevel'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return out || null;
  } catch {
    return null;
  }
};

// 当前仓库自身是 home-repo 时：
// - --root 显式指定照样生效（preferSelfOverFlag 为 true 时也忽略）；
// - 默认根或 HOME_REPO 指向别处一律忽略，避免把当前 home-repo 当外部仓库处理。
export const resolveHomeRepo = (argv, { preferSelfOverFlag = false } = {}) => {
  const flagRoot = argOf(argv, '--root');
  const envRoot = process.env.HOME_REPO || null;
  const source = flagRoot ? 'flag' : envRoot ? 'env' : 'default';
  const requestedRoot = resolve(expandHome(flagRoot || envRoot || join(homedir(), 'Projects/home-repo')));
  const currentPath = gitTop(process.cwd());
  const selfDir = currentPath || resolve(process.cwd());
  const cwdIsHomeRepo = isHomeRepoDir(selfDir);
  const sameAsRequested = samePath(selfDir, requestedRoot);
  const ignoreRequested =
    cwdIsHomeRepo && !sameAsRequested && (preferSelfOverFlag || source !== 'flag');
  return {
    root: ignoreRequested ? selfDir : requestedRoot,
    requestedRoot,
    source,
    ignoredRoot: ignoreRequested,
    currentPath,
    cwdIsHomeRepo,
  };
};
