'use client';

import { useEffect, useMemo, useState } from 'react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { fetchMemberIntelligence, type MemberIntelligenceView } from '@/lib/journey-api';
import { ExploreAtlas } from './ExploreAtlas';
import { PersonalExploreSection } from './PersonalExploreSection';
import { buildExploreTerritories } from './explore-state';
import styles from './Explorar.module.css';

export function ExplorarClient({ active = true }: { active?: boolean }) {
  const [intel, setIntel] = useState<MemberIntelligenceView | null>(null);
  const [intelReady, setIntelReady] = useState(false);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      setIntelReady(true);
      return;
    }
    let alive = true;
    fetchMemberIntelligence(token)
      .then((view) => {
        if (alive) setIntel(view);
      })
      .catch(() => undefined)
      .finally(() => {
        if (alive) setIntelReady(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const territoryStats = useMemo(
    () => new Map((intel?.territories ?? []).map((row) => [row.territory.toUpperCase(), row])),
    [intel],
  );

  const territories = useMemo(() => buildExploreTerritories(territoryStats), [territoryStats]);

  return (
    <div className={styles.page} data-route-loading={active && !intelReady ? '1' : undefined}>
      <ExploreAtlas territories={territories} />
      <PersonalExploreSection />
    </div>
  );
}
