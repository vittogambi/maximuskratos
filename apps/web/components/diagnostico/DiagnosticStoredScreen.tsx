'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronRight, Compass, Eye } from 'lucide-react';
import { getAccessToken } from '@/lib/auth-storage';
import { fetchMemberIntelligence, type MemberIntelligenceView } from '@/lib/journey-api';
import { ButtonLink } from '@/components/ui/Button';
import styles from './DiagnosticStoredScreen.module.css';

const TERRITORY_COLORS: Record<string, string> = {
  MENTALIDAD: '#9c9ee6',
  RELACIONES: '#d592a9',
  FINANZAS: '#ddb878',
  SALUD_FISICA: '#7ac99c',
};

/** Stored-answers synthesis screen after the questionnaire completes. Distinguishes declared answers from calculated readings. */
export function DiagnosticStoredScreen() {
  const [intel, setIntel] = useState<MemberIntelligenceView | null>(null);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    let active = true;
    fetchMemberIntelligence(token)
      .then((view) => {
        if (active) setIntel(view);
      })
      .catch(() => {
        // Remains fully usable even without summary hydration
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
          <h1 className="dk-outro-title">Lo que has descubierto.</h1>
          <p className="dk-outro-text">
            Consulta tus respuestas declaradas y la lectura que genera la herramienta cuando existe evidencia suficiente.
          </p>

          {/* 1. Declared Responses Summary */}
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
                          Consultar origen →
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

          {/* 2. Calculated Reading vs Honest Empty State */}
          <section className={styles.card} aria-label="Lectura de la herramienta">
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
                <p className={styles.cardHeadline}>Lectura en construcción</p>
                <p className={styles.cardSub}>
                  Cuando completes suficientes respuestas para una lectura metodológica, aparecerá aquí y en tu Perfil Maestro junto con su procedencia.
                </p>
              </>
            )}
          </section>

          {/* 3. Next Connections */}
          <div className={styles.linksBox}>
            <Link href="/perfil" className={styles.linkRow}>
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
            Ir a Perfil Maestro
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
