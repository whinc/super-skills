#!/usr/bin/env node
// 列出 home-repo 登记的仓库与本机路径，供 each 派子代理。
// 只读。路径不可用的仓库带上 error，由 agent 跳过。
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

const collect = (repo) => {
  const dir = dirOf(repo);
  const out = {
    name: repo.name,
    path: dir,
    readFirst: repo.readFirst || null,
    description: repo.description || null,
    error: null,
  };
  if (!dir) return { ...out, error: '未在 repos.local.json 配置路径' };
  if (!existsSync(dir)) return { ...out, error: '路径不存在' };
  return out;
};

const wanted = only ? only.split(/[,\s]+/).filter(Boolean) : null;
const unknown = wanted ? wanted.filter((n) => !manifest.some((r) => r.name === n)) : [];
const repos = manifest.filter((r) => !wanted || wanted.includes(r.name));

console.log(JSON.stringify({
  homeRepo: root,
  unknownRepos: unknown,
  repos: repos.map(collect),
}, null, 2));
