#!/usr/bin/env node
// Privacy guard: fail if private files or personal data would be published.
//
// Modes:
//   node scripts/check-private.mjs --staged   # pre-commit: check staged files
//   node scripts/check-private.mjs            # CI: check every tracked file
//
// This repo is public and is worked on by AI agents. Agent memory, local docs,
// drafts, CVs and secrets must never be committed. Patterns here are generic on
// purpose: never put a real phone number, address or secret in this file.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const staged = process.argv.includes('--staged');

const git = (args) => execFileSync('git', args, { encoding: 'utf8' });
const files = (
  staged ? git(['diff', '--cached', '--name-only', '--diff-filter=ACMR']) : git(['ls-files'])
)
  .split('\n')
  .filter(Boolean);

// Paths that must never be tracked.
const FORBIDDEN_PATHS = [
  /(^|\/)claude\.md$/i, // agent guide (git-ignored; case-insensitive on macOS)
  /(^|\/)agents\.md$/i,
  /^docs\//, // agent-only specs / plans / backlog
  /^drafts\//, // local design drafts
  /^\.claude\//,
  /^\.knowledge\//,
  /(^|\/)memory(-bank)?\//,
  /(^|\/)cv[^/]*\.(md|pdf|docx?)$/i,
  /(^|\/)[^/]*resume[^/]*\.(pdf|docx?)$/i,
  /(^|\/)\.env(\..*)?$/,
  /\.(pem|key|p12|pfx)$/i,
];

// Content checks (text files only).
const CONTENT_RULES = [
  {
    name: 'phone number',
    // North-American style: (NNN)-NNN-NNNN, NNN-NNN-NNNN, NNN.NNN.NNNN, +1 NNN NNN NNNN
    re: /(?<![\w.])(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}(?![\w.])/,
  },
  { name: 'private key', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: 'GitHub token', re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b/ },
  { name: 'AWS access key', re: /\bAKIA[0-9A-Z]{16}\b/ },
];
const CONTENT_SKIP = [
  /^package-lock\.json$/,
  /\.(png|jpe?g|gif|webp|avif|ico|mp4|webm|woff2?|ttf|eot|otf|pdf)$/i,
  /^assets\/css\/font-awesome\.min\.css$/,
  /^assets\/fonts\//,
];

const problems = [];
for (const file of files) {
  if (FORBIDDEN_PATHS.some((re) => re.test(file))) {
    problems.push(`${file}: private path — must stay local (see .gitignore)`);
    continue;
  }
  if (CONTENT_SKIP.some((re) => re.test(file))) continue;
  let text;
  try {
    text = staged ? git(['show', `:${file}`]) : readFileSync(file, 'utf8');
  } catch {
    continue; // deleted/unreadable
  }
  text.split('\n').forEach((line, i) => {
    for (const rule of CONTENT_RULES) {
      if (rule.re.test(line)) problems.push(`${file}:${i + 1}: looks like a ${rule.name}`);
    }
  });
}

if (problems.length) {
  console.error('✖ Privacy guard blocked this change:\n');
  for (const p of problems) console.error(`  - ${p}`);
  console.error('\nRemove the data or unstage the file. Do not bypass with --no-verify.');
  process.exit(1);
}
console.log(`✓ Privacy guard: ${files.length} file(s) clean`);
