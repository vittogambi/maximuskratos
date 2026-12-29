'use client';

import { useCallback, useState } from 'react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { readFoundationAccess } from '@/lib/foundation-access';
import { fetchPlansList } from '@/lib/plans-cache';
import { getLife } from '@/lib/life/life-client';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import type { SearchContext } from './command-registry';

export function useSearchContext() {
  const { user } = useAuthSession();
  const [ctx, setCtx] = useState<SearchContext>({ foundationAllowed: false, draftPlanHref: null, weekNeedsPrepare: false });
  const [ready, setReady] = useState(false);

  const loadContext = useCallback(async () => {
    const token = getAccessToken();
    const access = await readFoundationAccess(token);
    let draftPlanHref: string | null = null;
    let weekNeedsPrepare = false;
    if (access.allowed && token) {
      const [plans, snapshot] = await Promise.all([
        fetchPlansList(token, { userId: user?.id ?? null }).catch(() => []),
        getLife(token, '/life/snapshot').catch(() => null),
      ]);
      const draft = plans.find((plan) => (plan.stage ?? plan.status) === 'PREPARING' || plan.status === 'DRAFT');
      if (draft) draftPlanHref = `/disenar/${draft.id}`;
      weekNeedsPrepare = Boolean(snapshot && !snapshot.unknown && snapshot.status < 400 && snapshot.body.mode === 'ABSENT');
    }
    setCtx({ foundationAllowed: access.allowed, draftPlanHref, weekNeedsPrepare });
    setReady(true);
  }, [user?.id]);

  return { ctx, loadContext, ready };
}
