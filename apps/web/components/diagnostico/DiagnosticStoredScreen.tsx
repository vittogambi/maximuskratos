'use client';

import { ArrowRight } from 'lucide-react';
import { ButtonLink } from '@/components/ui/Button';
import styles from './DiagnosticStoredScreen.module.css';

/** Stored-answers screen after the questionnaire completes. Not a profile or score report. */
export function DiagnosticStoredScreen() {
  return (
    <main className="dk-stage">
      <div className="dk-stage__body">
        <div className="dk-outro-body dk-outro-enter">
          <p className="dk-outro-eyebrow">MK · CUESTIONARIO</p>
          <h1 className="dk-outro-title">Tus respuestas quedaron guardadas</h1>
          <p className="dk-outro-text">
            Esta pantalla no es un informe, un perfil ni un puntaje. MK no interpreta aquí fortalezas, dificultades ni un resultado clínico.
          </p>
          <p className="dk-outro-text">
            Si marcaste no sé, no aplica o no quiero responder, esa excepción está en el ámbito correspondiente, dentro de Inicio.
          </p>
        </div>
      </div>
      <div className="dk-stage__nav">
        <div className={styles.actions}>
          <ButtonLink href="/panel" variant="primary" size="lg" block>
            Volver a Inicio
            <ArrowRight size={18} aria-hidden="true" />
          </ButtonLink>
          <ButtonLink href="/disenar" variant="secondary" block>
            Diseñar un plan
          </ButtonLink>
        </div>
      </div>
    </main>
  );
}
