#!/usr/bin/env node
// 采集 home-repo 登记仓库 .agents/skills 下的技能，输出 JSON 给 agent 排版。
// 只读。只认 .agents/skills；skills/、.claude/skills、.codebuddy/skills 不扫。
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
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

// 技能名来自 frontmatter 的 name，目录名可能不同（codebuddy-handoff → cbc-handoff）。
// 描述折成单行，去掉成对的引号。没有 SKILL.md 的目录不算技能。
const readSkill = (dir, fallbackName) => {
  let text;
  try {
    text = readFileSync(join(dir, 'SKILL.md'), 'utf8');
  } catch {
    return null;
  }
  const lines = text.split(/\r?\n/);
  if (lines[0]?.trim() !== '---') return { name: fallbackName, description: null };
  const end = lines.findIndex((l, i) => i > 0 && l.trim() === '---');
  const fm = lines.slice(1, end === -1 ? lines.length : end);
  const at = (key) => fm.findIndex((l) => l.startsWith(key + ':'));
  const value = (key) => {
    const i = at(key);
    if (i === -1) return null;
    const parts = [fm[i].slice(key.length + 1).trim()];
    for (const l of fm.slice(i + 1)) {
      if (!/^\s+\S/.test(l)) break;
      parts.push(l.trim());
    }
    let v = parts.join(' ').replace(/\s+/g, ' ').trim();
    const q = v[0];
    if ((q === '"' || q === "'") && v.length > 1 && v.endsWith(q)) v = v.slice(1, -1);
    return v || null;
  };
  return { name: value('name') ?? fallbackName, description: value('description') };
};

const collect = (repo) => {
  const dir = dirOf(repo);
  const out = { name: repo.name, path: dir, skills: [], error: null };
  if (!dir) return { ...out, error: '未在 repos.local.json 配置路径' };
  if (!existsSync(dir)) return { ...out, error: '路径不存在' };

  const skillsDir = join(dir, '.agents/skills');
  if (!existsSync(skillsDir)) return out;

  const seen = new Map();
  for (const entry of readdirSync(skillsDir).sort()) {
    const abs = join(skillsDir, entry);
    let isDir = false;
    try {
      isDir = statSync(abs).isDirectory();
    } catch {
      continue;
    }
    if (!isDir) continue;
    const skill = readSkill(abs, entry);
    if (!skill || seen.has(skill.name)) continue;
    seen.set(skill.name, { ...skill, dir: '.agents/skills/' + entry });
  }
  out.skills = [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  return out;
};

// 默认输出 Markdown，agent 原样贴回即可；--json 出事实，供测试与别的脚本消费。
const escapeCell = (s) => String(s ?? '').replace(/\|/g, '\\|');
const fixHint = (error) =>
  error === '未在 repos.local.json 配置路径'
    ? '；把仓库路径加进 `paths`'
    : error === '路径不存在'
      ? '；修正 `repos.local.json` 里的路径，或先 clone'
      : '';

const renderMarkdown = ({ unknownRepos, repos }) => {
  const lines = [];
  if (unknownRepos.length) {
    lines.push(unknownRepos.map((n) => '`' + n + '`').join('、') + ' 不在 `repos.json` 的仓库清单中。', '');
    lines.push('可用仓库：' + manifest.map((r) => '`' + r.name + '`').join('、'), '');
  }
  for (const repo of repos) {
    lines.push('## ' + repo.name, '');
    if (repo.error) {
      lines.push(repo.error + fixHint(repo.error), '');
      continue;
    }
    if (!repo.skills.length) {
      lines.push('未发现技能', '');
      continue;
    }
    lines.push('| 技能 | 描述 |', '| --- | --- |');
    for (const s of repo.skills) lines.push('| ' + s.name + ' | ' + escapeCell(s.description) + ' |');
    lines.push('');
  }
  return lines.join('\n').trimEnd() + '\n';
};

const wanted = only ? only.split(/[,\s]+/).filter(Boolean) : null;
const unknown = wanted ? wanted.filter((n) => !manifest.some((r) => r.name === n)) : [];
const repos = manifest.filter((r) => !wanted || wanted.includes(r.name));

const result = {
  homeRepo: root,
  generatedAt: new Date().toISOString(),
  unknownRepos: unknown,
  repos: repos.map(collect),
};

process.stdout.write(argv.includes('--json') ? JSON.stringify(result, null, 2) + '\n' : renderMarkdown(result));
