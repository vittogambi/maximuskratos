'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { getAccessToken } from '@/lib/auth-storage';
import { fetchMemberIntelligence, savePurposeComponent, type MemberIntelligenceView } from '@/lib/journey-api';
import { MemberPage } from './MemberPage';
import { MemberError, MemberLoading } from './MemberState';
import { useLeaveConfirm, useLeaveGuard } from '@/components/app-shell/LeaveGuard';
import { Button, ButtonLink } from '@/components/ui/Button';
import { TextAreaField } from '@/components/ui/Field';
import { MkIcon, purposeComponentIconConcept } from '@/components/ui/MkIcon';
import styles from './PurposeSheet.module.css';

type SheetRow = NonNullable<MemberIntelligenceView['purposeSheet']>[number];

const ORIGIN: Record<SheetRow['origin'], string> = {
  cuestionario: 'Ya hay respuestas del cuestionario en este espacio. No hace falta repetirlas.',
  escrito: 'Tiene una reflexión guardada por ti. Puedes revisarla o ampliarla cuando quieras.',
  sin_respuestas: 'Todavía no hay respuestas aquí. Puedes empezar por escribir qué significa para ti.',
};

const DECISIONS: Array<{ value: '' | 'KEEP' | 'CHANGE' | 'NOT_APPLY'; label: string }> = [
  { value: '', label: 'Sin decisión' },
  { value: 'KEEP', label: 'La mantengo' },
  { value: 'CHANGE', label: 'La cambio' },
  { value: 'NOT_APPLY', label: 'No aplica' },
];

const COMPONENT_META: Record<string, { question: string; apport: string }> = {
  heritage: {
    question: '¿Qué has heredado y qué te corresponde transformar?',
    apport: 'Contexto',
  },
  vision: {
    question: '¿Hacia qué vida estás construyendo?',
    apport: 'Dirección',
  },
  values: {
    question: '¿Qué principios no estás dispuesto a traicionar?',
    apport: 'Criterio',
  },
  standards: {
    question: '¿Qué comportamientos hacen visibles tus valores?',
    apport: 'Consistencia',
  },
  identity: {
    question: '¿Quién debe existir para sostener esa visión?',
    apport: 'Coherencia',
  },
  difficulties: {
    question: '¿Qué parte de ti puede deformar lo que intentas construir?',
    apport: 'Honestidad',
  },
  personality: {
    question: '¿Cómo operas cuando nadie te está midiendo?',
    apport: 'Temperamento',
  },
  ikigai: {
    question: '¿Dónde convergen capacidad, sentido y contribución?',
    apport: 'Propósito',
  },
  seal: {
    question: '¿Qué debe permanecer después de ti?',
    apport: 'Legado',
  },
  footprint: {
    question: '¿Qué debe permanecer después de ti?',
    apport: 'Legado',
  },
};

function stageTone(stage: string): 'confirmed' | 'active' | 'idle' {
  const lower = stage.toLowerCase();
  if (lower.includes('reconocid') || lower.includes('confirmad') || lower.includes('integrado')) return 'confirmed';
  if (lower.includes('sin trabajo')) return 'idle';
  return 'active';
}

function presentStageLabel(stage: string, tone: 'confirmed' | 'active' | 'idle'): string {
  if (tone === 'idle') return 'Por explorar';
  if (tone === 'active') return 'En elaboración';
  return stage;
}

export function PurposeSheet() {
  const [rows, setRows] = useState<SheetRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState<SheetRow | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const requestLeave = useLeaveConfirm();
  const savedOpen = rows?.find((row) => row.component === open) ?? null;
  const dirty = Boolean(
    open && draft && savedOpen && draft.component === savedOpen.component && (
      draft.meaning !== savedOpen.meaning
      || draft.matters !== savedOpen.matters
      || draft.change !== savedOpen.change
      || draft.link !== savedOpen.link
      || draft.evidence !== savedOpen.evidence
      || (draft.decision ?? null) !== (savedOpen.decision ?? null)
    ),
  );
  useLeaveGuard(dirty);

  const load = useCallback(() => {
    setError(null);
    const token = getAccessToken();
    if (!token) {
      setError('Inicia sesión para ver la hoja de propósito.');
      return;
    }
    fetchMemberIntelligence(token)
      .then((data) => setRows(data.purposeSheet ?? []))
      .catch(() => setError('No pudimos cargar los componentes. Inténtalo nuevamente.'));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    const token = getAccessToken();
    if (!token || !draft || saving) return;
    if (!draft.meaning.trim() || !draft.matters.trim()) {
      setStatus('Escribe qué significa y por qué importa antes de guardar.');
      return;
    }
    setSaving(true);
    setStatus(null);
    try {
      await savePurposeComponent(token, {
        component: draft.component,
        meaning: draft.meaning,
        matters: draft.matters,
        change: draft.change,
        link: draft.link,
        evidence: draft.evidence,
        decision: draft.decision ?? undefined,
      });
      setStatus('Elaboración guardada. La versión anterior sigue en el historial.');
      load();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'No pudimos guardar el componente.');
    } finally {
      setSaving(false);
    }
  };

  if (error) return <MemberError title="Hoja de propósito" message={error} onRetry={load} />;
  if (!rows) return <MemberLoading label="Cargando los componentes…" lines={3} />;

  const workedCount = rows.filter((row) => stageTone(row.stage) !== 'idle').length;

  return (
    <MemberPage title="Hoja de propósito">
      <div className={styles.stack}>
        <section className={styles.intro} aria-labelledby="hdrp-intro-title">
          <p className={styles.eyebrow}>Hoja de propósito</p>
          <h2 id="hdrp-intro-title" className={styles.introTitle}>
            Construye lo que da sentido a tu vida
          </h2>
          <p className={styles.body}>
            Nueve espacios para reflexionar sobre quién eres, qué te importa y lo que quieres construir. Empieza por el que más te interese.
          </p>

          <div className={styles.progressWrap} aria-label={`${workedCount} de ${rows.length} espacios trabajados`}>
            <div className={styles.progressHead}>
              <span className={styles.progressCount}>
                {workedCount} de {rows.length} espacios trabajados
              </span>
            </div>
            <div className={styles.segments} aria-hidden="true">
              {rows.map((row) => {
                const tone = stageTone(row.stage);
                return (
                  <span
                    key={row.component}
                    className={`${styles.segment} ${tone === 'confirmed' ? styles.segmentConfirmed : tone === 'active' ? styles.segmentActive : ''}`}
                  />
                );
              })}
            </div>
          </div>

          <div className={styles.introActions}>
            <ButtonLink variant="secondary" href="/ikigai">Abrir IKIGAI</ButtonLink>
            <ButtonLink variant="ghost" href="/proposito">Volver a tu dirección</ButtonLink>
          </div>
        </section>

        <ul className={styles.list} aria-label="Nueve componentes de propósito">
          {rows.map((row) => {
            const expanded = open === row.component;
            const current = expanded && draft?.component === row.component ? draft : row;
            const tone = stageTone(row.stage);
            const meta = COMPONENT_META[row.component];
            const hasOptionalContent = Boolean(
              current.change?.trim()
              || current.link?.trim()
              || current.evidence?.trim()
              || current.decision,
            );
            return (
              <li key={row.component} className={styles.item}>
                <button
                  type="button"
                  className={styles.open}
                  aria-expanded={expanded}
                  onClick={() => {
                    const next = () => {
                      setOpen(expanded ? null : row.component);
                      setDraft(row);
                      setStatus(null);
                    };
                    if (dirty) requestLeave(next);
                    else next();
                  }}
                >
                  <span
                    className={`${styles.itemIcon} ${tone === 'confirmed' ? styles.itemIconConfirmed : tone === 'active' ? styles.itemIconActive : ''}`}
                    aria-hidden="true"
                  >
                    <MkIcon concept={purposeComponentIconConcept(row.component)} size={18} />
                  </span>
                  <span className={styles.itemMain}>
                    <span className={styles.itemTitle}>{row.label}</span>
                    {!expanded && row.meaning?.trim() ? (
                      <span className={styles.itemPreview}>{row.meaning.trim()}</span>
                    ) : !expanded && meta?.question ? (
                      <span className={styles.body}>{meta.question}</span>
                    ) : null}
                  </span>
                  <span
                    className={`${styles.stagePill} ${tone === 'confirmed' ? styles.stageConfirmed : tone === 'active' ? styles.stageActive : styles.stageIdle}`}
                  >
                    {presentStageLabel(row.stage, tone)}
                  </span>
                  <ChevronDown
                    size={16}
                    aria-hidden="true"
                    className={`${styles.chevron} ${expanded ? styles.chevronOpen : ''}`}
                  />
                </button>

                {expanded ? (
                  <form
                    className={styles.form}
                    onSubmit={(event) => {
                      event.preventDefault();
                      void save();
                    }}
                  >
                    <p className={styles.originNote}>{ORIGIN[row.origin]}</p>
                    {row.reason.includes(' ') && row.reason !== row.stage ? (
                      <p className={styles.body}>{row.reason}</p>
                    ) : null}
                    <TextAreaField
                      label="Qué significa para ti"
                      value={current.meaning}
                      onChange={(event) => setDraft({ ...current, meaning: event.target.value })}
                    />
                    <TextAreaField
                      label="Por qué importa"
                      value={current.matters}
                      onChange={(event) => setDraft({ ...current, matters: event.target.value })}
                    />

                    <details className={styles.optionalFold} open={hasOptionalContent}>
                      <summary className={styles.optionalSummary}>
                        Profundizar y contrastar evidencia (opcional)
                      </summary>
                      <div className={styles.optionalBody}>
                        <TextAreaField
                          label="Qué cambia a partir de esto"
                          value={current.change}
                          onChange={(event) => setDraft({ ...current, change: event.target.value })}
                        />
                        <TextAreaField
                          label="Con qué lo vinculas"
                          value={current.link}
                          onChange={(event) => setDraft({ ...current, link: event.target.value })}
                        />
                        <TextAreaField
                          label="Evidencia, si quieres contrastarlo"
                          value={current.evidence}
                          onChange={(event) => setDraft({ ...current, evidence: event.target.value })}
                        />

                        <fieldset className={styles.decisionField}>
                          <legend className={styles.decisionLegend}>Decisión sobre esa evidencia</legend>
                          <div className={styles.decisionPills}>
                            {DECISIONS.map((opt) => {
                              const active = (current.decision ?? '') === opt.value;
                              return (
                                <button
                                  key={opt.value || 'none'}
                                  type="button"
                                  aria-pressed={active}
                                  className={`${styles.decisionPill} ${active ? styles.decisionPillActive : ''}`}
                                  onClick={() =>
                                    setDraft({
                                      ...current,
                                      decision: opt.value === '' ? null : opt.value,
                                    })
                                  }
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </fieldset>
                      </div>
                    </details>

                    {dirty ? <p className={styles.body}>Hay cambios sin guardar en este componente.</p> : null}
                    {status ? <p className={styles.statusBanner} role="status">{status}</p> : null}

                    <div className={styles.formActions}>
                      <Button type="submit" variant="primary" loading={saving}>
                        Guardar este componente
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => {
                          const close = () => {
                            setOpen(null);
                            setDraft(null);
                            setStatus(null);
                          };
                          if (dirty) requestLeave(close);
                          else close();
                        }}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </form>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
    </MemberPage>
  );
}
