'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, ChevronRight, Compass, Plus, Sparkles, Target } from 'lucide-react';
import { MemberLoading, MemberNote } from '@/components/member/MemberState';
import { ActivePlanWidget } from '@/components/widgets';
import { PlanLibrarySection } from './PlanLibrarySection';
import { Button, ButtonLink } from '@/components/ui/Button';
import { useAuthSession } from '@/components/auth-session-provider';
import { getAccessToken } from '@/lib/auth-storage';
import { fetchPlansList } from '@/lib/plans-cache';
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
  const [plans, setPlans] = useState<PlanRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback((force?: boolean) => {
    const token = getAccessToken();
    if (!token) {
      setError('Inicia sesión para ver tus planes.');
      setPlans(null);
      return;
    }
    setError(null);
    fetchPlansList(token, { force, userId: user?.id })
      .then(setPlans)
      .catch(() => {
        setPlans(null);
        setError('No pudimos cargar tus planes. Inténtalo nuevamente.');
      });
  }, [user?.id]);

  useEffect(() => {
    if (authStatus === 'loading') return;
    load(true);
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
      { id: 'drafts', label: 'Borradores', items: drafts },
      { id: 'paused', label: 'En pausa', items: paused },
      { id: 'closed', label: 'Cerrados', items: closed },
    ].filter((s) => s.items.length > 0);
    return sections;
  }, [visible, stageFilter]);

  const showFilters = inTerritory.length >= 4;

  if (error) {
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
          <h1 className="mk-plans-head__title">Construye cambios con propósito.</h1>
          <p className={styles.pageLead}>
            Convierte aquello que quieres transformar en decisiones que tengan un lugar real en tu vida.
          </p>
        </div>
        {plans.length > 0 ? (
          <ButtonLink variant="primary" href="/disenar">
            <Plus size={18} aria-hidden="true" />
            Crear plan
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
        <div style={{ display: 'grid', gap: '18px' }}>
          <section className={styles.emptyCard} aria-labelledby="plans-empty-title">
            <div className={styles.emptyHeroTop}>
              <span className={styles.emptyBadge} aria-hidden="true">
                <Target size={20} />
              </span>
              <div>
                <p className={styles.emptyKicker}>Diseño de cambios</p>
                <h2 id="plans-empty-title" className={styles.emptyHeroTitle}>
                  Tu próximo cambio
                </h2>
              </div>
            </div>
            <p className="mk-m-muted" style={{ margin: 0 }}>
              {territoryFilter
                ? `En ${territoryDisplayLabel(territoryFilter)} define qué quieres cambiar, qué resultado buscas y cómo incorporarlo a tu semana.`
                : 'Define qué quieres cambiar, qué resultado buscas y cómo vas a construirlo en tu vida cotidiana.'}
            </p>
            <ButtonLink
              variant="primary"
              size="lg"
              block
              href={territoryFilter ? `/disenar?territorio=${encodeURIComponent(territoryFilter)}` : '/disenar'}
            >
              Crear un plan →
            </ButtonLink>
          </section>

          <section aria-labelledby="plans-steps-title">
            <h2 id="plans-steps-title" className={styles.sectionHeading} style={{ marginTop: 0 }}>
              De la intención a la acción
            </h2>
            <ul className={styles.stepsCard}>
              {[
                { step: 'Paso 1', title: 'El cambio', hint: 'Qué quieres transformar', icon: Compass },
                { step: 'Paso 2', title: 'El resultado', hint: 'Qué significaría avanzar', icon: Target },
                { step: 'Paso 3', title: 'La estrategia', hint: 'Cómo quieres conseguirlo', icon: Sparkles },
                { step: 'Paso 4', title: 'Las acciones', hint: 'Qué incorporarás a tu vida', icon: Calendar },
              ].map((item) => {
                const Icon = item.icon;
                const href = territoryFilter ? `/disenar?territorio=${encodeURIComponent(territoryFilter)}` : '/disenar';
                return (
                  <li key={item.step}>
                    <Link href={href} className={styles.stepRow}>
                      <span className={styles.stepIcon} aria-hidden="true">
                        <Icon size={18} />
                      </span>
                      <span>
                        <span className={styles.stepKicker}>{item.step}</span>
                        <span className={styles.stepTitle}>{item.title}</span>
                        <span className={styles.stepHint}>{item.hint}</span>
                      </span>
                      <ChevronRight size={16} color="var(--color-text-secondary, #a6a9b2)" aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>

            <Link href="/semana" className={styles.weekBridge}>
              <span className={styles.stepIcon} aria-hidden="true">
                <Calendar size={18} />
              </span>
              <span>
                <span className={styles.stepTitle}>Tu semana como punto de partida</span>
                <span className={styles.stepHint}>Consulta tu tiempo antes de incorporar cambios.</span>
              </span>
              <ChevronRight size={16} color="var(--color-text-secondary, #a6a9b2)" aria-hidden="true" />
            </Link>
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
