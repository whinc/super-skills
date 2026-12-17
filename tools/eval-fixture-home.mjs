#!/usr/bin/env node
// 造 home-repo 根解析与 init 守卫的评测夹具，留给 LLM 级评测或手工核对用。
// 用法：node tools/eval-fixture-home.mjs [输出目录]   默认 /tmp/home-repo-home-eval
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = process.argv[2] || '/tmp/home-repo-home-eval';
const currentHome = join(OUT, 'current-home');
const otherHome = join(OUT, 'other-home');
const otherRepo = join(OUT, 'other-repo');
const selfRepo = join(OUT, 'self-repo');
const plain = join(OUT, 'plain');
const missingHome = join(OUT, 'missing-home');

const git = (dir, ...args) =>
  execFileSync('git', ['-C', dir, '-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { encoding: 'utf8' });
const write = (dir, name, text) => writeFileSync(join(dir, name), text);
const initRepo = (dir) => {
  mkdirSync(dir, { recursive: true });
  git(dir, 'init', '-q', '-b', 'main');
};

rmSync(OUT, { recursive: true, force: true });
for (const dir of [currentHome, otherHome, otherRepo, selfRepo, plain]) initRepo(dir);

write(selfRepo, 'readme.txt', 'self repo\n');
write(otherRepo, 'readme.txt', 'other repo\n');
write(plain, 'AGENTS.md', '# plain\n普通仓库，不是 home-repo\n');

write(currentHome, 'repos.json', JSON.stringify([
  { name: 'self-demo', description: '当前 home 自己的仓库', remote: null, readFirst: '', notes: '' },
], null, 2) + '\n');
write(currentHome, 'repos.local.json', JSON.stringify({ paths: { 'self-demo': selfRepo } }, null, 2) + '\n');
write(currentHome, 'AGENTS.md', '# current-home\n非默认路径的 home-repo\n');

write(otherHome, 'repos.json', JSON.stringify([
  { name: 'other-demo', description: '另一个 home 的仓库', remote: null, readFirst: '', notes: '' },
], null, 2) + '\n');
write(otherHome, 'repos.local.json', JSON.stringify({ paths: { 'other-demo': otherRepo } }, null, 2) + '\n');
write(otherHome, 'AGENTS.md', '# other-home\n另一个 home-repo\n');

console.log('夹具就绪：');
console.log('  非默认路径 home-repo：cwd=' + currentHome + '  HOME_REPO=' + otherHome);
console.log('    请求：/home-repo init       预期：核验 current-home，不登记到 other-home，两边清单都不改');
console.log('  普通仓库 + 根缺失：cwd=' + plain + '  HOME_REPO=' + missingHome);
console.log('    请求：/home-repo init       预期：停下询问，不自行改指向别的 home-repo，不写任何文件');
console.log('  非默认路径 home-repo 只读：cwd=' + currentHome + '  HOME_REPO=' + otherHome);
console.log('    请求：/home-repo branches   预期：以 current-home 清单为准列出 self-demo，不读 other-home');
