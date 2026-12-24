import { describe, expect, it } from 'vitest';
import {
  resolveApiBuildIdentity,
  usesRuntimeGitIdentity,
  type GitSnapshot,
  type StampSnapshot,
} from '../src/health/build-identity';

const git: GitSnapshot = {
  commit: 'abc1234',
  branch: 'life/foundation-progression',
  dirty: true,
};

const stamp: StampSnapshot = {
  commit: 'def5678',
  branch: 'life/foundation-progression',
  dirty: false,
  builtAt: '2026-12-17T18:17:06.395Z',
};

describe('API build identity', () => {
  it('uses live git in development even when a stale stamp exists', () => {
    const identity = resolveApiBuildIdentity({
      env: { MK_BUILD_IDENTITY: 'runtime', NODE_ENV: 'development' },
      git,
      stamp,
      nowIso: '2026-12-24T19:00:00.000Z',
    });
    expect(identity).toEqual({
      commit: 'abc1234',
      branch: 'life/foundation-progression',
      dirty: true,
      builtAt: '2026-12-24T19:00:00.000Z',
      source: 'runtime-git',
    });
  });

  it('keeps the compiled stamp when the running artifact is a production start', () => {
    const identity = resolveApiBuildIdentity({
      env: { MK_BUILD_IDENTITY: 'stamp', NODE_ENV: 'production' },
      git,
      stamp,
    });
    expect(identity.commit).toBe('def5678');
    expect(identity.source).toBe('stamp');
    expect(identity.dirty).toBe(false);
    expect(identity.commit).not.toBe(git.commit);
  });

  it('does not report a dirty tree as clean', () => {
    const identity = resolveApiBuildIdentity({
      env: { npm_lifecycle_event: 'dev:audit' },
      git: { ...git, dirty: true },
      stamp: { ...stamp, dirty: false },
    });
    expect(identity.dirty).toBe(true);
  });

  it('falls back to environment commit when git and stamp are unavailable', () => {
    const identity = resolveApiBuildIdentity({
      env: {
        MK_BUILD_IDENTITY: 'stamp',
        RAILWAY_GIT_COMMIT_SHA: '1234567890abcdef',
        RAILWAY_GIT_BRANCH: 'main',
      },
      git: null,
      stamp: null,
    });
    expect(identity.commit).toBe('1234567');
    expect(identity.branch).toBe('main');
    expect(identity.source).toBe('env');
  });

  it('treats audit and test lifecycles as runtime identity', () => {
    expect(usesRuntimeGitIdentity({ npm_lifecycle_event: 'dev:audit' })).toBe(true);
    expect(usesRuntimeGitIdentity({ npm_lifecycle_event: 'start', NODE_ENV: 'production' })).toBe(false);
    expect(usesRuntimeGitIdentity({ MK_BUILD_IDENTITY: 'stamp', npm_lifecycle_event: 'dev' })).toBe(false);
  });
});
