import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type BuildIdentitySource = 'runtime-git' | 'stamp' | 'env' | 'unknown';

export type ApiBuildIdentity = {
  commit: string;
  branch: string;
  dirty: boolean;
  builtAt: string;
  source: BuildIdentitySource;
};

export type GitSnapshot = {
  commit: string;
  branch: string;
  dirty: boolean;
};

export type StampSnapshot = {
  commit: string;
  branch: string;
  dirty: boolean;
  builtAt: string;
};

export type ResolveBuildIdentityInput = {
  env?: NodeJS.ProcessEnv;
  git?: GitSnapshot | null;
  stamp?: StampSnapshot | null;
  nowIso?: string;
};

const RELEVANT_DIRTY_PATHS = 'apps packages scripts e2e';
const PROCESS_STARTED_AT = new Date().toISOString();

function repoRootFrom(startDir: string): string {
  return join(startDir, '../../../..');
}

function safeGit(cmd: string, cwd: string): string | null {
  try {
    const out = execSync(cmd, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      cwd,
    }).trim();
    return out || null;
  } catch {
    return null;
  }
}

export function readGitSnapshot(cwd = repoRootFrom(__dirname)): GitSnapshot | null {
  const commit = safeGit('git rev-parse --short HEAD', cwd);
  if (!commit) return null;
  const porcelain = safeGit(`git status --porcelain -- ${RELEVANT_DIRTY_PATHS}`, cwd) ?? '';
  return {
    commit,
    branch: safeGit('git rev-parse --abbrev-ref HEAD', cwd) ?? 'unknown',
    dirty: porcelain.length > 0,
  };
}

function parseStamp(raw: string): StampSnapshot | null {
  try {
    const parsed = JSON.parse(raw) as Partial<StampSnapshot>;
    if (!parsed || typeof parsed.commit !== 'string' || !parsed.commit.trim()) return null;
    return {
      commit: parsed.commit.trim(),
      branch: typeof parsed.branch === 'string' && parsed.branch.trim() ? parsed.branch.trim() : 'unknown',
      dirty: Boolean(parsed.dirty),
      builtAt: typeof parsed.builtAt === 'string' && parsed.builtAt.trim() ? parsed.builtAt.trim() : 'unknown',
    };
  } catch {
    return null;
  }
}

export function readStampSnapshot(startDir = __dirname): StampSnapshot | null {
  const candidates = [
    join(startDir, 'build-meta.stamp.json'),
    join(startDir, '..', '..', 'build-meta.stamp.json'),
    join(process.cwd(), 'build-meta.stamp.json'),
    join(process.cwd(), 'apps/api/build-meta.stamp.json'),
  ];
  for (const path of candidates) {
    if (!existsSync(path)) continue;
    try {
      const stamp = parseStamp(readFileSync(path, 'utf8'));
      if (stamp) return stamp;
    } catch {
      // Ignore unreadable stamp files and keep looking.
    }
  }
  return null;
}

function shortCommit(value: string): string {
  const trimmed = value.trim();
  return trimmed.length > 12 ? trimmed.slice(0, 7) : trimmed;
}

function envCommit(env: NodeJS.ProcessEnv): string | null {
  const raw = env.RAILWAY_GIT_COMMIT_SHA || env.GIT_COMMIT || env.MK_BUILD_COMMIT;
  return raw?.trim() ? shortCommit(raw) : null;
}

export function usesRuntimeGitIdentity(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.MK_BUILD_IDENTITY === 'stamp') return false;
  if (env.MK_BUILD_IDENTITY === 'runtime') return true;
  const lifecycle = env.npm_lifecycle_event ?? '';
  if (
    lifecycle === 'dev' ||
    lifecycle === 'dev:audit' ||
    lifecycle === 'test' ||
    lifecycle === 'test:http' ||
    lifecycle === 'test:domain' ||
    lifecycle === 'test:watch'
  ) {
    return true;
  }
  return env.NODE_ENV === 'development' || env.NODE_ENV === 'test';
}

export function resolveApiBuildIdentity(input: ResolveBuildIdentityInput = {}): ApiBuildIdentity {
  const env = input.env ?? process.env;
  const git = input.git === undefined ? readGitSnapshot() : input.git;
  const stamp = input.stamp === undefined ? readStampSnapshot() : input.stamp;
  const nowIso = input.nowIso ?? PROCESS_STARTED_AT;

  if (usesRuntimeGitIdentity(env) && git) {
    return {
      commit: git.commit,
      branch: git.branch,
      dirty: git.dirty,
      builtAt: nowIso,
      source: 'runtime-git',
    };
  }

  if (stamp) {
    return {
      commit: stamp.commit,
      branch: stamp.branch,
      dirty: stamp.dirty,
      builtAt: stamp.builtAt,
      source: 'stamp',
    };
  }

  const fromEnv = envCommit(env);
  if (fromEnv) {
    return {
      commit: fromEnv,
      branch: env.RAILWAY_GIT_BRANCH?.trim() || 'unknown',
      dirty: false,
      builtAt: env.MK_BUILD_TIME?.trim() || 'unknown',
      source: 'env',
    };
  }

  if (git) {
    return {
      commit: git.commit,
      branch: git.branch,
      dirty: git.dirty,
      builtAt: nowIso,
      source: 'runtime-git',
    };
  }

  return {
    commit: 'unknown',
    branch: 'unknown',
    dirty: true,
    builtAt: 'unknown',
    source: 'unknown',
  };
}

export function getApiBuildIdentity(): ApiBuildIdentity {
  return resolveApiBuildIdentity();
}
