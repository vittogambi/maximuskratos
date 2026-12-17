'use client';

import Link from 'next/link';
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowUpRight, ChevronRight } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { cn } from '@/lib/utils/cn';
import { apiDiagnosticStartTerritory } from '@/lib/api';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { routeDiagnosticFromState } from '@/lib/diagnostic-continue';
import {
  actActionLabel,
  designActionLabel,
  discoverActionLabel,
  planStageLabel,
  territoryCoverageLabel,
  territoryCoveragePercent,
} from '@/lib/territory-ui-copy';
import { civilDayLabel } from '@/lib/dashboard-next';
import { MkIcon, territoryIconConcept } from '@/components/ui/MkIcon';
import { StatusDot } from '@/components/ui/StatusDot';
import type { MatrixRow } from '@/lib/journey-api';
import styles from './JourneyMatrix.module.css';

const CANONICAL_TERRITORY_ORDER: Record<string, number> = {
  MENTALIDAD: 0,
  RELACIONES: 1,
  FINANZAS: 2,
  SALUD_FISICA: 3,
};

function discoverHref(territory: string) {
  return `/ambito/${encodeURIComponent(territory)}?fase=descubre`;
}

function designHref(row: MatrixRow) {
  if (!row.plan) return `/disenar?territorio=${encodeURIComponent(row.territory)}`;
  if (row.plan.stage === 'PREPARING') return `/disenar/${row.plan.id}`;
  return `/planes/${row.plan.id}`;
}

function matrixDesignActionLabel(stage: string | null | undefined): string {
  return designActionLabel(stage);
}

function discoverPrimaryLine(state: string | undefined, settled: number, required: number): string | null {
  if (state === 'EXPLORED') return null;
  if (state === 'PARTIAL' && required > 0 && settled > 0) {
    const tail = settled === 1 && required === 1 ? 'respondida' : 'respondidas';
    return `${settled} de ${required} ${tail}`;
  }
  return null;
}

function exceptionProgressLabel(count: number): string {
  if (count === 1) return '1 respuesta sin respuesta directa';
  return `${count} respuestas sin respuesta directa`;
}

function actHref(row: MatrixRow) {
  if (!row.plan || row.plan.stage === 'PREPARING') return null;
  if (row.plan.stage === 'CLOSED' || row.plan.stage === 'PAUSED') return `/planes/${row.plan.id}`;
  return `/semana?planId=${encodeURIComponent(row.plan.id)}`;
}

const PHASES = [
  {
    id: 'descubre',
    label: 'Descubre',
    lead: '',
  },
  {
    id: 'disena',
    label: 'Diseña',
    lead: 'Planes que puedes armar o retomar.',
  },
  {
    id: 'actua',
    label: 'Actúa',
    lead: 'Acciones de los planes que están en marcha.',
  },
] as const;

type PhaseId = (typeof PHASES)[number]['id'];

const PHASE_KEY = 'mk-matrix-phase';

function parsePhase(raw: string | null): PhaseId {
  if (raw === 'disena' || raw === 'diseña') return 'disena';
  if (raw === 'actua' || raw === 'actúa') return 'actua';
  return 'descubre';
}

function readPhase(): PhaseId {
  if (typeof window === 'undefined') return 'descubre';
  const params = new URLSearchParams(window.location.search);
  if (params.has('fase')) return parsePhase(params.get('fase'));
  try {
    return parsePhase(window.sessionStorage.getItem(PHASE_KEY));
  } catch {
    return 'descubre';
  }
}

function rememberPhase(next: PhaseId) {
  try {
    window.sessionStorage.setItem(PHASE_KEY, next);
    const url = new URL(window.location.href);
    if (next === 'descubre') url.searchParams.delete('fase');
    else url.searchParams.set('fase', next);
    const nextUrl = `${url.pathname}${url.search}${url.hash}`;
    if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== nextUrl) {
      window.history.replaceState(window.history.state, '', nextUrl);
    }
  } catch {
    /* sesión privada o historial no disponible */
  }
}

function MatrixCellAction({
  href,
  onClick,
  busy,
  disabled,
  children,
  ariaLabel,
  glyph = 'arrow',
}: {
  href?: string;
  onClick?: () => void;
  busy?: boolean;
  disabled?: boolean;
  children: string;
  ariaLabel: string;
  glyph?: 'arrow' | 'chevron';
}) {
  const content = (
    <>
      <span className={styles.actionLabel}>{children}</span>
      {glyph === 'chevron' ? (
        <ChevronRight size={16} className={styles.actionGlyph} aria-hidden="true" />
      ) : (
        <ArrowUpRight size={14} className={styles.actionGlyph} aria-hidden="true" />
      )}
    </>
  );
  if (href) {
    return (
      <ButtonLink variant="ghost" className={styles.action} href={href} aria-label={ariaLabel}>
        {content}
      </ButtonLink>
    );
  }
  return (
    <Button
      variant="ghost"
      className={styles.action}
      loading={busy}
      loadingLabel="Abriendo"
      disabled={disabled}
      aria-label={ariaLabel}
      onClick={onClick}
    >
      {content}
    </Button>
  );
}

function DiscoverStart({
  territory,
  label,
  state,
  glyph = 'arrow',
}: {
  territory: string;
  label: string;
  state: string | undefined;
  glyph?: 'arrow' | 'chevron';
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const action = discoverActionLabel(state);
  if (state === 'EXPLORED') {
    return (
      <MatrixCellAction href={discoverHref(territory)} ariaLabel={`${action} Descubre en ${label}`} glyph={glyph}>
        {action}
      </MatrixCellAction>
    );
  }
  return (
    <div className="mk-mx-matrix__action-wrap">
      <MatrixCellAction
        busy={busy}
        ariaLabel={`${action} Descubre en ${label}`}
        glyph={glyph}
        onClick={() => {
          const token = getAccessToken();
          if (!token) {
            window.location.href = '/login';
            return;
          }
          setError(null);
          setBusy(true);
          void apiDiagnosticStartTerritory(token, territory)
            .then((next) => routeDiagnosticFromState(next, { replace: (path) => { window.location.assign(path); } }))
            .catch(() => {
              setBusy(false);
              setError('No pudimos abrir el cuestionario. Inténtalo nuevamente.');
            });
        }}
      >
        {action}
      </MatrixCellAction>
      {error ? (
        <p className={styles.inlineError} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function CellLink({
  href,
  children,
  ariaLabel,
  glyph = 'arrow',
}: {
  href: string;
  children: string;
  ariaLabel: string;
  glyph?: 'arrow' | 'chevron';
}) {
  return (
    <MatrixCellAction href={href} ariaLabel={ariaLabel} glyph={glyph}>
      {children}
    </MatrixCellAction>
  );
}

export function JourneyMatrix({
  rows,
  weekStart: _weekStart,
  showActNote = true,
}: {
  rows: MatrixRow[];
  weekStart?: string | null;
  showActNote?: boolean;
}) {
  const orderedRows = useMemo(
    () =>
      [...rows].sort(
        (a, b) =>
          (CANONICAL_TERRITORY_ORDER[a.territory] ?? 99) -
          (CANONICAL_TERRITORY_ORDER[b.territory] ?? 99),
      ),
    [rows],
  );
  const scrollRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<PhaseId>('descubre');

  useLayoutEffect(() => {
    setPhase(readPhase());
  }, []);

  function choosePhase(next: PhaseId) {
    setPhase(next);
    rememberPhase(next);
  }

  const syncScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const sticky = el.querySelector<HTMLElement>('.mk-mx-table__corner');
    const gutter = sticky?.offsetWidth ?? 0;
    const phase = Math.max(120, el.clientWidth - gutter);
    const nextPhase = `${phase}px`;
    if (el.style.getPropertyValue('--mx-phase') !== nextPhase) {
      el.style.setProperty('--mx-phase', nextPhase);
    }
  }, []);

  useLayoutEffect(() => {
    syncScroll();
    const el = scrollRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => syncScroll());
    ro.observe(el);
    el.addEventListener('scroll', syncScroll, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener('scroll', syncScroll);
    };
  }, [syncScroll, rows.length]);

  const hasAnyActivePlan = rows.some((row) => Boolean(actHref(row)));
  const actEmptyHint = hasAnyActivePlan
    ? 'En los ámbitos sin plan activo, aquí verás tus acciones cuando pongas uno en marcha.'
    : 'Cuando actives un plan, podrás seguir tus acciones y visualizar tu progreso desde aquí.';
  const actFootnoteNeeded = rows.some((row) => !actHref(row));

  return (
    <section id="recorrido" tabIndex={-1} className="mk-mx-surface mk-mx-matrix" aria-labelledby="mk-mx-matrix-title" data-phase={phase}>
      <header className="mk-mx-matrix__head">
        <div className={styles.matrixHead}>
          <h2 id="mk-mx-matrix-title" className="mk-mx-section-title">
            Tus ámbitos
          </h2>
          <p className={styles.matrixIntro}>
            Descubre, diseña y actúa. Cada ámbito se abre por su cuenta.
          </p>
        </div>
      </header>
      <PhaseSwitch rows={orderedRows} phase={phase} onPhase={choosePhase} />
      <div ref={scrollRef} className="mk-mx-scroll" tabIndex={0}>
        <table className={cn('mk-mx-table', styles.table)} aria-label="Tus ámbitos por fase">
          <thead>
            <tr>
              <th scope="col" className="mk-mx-table__corner">
                <span className="mk-mx-sr-only">Ámbito</span>
              </th>
              <th scope="col">Descubre</th>
              <th scope="col">Diseña</th>
              <th scope="col">Actúa</th>
            </tr>
          </thead>
          <tbody>
            {orderedRows.map((row) => {
              const actLink = actHref(row);
              const designLink = designHref(row);
              const discoverLine = discoverPrimaryLine(row.discover.state, row.discover.settled, row.discover.required);
              const discoverPercent = territoryCoveragePercent(row.discover.settled, row.discover.required);
              const discoverShowProgress = row.discover.state === 'PARTIAL' && row.discover.settled > 0 && row.discover.required > 0;
              const discoverHasExtra = Boolean(discoverLine || discoverShowProgress || row.discover.exceptionCount > 0);
              const nextDay = row.plan?.nextOccasion ? civilDayLabel(row.plan.nextOccasion.day) : null;
              const designStage = row.plan?.stage ?? null;
              const designHasExtra = row.planCount > 1;

              return (
                <tr key={row.territory} className={row.plan?.isFocus ? 'is-focus' : undefined}>
                  <th scope="row" className="mk-mx-table__territory">
                    <div className="mk-mx-table__cell mk-mx-table__cell--territory">
                      <div className="mk-mx-table__cell-main">
                        <span className={cn('mk-mx__name', styles.territoryName)}>
                          <StatusDot
                            tone={
                              row.discover.state === 'EXPLORED'
                                ? 'success'
                                : row.discover.state === 'PARTIAL' || row.plan
                                  ? 'gold'
                                  : 'muted'
                            }
                          />
                          <MkIcon concept={territoryIconConcept(row.territory)} size={17} />
                          <span>{row.label}</span>
                          {row.plan?.isFocus ? <span className={styles.focusBadge}>Plan principal</span> : null}
                        </span>
                      </div>
                    </div>
                  </th>
                  <td>
                    <div className="mk-mx-table__cell">
                      {discoverHasExtra ? (
                        <div className="mk-mx-table__cell-extra">
                          {discoverLine ? <p className="mk-mx__state" data-tone="muted">{discoverLine}</p> : null}
                          {row.discover.required > 0 && row.discover.settled > 0 ? (
                            <div className={styles.covBar} aria-hidden="true">
                              <span
                                className={cn(styles.covFill, row.discover.state === 'EXPLORED' && styles.covFillDone)}
                                style={{ width: `${discoverPercent}%` }}
                              />
                            </div>
                          ) : null}
                          {row.discover.exceptionCount > 0 ? (
                            <p className="mk-mx__meta">
                              <Link className={styles.metaLink} href={`${discoverHref(row.territory)}&excepciones=1`}>
                                {exceptionProgressLabel(row.discover.exceptionCount)}
                              </Link>
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                      <div className="mk-mx-table__cell-main">
                        <DiscoverStart territory={row.territory} label={row.label} state={row.discover.state} />
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="mk-mx-table__cell">
                      {designHasExtra ? (
                        <div className="mk-mx-table__cell-extra">
                          <p className="mk-mx__meta">{`${row.planCount} planes`}</p>
                        </div>
                      ) : null}
                      <div className="mk-mx-table__cell-main">
                        <CellLink
                          href={designLink}
                          ariaLabel={`${matrixDesignActionLabel(designStage)} de ${row.label}`}
                        >
                          {matrixDesignActionLabel(designStage)}
                        </CellLink>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="mk-mx-table__cell">
                      {nextDay ? (
                        <div className="mk-mx-table__cell-extra">
                          <p className="mk-mx__meta">{nextDay}</p>
                        </div>
                      ) : null}
                      <div className="mk-mx-table__cell-main">
                        {actLink ? (
                          <CellLink
                            href={actLink}
                            ariaLabel={`${actActionLabel(row.plan?.stage, row.plan?.week)} en ${row.label}, fase Actúa`}
                          >
                            {actActionLabel(row.plan?.stage, row.plan?.week)}
                          </CellLink>
                        ) : (
                          <span className="mk-mx-matrix__empty" aria-label="Sin acciones disponibles">
                            —
                          </span>
                        )}
                      </div>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {showActNote && actFootnoteNeeded ? (
        <div className={styles.actEmptyBlock} aria-labelledby="mk-mx-act-empty-title">
          <h3 id="mk-mx-act-empty-title" className={styles.actEmptyTitle}>
            Tus intenciones, en acción
          </h3>
          <p className="mk-mx-matrix__footnote">{actEmptyHint}</p>
        </div>
      ) : null}
    </section>
  );
}

function phaseStatus(phase: PhaseId, row: MatrixRow): string | null {
  if (phase === 'descubre') {
    return discoverPrimaryLine(row.discover.state, row.discover.settled, row.discover.required)
      ?? territoryCoverageLabel(row.discover.state);
  }
  if (phase === 'disena') {
    if (row.planCount > 1) return `${row.planCount} planes`;
    if (!row.plan) return null;
    return planStageLabel(row.plan.stage);
  }
  if (!actHref(row)) return null;
  const nextDay = row.plan?.nextOccasion ? civilDayLabel(row.plan.nextOccasion.day) : null;
  if (nextDay) return nextDay;
  if (row.plan?.stage === 'ACTIVE') return 'Plan activo';
  return planStageLabel(row.plan?.stage);
}

function phaseIsCurrent(phase: PhaseId, row: MatrixRow): boolean {
  if (phase === 'descubre') return row.discover.state === 'PARTIAL' && row.discover.settled > 0;
  if (phase === 'disena') return row.plan?.stage === 'PREPARING';
  return Boolean(actHref(row));
}

function PhaseSwitch({
  rows,
  phase,
  onPhase,
}: {
  rows: MatrixRow[];
  phase: PhaseId;
  onPhase: (next: PhaseId) => void;
}) {
  const panelId = `mk-mx-phase-${phase}`;

  function onTabKey(event: KeyboardEvent<HTMLDivElement>) {
    const index = PHASES.findIndex((item) => item.id === phase);
    const delta = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const next = PHASES[(index + delta + PHASES.length) % PHASES.length];
    onPhase(next.id);
    event.currentTarget.querySelector<HTMLButtonElement>(`#mk-mx-tab-${next.id}`)?.focus();
  }

  return (
    <div className="mk-mx-phases">
      <div className={styles.tabs} role="tablist" aria-label="Fases" onKeyDown={onTabKey}>
        {PHASES.map((item) => (
          <button
            key={item.id}
            id={`mk-mx-tab-${item.id}`}
            type="button"
            role="tab"
            className={styles.tab}
            aria-selected={phase === item.id}
            aria-controls={panelId}
            tabIndex={phase === item.id ? 0 : -1}
            onClick={() => onPhase(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={panelId} aria-labelledby={`mk-mx-tab-${phase}`}>
        <p className={styles.phaseLead}>{PHASES.find((item) => item.id === phase)?.lead}</p>
        <ul className={cn('mk-mx-phases__list', styles.phaseList)}>
          {rows.map((row) => {
            const current = phaseIsCurrent(phase, row);
            const status = phaseStatus(phase, row);
            const discoverPercent = territoryCoveragePercent(row.discover.settled, row.discover.required);
            const showMobileBar = phase === 'descubre' && row.discover.required > 0 && row.discover.settled > 0;
            const dotTone =
              row.discover.state === 'EXPLORED'
                ? 'success'
                : row.discover.state === 'PARTIAL' || row.plan
                  ? 'gold'
                  : 'muted';
            return (
              <li key={row.territory} className={cn(current ? 'mk-mx-phase-row is-current' : 'mk-mx-phase-row', styles.phaseRowCard)}>
                <span className="mk-mx-phase-row__icon" aria-hidden style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <StatusDot tone={dotTone} />
                  <MkIcon concept={territoryIconConcept(row.territory)} size={17} />
                </span>
                <span className="mk-mx-phase-row__text">
                  <span className="mk-mx-phase-row__name">
                    {row.label}
                    {row.plan?.isFocus ? <span className={styles.focusBadge}>Plan principal</span> : null}
                  </span>
                  {status ? <span className="mk-mx-phase-row__status">{status}</span> : null}
                  {showMobileBar ? (
                    <span className={styles.covBar} aria-hidden="true">
                      <span
                        className={cn(styles.covFill, row.discover.state === 'EXPLORED' && styles.covFillDone)}
                        style={{ width: `${discoverPercent}%` }}
                      />
                    </span>
                  ) : null}
                  {phase === 'descubre' && row.discover.exceptionCount > 0 ? (
                    <Link className={styles.metaLink} href={`${discoverHref(row.territory)}&excepciones=1`}>
                      {exceptionProgressLabel(row.discover.exceptionCount)}
                    </Link>
                  ) : null}
                </span>
                <span className="mk-mx-phase-row__action">
                  <PhaseRowAction row={row} phase={phase} />
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function PhaseRowAction({ row, phase }: { row: MatrixRow; phase: PhaseId }) {
  if (phase === 'descubre') {
    return <DiscoverStart territory={row.territory} label={row.label} state={row.discover.state} glyph="chevron" />;
  }
  if (phase === 'disena') {
    const label = matrixDesignActionLabel(row.plan?.stage);
    return (
      <CellLink href={designHref(row)} ariaLabel={`${label} de ${row.label}`} glyph="chevron">
        {label}
      </CellLink>
    );
  }
  const href = actHref(row);
  if (!href) return null;
  const label = actActionLabel(row.plan?.stage, row.plan?.week);
  return (
    <CellLink href={href} ariaLabel={`${label} en ${row.label}, fase Actúa`} glyph="chevron">
      {label}
    </CellLink>
  );
}
