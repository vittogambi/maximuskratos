'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronRight, Plus, Target } from 'lucide-react';
import { MemberLoading, MemberNote } from '@/components/member/MemberState';
import { ActivePlanWidget } from '@/components/widgets';
import { PlanLibrarySection } from './PlanLibrarySection';
import { Button, ButtonLink } from '@/components/ui/Button';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { fetchPlansList, peekPlansListCache } from '@/lib/plans-cache';
import type { PlanRow } from '@/lib/journey-api';
import { planStageLabel, territoryDisplayLabel } from '@/lib/territory-ui-copy';
import styles from './PlansIndex.module.css';

const STAGE_FILTERS = ['ALL', 'ACTIVE', 'PREPARING', 'MAINTENANCE', 'PAUSED', 'CLOSED'] as const;

const STAGE_ORDER: Record<string, number> = { ACTIVE: 0, MAINTENANCE: 1, PREPARING: 2, PAUSED: 3, CLOSED: 4 };

function stageOf(plan: PlanRow): string {
  return plan.stage ?? (plan.status === 'DRAFT' ? 'PREPARING' : plan.status === 'ACTIVE' ? 'ACTIVE' : plan.status === 'ARCHIVED' ? 'CLOSED' : 'PREPARING');
}

function parseStageFilter(raw: string | null): (typeof STAGE_FILTERS)[number] {
  if (!raw) return 'ALL';
  const upper = raw.toUpperCase();
  return (STAGE_FILTERS as readonly string[]).includes(upper) ? upper as (typeof STAGE_FILTERS)[number] : 'ALL';
}

function buildQuery(territory: string | null, estado: (typeof STAGE_FILTERS)[number]): string {
  const params = new URLSearchParams();
  if (territory) params.set('territorio', territory);
  if (estado !== 'ALL') params.set('estado', estado);
  const q = params.toString();
  return q ? `?${q}` : '';
}

function PlanCard({ plan }: { plan: PlanRow }) {
  const stage = stageOf(plan);
  return (
    <li>
      <ActivePlanWidget plan={plan} stage={stage} />
    </li>
  );
}

export function PlansIndex() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const territoryFilter = searchParams.get('territorio');
  const stageFilter = parseStageFilter(searchParams.get('estado'));
  const { user, status: authStatus } = useAuthSession();
  const [plans, setPlans] = useState<PlanRow[] | null>(() => peekPlansListCache(user?.id));
  const [error, setError] = useState<string | null>(null);
  const loadGenRef = useRef(0);

  const load = useCallback((force?: boolean) => {
    const reqId = ++loadGenRef.current;
    const token = getAccessToken();
    if (!token) {
      setError('Inicia sesión para ver tus planes.');
      setPlans(null);
      return;
    }
    setError(null);
    fetchPlansList(token, { force, userId: user?.id })
      .then((rows) => {
        if (reqId !== loadGenRef.current) return;
        setPlans(rows);
      })
      .catch(() => {
        if (reqId !== loadGenRef.current) return;
        setError('No pudimos cargar tus planes. Inténtalo nuevamente.');
      });
  }, [user?.id]);

  useEffect(() => {
    if (authStatus === 'loading') return;
    const cached = peekPlansListCache(user?.id);
    if (cached) setPlans(cached);
    load(false);
  }, [authStatus, user?.id, load]);

  const syncStageFilter = useCallback(
    (next: (typeof STAGE_FILTERS)[number]) => {
      router.replace(`/planes${buildQuery(territoryFilter, next)}`, { scroll: false });
    },
    [router, territoryFilter],
  );

  const inTerritory = useMemo(() => {
    if (!plans) return [];
    return territoryFilter
      ? plans.filter((plan) => (plan.territory ?? '').toUpperCase() === territoryFilter.toUpperCase())
      : plans;
  }, [plans, territoryFilter]);

  const counts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const plan of inTerritory) out[stageOf(plan)] = (out[stageOf(plan)] ?? 0) + 1;
    return out;
  }, [inTerritory]);

  const visible = useMemo(() => {
    const rows = stageFilter === 'ALL' ? inTerritory : inTerritory.filter((plan) => stageOf(plan) === stageFilter);
    return rows
      .map((plan, index) => ({ plan, index }))
      .sort((a, b) => (STAGE_ORDER[stageOf(a.plan)] ?? 9) - (STAGE_ORDER[stageOf(b.plan)] ?? 9) || a.index - b.index)
      .map((row) => row.plan);
  }, [inTerritory, stageFilter]);

  const grouped = useMemo(() => {
    if (stageFilter !== 'ALL') return null;
    const active = visible.filter((p) => {
      const s = stageOf(p);
      return s === 'ACTIVE' || s === 'MAINTENANCE';
    });
    const drafts = visible.filter((p) => stageOf(p) === 'PREPARING');
    const paused = visible.filter((p) => stageOf(p) === 'PAUSED');
    const closed = visible.filter((p) => stageOf(p) === 'CLOSED');
    const sections = [
      { id: 'active', label: 'En marcha', items: active },
      { id: 'drafts', label: 'En preparación', items: drafts },
      { id: 'paused', label: 'En pausa', items: paused },
      { id: 'closed', label: 'Cerrados', items: closed },
    ].filter((s) => s.items.length > 0);
    return sections;
  }, [visible, stageFilter]);

  const showFilters = inTerritory.length >= 4;

  if (error && !plans) {
    return (
      <div className="mk-plans-wrap">
        <h1 className="mk-plans-head__title">Tus planes</h1>
        <MemberNote
          tone="error"
          actions={(
            <Button variant="primary" onClick={() => load(true)}>
              Reintentar
            </Button>
          )}
        >
          <p>{error}</p>
        </MemberNote>
      </div>
    );
  }

  if (!plans || authStatus === 'loading') {
    return <MemberLoading label="Cargando tus planes" />;
  }

  return (
    <div className="mk-plans-wrap mk-plans-wrap--ux1">
      <header className="mk-plans-head mk-plans-head--ux1">
        <div>
          <p className={styles.pageKicker}>Mis planes</p>
          <h1 className="mk-plans-head__title">
            {plans.length > 0 ? 'Tus cambios, en construcción.' : 'Construye cambios con propósito.'}
          </h1>
          <p className={styles.pageLead}>
            {plans.length > 0
              ? 'Consulta lo que has decidido transformar y organiza cómo encaja en tu vida.'
              : 'Convierte aquello que quieres transformar en decisiones que tengan un lugar real en tu vida.'}
          </p>
        </div>
        {plans.length > 0 ? (
          <ButtonLink variant="primary" href="/disenar">
            <Plus size={18} aria-hidden="true" />
            Diseñar un cambio
          </ButtonLink>
        ) : null}
      </header>

      {territoryFilter ? (
        <div className="mk-plans-scope">
          <span className="mk-plans-scope__label">
            Solo {territoryDisplayLabel(territoryFilter)}
          </span>
          <Link href={`/planes${buildQuery(null, stageFilter)}`} className="mk-mx__textlink">Ver todos los ámbitos</Link>
        </div>
      ) : null}

      {showFilters ? (
        <div className="mk-plans-filters" role="group" aria-label="Filtrar por estado">
          {STAGE_FILTERS.filter((key) => key === 'ALL' || counts[key]).map((key) => (
            <Button
              key={key}
              aria-pressed={stageFilter === key}
              className={styles.filter}
              onClick={() => syncStageFilter(key)}
            >
              {key === 'ALL' ? 'Todos' : planStageLabel(key)}
              <span className={styles.filterCount}>{key === 'ALL' ? inTerritory.length : counts[key]}</span>
            </Button>
          ))}
        </div>
      ) : null}

      {visible.length === 0 && inTerritory.length > 0 ? (
        <section className="mk-mx-next">
          <p className="mk-mx-next__body">No tienes planes en este estado.</p>
          <Button onClick={() => syncStageFilter('ALL')}>
            Ver todos
          </Button>
        </section>
      ) : null}
      {inTerritory.length === 0 ? (
        <div className={styles.emptyStack} style={{ marginBottom: 24 }}>
          <section className={styles.emptyCard} aria-labelledby="plans-empty-title">
            <div className={styles.emptyHeroTop}>
              <span className={styles.emptyBadge} aria-hidden="true">
                <Target size={20} />
              </span>
              <div>
                <p className={styles.emptyKicker}>Diseño propio</p>
                <h2 id="plans-empty-title" className={styles.emptyHeroTitle}>
                  Tu próximo cambio
                </h2>
              </div>
            </div>
            <p className="mk-m-muted" style={{ margin: 0 }}>
              {territoryFilter
                ? `En ${territoryDisplayLabel(territoryFilter)} diseña un cambio propio desde cero o adapta una plantilla debajo.`
                : 'Diseña un cambio propio desde cero con resultado y acciones reales, o adapta una de las 22 plantillas debajo.'}
            </p>
            <div className={styles.emptyActions}>
              <ButtonLink
                variant="primary"
                size="lg"
                block
                href={territoryFilter ? `/disenar?territorio=${encodeURIComponent(territoryFilter)}` : '/disenar'}
              >
                Diseñar un cambio
              </ButtonLink>
              <Link href="/semana" className={styles.weekBridgeCompact}>
                <Calendar size={16} aria-hidden="true" />
                <span>Revisar mi semana antes de planificar</span>
                <ChevronRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </section>
        </div>
      ) : null}
      {grouped ? (
        grouped.map((section) => (
          <section key={section.id} aria-labelledby={`plans-section-${section.id}`}>
            <h2 id={`plans-section-${section.id}`} className={styles.sectionHeading}>{section.label}</h2>
            <ul className={`${styles.grid} ${section.items.length === 1 ? styles.gridSingle : ''}`}>
              {section.items.map((plan) => (
                <PlanCard key={plan.id} plan={plan} />
              ))}
            </ul>
          </section>
        ))
      ) : visible.length > 0 ? (
        <ul className={`${styles.grid} ${visible.length === 1 ? styles.gridSingle : ''}`}>
          {visible.map((plan) => (
            <PlanCard key={plan.id} plan={plan} />
          ))}
        </ul>
      ) : null}
      <PlanLibrarySection initialTerritory={territoryFilter} />
    </div>
  );
}
