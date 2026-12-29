'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ChevronLeft, Edit3, Plus, Target } from 'lucide-react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { fetchMemberIntelligence, savePurposeComponent, type MemberIntelligenceView } from '@/lib/journey-api';
import { writeDirectionExploreHandoff } from '@/lib/direction-explore-handoff';
import { MemberPage } from '@/components/member/MemberPage';
import { MemberError, MemberLoading } from '@/components/member/MemberState';
import { useLeaveConfirm, useLeaveGuard } from '@/components/app-shell/LeaveGuard';
import { Button, ButtonLink } from '@/components/ui/Button';
import { TextAreaField } from '@/components/ui/Field';
import { MkIcon, purposeComponentIconConcept } from '@/components/ui/MkIcon';
import styles from './PurposeSheet.module.css';

type SheetRow = NonNullable<MemberIntelligenceView['purposeSheet']>[number];

const ORIGIN: Record<SheetRow['origin'], string> = {
  cuestionario: 'Ya hay respuestas del cuestionario en este espacio. No hace falta repetirlas.',
  escrito: 'Reflexión guardada por ti. Puedes revisarla o profundizar cuando quieras.',
  sin_respuestas: 'Todavía no has escrito aquí. Empieza por lo que reconoces hoy.',
};

const DECISIONS: Array<{ value: '' | 'KEEP' | 'CHANGE' | 'NOT_APPLY'; label: string }> = [
  { value: '', label: 'Sin decisión' },
  { value: 'KEEP', label: 'La mantengo' },
  { value: 'CHANGE', label: 'La cambio' },
  { value: 'NOT_APPLY', label: 'No aplica' },
];

const DECISION_TEXT: Record<string, string> = {
  KEEP: 'La mantengo',
  CHANGE: 'La cambio',
  NOT_APPLY: 'No aplica',
};

const COMPONENT_META: Record<string, { question: string; headline: string }> = {
  heritage: {
    question: '¿Qué has heredado y qué te corresponde transformar?',
    headline: 'Reconoce lo que forma parte de tu historia.',
  },
  vision: {
    question: '¿Hacia qué vida estás construyendo?',
    headline: 'Mira el horizonte que quieres habitar.',
  },
  values: {
    question: '¿Qué principios no estás dispuesto a traicionar?',
    headline: 'Nombra lo que sostiene tus decisiones.',
  },
  standards: {
    question: '¿Qué comportamientos hacen visibles tus valores?',
    headline: 'Define la coherencia en lo cotidiano.',
  },
  identity: {
    question: '¿Quién debe existir para sostener esa visión?',
    headline: 'Reconoce el carácter que quieres cultivar.',
  },
  difficulties: {
    question: '¿Qué parte de ti puede deformar lo que intentas construir?',
    headline: 'Observa tus obstáculos y recursos con honestidad.',
  },
  personality: {
    question: '¿Cómo operas cuando nadie te está midiendo?',
    headline: 'Comprende tu temperamento natural.',
  },
  ikigai: {
    question: '¿Dónde convergen capacidad, sentido y contribución?',
    headline: 'Conecta lo que importa con lo que aportas.',
  },
  seal: {
    question: '¿Qué debe permanecer después de ti?',
    headline: 'Imagina la huella que quieres dejar.',
  },
  footprint: {
    question: '¿Qué debe permanecer después de ti?',
    headline: 'Imagina la huella que quieres dejar.',
  },
};

function metaForComponent(raw: string): { question: string; headline: string } | undefined {
  const k = raw.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (COMPONENT_META[k]) return COMPONENT_META[k];
  if (k.includes('origen') || k.includes('linaje')) return COMPONENT_META.heritage;
  if (k.includes('valor')) return COMPONENT_META.values;
  if (k.includes('estandar')) return COMPONENT_META.standards;
  if (k.includes('identi')) return COMPONENT_META.identity;
  if (k.includes('dificult') || k.includes('recurso')) return COMPONENT_META.difficulties;
  if (k.includes('personal')) return COMPONENT_META.personality;
  if (k.includes('huella')) return COMPONENT_META.seal;
  return undefined;
}

function hasSavedReflection(row: SheetRow): boolean {
  return Boolean(row.meaning?.trim());
}

function stageTone(stage: string, row: SheetRow): 'confirmed' | 'active' | 'idle' {
  const lower = stage.toLowerCase();
  if (lower.includes('reconocid') || lower.includes('confirmad') || lower.includes('integrado')) return 'confirmed';
  if (hasSavedReflection(row)) return 'active';
  if (lower.includes('sin trabajo')) return 'idle';
  return 'active';
}

function presentStageLabel(stage: string, tone: 'confirmed' | 'active' | 'idle', row: SheetRow): string {
  if (hasSavedReflection(row)) return tone === 'confirmed' ? stage : 'Reflexión guardada';
  if (tone === 'idle') return 'Por explorar';
  return 'En elaboración';
}

export function PurposeSheet() {
  const router = useRouter();
  const [rows, setRows] = useState<SheetRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<SheetRow | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [reloadPending, setReloadPending] = useState(false);
  const lastOpenedKeyRef = useRef<string | null>(null);
  const tileRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const saveGen = useRef(0);
  const selectedKeyRef = useRef<string | null>(null);
  const requestLeave = useLeaveConfirm();
  selectedKeyRef.current = selectedKey;

  useEffect(() => {
    if (!status) return;
    const timer = window.setTimeout(() => setStatus(null), 4500);
    return () => window.clearTimeout(timer);
  }, [status]);

  const savedSelected = rows?.find((row) => row.component === selectedKey) ?? null;
  const dirty = Boolean(
    editing &&
      selectedKey &&
      draft &&
      savedSelected &&
      draft.component === savedSelected.component &&
      (draft.meaning !== savedSelected.meaning ||
        draft.matters !== savedSelected.matters ||
        draft.change !== savedSelected.change ||
        draft.link !== savedSelected.link ||
        draft.evidence !== savedSelected.evidence ||
        (draft.decision ?? null) !== (savedSelected.decision ?? null)),
  );
  useLeaveGuard(dirty);

  const load = useCallback(() => {
    setError(null);
    const token = getAccessToken();
    if (!token) {
      setError('Inicia sesión para ver tu hoja de propósito.');
      return;
    }
    fetchMemberIntelligence(token)
      .then((data) => {
        setRows(data.purposeSheet ?? []);
        setReloadPending(false);
      })
      .catch(() => setError('No pudimos cargar los componentes. Inténtalo nuevamente.'));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function openComponent(row: SheetRow) {
    const enter = () => {
      lastOpenedKeyRef.current = row.component;
      setSelectedKey(row.component);
      setDraft({ ...row });
      // Read-first mode when content already exists; edit directly only when unexplored
      setEditing(!hasSavedReflection(row));
      setStatus(null);
    };
    if (dirty) requestLeave(enter);
    else enter();
  }

  function backToMap() {
    const leave = () => {
      const returnKey = lastOpenedKeyRef.current;
      setSelectedKey(null);
      setEditing(false);
      setDraft(null);
      setStatus(null);
      if (returnKey) {
        requestAnimationFrame(() => {
          tileRefs.current.get(returnKey)?.focus();
        });
      }
    };
    if (dirty) requestLeave(leave);
    else leave();
  }

  const save = async () => {
    const token = getAccessToken();
    if (!token || !draft || saving) return;
    if (!draft.meaning.trim() || !draft.matters.trim()) {
      setStatus('Escribe qué significa para ti y por qué importa antes de guardar.');
      return;
    }
    setSaving(true);
    setStatus(null);
    const component = draft.component;
    const confirmed = { ...draft };
    const gen = ++saveGen.current;
    try {
      await savePurposeComponent(token, {
        component,
        meaning: confirmed.meaning,
        matters: confirmed.matters,
        change: confirmed.change,
        link: confirmed.link,
        evidence: confirmed.evidence,
        decision: confirmed.decision ?? undefined,
      });
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'No pudimos guardar el componente.');
      setSaving(false);
      return;
    }
    setRows((current) =>
      (current ?? []).map((row) => (row.component === component ? { ...row, ...confirmed, origin: 'escrito' } : row)),
    );
    if (selectedKeyRef.current === component) {
      setDraft({ ...confirmed, origin: 'escrito' });
      setEditing(false);
    }
    setStatus('Reflexión guardada.');
    try {
      const refreshed = await fetchMemberIntelligence(token);
      if (gen !== saveGen.current) return;
      const nextRows = refreshed.purposeSheet ?? [];
      setRows(nextRows);
      setReloadPending(false);
      if (selectedKeyRef.current === component) {
        const updatedRow = nextRows.find((row) => row.component === component);
        if (updatedRow) setDraft({ ...updatedRow });
      }
    } catch {
      if (gen !== saveGen.current) return;
      setReloadPending(true);
      setStatus('Reflexión guardada. La actualización de la hoja quedó pendiente.');
    } finally {
      setSaving(false);
    }
  };

  const retryReload = () => {
    const token = getAccessToken();
    if (!token) return;
    fetchMemberIntelligence(token)
      .then((data) => {
        setRows(data.purposeSheet ?? []);
        setReloadPending(false);
        setStatus('Reflexión guardada.');
        const current = selectedKeyRef.current;
        if (!current) return;
        const updated = (data.purposeSheet ?? []).find((row) => row.component === current);
        if (updated) setDraft({ ...updated });
      })
      .catch(() => {
        setReloadPending(true);
        setStatus('Reflexión guardada. La actualización de la hoja quedó pendiente.');
      });
  };

  function handleDesignFromComponent(row: SheetRow) {
    const meta = metaForComponent(row.component);
    writeDirectionExploreHandoff({
      statement: row.meaning.trim(),
      desiredChange: row.change?.trim() || row.matters?.trim() || null,
      sourceKind: 'PURPOSE',
      sourceLabel: `${row.label}, tu reflexión personal`,
      sourceHref: '/proposito/hoja',
      sourceExcerpt: row.meaning.trim(),
      origin: { kind: 'PURPOSE_COMPONENT', sourceId: row.component },
    }, 'DESIGN');
    router.push('/disenar');
  }

  if (error) return <MemberError title="Mi hoja de propósito" message={error} onRetry={load} />;
  if (!rows) return <MemberLoading label="Cargando tus perspectivas…" lines={3} />;

  const workedRows = rows.filter((row) => hasSavedReflection(row));

  // ─── DEDICATED COMPONENT STUDIO (READ-FIRST OR EDIT) ───
  if (selectedKey && savedSelected && draft) {
    const idx = rows.findIndex((r) => r.component === selectedKey);
    const num = String(idx + 1).padStart(2, '0');
    const meta = metaForComponent(savedSelected.component);
    const isWorked = hasSavedReflection(savedSelected);
    const hasOptionalContent = Boolean(
      draft.change?.trim() || draft.link?.trim() || draft.evidence?.trim() || draft.decision,
    );

    return (
        <MemberPage
          back={
            <Button variant="ghost" onClick={backToMap} style={{ marginInlineStart: -12 }}>
              <ChevronLeft size={18} aria-hidden="true" />
              Mi hoja de propósito
            </Button>
          }
          eyebrow={`${num} / ${savedSelected.label.toUpperCase()}`}
          title={meta?.headline ?? savedSelected.label}
          intro={meta?.question ?? ORIGIN[savedSelected.origin]}
        >
          <div className={styles.detailLayout}>
            {/* Desktop quick-navigation rail across all 9 perspectives */}
            <nav className={styles.rail} aria-label="Nueve perspectivas">
              {rows.map((r, rIdx) => {
                const active = r.component === selectedKey;
                const saved = hasSavedReflection(r);
                return (
                  <button
                    key={r.component}
                    type="button"
                    className={`${styles.railBtn} ${active ? styles.railBtnActive : ''}`}
                    onClick={() => openComponent(r)}
                  >
                    <span>
                      {String(rIdx + 1).padStart(2, '0')} · {r.label}
                    </span>
                    {saved ? <Check size={14} color="#7ac99c" aria-hidden="true" /> : null}
                  </button>
                );
              })}
            </nav>

            <article className={styles.detailCard}>
                <div className={styles.detailHero}>
                  <span className={isWorked || editing ? styles.componentIconActive : styles.componentIcon}>
                    <MkIcon concept={purposeComponentIconConcept(savedSelected.component)} size={46} />
                  </span>
                  <p className={styles.detailPrompt}>{ORIGIN[savedSelected.origin]}</p>
                </div>

                {status ? (
                  <p className={styles.statusBanner} role="status">
                    {status}
                  </p>
                ) : null}
                {reloadPending ? (
                  <Button variant="secondary" onClick={retryReload}>
                    Reintentar actualización
                  </Button>
                ) : null}

                {!editing && isWorked ? (
                  <>
                    <div className={styles.readBlock}>
                      <div>
                        <p className={styles.readLabel}>Qué significa para ti</p>
                        <p className={styles.readQuote}>«{savedSelected.meaning.trim()}»</p>
                      </div>

                      {savedSelected.matters?.trim() ? (
                        <div>
                          <p className={styles.readLabel}>Por qué importa</p>
                          <p className={styles.readBody}>{savedSelected.matters.trim()}</p>
                        </div>
                      ) : null}

                      {savedSelected.change?.trim() ? (
                        <div>
                          <p className={styles.readLabel}>Qué cambia a partir de esto</p>
                          <p className={styles.readBody}>{savedSelected.change.trim()}</p>
                        </div>
                      ) : null}

                      {savedSelected.link?.trim() ? (
                        <div>
                          <p className={styles.readLabel}>Con qué lo vinculas</p>
                          <p className={styles.readBody}>{savedSelected.link.trim()}</p>
                        </div>
                      ) : null}

                      {savedSelected.evidence?.trim() ? (
                        <div>
                          <p className={styles.readLabel}>Evidencia contrastada</p>
                          <p className={styles.readBody}>{savedSelected.evidence.trim()}</p>
                        </div>
                      ) : null}

                      {savedSelected.decision && DECISION_TEXT[savedSelected.decision] ? (
                        <div>
                          <p className={styles.readLabel}>Decisión</p>
                          <p className={styles.readBody}>{DECISION_TEXT[savedSelected.decision]}</p>
                        </div>
                      ) : null}

                      <p className={styles.readMeta}>
                        Escrito por ti · {savedSelected.label}
                      </p>
                    </div>

                    <div className={styles.formActions}>
                      <Button
                        variant="primary"
                        onClick={() => {
                          setDraft({ ...savedSelected });
                          setEditing(true);
                          setStatus(null);
                        }}
                      >
                        <Edit3 size={15} aria-hidden="true" />
                        Editar mi reflexión
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => handleDesignFromComponent(savedSelected)}
                      >
                        <Target size={15} aria-hidden="true" />
                        Diseñar un cambio desde esto
                      </Button>
                      {savedSelected.component === 'ikigai' ? (
                        <ButtonLink variant="ghost" href="/ikigai/empezar">
                          Explorar mi IKIGAI
                        </ButtonLink>
                      ) : null}
                    </div>
                  </>
                ) : (
                  <form
                    className={styles.form}
                    onSubmit={(event) => {
                      event.preventDefault();
                      void save();
                    }}
                  >
                    <TextAreaField
                      label="¿Qué significa para ti?"
                      rows={4}
                      value={draft.meaning}
                      onChange={(event) => setDraft({ ...draft, meaning: event.target.value })}
                    />
                    <TextAreaField
                      label="¿Por qué importa?"
                      rows={4}
                      value={draft.matters}
                      onChange={(event) => setDraft({ ...draft, matters: event.target.value })}
                    />

                    <details className={styles.optionalFold} open={hasOptionalContent}>
                      <summary className={styles.optionalSummary}>
                        <span>Profundizar y contrastar evidencia</span>
                        <Plus size={16} aria-hidden="true" />
                      </summary>
                      <div className={styles.optionalBody}>
                        <TextAreaField
                          label="Qué cambia a partir de esto"
                          value={draft.change}
                          onChange={(event) => setDraft({ ...draft, change: event.target.value })}
                        />
                        <TextAreaField
                          label="Con qué lo vinculas"
                          value={draft.link}
                          onChange={(event) => setDraft({ ...draft, link: event.target.value })}
                        />
                        <TextAreaField
                          label="Evidencia, si quieres contrastarlo"
                          value={draft.evidence}
                          onChange={(event) => setDraft({ ...draft, evidence: event.target.value })}
                        />

                        <fieldset className={styles.decisionField}>
                          <legend className={styles.decisionLegend}>Decisión sobre esa evidencia</legend>
                          <div className={styles.decisionPills}>
                            {DECISIONS.map((opt) => {
                              const active = (draft.decision ?? '') === opt.value;
                              return (
                                <button
                                  key={opt.value || 'none'}
                                  type="button"
                                  aria-pressed={active}
                                  className={`${styles.decisionPill} ${active ? styles.decisionPillActive : ''}`}
                                  onClick={() =>
                                    setDraft({
                                      ...draft,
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

                    {dirty ? <p className={styles.originNote}>Tienes cambios sin guardar.</p> : null}

                    <div className={styles.formActions}>
                      <Button type="submit" variant="primary" size="lg" loading={saving} loadingLabel="Guardando…">
                        Guardar mi reflexión
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => {
                          if (isWorked) {
                            const cancelEdit = () => {
                              setDraft({ ...savedSelected });
                              setEditing(false);
                              setStatus(null);
                            };
                            if (dirty) requestLeave(cancelEdit);
                            else cancelEdit();
                          } else {
                            backToMap();
                          }
                        }}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </form>
                )}
              </article>
          </div>
        </MemberPage>
    );
  }

  // ─── PERSONAL EXPLORATION MAP (9 CANONICAL PERSPECTIVES) ───
  return (
      <MemberPage
        eyebrow="MI HOJA DE PROPÓSITO"
        title="Hoja de propósito"
        intro="Explora los nueve componentes en el orden que prefieras."
      >
        <div className={styles.studioWrap}>
          {reloadPending ? (
            <Button variant="secondary" onClick={retryReload}>
              Reintentar actualización
            </Button>
          ) : null}
          <div className={styles.summaryRow}>
            {workedRows.length > 0 ? (
              <p className={styles.summaryNote}>
                {workedRows.length === 1
                  ? '1 de 9 perspectivas con reflexión guardada.'
                  : `${workedRows.length} de ${rows.length} perspectivas con reflexión guardada.`}
              </p>
            ) : null}
            <div className={styles.summaryActions}>
              <ButtonLink variant="secondary" href="/ikigai/empezar">
                Explorar mi IKIGAI
              </ButtonLink>
              <ButtonLink variant="ghost" href="/proposito">
                Volver a mi dirección
              </ButtonLink>
            </div>
          </div>

          <ul className={styles.mapGrid} aria-label="Nueve perspectivas de propósito">
            {rows.map((row, idx) => {
              const num = String(idx + 1).padStart(2, '0');
              const worked = hasSavedReflection(row);
              const tone = stageTone(row.stage, row);
              return (
                <li key={row.component}>
                  <button
                    ref={(el) => {
                      if (el) tileRefs.current.set(row.component, el);
                      else tileRefs.current.delete(row.component);
                    }}
                    type="button"
                    className={`${styles.tile} ${worked ? styles.tileWorked : ''}`}
                    onClick={() => openComponent(row)}
                  >
                    <span className={styles.tileTop}>
                      <span className={styles.tileNum}>{num}</span>
                      {worked ? (
                        <span className={styles.tileCheck} aria-label="Reflexión guardada">
                          <Check size={13} strokeWidth={2.5} aria-hidden="true" />
                        </span>
                      ) : null}
                    </span>
                    <span className={worked ? styles.componentIconActive : styles.componentIcon}>
                      <MkIcon concept={purposeComponentIconConcept(row.component)} size={34} />
                    </span>
                    <span className={styles.tileTitle}>{row.label}</span>
                    <span className={`${styles.tileStatus} ${worked ? styles.tileStatusWorked : ''}`}>
                      {presentStageLabel(row.stage, tone, row)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </MemberPage>
  );
}
