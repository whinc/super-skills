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

// 两个来源：顶层 skills/ 与 plugins/<plugin>/skills/
const sourceDirs = [];
for (const dir of readdirSync(join(ROOT, 'skills'), { withFileTypes: true })) {
  if (dir.isDirectory()) sourceDirs.push(join(ROOT, 'skills', dir.name));
}
const pluginsDir = join(ROOT, 'plugins');
if (existsSync(pluginsDir)) {
  for (const plugin of readdirSync(pluginsDir, { withFileTypes: true })) {
    if (!plugin.isDirectory()) continue;
    const nested = join(pluginsDir, plugin.name, 'skills');
    if (!existsSync(nested)) continue;
    for (const dir of readdirSync(nested, { withFileTypes: true })) {
      if (dir.isDirectory()) sourceDirs.push(join(nested, dir.name));
    }
  }
}

const sources = new Map();
for (const source of sourceDirs) {
  const skillFile = join(source, 'SKILL.md');
  if (!existsSync(skillFile)) continue;
  sources.set(readName(skillFile) ?? source.split('/').pop(), source);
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
  console.error('刷新：npx skills@latest add . -a codebuddy --yes --copy');
  process.exit(1);
}
console.log('安装副本一致：' + sources.size + ' 个 skill');
