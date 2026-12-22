import { afterEach, describe, expect, it } from 'vitest';
import {
  clearMemberSectionCache,
  invalidateMemberSectionCache,
  memberSectionGeneration,
  peekHomeSection,
  peekProfileSection,
  peekWeekSection,
  writeHomeSection,
  writeProfileSection,
  writeWeekSection,
} from '@/lib/member-section-cache';
import type { MemberDashboard } from '@/lib/journey-api';
import type { MemberIntelligenceView } from '@/lib/journey-api';
import type { SnapshotResponse, TemplateResponse } from '@/lib/life/life-types';

const dashboard = { matrix: [] } as unknown as MemberDashboard;
const intelligence = { territories: [] } as unknown as MemberIntelligenceView;
const template = { today: '2026-12-22' } as unknown as TemplateResponse;
const snapshot = { mode: 'REALIZED' } as unknown as SnapshotResponse;

describe('member section cache', () => {
  afterEach(() => {
    clearMemberSectionCache();
  });

  it('returns cached sections only for the same account', () => {
    writeHomeSection({
      userId: 'user-a',
      data: dashboard,
      retorno: null,
      weekEntry: null,
      weekPlanView: null,
      calendar: null,
      summary: null,
      lifeAccess: 'skip',
      habit: null,
      lifeTemplate: null,
      lifeSnapshot: null,
      todayOpen: null,
    });
    writeWeekSection({ userId: 'user-a', template, snapshot });
    writeProfileSection({ userId: 'user-a', data: intelligence });

    expect(peekHomeSection('user-a')?.userId).toBe('user-a');
    expect(peekWeekSection('user-a')?.userId).toBe('user-a');
    expect(peekProfileSection('user-a')?.userId).toBe('user-a');
    expect(peekHomeSection('user-b')).toBeNull();
    expect(peekWeekSection('user-b')).toBeNull();
    expect(peekProfileSection('user-b')).toBeNull();
  });

  it('ignores a late write from a previous generation after logout or account switch', () => {
    const started = memberSectionGeneration();
    writeHomeSection({
      userId: 'user-a',
      data: dashboard,
      retorno: null,
      weekEntry: null,
      weekPlanView: null,
      calendar: null,
      summary: null,
      lifeAccess: 'skip',
      habit: null,
      lifeTemplate: null,
      lifeSnapshot: null,
      todayOpen: null,
    }, started);

    clearMemberSectionCache();
    writeHomeSection({
      userId: 'user-a',
      data: dashboard,
      retorno: null,
      weekEntry: null,
      weekPlanView: null,
      calendar: null,
      summary: null,
      lifeAccess: 'confirmed',
      habit: null,
      lifeTemplate: template,
      lifeSnapshot: snapshot,
      todayOpen: null,
    }, started);

    expect(peekHomeSection('user-a')).toBeNull();
  });

  it('drops cached sections after a confirmed mutation so the next read is fresh', () => {
    writeWeekSection({ userId: 'user-a', template, snapshot });
    writeProfileSection({ userId: 'user-a', data: intelligence });
    invalidateMemberSectionCache();
    expect(peekWeekSection('user-a')).toBeNull();
    expect(peekProfileSection('user-a')).toBeNull();
  });
});
