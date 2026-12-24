'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { memberSectionGeneration, peekProfileSection, writeProfileSection } from '@/lib/member-section-cache';
import {
  fetchMemberIntelligence,
  JourneyApiError,
  recordReevaluationSnapshot,
  type MemberIntelligenceView,
} from '@/lib/journey-api';
import { MemberPage } from '@/components/member/MemberPage';
import { MemberError, MemberLoading } from '@/components/member/MemberState';
import { composeMasterProfile, type ComposedAction } from '@/features/profile/master-profile-compose';
import { SHOW_GENERAL_ALIGNMENT } from '@/lib/product-phase';
import { ProfileHero } from './ProfileHero';
import { ExplorationWidget } from './ExplorationWidget';
import { HumanMasteryPortrait } from './HumanMasteryPortrait';
import { TerritoryOverview } from './TerritoryOverview';
import { PillarTerritoryMatrix } from './PillarTerritoryMatrix';
import { DirectionSummary } from './DirectionSummary';
import { ActiveChangesSummary } from './ActiveChangesSummary';
import Link from 'next/link';
import { Calendar, Clock } from 'lucide-react';
import { getLife } from '@/lib/life/life-client';
import { fetchDailyReflections, type DailyReflectionDto } from '@/lib/life/life-records-api';
import { toInventoryActivity } from '@/lib/life/present';
import { projectAgenda } from '@/lib/life/agenda';
import { formatMinutes, WEEK_MINUTES } from '@/lib/life/time';
import type { TemplateResponse } from '@/lib/life/life-types';
import { RevealBlock } from '@/components/motion/MkMotion';
import { ProfileEvolution } from './ProfileEvolution';
import { ProfileMethodology } from './ProfileMethodology';
import styles from './MasterProfileScreen.module.css';

const TERRITORY_SHORT: Record<string, string> = {
  MENTALIDAD: 'Mentalidad',
  RELACIONES: 'Relaciones',
  FINANZAS: 'Finanzas',
  SALUD_FISICA: 'Salud física',
};

function formatNaturalDate(iso: string): string {
  const civilMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  const dt = civilMatch
    ? new Date(Number(civilMatch[1]), Number(civilMatch[2]) - 1, Number(civilMatch[3]))
    : new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short', year: 'numeric' }).format(dt);
}

function recentChangeCopy(data: MemberIntelligenceView): { body: string; href: string; label: string; changed: boolean } | null {
  const cuts = [...(data.territoryCuts ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const snaps = [...(data.reevaluation.snapshots ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const newestCut = cuts[0];
  const newestSnap = snaps[0];
  const cutIsNewer = Boolean(newestCut && (!newestSnap || newestCut.createdAt >= newestSnap.createdAt));
  if (cutIsNewer && newestCut) {
    const scope = TERRITORY_SHORT[newestCut.territory] ?? newestCut.territory;
    const count = newestCut.changes.length;
    if (count > 0) {
      return {
        body: `Actualizaste ${scope} el ${formatNaturalDate(newestCut.createdAt)} con ${count} respuesta${count === 1 ? '' : 's'} distinta${count === 1 ? '' : 's'}.`,
        href: '/memoria',
        label: 'Ver mi recorrido',
        changed: true,
      };
    }
    return {
      body: `Tu actualización de ${scope} del ${formatNaturalDate(newestCut.createdAt)} mantiene las mismas respuestas anteriores.`,
      href: '/memoria',
      label: 'Ver el registro',
      changed: false,
    };
  }
  if (newestSnap) {
    const isComparable = (snap: typeof newestSnap) =>
      snap.alignmentVersion === data.alignment.methodVersion &&
      snap.definitionSha === data.reevaluation.definitionSha &&
      snap.catalogVersion != null &&
      snap.catalogVersion === data.reevaluation.catalogVersion &&
      snap.territoryScope === 'ALL' &&
      snap.eligible != null &&
      snap.required != null &&
      snap.eligible === snap.required &&
      snap.general != null;
    if (isComparable(newestSnap)) {
      const previous = snaps.find((snap) => snap.id !== newestSnap.id && isComparable(snap));
      if (previous && newestSnap.general != null && previous.general != null) {
        const sameCoverage =
          previous.completionPct === newestSnap.completionPct &&
          previous.general === newestSnap.general &&
          previous.eligible === newestSnap.eligible;
        if (!sameCoverage) {
          return {
            body: SHOW_GENERAL_ALIGNMENT
              ? `Alineación ${Math.round(previous.general)} de 100 el ${formatNaturalDate(previous.createdAt)} y ${Math.round(newestSnap.general)} de 100 el ${formatNaturalDate(newestSnap.createdAt)}.`
              : `Guardaste una lectura el ${formatNaturalDate(previous.createdAt)} y otra el ${formatNaturalDate(newestSnap.createdAt)}.`,
            href: '/memoria',
            label: 'Ver la comparación',
            changed: true,
          };
        }
      }
    }
  }
  return null;
}

function intelligenceLoadError(err: unknown): string {
  if (err instanceof JourneyApiError) {
    if (err.status === 401) return 'Tu sesión venció. Vuelve a iniciar sesión para ver tu Perfil Maestro.';
    if (err.status === 429) return 'Hay demasiadas peticiones ahora. Espera un momento y vuelve a intentar.';
    if (err.status === 403) return err.message;
    if (err.status === 503 || err.status === 502) {
      return 'El servidor está saturado o en mantenimiento. Espera unos segundos y vuelve a intentar.';
    }
    if (err.status >= 500) {
      return 'El servidor no pudo armar tu Perfil Maestro ahora. Reintenta en unos segundos.';
    }
    if (err.message && !/exception|throttler|prisma/i.test(err.message) && err.message !== 'No se pudo guardar.') {
      return err.message;
    }
  }
  if (err instanceof Error) return err.message;
  return 'No pudimos cargar tu Perfil Maestro. Inténtalo nuevamente.';
}

export function MasterProfileScreen() {
  const { user } = useAuthSession();
  const cachedProfile = peekProfileSection(user?.id);
  const [data, setData] = useState<MemberIntelligenceView | null>(cachedProfile?.data ?? null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!cachedProfile);
  const [retrying, setRetrying] = useState(false);
  const attemptedLoadRef = useRef(false);
  const [savingCut, setSavingCut] = useState(false);
  const [cutMessage, setCutMessage] = useState<string | null>(null);
  const [cutError, setCutError] = useState<string | null>(null);
  const [showHabitualDetail, setShowHabitualDetail] = useState(false);
  const [latestReflection, setLatestReflection] = useState<DailyReflectionDto | null>(null);
  const [habitualWeek, setHabitualWeek] = useState<{
    activityCount: number;
    sampleNames: string[];
    described: number;
    clocked: number;
    flex: number;
    undescribed: number;
  } | null>(null);

  const loadGenRef = useRef(0);
  const load = useCallback(() => {
    const reqId = ++loadGenRef.current;
    const cacheGen = memberSectionGeneration();
    const isCurrent = () => reqId === loadGenRef.current && cacheGen === memberSectionGeneration();
    setError(null);
    const token = getAccessToken();
    if (!token) {
      setLoading(false);
      setRetrying(false);
      setError('Inicia sesión para consultar tu Perfil Maestro.');
      return;
    }
    const isRetry = attemptedLoadRef.current;
    attemptedLoadRef.current = true;
    setLoading((current) => current || !peekProfileSection(user?.id));
    setRetrying(isRetry);
    fetchMemberIntelligence(token)
      .then((view) => {
        if (!isCurrent()) return;
        setData(view);
        setError(null);
        if (user?.id) writeProfileSection({ userId: user.id, data: view }, cacheGen);
      })
      .catch((err) => {
        if (!isCurrent()) return;
        setError(intelligenceLoadError(err));
      })
      .finally(() => {
        if (!isCurrent()) return;
        setLoading(false);
        setRetrying(false);
      });
    getLife(token, '/life/template')
      .then((res) => {
        if (res.unknown || res.status >= 400 || !res.body) return;
        const tpl = res.body as unknown as TemplateResponse;
        const activeActivities = (tpl.activities ?? []).filter((a) => a.archivedAt == null);
        const incorporated = activeActivities
          .map(toInventoryActivity)
          .filter((a) => a.incorporation === 'INCORPORATED' && a.type !== 'metric');
        if (incorporated.length > 0) {
          const proj = projectAgenda(incorporated);
          setHabitualWeek({
            activityCount: incorporated.length,
            sampleNames: incorporated
              .map((a) => a.name)
              .filter((t): t is string => Boolean(t))
              .slice(0, 3),
            described: proj.describedMinutes,
            clocked: proj.clockedMinutes,
            flex: proj.unscheduledMinutes,
            undescribed: proj.undescribedMinutes,
          });
        }
      })
      .catch(() => setHabitualWeek(null));
    fetchDailyReflections(token)
      .then((rows) => {
        const withNote = rows
          .filter((r) => Boolean(r.note?.trim()))
          .sort((a, b) => b.day.localeCompare(a.day) || b.updatedAt.localeCompare(a.updatedAt));
        setLatestReflection(withNote[0] ?? null);
      })
      .catch(() => setLatestReflection(null));
  }, [user?.id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveCut = async () => {
    const token = getAccessToken();
    if (!token || savingCut) return;
    setSavingCut(true);
    setCutError(null);
    setCutMessage(null);
    try {
      const commandKey = `reeval-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await recordReevaluationSnapshot(token, { commandKey, territory: 'ALL' });
      setCutMessage(
        res.repeated
          ? 'Esta lectura ya estaba guardada.'
          : 'Lectura guardada. Tu exploración anterior se conserva intacta.',
      );
      load();
    } catch (err) {
      setCutError(err instanceof Error ? err.message : 'No pudimos guardar la lectura.');
    } finally {
      setSavingCut(false);
    }
  };

  if (error && !data) {
    return <MemberError title="Perfil Maestro" message={error} onRetry={load} retrying={retrying} />;
  }
  if (loading && !data) return <MemberLoading label="Cargando tu Perfil Maestro…" lines={3} />;
  if (!data) return <MemberLoading label="Cargando tu Perfil Maestro…" lines={3} />;

  const composed = composeMasterProfile(data);
  const recent = data.profile?.state === 'RECENT_CHANGE' ? recentChangeCopy(data) : null;
  const notableRecent = recent?.changed ? recent : null;

  const headline = notableRecent?.body ?? composed.headline;
  const headlineVariant = notableRecent ? 'personal' : composed.headlineVariant;
  const support = notableRecent ? 'La lectura anterior sigue en Mi recorrido.' : composed.support;
  const primary: ComposedAction = notableRecent
    ? { label: notableRecent.label, href: notableRecent.href, kind: 'navigate' }
    : composed.primary;
  const secondary = notableRecent ? null : composed.secondary;
  const primaryInWidget = !notableRecent && composed.primaryInExplorationWidget;

  const canWrite = data.access?.canWritePlansAndRecords !== false;
  const totals = data.territories.reduce(
    (sum, t) => ({
      settled: sum.settled + t.coverage.settled,
      required: sum.required + t.coverage.required,
      exceptions: sum.exceptions + t.coverage.exceptions,
    }),
    { settled: 0, required: 0, exceptions: 0 },
  );

  const showEvolutionSection = composed.showEvolution || composed.showKnowing;
  const denom = Math.max(WEEK_MINUTES, habitualWeek?.described ?? 0, 1);
  const clockPct = habitualWeek ? Math.min(100, (habitualWeek.clocked / denom) * 100) : 0;
  const flexPct = habitualWeek ? Math.min(100 - clockPct, (habitualWeek.flex / denom) * 100) : 0;

  const declaredDirection = data.life?.direction ?? null;
  const hasDirectionQuote = Boolean(declaredDirection?.statement?.trim()) && !notableRecent;
  const heroShowsDirection = hasDirectionQuote;
  const directionProvenance =
    declaredDirection?.mode === 'CONFIRMED' || declaredDirection?.mode === 'DECIDED'
      ? 'Tu dirección vigente, escrita por ti.'
      : 'Tu dirección provisional, escrita por ti.';

  const suppressPurposePrimaryCta =
    !notableRecent &&
    primary.kind === 'navigate' &&
    primary.href === '/proposito/hoja';

  return (
      <MemberPage
        title="Perfil Maestro"
        className={styles.widePage}
      >
        <div className={styles.layout}>
          <div className={styles.mainCol}>
            {hasDirectionQuote && declaredDirection?.statement ? (
              <RevealBlock delay={0}>
                <header className={styles.directionLead}>
                  <blockquote className={styles.directionQuote}>
                    «{declaredDirection.statement.trim()}»
                  </blockquote>
                  <p className={styles.directionMeta}>{directionProvenance}</p>
                  {composed.readOnlyNote ? (
                    <p className={styles.readOnlyNote} role="status">
                      {composed.readOnlyNote}
                    </p>
                  ) : null}
                </header>
              </RevealBlock>
            ) : (
              <RevealBlock delay={0}>
                <ProfileHero
                  headline={headline}
                  headlineVariant={headlineVariant}
                  support={support}
                  readOnlyNote={composed.readOnlyNote}
                  primary={primary}
                  secondary={suppressPurposePrimaryCta ? null : secondary}
                  hidePrimaryAction={primaryInWidget || suppressPurposePrimaryCta}
                  savingCut={savingCut}
                  onSaveCut={() => void handleSaveCut()}
                  cutMessage={cutMessage}
                  cutError={cutError}
                />
              </RevealBlock>
            )}

            <RevealBlock delay={0.04}>
              <HumanMasteryPortrait pillars={data.pillars} alignment={data.alignment} />
            </RevealBlock>

            <RevealBlock delay={0.08}>
              <TerritoryOverview heading="Autoconocimiento" territories={data.territories} />
            </RevealBlock>

            {composed.showMatrix && data.matrix && data.matrix.length > 0 ? (
              <RevealBlock delay={0.11}>
                <details className={styles.matrixDisclosure}>
                  <summary className={styles.matrixSummary}>
                    Ver cruce metodológico de pilares y ámbitos
                  </summary>
                  <div className={styles.matrixBody}>
                    <PillarTerritoryMatrix matrix={data.matrix} />
                  </div>
                </details>
              </RevealBlock>
            ) : null}

            {composed.showExplorationWidget ? (
              <RevealBlock delay={0.14}>
                <ExplorationWidget
                  settled={totals.settled}
                  required={totals.required}
                  exceptions={totals.exceptions}
                  ctaLabel={primaryInWidget ? primary.label : undefined}
                  ctaHref={primaryInWidget ? primary.href : undefined}
                  ctaVariant="secondary"
                />
              </RevealBlock>
            ) : null}
          </div>

          <aside className={styles.sideCol} aria-label="Aprendizajes, cambios, rutina y recorrido">
            {latestReflection ? (
              <RevealBlock delay={0.04}>
                <section aria-label="Lo que estás aprendiendo" style={{ display: 'grid', gap: 10 }}>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 650, color: '#f4f1ea' }}>
                    Lo que estás aprendiendo
                  </h3>
                  <blockquote
                    style={{
                      margin: 0,
                      padding: '16px 18px',
                      borderRadius: 16,
                      border: '1px solid rgba(221, 184, 120, 0.28)',
                      background: 'linear-gradient(160deg, rgba(221, 184, 120, 0.06) 0%, #14161a 72%)',
                      display: 'grid',
                      gap: 10,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 11,
                        letterSpacing: '0.1em',
                        textTransform: 'uppercase',
                        fontWeight: 700,
                        color: '#ddb878',
                      }}
                    >
                      {`TU REFLEXIÓN · ${formatNaturalDate(latestReflection.day).toUpperCase()}`}
                    </span>
                    <p
                      style={{
                        margin: 0,
                        fontFamily: 'var(--font-editorial)',
                        fontSize: 18,
                        lineHeight: 1.48,
                        color: '#f4f1ea',
                      }}
                    >
                      «{latestReflection.note}»
                    </p>
                    <footer style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <span style={{ fontSize: 12.5, color: '#9b9fa9' }}>
                        Escrito por ti
                        {latestReflection.linkedTerritory && TERRITORY_SHORT[latestReflection.linkedTerritory]
                          ? `, ${TERRITORY_SHORT[latestReflection.linkedTerritory]}`
                          : ''}
                      </span>
                      <Link href="/memoria?filtro=reflexiones" className={styles.habitualLink}>
                        Ver todas →
                      </Link>
                    </footer>
                  </blockquote>
                </section>
              </RevealBlock>
            ) : null}

            <ActiveChangesSummary life={data.life} />

            {habitualWeek ? (
              <RevealBlock delay={0.1} className={styles.habitualCard}>
                <div className={styles.habitualHead}>
                  <span className={styles.habitualEyebrow}>
                    <Calendar size={14} aria-hidden="true" />
                    Tu rutina
                  </span>
                  {habitualWeek.described > 0 ? (
                    <button
                      type="button"
                      className={styles.habitualLink}
                      style={{ background: 'transparent', border: 0, cursor: 'pointer', font: 'inherit' }}
                      aria-expanded={showHabitualDetail}
                      onClick={() => setShowHabitualDetail((open) => !open)}
                    >
                      {showHabitualDetail ? 'Ocultar distribución' : 'Consultar horas'}
                    </button>
                  ) : null}
                </div>
                <p style={{ margin: '2px 0 4px', fontSize: 16, fontWeight: 650, color: '#f4f1ea' }}>
                  {habitualWeek.activityCount === 1
                    ? '1 actividad reconocida'
                    : `${habitualWeek.activityCount} actividades reconocidas`}
                </p>
                <p className={styles.habitualNote}>
                  {habitualWeek.sampleNames.length > 0
                    ? `${habitualWeek.sampleNames.join(', ')}${habitualWeek.activityCount > habitualWeek.sampleNames.length ? ' y otras actividades de tu rutina.' : '.'}`
                    : 'Consulta cómo organizas tu semana cuando lo necesites.'}
                </p>
                {showHabitualDetail && habitualWeek.described > 0 ? (
                  <>
                    <div className={styles.habitualRow}>
                      <strong className={styles.habitualBig}>{formatMinutes(habitualWeek.described)}</strong>
                      <span className={styles.habitualDenom}>de 168 h descritas</span>
                    </div>
                    <div className={styles.habitualTrack} aria-hidden="true">
                      {clockPct > 0 ? <i className={styles.habitualClock} style={{ width: `${clockPct}%` }} /> : null}
                      {flexPct > 0 ? <i className={styles.habitualFlex} style={{ width: `${flexPct}%` }} /> : null}
                    </div>
                  </>
                ) : null}
                <Link href="/semana?vista=habitual" className={styles.habitualLink} style={{ marginTop: 4, display: 'inline-block' }}>
                  Ver rutina habitual
                </Link>
              </RevealBlock>
            ) : null}

            <DirectionSummary
              direction={heroShowsDirection ? null : (data.life?.direction ?? null)}
              shownInHero={heroShowsDirection}
              purposeSheet={data.purposeSheet}
              depth={data.depth}
            />

            {!latestReflection ? (
              <RevealBlock delay={0.14} className={styles.habitualCard}>
                <div className={styles.habitualHead}>
                  <span className={styles.habitualEyebrow}>
                    <Clock size={14} aria-hidden="true" />
                    Mi recorrido
                  </span>
                </div>
                <p style={{ margin: '2px 0 4px', fontSize: 15.5, fontWeight: 650, color: '#f4f1ea' }}>
                  Decisiones y experiencias
                </p>
                <p className={styles.habitualNote}>
                  Vuelve a lo que has vivido, aprendido y decidido.
                </p>
                <Link href="/memoria" className={styles.habitualLink} style={{ marginTop: 4, display: 'inline-block' }}>
                  Abrir Mi recorrido
                </Link>
              </RevealBlock>
            ) : null}

          {showEvolutionSection ? (
            <ProfileEvolution
              intelligence={data}
              canWrite={canWrite}
              hideSaveButton={primary.kind === 'save-cut'}
              savingCut={savingCut}
              onSaveCut={() => void handleSaveCut()}
            />
          ) : null}

          <ProfileMethodology alignment={data.alignment} depth={data.depth} />
        </aside>
      </div>
    </MemberPage>
  );
}
