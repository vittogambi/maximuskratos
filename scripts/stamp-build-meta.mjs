#!/usr/bin/env node
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));

function safeGit(cmd, fallback = 'unknown') {
  try {
    return execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || fallback;
  } catch {
    return fallback;
  }
}

const commit = safeGit('git rev-parse --short HEAD');
const branch = safeGit('git rev-parse --abbrev-ref HEAD');
const dirty = safeGit('git status --porcelain -- apps packages', '') !== '';
const builtAt = new Date().toISOString();

const target = resolve(__dirname, '../apps/api/src/health/build-meta.ts');
const content = `// Auto-generated at compile time by scripts/stamp-build-meta.mjs — no secrets.
export const API_BUILD_META = {
  commit: ${JSON.stringify(commit)},
  branch: ${JSON.stringify(branch)},
  dirty: ${JSON.stringify(dirty)},
  builtAt: ${JSON.stringify(builtAt)},
} as const;
`;
writeFileSync(target, content, 'utf8');
console.log(`[build-meta] stamped API_BUILD_META commit=${commit} dirty=${dirty} builtAt=${builtAt}`);
