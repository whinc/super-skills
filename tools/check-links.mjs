#!/usr/bin/env node
// 检查 Markdown 里的相对链接是否指到真实文件。只查本仓库内的路径。
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const ROOT = process.cwd();
const SKIP = new Set(['node_modules', '.git', '.codebuddy', '.scratch']);

const walk = (dir) => {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(abs));
    else if (entry.name.endsWith('.md')) out.push(abs);
  }
  return out;
};

const files = walk(ROOT);
const broken = [];

for (const file of files) {
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    const raw = m[1];
    if (/^(https?:|mailto:|#)/.test(raw)) continue;
    const target = raw.split('#')[0];
    if (!target) continue;
    const abs = resolve(dirname(file), decodeURIComponent(target));
    if (!existsSync(abs)) {
      broken.push(relative(ROOT, file) + ' -> ' + raw);
      continue;
    }
    if (statSync(abs).isDirectory() && !existsSync(join(abs, 'README.md'))) {
      broken.push(relative(ROOT, file) + ' -> ' + raw + ' (目录)');
    }
  }
}

if (broken.length) {
  console.error('相对链接失效：');
  for (const b of broken) console.error('  ' + b);
  process.exit(1);
}
console.log('链接检查通过：' + files.length + ' 个 Markdown 文件');
