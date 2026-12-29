'use client';

import Link from 'next/link';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Badge, BottomSheet, Button, TextAreaField } from '@/components/ui';
import { AdminEmailCell } from '@/features/admin/admin-email-cell';
import { useUnsavedChanges } from '@/features/admin/unsaved-changes';
import {
  createMemberNote,
  fetchMemberLife,
  fetchMemberNotes,
  fetchMemberOverview,
  fetchMemberPlans,
  fetchMemberTimeline,
  triggerMemberPasswordReset,
  type AdminMemberLife,
  type AdminMemberOverview,
  type AdminMemberPlans,
  type AdminMemberTimeline,
  type AdminNotesPage,
  type AdminPasswordResetResult,
} from '@/features/admin/admin-ops-api';
import { RecorridoScreen } from '@/features/admin/recorrido-screen';
import { formatAdminDate, formatAdminDateTime } from '@/lib/admin-format';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { isAdminRole, shortRoleLabel } from '@/lib/auth/roles';
import styles from './admin-dossier.module.css';

type DossierTab = 'resumen' | 'vida' | 'planes' | 'autoconocimiento' | 'recorrido' | 'soporte';

const TABS: ReadonlyArray<{ id: DossierTab; label: string }> = [
  { id: 'resumen', label: 'Resumen' },
  { id: 'vida', label: 'Rutina y semana' },
  { id: 'planes', label: 'Planes' },
  { id: 'autoconocimiento', label: 'Autoconocimiento' },
  { id: 'recorrido', label: 'Recorrido' },
  { id: 'soporte', label: 'Soporte' },
];

const STAGE_LABEL: Record<string, string> = {
  PREPARING: 'En preparación',
  ACTIVE: 'Activo',
  MAINTENANCE: 'En mantenimiento',
  PAUSED: 'En pausa',
  CLOSED: 'Finalizado',
};

const TERRITORY_LABEL: Record<string, string> = {
  MENTALIDAD: 'Mentalidad',
  FINANZAS: 'Finanzas',
  RELACIONES: 'Relaciones',
  SALUD_FISICA: 'Salud física',
};

const STATUS_LABEL: Record<string, string> = {
  EXPECTED: 'Programada',
  PLANNED: 'Programada',
  MOVED: 'Reprogramada',
  EXTRA: 'Adicional',
  EXCEPTED: 'Exceptuada',
  DONE: 'Realizada',
  PARTIAL: 'Parcial',
  SKIPPED: 'No realizada',
  CANCELLED: 'Cancelada',
};

function resolveInitialTab(search: URLSearchParams): DossierTab {
  const tab = search.get('seccion');
  if (tab && TABS.some((t) => t.id === tab)) return tab as DossierTab;
  // Preserve historical links from /admin/alertas (?vista=respuestas&...)
  if (search.get('vista')) return 'autoconocimiento';
  return 'resumen';
}

function explorationText(state: AdminMemberOverview['summary']['exploration']['state']): string {
  if (state === 'COMPLETED') return 'Completada';
  if (state === 'IN_PROGRESS') return 'En curso';
  return 'Sin comenzar';
}

export function MemberDossierScreen() {
  const params = useParams<{ userId: string }>();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const userId = params.userId;

  const fromQuery = searchParams.get('from');
  const backHref = fromQuery ? `/admin/users?${fromQuery}` : '/admin/users';
  const activeTab = resolveInitialTab(searchParams);

  const [overview, setOverview] = useState<AdminMemberOverview | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState('');
  const [overviewTick, setOverviewTick] = useState(0);

  const [life, setLife] = useState<AdminMemberLife | null>(null);
  const [lifeLoading, setLifeLoading] = useState(false);
  const [lifeError, setLifeError] = useState('');
  const [lifeWeek, setLifeWeek] = useState<string | undefined>(undefined);

  const [plans, setPlans] = useState<AdminMemberPlans | null>(null);
  const [plansLoading, setPlansLoading] = useState(false);
  const [plansError, setPlansError] = useState('');

  const [timeline, setTimeline] = useState<AdminMemberTimeline | null>(null);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [timelineError, setTimelineError] = useState('');

  const [notes, setNotes] = useState<AdminNotesPage | null>(null);
  const [notesLoading, setNotesLoading] = useState(false);
  const [notesError, setNotesError] = useState('');
  const [notesPage, setNotesPage] = useState(1);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteSaveError, setNoteSaveError] = useState('');
  const [noteSavedNotice, setNoteSavedNotice] = useState('');

  const [resetSheetOpen, setResetSheetOpen] = useState(false);
  const [resetSending, setResetSending] = useState(false);
  const [resetResult, setResetResult] = useState<AdminPasswordResetResult | null>(null);
  const [resetError, setResetError] = useState('');
  const { register } = useUnsavedChanges();

  useEffect(() => {
    register({
      isDirty: () => noteDraft.trim().length > 0,
      save: async () => {
        const token = getAccessToken();
        const trimmed = noteDraft.trim();
        if (!token || !trimmed) return;
        await createMemberNote(token, userId, trimmed);
        setNoteDraft('');
      },
      discard: () => setNoteDraft(''),
    });
    return () => register(null);
  }, [noteDraft, register, userId]);

  const selectTab = useCallback(
    (nextTab: DossierTab) => {
      const next = new URLSearchParams(searchParams.toString());
      next.set('seccion', nextTab);
      if (nextTab !== 'autoconocimiento') {
        next.delete('vista');
      }
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  // 1. Always load lightweight operational overview first (no private answers downloaded)
  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      setOverviewError('Tu sesión expiró. Vuelve a iniciar sesión.');
      setOverviewLoading(false);
      return;
    }
    let cancelled = false;
    setOverviewLoading(true);
    setOverviewError('');
    fetchMemberOverview(token, userId)
      .then((res) => {
        if (!cancelled) {
          setOverview(res);
          setOverviewLoading(false);
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setOverviewError(e instanceof Error ? e.message : 'No pudimos cargar esta información.');
          setOverviewLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [userId, overviewTick]);

  // 2. Progressive tab loads
  const loadLife = useCallback(
    (week?: string) => {
      const token = getAccessToken();
      if (!token) return;
      setLifeLoading(true);
      setLifeError('');
      fetchMemberLife(token, userId, week)
        .then((res) => {
          setLife(res);
          setLifeLoading(false);
        })
        .catch((e) => {
          setLifeError(e instanceof Error ? e.message : 'No pudimos cargar esta información.');
          setLifeLoading(false);
        });
    },
    [userId],
  );

  const loadPlans = useCallback(() => {
    const token = getAccessToken();
    if (!token) return;
    setPlansLoading(true);
    setPlansError('');
    fetchMemberPlans(token, userId)
      .then((res) => {
        setPlans(res);
        setPlansLoading(false);
      })
      .catch((e) => {
        setPlansError(e instanceof Error ? e.message : 'No pudimos cargar esta información.');
        setPlansLoading(false);
      });
  }, [userId]);

  const loadTimeline = useCallback(() => {
    const token = getAccessToken();
    if (!token) return;
    setTimelineLoading(true);
    setTimelineError('');
    fetchMemberTimeline(token, userId)
      .then((res) => {
        setTimeline(res);
        setTimelineLoading(false);
      })
      .catch((e) => {
        setTimelineError(e instanceof Error ? e.message : 'No pudimos cargar esta información.');
        setTimelineLoading(false);
      });
  }, [userId]);

  const loadNotes = useCallback(
    (page = 1) => {
      const token = getAccessToken();
      if (!token) return;
      setNotesLoading(true);
      setNotesError('');
      fetchMemberNotes(token, userId, page)
        .then((res) => {
          setNotes(res);
          setNotesPage(res.page);
          setNotesLoading(false);
        })
        .catch((e) => {
          setNotesError(e instanceof Error ? e.message : 'No pudimos cargar esta información.');
          setNotesLoading(false);
        });
    },
    [userId],
  );

  useEffect(() => {
    if (activeTab === 'vida' && !life && !lifeLoading && !lifeError) loadLife(lifeWeek);
    if (activeTab === 'planes' && !plans && !plansLoading && !plansError) loadPlans();
    if (activeTab === 'recorrido' && !timeline && !timelineLoading && !timelineError) loadTimeline();
    if (activeTab === 'soporte' && !notes && !notesLoading && !notesError) loadNotes(1);
  }, [
    activeTab,
    life,
    lifeLoading,
    lifeError,
    lifeWeek,
    loadLife,
    plans,
    plansLoading,
    plansError,
    loadPlans,
    timeline,
    timelineLoading,
    timelineError,
    loadTimeline,
    notes,
    notesLoading,
    notesError,
    loadNotes,
  ]);

  async function handleSaveNote(e: FormEvent) {
    e.preventDefault();
    if (noteSaving) return;
    const token = getAccessToken();
    const trimmed = noteDraft.trim();
    if (!token || !trimmed) {
      setNoteSaveError('Escribe una nota antes de guardar.');
      return;
    }
    setNoteSaving(true);
    setNoteSaveError('');
    setNoteSavedNotice('');
    try {
      await createMemberNote(token, userId, trimmed);
      setNoteDraft('');
      setNoteSavedNotice('Nota interna guardada.');
      loadNotes(1);
    } catch (err) {
      // Preserve written draft on failure
      setNoteSaveError(err instanceof Error ? err.message : 'No pudimos guardar la nota.');
    } finally {
      setNoteSaving(false);
    }
  }

  async function handleConfirmPasswordReset() {
    if (resetSending) return;
    const token = getAccessToken();
    if (!token) return;
    setResetSending(true);
    setResetError('');
    setResetResult(null);
    try {
      const res = await triggerMemberPasswordReset(token, userId);
      setResetResult(res);
      setResetSheetOpen(false);
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'No pudimos procesar la solicitud.');
      setResetSheetOpen(false);
    } finally {
      setResetSending(false);
    }
  }

  const account = overview?.account;
  const summary = overview?.summary;
  const isOperatorAccount = isAdminRole(account?.role);

  return (
    <div>
      <div className={styles.dossierHead}>
        <div>
          <Link href={backHref} className={styles.breadcrumb}>
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Volver a Miembros</span>
          </Link>
          <div style={{ marginTop: 6 }}>
            {account ? (
              <AdminEmailCell email={account.email} />
            ) : (
              <h1 className="admin-page-header__title" style={{ margin: 0 }}>
                {overviewLoading ? 'Cargando ficha…' : 'Ficha de miembro'}
              </h1>
            )}
            {account ? (
              <h1 className="sr-only">{account.email}</h1>
            ) : null}
          </div>
          {account ? (
            <div className={styles.metaRow}>
              <Badge variant={isOperatorAccount ? 'admin' : 'user'}>
                {shortRoleLabel(account.role)}
              </Badge>
              <span>Alta: {formatAdminDate(account.createdAt)}</span>
              {account.subscriptionStatus ? (
                <span>Suscripción: {account.subscriptionStatus}</span>
              ) : null}
            </div>
          ) : null}
        </div>
        {account && !isOperatorAccount && activeTab !== 'soporte' ? (
          <Button variant="secondary" onClick={() => selectTab('soporte')}>
            Soporte y acceso
          </Button>
        ) : null}
      </div>

      {overviewError ? (
        <div className="admin-card" role="alert">
          <div className="admin-card__header">
            <div>
              <h2 className="admin-card__title">No pudimos cargar esta información</h2>
              <p className="admin-card__subtitle">{overviewError}</p>
            </div>
            <Button variant="secondary" onClick={() => setOverviewTick((t) => t + 1)}>
              Reintentar
            </Button>
          </div>
        </div>
      ) : null}

      <nav className={styles.tabs} role="tablist" aria-label="Secciones de la ficha">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            className={styles.tabBtn}
            aria-selected={activeTab === tab.id}
            onClick={() => selectTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* 6.1 RESUMEN */}
      {activeTab === 'resumen' ? (
        overviewLoading && !summary ? (
          <div className={styles.summaryGrid} aria-busy="true">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className={styles.skeletonCard} aria-hidden="true" />
            ))}
          </div>
        ) : summary ? (
          <div className={styles.sectionStack}>
            <div className={styles.summaryGrid}>
              <div className={styles.statBox}>
                <p className={styles.statLabel}>Fundación</p>
                <p className={styles.statValue}>
                  {summary.foundation.confirmed ? 'Completada' : 'Pendiente'}
                </p>
                <p className={styles.statSub}>
                  {summary.foundation.confirmedAt
                    ? `Confirmada el ${formatAdminDate(summary.foundation.confirmedAt)}`
                    : summary.foundation.hasDraft
                      ? 'Tiene borrador en curso'
                      : 'Aún sin comenzar'}
                </p>
              </div>
              <div className={styles.statBox}>
                <p className={styles.statLabel}>Rutina habitual</p>
                <p className={styles.statValue}>{summary.habitualActivitiesCount}</p>
                <p className={styles.statSub}>Actividades registradas</p>
              </div>
              <div className={styles.statBox}>
                <p className={styles.statLabel}>Planes personales</p>
                <p className={styles.statValue}>
                  {summary.plans.active} {summary.plans.active === 1 ? 'activo' : 'activos'}
                </p>
                <p className={styles.statSub}>
                  {summary.plans.preparing} en preparación · {summary.plans.total} en total
                </p>
              </div>
              <div className={styles.statBox}>
                <p className={styles.statLabel}>Exploración</p>
                <p className={styles.statValue}>{explorationText(summary.exploration.state)}</p>
                <p className={styles.statSub}>
                  {summary.exploration.responsesCount} respuestas registradas
                </p>
              </div>
              <div className={styles.statBox}>
                <p className={styles.statLabel}>Alertas</p>
                <p className={styles.statValue}>{summary.alertsCount}</p>
                <p className={styles.statSub}>Alertas de seguimiento</p>
              </div>
              <div className={styles.statBox}>
                <p className={styles.statLabel}>Notas internas</p>
                <p className={styles.statValue}>{summary.notesCount}</p>
                <p className={styles.statSub}>
                  {summary.weekReviewsCount} revisiones semanales cerradas
                </p>
              </div>
            </div>
          </div>
        ) : null
      ) : null}

      {/* 6.2 RUTINA Y SEMANA */}
      {activeTab === 'vida' ? (
        lifeLoading ? (
          <p className={styles.noteMeta}>Cargando rutina y semana…</p>
        ) : lifeError ? (
          <div className="admin-card" role="alert">
            <div className="admin-card__header">
              <div>
                <h2 className="admin-card__title">No pudimos cargar esta información</h2>
                <p className="admin-card__subtitle">{lifeError}</p>
              </div>
              <Button variant="secondary" onClick={() => loadLife(lifeWeek)}>
                Reintentar
              </Button>
            </div>
          </div>
        ) : life ? (
          <div className={styles.sectionStack}>
            <section className="admin-card">
              <div className="admin-card__header">
                <div>
                  <h2 className="admin-card__title">Rutina habitual (solo lectura)</h2>
                  <p className="admin-card__subtitle">
                    {life.foundation.confirmed
                      ? `Fundación confirmada el ${formatAdminDate(life.foundation.confirmedAt)}`
                      : 'Fundación todavía pendiente.'}
                  </p>
                </div>
              </div>
              {life.routine.length === 0 ? (
                <p className={styles.noteMeta} style={{ padding: '0 20px 18px' }}>
                  No hay actividades habituales guardadas en esta cuenta.
                </p>
              ) : (
                <ul className={styles.listClean} style={{ padding: '0 20px 18px' }}>
                  {life.routine.map((act) => (
                    <li key={act.id} className={styles.listItem}>
                      <div className={styles.listItemTop}>
                        <strong>{act.title}</strong>
                        <Badge variant="muted">
                          {act.territory ? TERRITORY_LABEL[act.territory] ?? act.territory : act.typeKey}
                        </Badge>
                      </div>
                      <p className={styles.noteMeta}>
                        Compromiso: {act.commitment} · Estado: {act.incorporation}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="admin-card">
              <div className="admin-card__header">
                <div>
                  <h2 className="admin-card__title">Semana del {life.week.weekStart}</h2>
                  <p className="admin-card__subtitle">
                    {life.week.applied && life.week.appliedAt
                      ? `Semana aplicada el ${formatAdminDateTime(life.week.appliedAt)}`
                      : 'Semana aún sin aplicar (se muestra sin crear ni modificar registros).'}
                  </p>
                </div>
                <div className={styles.pagerActions}>
                  <input
                    type="date"
                    aria-label="Seleccionar fecha de semana"
                    value={lifeWeek ?? life.week.weekStart}
                    onChange={(e) => {
                      const next = e.target.value || undefined;
                      setLifeWeek(next);
                      loadLife(next);
                    }}
                    style={{
                      minHeight: 44,
                      padding: '0 10px',
                      borderRadius: 10,
                      border: '1px solid rgba(255,255,255,0.16)',
                      background: 'var(--mk-surface)',
                      color: 'var(--color-text)',
                      fontSize: 16,
                    }}
                  />
                </div>
              </div>
              {life.week.sessions.length === 0 ? (
                <p className={styles.noteMeta} style={{ padding: '0 20px 18px' }}>
                  Sin sesiones guardadas para esta semana.
                </p>
              ) : (
                <ul className={styles.listClean} style={{ padding: '0 20px 18px' }}>
                  {life.week.sessions.map((s) => (
                    <li key={s.id} className={styles.listItem}>
                      <div className={styles.listItemTop}>
                        <strong>{s.title}</strong>
                        <Badge variant={s.status === 'DONE' ? 'success' : 'muted'}>
                          {STATUS_LABEL[s.status] ?? s.status}
                        </Badge>
                      </div>
                      <p className={styles.noteMeta}>
                        {s.plannedDay ?? 'Sin día asignado'}
                        {s.plannedStart ? ` · ${s.plannedStart}${s.plannedEnd ? `–${s.plannedEnd}` : ''}` : ''}
                        {s.nominalMinutes ? ` · ${s.nominalMinutes} min` : ''}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        ) : null
      ) : null}

      {/* 6.3 PLANES */}
      {activeTab === 'planes' ? (
        plansLoading ? (
          <p className={styles.noteMeta}>Cargando planes personales…</p>
        ) : plansError ? (
          <div className="admin-card" role="alert">
            <div className="admin-card__header">
              <div>
                <h2 className="admin-card__title">No pudimos cargar esta información</h2>
                <p className="admin-card__subtitle">{plansError}</p>
              </div>
              <Button variant="secondary" onClick={loadPlans}>
                Reintentar
              </Button>
            </div>
          </div>
        ) : plans ? (
          <div className={styles.sectionStack}>
            {plans.plans.length === 0 ? (
              <section className="admin-card">
                <div className="admin-card__header">
                  <div>
                    <h2 className="admin-card__title">Sin planes personales</h2>
                    <p className="admin-card__subtitle">
                      Esta cuenta todavía no ha diseñado ningún plan de cambio.
                    </p>
                  </div>
                </div>
              </section>
            ) : (
              plans.plans.map((plan) => (
                <section key={plan.id} className="admin-card">
                  <div className="admin-card__header">
                    <div>
                      <h2 className="admin-card__title">{plan.title}</h2>
                      <p className="admin-card__subtitle">
                        {plan.territory ? TERRITORY_LABEL[plan.territory] ?? plan.territory : 'Sin ámbito'}
                        {plan.reviewAt ? ` · Revisión programada: ${plan.reviewAt}` : ''}
                      </p>
                    </div>
                    <Badge variant={plan.stage === 'ACTIVE' ? 'success' : 'muted'}>
                      {STAGE_LABEL[plan.stage] ?? plan.stage}
                    </Badge>
                  </div>
                  <div style={{ padding: '0 20px 18px' }} className={styles.sectionStack}>
                    {plan.outcome ? (
                      <p className={styles.noteBody}>
                        <strong>Objetivo declarado:</strong> {plan.outcome}
                      </p>
                    ) : null}
                    {plan.criterionText ? (
                      <p className={styles.noteMeta}>Criterio: {plan.criterionText}</p>
                    ) : null}
                    {plan.actions.length > 0 ? (
                      <ul className={styles.listClean}>
                        {plan.actions.map((action) => (
                          <li key={action.id} className={styles.listItem}>
                            <div className={styles.listItemTop}>
                              <strong>{action.title}</strong>
                              <span className={styles.noteMeta}>
                                {action.occasionsPerWeek ? `${action.occasionsPerWeek}×/sem` : 'Puntual'}
                                {action.minutesPerOccasion ? ` · ${action.minutesPerOccasion} min` : ''}
                              </span>
                            </div>
                            {action.effectiveTo ? (
                              <p className={styles.noteMeta}>
                                Finalizada el {action.effectiveTo}
                                {action.endedReason ? ` · ${action.endedReason}` : ''}
                              </p>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className={styles.noteMeta}>Sin acciones registradas en este plan.</p>
                    )}
                  </div>
                </section>
              ))
            )}
          </div>
        ) : null
      ) : null}

      {/* 6.4 AUTOCONOCIMIENTO (reutiliza el recorrido diagnóstico auditado existente) */}
      {activeTab === 'autoconocimiento' ? <RecorridoScreen /> : null}

      {/* 6.5 RECORRIDO CRONOLÓGICO */}
      {activeTab === 'recorrido' ? (
        timelineLoading ? (
          <p className={styles.noteMeta}>Cargando hitos…</p>
        ) : timelineError ? (
          <div className="admin-card" role="alert">
            <div className="admin-card__header">
              <div>
                <h2 className="admin-card__title">No pudimos cargar esta información</h2>
                <p className="admin-card__subtitle">{timelineError}</p>
              </div>
              <Button variant="secondary" onClick={loadTimeline}>
                Reintentar
              </Button>
            </div>
          </div>
        ) : timeline ? (
          <section className="admin-card">
            <div className="admin-card__header">
              <div>
                <h2 className="admin-card__title">Hitos registrados</h2>
                <p className="admin-card__subtitle">
                  Eventos confirmados en orden cronológico. No incluye reflexiones privadas.
                </p>
              </div>
            </div>
            <ul className={styles.listClean} style={{ padding: '0 20px 18px' }}>
              {timeline.items.map((item) => (
                <li key={item.id} className={styles.listItem}>
                  <div className={styles.listItemTop}>
                    <strong>{item.title}</strong>
                    <span className={styles.noteMeta}>{formatAdminDateTime(item.at)}</span>
                  </div>
                  {item.detail ? <p className={styles.noteMeta}>{item.detail}</p> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null
      ) : null}

      {/* 6.6 SOPORTE (Notas internas + Recuperación de acceso) */}
      {activeTab === 'soporte' ? (
        <div className={styles.supportGrid}>
          <section className="admin-card">
            <div className="admin-card__header">
              <div>
                <h2 className="admin-card__title">Notas internas</h2>
                <p className="admin-card__subtitle">
                  Solo el equipo autorizado puede ver estas notas.
                </p>
              </div>
            </div>
            <div style={{ padding: '0 20px 18px' }} className={styles.sectionStack}>
              <form onSubmit={handleSaveNote} className={styles.sectionStack}>
                <TextAreaField
                  id="admin-internal-note"
                  label="Nueva nota"
                  placeholder="Describe la consulta o el seguimiento pendiente."
                  value={noteDraft}
                  onChange={(e) => {
                    setNoteDraft(e.target.value);
                    if (noteSaveError) setNoteSaveError('');
                  }}
                  maxLength={2000}
                  rows={3}
                />
                {noteDraft.length >= 1400 ? (
                  <p className={styles.charCount}>{noteDraft.length} / 2000</p>
                ) : null}
                {noteSaveError ? (
                  <p className="admin-alert admin-alert--error" role="alert" style={{ margin: 0 }}>
                    {noteSaveError}
                  </p>
                ) : null}
                {noteSavedNotice ? (
                  <p className={`${styles.statusBox} ${styles.statusOk}`} role="status" style={{ margin: 0 }}>
                    {noteSavedNotice}
                  </p>
                ) : null}
                <div>
                  <Button
                    type="submit"
                    variant="primary"
                    loading={noteSaving}
                    loadingLabel="Guardando nota…"
                    disabled={!noteDraft.trim() || noteSaving}
                  >
                    Guardar nota
                  </Button>
                </div>
              </form>

              {notesLoading && !notes ? (
                <p className={styles.noteMeta}>Cargando notas…</p>
              ) : notesError ? (
                <div role="alert" className={styles.sectionStack}>
                  <p className="admin-alert admin-alert--error" style={{ margin: 0 }}>
                    {notesError}
                  </p>
                  <div>
                    <Button variant="secondary" onClick={() => loadNotes(notesPage)}>
                      Reintentar
                    </Button>
                  </div>
                </div>
              ) : notes && notes.items.length === 0 ? (
                <p className={styles.noteMeta}>Todavía no hay notas internas para esta cuenta.</p>
              ) : notes ? (
                <>
                  <ul className={styles.noteTimeline}>
                    {notes.items.map((note) => (
                      <li key={note.id} className={styles.noteEntry}>
                        <div className={styles.noteEntryHead}>
                          <span className={styles.noteAuthor}>
                            <span className={`${styles.avatar} ${styles.avatarSm}`} aria-hidden="true">
                              {note.author.email.slice(0, 2).toUpperCase()}
                            </span>
                            <span>{note.author.email}</span>
                          </span>
                          <span className={styles.noteMeta}>{formatAdminDateTime(note.createdAt)}</span>
                        </div>
                        <p className={styles.noteBody}>{note.body}</p>
                      </li>
                    ))}
                  </ul>
                  {notes.totalPages > 1 ? (
                    <div className={styles.pagerActions}>
                      <Button
                        variant="secondary"
                        disabled={notesPage <= 1 || notesLoading}
                        onClick={() => loadNotes(notesPage - 1)}
                      >
                        Anterior
                      </Button>
                      <Button
                        variant="secondary"
                        disabled={notesPage >= notes.totalPages || notesLoading}
                        onClick={() => loadNotes(notesPage + 1)}
                      >
                        Siguiente
                      </Button>
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>
          </section>

          <section className="admin-card">
            <div className="admin-card__header">
              <div>
                <h2 className="admin-card__title">Recuperación de acceso</h2>
                <p className="admin-card__subtitle">
                  Envía un enlace para que el miembro pueda crear una nueva contraseña.
                </p>
              </div>
            </div>
            <div style={{ padding: '0 20px 18px' }} className={styles.sectionStack}>
              {isOperatorAccount ? (
                <p className={styles.noteMeta}>
                  Las cuentas de operadores no se recuperan desde soporte de miembros.
                </p>
              ) : (
                <>
                  <Button
                    variant="secondary"
                    block
                    onClick={() => {
                      setResetError('');
                      setResetSheetOpen(true);
                    }}
                    disabled={!account || resetSending}
                  >
                    Enviar enlace de recuperación
                  </Button>

                  {resetResult ? (
                    <div
                      role="status"
                      className={`${styles.statusBox} ${
                        resetResult.status === 'accepted'
                          ? styles.statusOk
                          : resetResult.status === 'not_configured' || resetResult.status === 'fixture_skipped'
                            ? styles.statusWarn
                            : styles.statusErr
                      }`}
                    >
                      {resetResult.message}
                    </div>
                  ) : null}

                  {resetError ? (
                    <div role="alert" className={`${styles.statusBox} ${styles.statusErr}`}>
                      {resetError}
                    </div>
                  ) : null}
                </>
              )}
            </div>
          </section>
        </div>
      ) : null}

      <BottomSheet
        open={resetSheetOpen}
        onOpenChange={setResetSheetOpen}
        title="Enviar enlace de recuperación"
        description={`Se enviará una solicitud de recuperación al correo ${account?.email ?? 'del miembro'}. El equipo nunca ve la contraseña ni el enlace.`}
        actions={
          <div className={styles.pagerActions}>
            <Button variant="ghost" onClick={() => setResetSheetOpen(false)} disabled={resetSending}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              onClick={() => void handleConfirmPasswordReset()}
              loading={resetSending}
              loadingLabel="Enviando…"
            >
              Confirmar envío
            </Button>
          </div>
        }
      >
        <p className={styles.noteMeta}>
          La contraseña actual del miembro seguirá funcionando hasta que abra el enlace y defina una nueva.
        </p>
      </BottomSheet>
    </div>
  );
}
