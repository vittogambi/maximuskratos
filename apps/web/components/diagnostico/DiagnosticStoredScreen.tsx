'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, ChevronRight, Compass, Eye } from 'lucide-react';
import { getAccessToken } from '@/lib/auth-storage';
import { fetchMemberIntelligence, type MemberIntelligenceView } from '@/lib/journey-api';
import { fetchDesignContext, type Reading } from '@/lib/intervention-api';
import { ButtonLink } from '@/components/ui/Button';
import styles from './DiagnosticStoredScreen.module.css';

const TERRITORY_COLORS: Record<string, string> = {
  MENTALIDAD: '#9c9ee6',
  RELACIONES: '#d592a9',
  FINANZAS: '#ddb878',
  SALUD_FISICA: '#7ac99c',
};

const TERRITORY_SLUGS: Record<string, string> = {
  MENTALIDAD: 'mentalidad',
  RELACIONES: 'relaciones',
  FINANZAS: 'finanzas',
  SALUD_FISICA: 'salud_fisica',
};

function parseDeclared(declared: string): {
  question: string | null;
  scaleValue: number | null;
  answerText: string;
} {
  const scale = declared.match(/^En «(.+)» marcaste (\d) de 5\.?$/);
  if (scale) {
    return {
      question: scale[1],
      scaleValue: Number(scale[2]),
      answerText: `Tu respuesta: ${scale[2]} de 5. No es una calificación psicológica.`,
    };
  }
  const choice = declared.match(/^A «(.+)» respondiste «([^»]+)»\.?$/);
  if (choice) {
    return {
      question: choice[1],
      scaleValue: null,
      answerText: `Respondiste: «${choice[2]}».`,
    };
  }
  return { question: null, scaleValue: null, answerText: declared };
}

/** Stored-answers synthesis screen after the questionnaire completes. Distinguishes declared answers from calculated readings. */
export function DiagnosticStoredScreen() {
  const [intel, setIntel] = useState<MemberIntelligenceView | null>(null);
  const [declaredReadings, setDeclaredReadings] = useState<
    Array<{ territory: string; label: string; readings: Reading[] }>
  >([]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    let active = true;
    fetchMemberIntelligence(token)
      .then(async (view) => {
        if (!active) return;
        setIntel(view);
        const answered = (view.territories ?? []).filter((t) => t.coverage.settled > 0);
        const loaded = await Promise.all(
          answered.map(async (row) => {
            const slug = TERRITORY_SLUGS[row.territory.toUpperCase()];
            if (!slug) return { territory: row.territory, label: row.label, readings: [] as Reading[] };
            try {
              const ctx = await fetchDesignContext(token, slug);
              return { territory: row.territory, label: row.label, readings: ctx.readings ?? [] };
            } catch {
              return { territory: row.territory, label: row.label, readings: [] as Reading[] };
            }
          }),
        );
        if (active) setDeclaredReadings(loaded.filter((item) => item.readings.length > 0));
      })
      .catch(() => {
        // Remains usable even without summary hydration
      });
    return () => {
      active = false;
    };
  }, []);

  const answeredTerritories = (intel?.territories ?? []).filter((t) => t.coverage.settled > 0);
  const totalSettled = answeredTerritories.reduce((sum, t) => sum + t.coverage.settled, 0);
  const alignmentVal = intel?.alignment?.general;

  return (
    <main className="dk-stage">
      <div className="dk-stage__body">
        <div className="dk-outro-body dk-outro-enter">
          <p className="dk-outro-eyebrow">AUTOCONOCIMIENTO</p>
          <h1 className="dk-outro-title">Lo que has compartido.</h1>
          <p className="dk-outro-text">
            Consulta tus respuestas declaradas; una lectura integral requiere la evidencia definida por la metodología.
          </p>

          {/* 1. Declared Responses Count & Territory Origin */}
          <section className={styles.card} aria-label="Respuestas declaradas">
            <p className={styles.cardEyebrow}>Respuestas declaradas</p>
            {answeredTerritories.length > 0 ? (
              <>
                <p className={styles.cardHeadline}>
                  {totalSettled === 1
                    ? '1 respuesta registrada en tu perfil.'
                    : `${totalSettled} respuestas registradas en tu perfil.`}
                </p>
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
                          Consultar respuestas →
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <p className={styles.cardSub}>
                Tus respuestas quedaron guardadas en tu cuenta. Si marcaste alguna excepción, puedes revisarla en el ámbito correspondiente.
              </p>
            )}
          </section>

          {/* 2. Real Declared Answers Preview (exact question & chosen value — zero invented profiles) */}
          {declaredReadings.length > 0 ? (
            <section className={styles.card} aria-label="Detalle de tus respuestas declaradas">
              <p className={styles.cardEyebrow}>Tus respuestas registradas</p>
              <div style={{ display: 'grid', gap: '12px' }}>
                {declaredReadings.flatMap((group) =>
                  group.readings.slice(0, 4).flatMap((reading) =>
                    reading.declared.slice(0, 2).map((declaredLine, idx) => {
                      const parsed = parseDeclared(declaredLine);
                      return (
                        <article
                          key={`${group.territory}-${reading.id}-${idx}`}
                        style={{
                          display: 'grid',
                          gap: '8px',
                          padding: '12px',
                          borderRadius: '13px',
                          border: '1px solid rgba(255,255,255,0.07)',
                          background: 'rgba(255,255,255,0.025)',
                        }}
                      >
                        <span
                          style={{
                            fontSize: '10.5px',
                            letterSpacing: '0.09em',
                            textTransform: 'uppercase',
                            fontWeight: 700,
                            color: TERRITORY_COLORS[group.territory.toUpperCase()] ?? '#9c9ee6',
                          }}
                        >
                          {group.label}
                        </span>
                        {parsed.question ? (
                          <strong style={{ fontSize: '14.5px', lineHeight: 1.38, color: '#f3f1ed' }}>
                            {parsed.question}
                          </strong>
                        ) : null}
                        {parsed.scaleValue != null ? (
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: '6px' }} aria-label={`Escala 1 a 5, marcaste ${parsed.scaleValue}`}>
                            {[1, 2, 3, 4, 5].map((n) => {
                              const picked = n === parsed.scaleValue;
                              return (
                                <span
                                  key={n}
                                  style={{
                                    display: 'grid',
                                    placeItems: 'center',
                                    minHeight: '36px',
                                    borderRadius: '9px',
                                    fontWeight: 650,
                                    fontSize: '13.5px',
                                    border: picked
                                      ? '1px solid rgba(215,178,109,0.72)'
                                      : '1px solid rgba(255,255,255,0.08)',
                                    background: picked ? 'rgba(215,178,109,0.16)' : 'rgba(255,255,255,0.02)',
                                    color: picked ? '#e4ca95' : '#8a8e99',
                                  }}
                                >
                                  {n}
                                </span>
                              );
                            })}
                          </div>
                        ) : null}
                        <p className={styles.cardSub} style={{ margin: 0 }}>
                          {parsed.answerText}
                        </p>
                      </article>
                    );
                  }),
                ),
                )}
              </div>
            </section>
          ) : null}

          {/* 3. Calculated Reading vs Honest Empty State */}
          <section className={styles.card} aria-label="Lectura integral">
            <p className={styles.cardEyebrowGold}>Lectura de la herramienta</p>
            {alignmentVal != null ? (
              <>
                <p className={styles.cardHeadline}>Alineación general: {Math.round(alignmentVal)} de 100</p>
                <p className={styles.cardSub}>
                  Calculada a partir de tus respuestas registradas en Matriz v2. No es un diagnóstico clínico ni una etiqueta permanente.
                </p>
              </>
            ) : (
              <>
                <p className={styles.cardHeadline}>Lectura integral aún no disponible</p>
                <p className={styles.cardSub}>
                  Todavía no se cumplen los requisitos de cobertura definidos por la metodología. Tus respuestas siguen siendo consultables cuando quieras.
                </p>
              </>
            )}
          </section>

          {/* 4. Next Connections */}
          <div className={styles.linksBox}>
            {answeredTerritories[0] ? (
              <Link href={`/ambito/${answeredTerritories[0].territory}`} className={styles.linkRow}>
                <span className={styles.linkIcon} style={{ background: 'rgba(156, 158, 230, 0.14)', color: '#9c9ee6' }}>
                  <BookOpen size={18} aria-hidden="true" />
                </span>
                <span>
                  <strong className={styles.linkTitle}>Consultar mis respuestas</strong>
                  <small className={styles.linkHint}>Revisar la procedencia de lo registrado.</small>
                </span>
                <ChevronRight size={16} color="#a6a9b2" aria-hidden="true" />
              </Link>
            ) : null}

            <Link href="/perfil" className={`${styles.linkRow} ${answeredTerritories[0] ? styles.linkRowBorder : ''}`}>
              <span className={styles.linkIcon} style={{ background: 'rgba(156, 158, 230, 0.14)', color: '#9c9ee6' }}>
                <Eye size={18} aria-hidden="true" />
              </span>
              <span>
                <strong className={styles.linkTitle}>Consultar en Perfil Maestro</strong>
                <small className={styles.linkHint}>Vuelve a la información que has registrado.</small>
              </span>
              <ChevronRight size={16} color="#a6a9b2" aria-hidden="true" />
            </Link>

            <Link href="/proposito" className={`${styles.linkRow} ${styles.linkRowBorder}`}>
              <span className={styles.linkIcon} style={{ background: 'rgba(221, 184, 120, 0.14)', color: '#ddb878' }}>
                <Compass size={18} aria-hidden="true" />
              </span>
              <span>
                <strong className={styles.linkTitle}>Reflexionar sobre mi dirección</strong>
                <small className={styles.linkHint}>Una posibilidad, no un paso obligatorio.</small>
              </span>
              <ChevronRight size={16} color="#a6a9b2" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
      <div className="dk-stage__nav">
        <div className={styles.actions}>
          <ButtonLink href="/perfil" variant="primary" size="lg" block>
            Consultar mi Perfil Maestro
            <ArrowRight size={18} aria-hidden="true" />
          </ButtonLink>
          <ButtonLink href="/disenar" variant="secondary" block>
            Diseñar un cambio
          </ButtonLink>
        </div>
      </div>
    </main>
  );
}
