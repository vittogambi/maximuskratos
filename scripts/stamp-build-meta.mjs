#!/usr/bin/env node
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const stampPath = resolve(root, 'apps/api/build-meta.stamp.json');
const copyOnly = process.argv.includes('--copy-dist');

function safeGit(cmd, fallback = 'unknown') {
  try {
    return execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], cwd: root }).trim() || fallback;
  } catch {
    return fallback;
  }
}

function copyStampInto(outDir) {
  if (!existsSync(stampPath) || !existsSync(outDir)) return;
  const healthDir = resolve(outDir, 'health');
  mkdirSync(healthDir, { recursive: true });
  copyFileSync(stampPath, resolve(healthDir, 'build-meta.stamp.json'));
}

if (!copyOnly) {
  const commit = safeGit('git rev-parse --short HEAD');
  const branch = safeGit('git rev-parse --abbrev-ref HEAD');
  const dirty = safeGit('git status --porcelain -- apps packages scripts e2e', '') !== '';
  const builtAt = new Date().toISOString();
  const stamp = { commit, branch, dirty, builtAt };
  writeFileSync(stampPath, `${JSON.stringify(stamp, null, 2)}\n`, 'utf8');
  console.log(`[build-meta] stamped commit=${commit} dirty=${dirty} builtAt=${builtAt}`);
}

copyStampInto(resolve(root, 'apps/api/dist'));
copyStampInto(resolve(root, 'apps/api/dist-audit'));
copyStampInto(resolve(root, 'apps/api/dist-test'));
