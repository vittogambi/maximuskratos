'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BookOpen, Check, ChevronRight, Compass, Eye, Minus, Plus, Target } from 'lucide-react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import {
  apiDiagnosticDeclaredResponses,
  type DeclaredResponseItem,
  type DeclaredResponseModule,
} from '@/lib/api';
import { fetchMemberIntelligence, type MemberIntelligenceView } from '@/lib/journey-api';
import { ButtonLink } from '@/components/ui/Button';
import styles from './DiagnosticStoredScreen.module.css';

const TERRITORY_COLORS: Record<string, string> = {
  MENTALIDAD: 'var(--mk-lavender)',
  RELACIONES: 'var(--mk-rose)',
  FINANZAS: 'var(--mk-gold)',
  SALUD_FISICA: 'var(--color-success)',
};

const EXCEPTION_LABELS: Record<string, string> = {
  UNKNOWN: 'No sé',
  NOT_APPLICABLE: 'No aplica',
  DECLINED: 'No quiero responder',
};

function formatDateEs(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short', year: 'numeric' }).format(dt);
}

function isFivePointNumericScale(item: DeclaredResponseItem): number | null {
  if (item.exceptionKind || item.skipped) return null;
  if (item.options.length !== 5) return null;
  const values = item.options.map((o) => Number(o.value));
  if (values.some((n) => !Number.isInteger(n) || n < 1 || n > 5)) return null;
  const chosen = item.selectedValues[0] != null ? Number(item.selectedValues[0]) : NaN;
  if (!Number.isInteger(chosen) || chosen < 1 || chosen > 5) return null;
  return chosen;
}

/**
 * Presentation-only separation when canonical prompt text ends with inline scale anchors ("1 = ... 5 = ...").
 * Never alters stored text; returns original prompt untouched if separation is uncertain.
 */
function presentQuestionText(promptEs: string, isScale5: boolean): { question: string; inlineAnchors: string | null } {
  if (!isScale5) return { question: promptEs, inlineAnchors: null };
  const match = promptEs.match(/^([\s\S]+?[?.!])\s+(1\s*=\s*[\s\S]+5\s*=\s*[\s\S]+)$/);
  if (match && match[1].trim().length >= 12) {
    return { question: match[1].trim(), inlineAnchors: match[2].trim() };
  }
  return { question: promptEs, inlineAnchors: null };
}

/**
 * Stored-answers synthesis screen after the questionnaire completes.
 * Groups exact declared answers by original catalog module with provenance and original scale anchors.
 * Strictly separates declared answers from methodological readings (zero invented scores or insights).
 */
export function DiagnosticStoredScreen() {
  const [intel, setIntel] = useState<MemberIntelligenceView | null>(null);
  const [modules, setModules] = useState<DeclaredResponseModule[]>([]);
  const [totalDeclared, setTotalDeclared] = useState<number>(0);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    let active = true;
    Promise.all([
      fetchMemberIntelligence(token).catch(() => null),
      apiDiagnosticDeclaredResponses(token).catch(() => null),
    ]).then(([view, resp]) => {
      if (!active) return;
      if (view) setIntel(view);
      if (resp && resp.modules.length > 0) {
        setModules(resp.modules);
        setTotalDeclared(resp.totalAnswered);
        setExpanded({ [resp.modules[0].moduleSlug]: true });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const answeredTerritories = (intel?.territories ?? []).filter((t) => t.coverage.settled > 0);
  const totalSettled =
    totalDeclared > 0
      ? totalDeclared
      : answeredTerritories.reduce((sum, t) => sum + t.coverage.settled, 0);
  const alignmentVal = intel?.alignment?.general;

  function toggleModule(slug: string) {
    setExpanded((prev) => ({ ...prev, [slug]: !prev[slug] }));
  }

  return (
    <main className="dk-stage">
      <div className="dk-stage__body">
        <div className="dk-outro-body dk-outro-enter">
          <p className="dk-outro-eyebrow">AUTOCONOCIMIENTO · TUS RESPUESTAS</p>
          <h1 className="dk-outro-title">Una mirada a lo que has compartido.</h1>
          <p className="dk-outro-text">
            Tus respuestas reflejan cómo te reconoces en este momento.
          </p>

          {/* 1. Declared Responses Summary Badge */}
          {totalSettled > 0 ? (
            <section className={styles.summaryBadge} aria-label="Resumen de respuestas registradas">
              <span className={styles.summaryNum}>{totalSettled}</span>
              <div>
                <p className={styles.cardHeadline}>
                  {totalSettled === 1 ? 'Respuesta registrada' : 'Respuestas registradas'}
                </p>
                <p className={styles.cardSub}>
                  {answeredTerritories.length === 1
                    ? `Exploración de ${answeredTerritories[0].label}`
                    : answeredTerritories.length > 1
                      ? answeredTerritories.map((t) => t.label).join(', ')
                      : 'Guardadas en tu perfil'}
                </p>
              </div>
              <Check size={20} color="#9c9ee6" aria-hidden="true" />
            </section>
          ) : null}

          {answeredTerritories.length > 0 ? (
            <section className={styles.card} aria-label="Cobertura por ámbito">
              <p className={styles.cardEyebrow}>Procedencia por ámbito</p>
              <ul className={styles.territoryList}>
                {answeredTerritories.map((row) => {
                  const color = TERRITORY_COLORS[row.territory.toUpperCase()] ?? '#ddb878';
                  return (
                    <li key={row.territory} className={styles.territoryRow}>
                      <span className={styles.territoryDot} style={{ background: color }} aria-hidden="true" />
                      <span className={styles.territoryName}>{row.label}</span>
                      <span className={styles.territoryCount}>
                        {row.coverage.settled} de {row.coverage.required}
                      </span>
                      <Link href={`/ambito/${row.territory}`} className={styles.originLink}>
                        Ver ámbito →
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {/* 2. Exact Declared Responses Grouped by Original Catalog Module */}
          {modules.length > 0 ? (
            <section aria-label="Tus respuestas por módulo">
              <h2 className={styles.moduleSectionHead}>Tus respuestas por módulo</h2>
              {modules.map((mod) => {
                const isOpen = Boolean(expanded[mod.moduleSlug]);
                return (
                  <div key={mod.moduleSlug} className={styles.moduleCard}>
                    <button
                      type="button"
                      className={styles.moduleToggle}
                      aria-expanded={isOpen}
                      onClick={() => toggleModule(mod.moduleSlug)}
                    >
                      <span className={styles.moduleTitle}>{mod.moduleTitle}</span>
                      <span className={styles.moduleMeta}>
                        <span>
                          {mod.items.length === 1 ? '1 pregunta' : `${mod.items.length} preguntas`}
                        </span>
                        {isOpen ? (
                          <Minus size={16} color="#ddb878" aria-hidden="true" />
                        ) : (
                          <Plus size={16} color="#ddb878" aria-hidden="true" />
                        )}
                      </span>
                    </button>

                    {isOpen ? (
                      <div className={styles.moduleBody}>
                        {mod.items.map((item) => {
                          const scaleVal = isFivePointNumericScale(item);
                          const presented = presentQuestionText(item.promptEs, scaleVal != null);
                          return (
                            <article key={item.questionId} className={styles.itemCard}>
                              <p className={styles.itemPrompt}>{presented.question}</p>

                              {item.exceptionKind ? (
                                <span className={styles.exceptionBadge}>
                                  Excepción declarada: {EXCEPTION_LABELS[item.exceptionKind] ?? item.exceptionKind}
                                </span>
                              ) : item.skipped ? (
                                <span className={styles.exceptionBadge}>Sin respuesta registrada</span>
                              ) : scaleVal != null ? (
                                <>
                                  <div
                                    className={styles.scaleRow}
                                    role="img"
                                    aria-label={`Escala 1 a 5 en lectura, tu respuesta declarada es ${scaleVal}`}
                                  >
                                    {[1, 2, 3, 4, 5].map((n) => (
                                      <span
                                        key={n}
                                        className={`${styles.scaleCell} ${n === scaleVal ? styles.scaleCellActive : ''}`}
                                      >
                                        {n}
                                      </span>
                                    ))}
                                  </div>
                                  <p className={styles.itemMeta}>
                                    Tu respuesta declarada: {scaleVal} de 5
                                    {item.answeredAt ? `, el ${formatDateEs(item.answeredAt)}` : ''}
                                    {item.revision > 1 ? ' (actualizada)' : ''}
                                  </p>
                                  <details className={styles.scaleDetails}>
                                    <summary>Significado de la escala +</summary>
                                    {presented.inlineAnchors ? (
                                      <p className={styles.itemMeta} style={{ marginTop: 6 }}>
                                        {presented.inlineAnchors}
                                      </p>
                                    ) : null}
                                    <ul className={styles.anchorList}>
                                      {item.options.map((opt) => (
                                        <li key={opt.id}>
                                          <strong>{opt.value}</strong>
                                          <span>{opt.label}</span>
                                        </li>
                                      ))}
                                    </ul>
                                  </details>
                                </>
                              ) : item.selectedLabels.length > 0 ? (
                                <>
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                    {item.selectedLabels.map((lbl, i) => (
                                      <span key={`${item.questionId}-opt-${i}`} className={styles.answerChip}>
                                        {lbl}
                                      </span>
                                    ))}
                                  </div>
                                  {item.freeText ? (
                                    <p className={styles.answerQuote}>«{item.freeText}»</p>
                                  ) : null}
                                  <p className={styles.itemMeta}>
                                    Respuesta registrada el {formatDateEs(item.answeredAt)}
                                    {item.revision > 1 ? ' (actualizada)' : ''}
                                  </p>
                                </>
                              ) : item.freeText ? (
                                <>
                                  <p className={styles.answerQuote}>«{item.freeText}»</p>
                                  <p className={styles.itemMeta}>
                                    Escrito por ti el {formatDateEs(item.answeredAt)}
                                  </p>
                                </>
                              ) : (
                                <span className={styles.exceptionBadge}>Sin respuesta registrada</span>
                              )}
                            </article>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </section>
          ) : null}

          {/* 3. Calculated Methodological Reading vs Honest Empty State */}
          <section className={styles.card} aria-label="Tu lectura integral">
            <p className={styles.cardEyebrowGold}>Tu lectura integral</p>
            {alignmentVal != null ? (
              <>
                <p className={styles.cardHeadline}>Alineación general: {Math.round(alignmentVal)} de 100</p>
                <p className={styles.cardSub}>
                  Emitida con tus respuestas registradas en tu lectura general. No es un diagnóstico clínico ni una etiqueta permanente.
                </p>
              </>
            ) : (
              <>
                <p className={styles.cardHeadline}>Lectura integral aún no disponible</p>
                <p className={styles.cardSub}>
                  Podrás consultar lo que has respondido en este módulo o en tu Perfil Maestro aunque no completes otros ámbitos.
                </p>
              </>
            )}
          </section>

          {/* 4. Next Connections */}
          <div className={styles.linksBox}>
            {answeredTerritories[0] ? (
              <Link href={`/ambito/${answeredTerritories[0].territory}`} className={styles.linkRow}>
                <span className={styles.linkIcon} style={{ background: 'rgba(171, 165, 228, 0.14)', color: 'var(--mk-lavender)' }}>
                  <BookOpen size={18} aria-hidden="true" />
                </span>
                <span>
                  <strong className={styles.linkTitle}>Volver a {answeredTerritories[0].label}</strong>
                  <small className={styles.linkHint}>Ver este ámbito con tus respuestas y planes.</small>
                </span>
                <ChevronRight size={16} color="var(--color-text-secondary)" aria-hidden="true" />
              </Link>
            ) : null}

            <Link href="/perfil" className={`${styles.linkRow} ${answeredTerritories[0] ? styles.linkRowBorder : ''}`}>
              <span className={styles.linkIcon} style={{ background: 'rgba(171, 165, 228, 0.14)', color: 'var(--mk-lavender)' }}>
                <Eye size={18} aria-hidden="true" />
              </span>
              <span>
                <strong className={styles.linkTitle}>Ir a mi Perfil Maestro</strong>
                <small className={styles.linkHint}>Reúne lo que conoces sobre ti en un solo lugar.</small>
              </span>
              <ChevronRight size={16} color="var(--color-text-secondary)" aria-hidden="true" />
            </Link>

            <Link href="/proposito" className={`${styles.linkRow} ${styles.linkRowBorder}`}>
              <span className={styles.linkIcon} style={{ background: 'rgba(217, 184, 123, 0.14)', color: 'var(--mk-gold)' }}>
                <Compass size={18} aria-hidden="true" />
              </span>
              <span>
                <strong className={styles.linkTitle}>Mi dirección</strong>
                <small className={styles.linkHint}>Escribe hacia dónde orientas tus decisiones.</small>
              </span>
              <ChevronRight size={16} color="var(--color-text-secondary)" aria-hidden="true" />
            </Link>

            <Link
              href={answeredTerritories.length === 1 ? `/disenar?territorio=${answeredTerritories[0].territory}` : '/disenar'}
              className={`${styles.linkRow} ${styles.linkRowBorder}`}
            >
              <span className={styles.linkIcon} style={{ background: 'rgba(128, 197, 165, 0.14)', color: 'var(--color-success)' }}>
                <Target size={18} aria-hidden="true" />
              </span>
              <span>
                <strong className={styles.linkTitle}>Diseñar un cambio</strong>
                <small className={styles.linkHint}>Si ya sabes qué quieres trabajar, arma un plan concreto.</small>
              </span>
              <ChevronRight size={16} color="var(--color-text-secondary)" aria-hidden="true" />
            </Link>
          </div>

          <div className={styles.actions} style={{ marginTop: 18 }}>
            <ButtonLink href="/perfil" variant="primary" size="lg" block>
              Ir a mi Perfil Maestro
            </ButtonLink>
          </div>
        </div>
      </div>
    </main>
  );
}
