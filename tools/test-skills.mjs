#!/usr/bin/env node
// skills.mjs 的夹具测试。不碰真实仓库，全部在临时目录里造。
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugins', 'home-repo', 'skills', 'home-repo', 'scripts', 'skills.mjs');
const tmp = mkdtempSync(join(tmpdir(), 'skills-test-'));
const home = join(tmp, 'home');

const mk = (dir, text) => {
  mkdirSync(dir, { recursive: true });
  if (text != null) writeFileSync(join(dir, 'SKILL.md'), text);
};
const skillMd = (name, description) => '---\nname: ' + name + '\n' + (description == null ? '' : 'description: ' + description + '\n') + '---\n\n# ' + name + '\n';

const failures = [];
let count = 0;
const check = (cond, msg) => { count += 1; if (!cond) failures.push(msg); };

try {
  mkdirSync(home, { recursive: true });
  const sk = join(tmp, 'demo', '.agents', 'skills');

  // 目录名与 name 不同，描述带引号
  mk(join(sk, 'codebuddy-handoff'), skillMd('cbc-handoff', '"Hand the conversation off."'));
  // 同名两次：按目录排序，a-dup 先命中
  mk(join(sk, 'a-dup'), skillMd('dup', '第一份'));
  mk(join(sk, 'b-dup'), skillMd('dup', '第二份'));
  // 多行描述折成一行
  mk(join(sk, 'multiline'), '---\nname: multiline\ndescription: 第一行\n  第二行\n---\n');
  // 没有 description
  mk(join(sk, 'no-desc'), '---\nname: no-desc\n---\n');
  // 描述里的竖线要转义
  mk(join(sk, 'pipes'), skillMd('pipes', 'a | b'));
  // 没有 SKILL.md 的目录不算技能
  mkdirSync(join(sk, 'no-skill-md'), { recursive: true });
  writeFileSync(join(sk, 'no-skill-md', 'notes.txt'), 'x\n');

  writeFileSync(join(home, 'repos.json'), JSON.stringify([
    { name: 'demo', description: 'd', remote: '', readFirst: '', notes: '' },
    { name: 'plain', description: 'p', remote: '', readFirst: '', notes: '' },
    { name: 'nopath', description: 'n', remote: '', readFirst: '', notes: '' },
  ]));
  writeFileSync(join(home, 'repos.local.json'), JSON.stringify({ paths: { demo: join(tmp, 'demo'), plain: join(tmp, 'plain') } }));
  mkdirSync(join(tmp, 'plain', '.agents', 'skills'), { recursive: true });

  const run = (...args) =>
    JSON.parse(execFileSync('node', [SKILL, '--root', home, '--json', ...args], { encoding: 'utf8' }));
  const runMd = (...args) =>
    execFileSync('node', [SKILL, '--root', home, ...args], { encoding: 'utf8' });

  const all = run();
  const repo = all.repos.find((r) => r.name === 'demo');
  const skill = (name) => repo.skills.find((s) => s.name === name);
  const names = repo.skills.map((s) => s.name);

  check(skill('cbc-handoff')?.description === 'Hand the conversation off.', '技能名应取 frontmatter name，引号应去掉');
  check(JSON.stringify(names) === JSON.stringify([...names].sort()), '技能应按名字排序');
  check(names.filter((n) => n === 'dup').length === 1, '同名技能应去重');
  check(skill('dup')?.description === '第一份' && skill('dup')?.dir === '.agents/skills/a-dup', '去重应留排序靠前的目录');
  check(skill('multiline')?.description === '第一行 第二行', '多行描述应折成一行');
  check(skill('no-desc')?.description === null, '没有 description 时应为 null');
  check(!names.includes('no-skill-md'), '没有 SKILL.md 的目录不应算技能');

  check(all.repos.find((r) => r.name === 'plain').skills.length === 0, '没有 .agents/skills 的仓库应为空');
  check(all.repos.find((r) => r.name === 'nopath').error === '未在 repos.local.json 配置路径', '缺路径的仓库应报错');

  const subset = run('--repos', 'demo nopath');
  check(subset.repos.length === 2, '空格分隔应选中 2 个仓库');
  check(run('--repos', 'not-a-repo').unknownRepos.length === 1, '未登记仓库应被识别');
  check(run('--repos', 'not-a-repo').repos.length === 0, '未登记仓库不应产出仓库条目');

  // 默认输出 Markdown，agent 原样贴回
  const md = runMd('--repos', 'demo');
  check(md.startsWith('## demo\n'), '默认输出应以二级标题开头');
  check(!md.trimStart().startsWith('{'), '默认输出不应是 JSON');
  check(md.includes('| 技能 | 描述 |\n| --- | --- |'), '默认输出应带表头');
  check(md.includes('| pipes | a \\| b |'), '描述里的竖线应转义');
  check(md.split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| 技能') && !l.startsWith('| ---')).length === repo.skills.length, '表格行数应等于技能数');
  check(runMd('--repos', 'plain').includes('未发现技能'), '空仓库应写未发现技能');
  check(runMd('--repos', 'nopath').includes('未在 repos.local.json 配置路径'), '缺路径应写原因');
  const mdUnknown = runMd('--repos', 'not-a-repo');
  check(mdUnknown.includes('不在 `repos.json` 的仓库清单中'), '未登记仓库应报错');
  check(mdUnknown.includes('可用仓库：'), '未登记仓库应列出可用仓库名');
  check(runMd('--json', '--repos', 'demo').trimStart().startsWith('{'), '--json 应输出 JSON');

  // cwd 自身是 home-repo，HOME_REPO 指向另一个清单：以 cwd 为准
  const otherHome = join(tmp, 'other-home');
  mkdirSync(otherHome, { recursive: true });
  writeFileSync(join(otherHome, 'repos.json'), '[]');
  const fromCwd = JSON.parse(execFileSync('node', [SKILL, '--json'], {
    cwd: home,
    env: { ...process.env, HOME_REPO: otherHome },
    encoding: 'utf8',
  }));
  check(fromCwd.homeRepo === realpathSync(home) && fromCwd.repos.length === 3, 'cwd 自身是 home-repo 时应忽略指向别处的 HOME_REPO');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (failures.length) {
  console.error('skills.mjs 测试失败：');
  for (const f of failures) console.error('  ' + f);
  process.exit(1);
}
console.log('skills.mjs 测试通过：' + count + ' 项断言');
