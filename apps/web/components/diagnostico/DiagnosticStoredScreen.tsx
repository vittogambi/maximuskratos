'use client';

import Link from 'next/link';
import { ArrowRight, ChevronRight, Compass, Eye } from 'lucide-react';
import { ButtonLink } from '@/components/ui/Button';
import styles from './DiagnosticStoredScreen.module.css';

/** Stored-answers synthesis screen after the questionnaire completes. Distinguishes declared answers from scores. */
export function DiagnosticStoredScreen() {
  return (
    <main className="dk-stage">
      <div className="dk-stage__body">
        <div className="dk-outro-body dk-outro-enter">
          <p className="dk-outro-eyebrow">AUTOCONOCIMIENTO</p>
          <h1 className="dk-outro-title">Lo que has expresado quedó guardado.</h1>
          <p className="dk-outro-text">
            Tus respuestas ya forman parte de tu Perfil Maestro. Esta pantalla confirma el registro real de lo declarado, sin generar un diagnóstico clínico ni puntuaciones artificiales.
          </p>
          <p className="dk-outro-text">
            Si marcaste no sé, no aplica o no quiero responder, esa excepción queda disponible en el ámbito correspondiente para revisarla cuando quieras.
          </p>

          <div
            style={{
              display: 'grid',
              gap: '10px',
              marginTop: '20px',
              padding: '14px',
              borderRadius: '16px',
              border: '1px solid rgba(255, 255, 255, 0.085)',
              background: '#14161a',
            }}
          >
            <Link
              href="/perfil"
              style={{
                display: 'grid',
                gridTemplateColumns: '38px minmax(0, 1fr) auto',
                gap: '12px',
                alignItems: 'center',
                padding: '8px 4px',
                color: '#f3f1ed',
                textDecoration: 'none',
              }}
            >
              <span
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 11,
                  display: 'grid',
                  placeItems: 'center',
                  background: 'rgba(156, 158, 230, 0.14)',
                  color: '#9c9ee6',
                }}
              >
                <Eye size={18} aria-hidden="true" />
              </span>
              <span>
                <strong style={{ display: 'block', fontSize: '15px' }}>Consultar Perfil Maestro</strong>
                <small style={{ display: 'block', fontSize: '13px', color: '#a6a9b2' }}>
                  Reúne lo que has descubierto en los cuatro ámbitos.
                </small>
              </span>
              <ChevronRight size={16} color="#a6a9b2" aria-hidden="true" />
            </Link>

            <Link
              href="/proposito"
              style={{
                display: 'grid',
                gridTemplateColumns: '38px minmax(0, 1fr) auto',
                gap: '12px',
                alignItems: 'center',
                padding: '12px 4px 4px',
                borderTop: '1px solid rgba(255, 255, 255, 0.07)',
                color: '#f3f1ed',
                textDecoration: 'none',
              }}
            >
              <span
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 11,
                  display: 'grid',
                  placeItems: 'center',
                  background: 'rgba(221, 184, 120, 0.14)',
                  color: '#ddb878',
                }}
              >
                <Compass size={18} aria-hidden="true" />
              </span>
              <span>
                <strong style={{ display: 'block', fontSize: '15px' }}>Explorar mi dirección</strong>
                <small style={{ display: 'block', fontSize: '13px', color: '#a6a9b2' }}>
                  Conecta tus respuestas con lo que importa para ti.
                </small>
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
