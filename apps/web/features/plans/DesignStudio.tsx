'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { getAccessToken } from '@/lib/auth/auth-storage';
import {
  availableDesignTerritoryOptions,
  designDraftTerritoryCode,
  TERRITORY_OPTIONS,
  territoryLabel,
} from '@/lib/design-flow';
import { fetchPlanSummary, JourneyApiError, transitionPlanStage, type PlanRow } from '@/lib/journey-api';
import { fetchPlansList, invalidatePlansListCache } from '@/lib/plans-cache';
import { territoryDesignPickerHint } from '@/lib/territory-ui-copy';
import { MemberError, MemberLoading } from '@/components/member/MemberState';
import { ChevronRight, X } from 'lucide-react';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';
import { MkIcon, territoryIdentity } from '@/components/ui/MkIcon';
import {
  dismissDirectionExploreHandoff,
  isDirectionExploreHandoffDismissed,
  readDirectionExploreHandoff,
  resolveDirectionExploreHandoff,
  type DirectionExploreHandoff,
} from '@/lib/direction-explore-handoff';
import { PlanDesignFlow } from './design/PlanDesignFlow';
import styles from './DesignStudio.module.css';

function provenanceEyebrow(handoff: DirectionExploreHandoff): string {
  switch (handoff.sourceKind) {
    case 'PURPOSE':
      return 'Desde tu elaboración de propósito';
    case 'IKIGAI':
      return 'Desde tu síntesis de IKIGAI';
    case 'REFLECTION':
      return 'Desde tu reflexión personal';
    case 'TERRITORY':
      return 'Desde tu exploración de ámbito';
    case 'DIRECTION':
    default:
      return 'Desde tu dirección personal';
  }
}

const TERRITORIES = new Set<string>(TERRITORY_OPTIONS.map(([value]) => value));

function stageOf(row: PlanRow): string {
  if (row.stage) return row.stage;
  if (row.status === 'ACTIVE') return 'ACTIVE';
  if (row.status === 'ARCHIVED') return 'CLOSED';
  return 'PREPARING';
}

function preparingDrafts(plans: PlanRow[], excludePlanId?: string): PlanRow[] {
  return plans.filter((row) => stageOf(row) === 'PREPARING' && row.id !== excludePlanId);
}

function DraftCard({
  row,
  discarding,
  discardError,
  onDiscard,
}: {
  row: PlanRow;
  discarding: boolean;
  discardError: string | null;
  onDiscard: (planId: string) => Promise<void>;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const title = row.title?.trim() || 'Plan sin título';
  const territoryName = territoryLabel(row.territory);
  const href = `/disenar/${row.id}${row.territory ? `?territorio=${designDraftTerritoryCode(row.territory)}` : ''}`;

  return (
    <li className={styles.draftItem}>
      <Card className={styles.draftCard}>
        <Link
          className={styles.draftMain}
          href={href}
          aria-label={`Continuar diseño, ${title}, ${territoryName}`}
        >
          <span
            className={styles.draftIcon}
            style={{ color: territoryIdentity(designDraftTerritoryCode(row.territory)).color }}
            aria-hidden="true"
          >
            <MkIcon concept={territoryIdentity(designDraftTerritoryCode(row.territory)).concept} size={18} />
          </span>
          <span className={styles.draftText}>
            <strong className={styles.draftTitle}>{title}</strong>
            <small className={styles.draftMeta}>{territoryName}</small>
          </span>
          <ChevronRight size={18} className={styles.draftChevron} aria-hidden="true" />
        </Link>
        <ActionMenu
          label={`Opciones del borrador ${title}`}
          triggerRef={triggerRef}
          triggerClassName={styles.draftMenu}
          items={[
            {
              label: discarding ? 'Eliminando…' : 'Eliminar borrador',
              destructive: true,
              disabled: discarding,
              onSelect: () => setConfirmOpen(true),
            },
          ]}
        />
      </Card>
      {discardError ? (
        <p className={styles.draftError} role="alert">
          {discardError}
          <Button variant="ghost" onClick={() => setConfirmOpen(true)}>
            Reintentar
          </Button>
        </p>
      ) : null}
      <BottomSheet
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        finalFocus={triggerRef}
        title={`¿Eliminar el borrador «${title}»?`}
        description="No se puede deshacer."
        actions={(
          <>
            <Button
              variant="danger"
              block
              onClick={() => {
                setConfirmOpen(false);
                void onDiscard(row.id);
              }}
            >
              Eliminar borrador
            </Button>
            <Button variant="secondary" block onClick={() => setConfirmOpen(false)}>
              Cancelar
            </Button>
          </>
        )}
      />
    </li>
  );
}

function TerritoryPicker({
  drafts,
  onPick,
  onDiscardDraft,
  blockedTerritory,
}: {
  drafts: PlanRow[];
  onPick: (territory: string) => void;
  onDiscardDraft: (planId: string) => Promise<void>;
  blockedTerritory?: string;
}) {
  const availableOptions = useMemo(() => availableDesignTerritoryOptions(drafts), [drafts]);
  const allTerritoriesOccupied = availableOptions.length === 0;
  const [territory, setTerritory] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [discardingId, setDiscardingId] = useState<string | null>(null);
  const [discardErrors, setDiscardErrors] = useState<Record<string, string>>({});

  const draftsTitle = drafts.length === 1 ? 'Tu borrador' : drafts.length > 1 ? 'Tus borradores' : '';

  useEffect(() => {
    if (territory && !availableOptions.some(([code]) => code === territory)) {
      setTerritory('');
    }
  }, [availableOptions, territory]);

  async function discardDraft(planId: string) {
    setDiscardingId(planId);
    setError(null);
    setDiscardErrors((prev) => {
      const next = { ...prev };
      delete next[planId];
      return next;
    });
    try {
      await onDiscardDraft(planId);
    } catch (err) {
      setDiscardErrors((prev) => ({
        ...prev,
        [planId]: err instanceof Error ? err.message : 'No pudimos eliminar el borrador.',
      }));
    } finally {
      setDiscardingId(null);
    }
  }

  return (
    <form
      className={styles.entry}
      onSubmit={(event) => {
        event.preventDefault();
        if (!territory || allTerritoriesOccupied) {
          setError(null);
          return;
        }
        if (!availableOptions.some(([code]) => code === territory)) {
          setTerritory('');
          setError('Ese ámbito ya no está disponible. Elige otro.');
          return;
        }
        setError(null);
        onPick(territory);
      }}
    >
      {drafts.length > 0 ? (
        <section className={styles.block} aria-labelledby="mk-ds-drafts">
          <h2 id="mk-ds-drafts" className={styles.quietTitle}>
            {draftsTitle}
          </h2>
          <ul className={styles.draftList}>
            {drafts.map((row) => (
              <DraftCard
                key={row.id}
                row={row}
                discarding={discardingId === row.id}
                discardError={discardErrors[row.id] ?? null}
                onDiscard={discardDraft}
              />
            ))}
          </ul>
        </section>
      ) : null}

      {blockedTerritory ? (
        <p className={styles.note} role="status">
          {`Ya tienes un borrador en ${territoryLabel(blockedTerritory)}. Puedes continuarlo arriba, eliminarlo o elegir otro ámbito.`}
        </p>
      ) : null}

      <div className={styles.block}>
        {drafts.length > 0 && !allTerritoriesOccupied ? (
          <>
            <h2 id="mk-ds-new-plan" className={styles.quietTitle}>
              Crea otro plan
            </h2>
            <p id="mk-ds-territory-hint" className={styles.question}>
              ¿Qué ámbito quieres desarrollar?
            </p>
          </>
        ) : null}
        {drafts.length > 0 && allTerritoriesOccupied ? (
          <p className={styles.note} role="status">
            Ya tienes un borrador en cada ámbito disponible.
          </p>
        ) : null}
        {!drafts.length ? (
          <h2 id="mk-ds-territory-only" className={styles.question}>
            ¿Qué ámbito quieres desarrollar?
          </h2>
        ) : null}
        {!allTerritoriesOccupied ? (
          <ChoiceGroup
            name="ambito"
            className={styles.territoryGroup}
            aria-label="Ámbito del plan"
            aria-labelledby={
              drafts.length ? 'mk-ds-new-plan mk-ds-territory-hint' : 'mk-ds-territory-only'
            }
            value={territory || null}
            onValueChange={(value) => {
              setTerritory(value);
              setError(null);
            }}
          >
            {availableOptions.map((row) => {
              const identity = territoryIdentity(row[0]);
              return (
                <ChoiceOption
                  key={row[0]}
                  value={row[0]}
                  className={styles.territoryOption}
                  icon={
                    <span
                      className={styles.territoryIcon}
                      style={{ color: identity.color, background: identity.bg }}
                      aria-hidden="true"
                    >
                      <MkIcon concept={identity.concept} size={20} />
                    </span>
                  }
                  title={row[1]}
                  description={territoryDesignPickerHint(row[0])}
                />
              );
            })}
          </ChoiceGroup>
        ) : null}
        {!allTerritoriesOccupied ? (
          <p className={styles.caption}>No necesitas completar tu exploración para empezar a diseñar un plan.</p>
        ) : null}
      </div>

      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      {!allTerritoriesOccupied ? (
        <div className={styles.foot}>
          <Button variant="primary" size="lg" block type="submit" disabled={!territory} aria-describedby={territory ? undefined : 'mk-ds-pick-hint'}>
            Continuar
          </Button>
          {!territory ? <p id="mk-ds-pick-hint" className={styles.hint}>Selecciona el ámbito en el que quieres trabajar.</p> : null}
        </div>
      ) : null}
    </form>
  );
}

type SummaryState = 'idle' | 'loading' | 'not_found' | 'error' | 'ready';
type PlansLoadState = 'loading' | 'ready' | 'error';

export function DesignTerritoryPicker({
  drafts,
  onPick,
  onDiscardDraft,
  blockedTerritory,
}: {
  drafts: PlanRow[];
  onPick: (territory: string) => void;
  onDiscardDraft: (planId: string) => Promise<void>;
  blockedTerritory?: string;
}) {
  return (
    <TerritoryPicker
      drafts={drafts}
      onPick={onPick}
      onDiscardDraft={onDiscardDraft}
      blockedTerritory={blockedTerritory}
    />
  );
}

export function DesignStudio({ planId, territory: territoryFromRoute }: { planId?: string; territory?: string | null }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuthSession();
  const fromQuery = (territoryFromRoute || searchParams.get('territorio') || '').toUpperCase();
  const choosing = searchParams.get('elegir') === '1';
  const queryTerritoryValid = TERRITORIES.has(fromQuery) && !choosing;
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [plansLoad, setPlansLoad] = useState<PlansLoadState>(planId ? 'ready' : 'loading');
  const [plansRetry, setPlansRetry] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [resolvedTerritory, setResolvedTerritory] = useState(() => (planId && queryTerritoryValid ? fromQuery : ''));
  const [summaryState, setSummaryState] = useState<SummaryState>(() =>
    planId ? (queryTerritoryValid ? 'ready' : 'idle') : 'ready',
  );
  const [summaryRetry, setSummaryRetry] = useState(0);
  const [blockedQueryTerritory, setBlockedQueryTerritory] = useState('');
  const [provenance, setProvenance] = useState<DirectionExploreHandoff | null>(() => {
    if (isDirectionExploreHandoffDismissed()) return null;
    return readDirectionExploreHandoff('DESIGN');
  });

  useEffect(() => {
    if (planId || provenance || isDirectionExploreHandoffDismissed()) return;
    const token = getAccessToken();
    if (!token) return;
    let cancelled = false;
    void resolveDirectionExploreHandoff(token, 'DESIGN').then((resolved) => {
      if (!cancelled && resolved) setProvenance(resolved);
    });
    return () => {
      cancelled = true;
    };
  }, [planId, provenance]);

  const provenanceExcerpt =
    provenance?.sourceExcerpt?.trim() ||
    provenance?.statement?.trim() ||
    provenance?.trialWhat?.trim() ||
    provenance?.desiredChange?.trim() ||
    '';

  async function discardDraft(planId: string) {
    const token = getAccessToken();
    if (!token || !user?.id) {
      throw new Error('Inicia sesión para eliminar el borrador.');
    }
    await transitionPlanStage(token, planId, { toStage: 'CLOSED', reason: 'DISCARDED' });
    invalidatePlansListCache();
    const next = await fetchPlansList(token, { userId: user.id, force: true });
    setPlans(next);
    setBlockedQueryTerritory((prev) => {
      if (!prev) return prev;
      return preparingDrafts(next).some((row) => designDraftTerritoryCode(row.territory) === prev) ? prev : '';
    });
  }

  useEffect(() => {
    const token = getAccessToken();
    if (!token || !user?.id || planId) return;
    let cancelled = false;
    setPlansLoad('loading');
    void fetchPlansList(token, { userId: user.id, force: true })
      .then((rows) => {
        if (cancelled) return;
        setPlans(rows);
        setPlansLoad('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setPlansLoad('error');
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id, planId, plansRetry]);

  useEffect(() => {
    if (!planId || queryTerritoryValid) return;
    const token = getAccessToken();
    if (!token) return;
    let cancelled = false;
    setSummaryState('loading');
    void fetchPlanSummary(token, planId)
      .then((summary) => {
        if (cancelled) return;
        const t = (summary.territory ?? '').toUpperCase();
        setResolvedTerritory(TERRITORIES.has(t) ? t : '');
        setSummaryState('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof JourneyApiError && err.status === 404) setSummaryState('not_found');
        else setSummaryState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [planId, queryTerritoryValid, summaryRetry]);

  const plansKnown = plansLoad === 'ready' || Boolean(planId);
  const drafts = preparingDrafts(plans, planId);
  const queryTerritoryBlocked =
    !planId && queryTerritoryValid && plansKnown && drafts.some((row) => designDraftTerritoryCode(row.territory) === fromQuery);
  const territory =
    picked ?? (queryTerritoryValid && plansKnown && !queryTerritoryBlocked ? fromQuery : resolvedTerritory);
  const sameTerritoryDraft = !planId && territory
    ? drafts.find((row) => designDraftTerritoryCode(row.territory) === territory.toUpperCase())
    : null;
  const onPicker = !territory;

  const blockedTerritoryForPicker = blockedQueryTerritory || (queryTerritoryBlocked ? fromQuery : '');

  useEffect(() => {
    if (!queryTerritoryBlocked) return;
    setBlockedQueryTerritory((prev) => prev || fromQuery);
    router.replace('/disenar?elegir=1', { scroll: false });
  }, [queryTerritoryBlocked, fromQuery, router]);

  let body: ReactNode;
  if (planId && summaryState === 'loading') {
    body = <MemberLoading label="Cargando tu plan" lines={2} />;
  } else if (planId && summaryState === 'not_found') {
    body = (
      <section className="mk-ds-card" role="alert">
        <p>No encontramos ese borrador en esta cuenta.</p>
        <ButtonLink href="/disenar">Diseñar otro plan</ButtonLink>
      </section>
    );
  } else if (planId && summaryState === 'error') {
    body = (
      <MemberError
        title="No pudimos cargar tu plan"
        message="No pudimos cargar tu plan. Inténtalo nuevamente."
        onRetry={() => setSummaryRetry((n) => n + 1)}
      />
    );
  } else if (!planId && plansLoad === 'loading') {
    body = <MemberLoading label="Cargando diseño" lines={2} />;
  } else if (!planId && plansLoad === 'error') {
    body = (
      <MemberError
        title="No pudimos cargar tus planes"
        message="No pudimos cargar tus borradores. Inténtalo nuevamente."
        onRetry={() => setPlansRetry((n) => n + 1)}
      />
    );
  } else if (onPicker) {
    body = (
      <>
        {!planId && provenance && provenanceExcerpt ? (
          <aside className={styles.provenanceBand} aria-label="Referencia de origen">
            <div className={styles.provenanceHead}>
              <span className={styles.provenanceEyebrow}>{provenanceEyebrow(provenance)}</span>
              <button
                type="button"
                className={styles.provenanceDismiss}
                aria-label="Quitar referencia"
                onClick={() => {
                  dismissDirectionExploreHandoff();
                  setProvenance(null);
                }}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <p className={styles.provenanceQuote}>«{provenanceExcerpt}»</p>
            <div className={styles.provenanceFoot}>
              <span className={styles.provenanceMeta}>
                {provenance.sourceLabel ? `${provenance.sourceLabel}. ` : ''}
                Texto de apoyo. Tu referencia no determina el ámbito ni crea un plan automáticamente.
              </span>
              {provenance.sourceHref ? (
                <Link href={provenance.sourceHref} className={styles.provenanceLink}>
                  Consultar origen
                </Link>
              ) : null}
            </div>
          </aside>
        ) : null}
        {planId ? <p className="mk-ds-need">Selecciona el ámbito en el que quieres trabajar. Lo que escribiste se conserva.</p> : null}
        <TerritoryPicker
          drafts={planId ? [] : drafts}
          blockedTerritory={blockedTerritoryForPicker || undefined}
          onDiscardDraft={discardDraft}
          onPick={(value) => {
            if (planId) setPicked(value);
            else router.replace(`/disenar?territorio=${value}`);
          }}
        />
      </>
    );
  } else {
    body = (
      <>
        {sameTerritoryDraft ? (
          <p className="mk-dn-note">
            Ya tienes un borrador en {territoryLabel(territory)}: {sameTerritoryDraft.title}.{' '}
            <Link className="mk-mx__textlink" href={`/disenar/${sameTerritoryDraft.id}?territorio=${territory}`}>
              Continuar diseño
            </Link>
            {provenance?.sourceKind === 'IKIGAI'
              ? ' La conclusión de IKIGAI no se inserta en ese borrador.'
              : ''}
          </p>
        ) : null}
        {sameTerritoryDraft && provenance?.sourceKind === 'IKIGAI' && !planId ? null : (
          <PlanDesignFlow key={`${planId ?? 'new'}-${territory}`} territory={territory} planId={planId} />
        )}
      </>
    );
  }

  return (
    <div className={`mk-ds mk-ds--focus mk-ds--native${onPicker ? ` mk-ds--entry ${styles.entryPage}` : ''}`}>
      {onPicker ? (
        <header className={`mk-ds-head mk-ds-head--entry ${styles.entryHead}`}>
          <h1>Diseña tu plan</h1>
        </header>
      ) : (
        <header className="mk-ds-head">
          <div>
            <p className="mk-ds-kicker">{territoryLabel(territory)}</p>
          </div>
        </header>
      )}
      {body}
    </div>
  );
}