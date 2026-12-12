#!/usr/bin/env node
// 公开仓卫生检查：脚本里出现的主机名必须在白名单里，远端平台探测只许 gh。
// 内部托管平台不进仓库——判断逻辑按「是不是 GitHub」写，不按域名写。
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// 只有公网主机可以出现在这里；新增主机等于公开承诺，先确认它是公网服务
const ALLOWED_HOSTS = ['github.com', 'example.com'];
const HOST = /(?<![\w.-])((?:[a-z0-9-]+\.)+(?:com|cn|net|org|io|dev|cool))(?![.\w-])/g;

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.mjs')) files.push(p);
  }
};
for (const dir of ['plugins', 'tools']) walk(join(ROOT, dir));

const failures = [];
for (const file of files) {
  const where = relative(ROOT, file);
  readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
    for (const m of line.matchAll(HOST)) {
      if (!ALLOWED_HOSTS.some((h) => m[1] === h || m[1].endsWith('.' + h))) {
        failures.push(`${where}:${i + 1} 主机 ${m[1]} 不在白名单`);
      }
    }
    const cli = line.match(/cliCheck\(\s*'([^']+)'/);
    if (cli && cli[1] !== 'gh') failures.push(`${where}:${i + 1} cliCheck 只允许 'gh'（当前 '${cli[1]}'）`);
  });
}

if (failures.length) {
  console.error('公开仓卫生检查失败：');
  for (const f of failures) console.error('  ' + f);
  process.exit(1);
}
console.log(`公开仓卫生检查通过：${files.length} 个脚本`);
