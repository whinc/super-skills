#!/usr/bin/env node
// 比对 skills/ 与 .codebuddy/skills/ 安装副本。没有安装副本时直接通过。
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';

const ROOT = process.cwd();
const INSTALL = join(ROOT, '.codebuddy', 'skills');
if (!existsSync(INSTALL)) {
  console.log('没有安装副本，跳过');
  process.exit(0);
}

const readName = (file) => {
  const text = readFileSync(file, 'utf8');
  return text.match(/^name:\s*(.+)$/m)?.[1]?.trim() ?? null;
};

const walk = (dir) => {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(abs));
    else out.push(abs);
  }
  return out;
};

const digest = (files, base) => {
  const h = createHash('sha256');
  for (const f of files.sort()) {
    h.update(relative(base, f));
    h.update(readFileSync(f));
  }
  return h.digest('hex');
};

const sources = new Map();
for (const dir of readdirSync(join(ROOT, 'skills'), { withFileTypes: true })) {
  if (!dir.isDirectory()) continue;
  const skillFile = join(ROOT, 'skills', dir.name, 'SKILL.md');
  if (!existsSync(skillFile)) continue;
  const name = readName(skillFile) ?? dir.name;
  sources.set(name, join(ROOT, 'skills', dir.name));
}

const drift = [];
for (const dir of readdirSync(INSTALL, { withFileTypes: true })) {
  if (!dir.isDirectory()) continue;
  const skillFile = join(INSTALL, dir.name, 'SKILL.md');
  if (!existsSync(skillFile)) continue;
  const name = readName(skillFile) ?? dir.name;
  const source = sources.get(name);
  if (!source) {
    drift.push(dir.name + '：源仓库没有对应 skill');
    continue;
  }
  const a = digest(walk(source), source);
  const b = digest(walk(join(INSTALL, dir.name)), join(INSTALL, dir.name));
  if (a !== b) drift.push(dir.name + '：安装副本与源不一致');
}

if (drift.length) {
  console.error('安装副本过期：');
  for (const d of drift) console.error('  ' + d);
  console.error('刷新：npx skills@latest add . -a codebuddy --yes（失败就重跑一次）');
  process.exit(1);
}
console.log('安装副本一致：' + sources.size + ' 个 skill');
