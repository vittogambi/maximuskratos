import { fetchDashboard } from '@/lib/journey-api';
import { getLifeShared } from '@/lib/life/life-client';
import type { SnapshotResponse, TemplateResponse } from '@/lib/life/life-types';
import { peekHomeSection, peekWeekSection, writeHomeSection, writeWeekSection } from '@/lib/member-section-cache';
import { fetchPlansList, peekPlansListCache } from '@/lib/plans-cache';

/** Warm Inicio, Semana and Planes caches so tab switches can skip the loading flash. */
export function warmMemberSections(token: string, userId: string): void {
  if (!peekHomeSection(userId)) {
    void Promise.all([
      fetchDashboard(token),
      getLifeShared(token, '/life/template', userId),
      getLifeShared(token, '/life/snapshot', userId),
    ])
      .then(([data, habit, snap]) => {
        if (peekHomeSection(userId)) return;
        const template = habit.status < 400 && !habit.stale ? (habit.body as TemplateResponse) : null;
        const snapshot = snap.status < 400 && !snap.stale ? (snap.body as SnapshotResponse) : null;
        writeHomeSection({
          userId,
          data,
          retorno: null,
          weekEntry: null,
          weekPlanView: null,
          calendar: null,
          summary: null,
          lifeAccess: template ? 'confirmed' : habit.status === 403 ? 'open' : 'skip',
          habit: null,
          lifeTemplate: template,
          lifeSnapshot: snapshot,
          todayOpen: null,
        });
      })
      .catch(() => undefined);
  }

  if (!peekWeekSection(userId)) {
    void Promise.all([
      getLifeShared(token, '/life/template', userId),
      getLifeShared(token, '/life/snapshot', userId),
    ])
      .then(([habit, snap]) => {
        if (peekWeekSection(userId)) return;
        if (habit.status >= 400 || habit.stale) return;
        writeWeekSection({
          userId,
          template: habit.body as TemplateResponse,
          snapshot: snap.status < 400 && !snap.stale ? (snap.body as SnapshotResponse) : null,
        });
      })
      .catch(() => undefined);
  }

  if (!peekPlansListCache(userId)) {
    void fetchPlansList(token, { userId }).catch(() => undefined);
  }
}