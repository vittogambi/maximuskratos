'use client';

import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { MemberIntelligenceView } from '@/lib/journey-api';
import { BottomSheet } from '@/components/ui/BottomSheet';
import styles from './ProfileMethodology.module.css';

export type ProfileMethodologyProps = {
  alignment: MemberIntelligenceView['alignment'];
  depth: MemberIntelligenceView['depth'];
};

export function ProfileMethodology({ alignment, depth }: ProfileMethodologyProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className={styles.wrap}>
      <button type="button" className={styles.trigger} onClick={() => setOpen(true)}>
        <span>Cómo se construye tu perfil</span>
        <ChevronRight size={16} aria-hidden="true" />
      </button>

      <BottomSheet open={open} onOpenChange={setOpen} title="Cómo se construye tu perfil">
        <div className={styles.body}>
          <p className={styles.text}>
            El progreso de exploración cuenta las preguntas con registro. No es una nota ni un índice de desarrollo personal.
          </p>
          <p className={styles.text}>
            La alineación ({alignment.methodVersion}) usa señales elegibles según la metodología vigente. Una señal sin respuesta nunca entra como cero.
          </p>
          <p className={styles.text}>
            La profundidad ({depth.methodVersion}) refleja el trabajo documentado en los nueve componentes de tu hoja de propósito.
          </p>
          <p className={styles.text}>
            Dos lecturas guardadas solo se comparan cuando comparten la misma versión y alcance global. Una diferencia entre dos momentos no representa una tendencia.
          </p>
          <p className={styles.text}>
            Espíritu, Mente y Cuerpo organizan el retrato Human Mastery. Mentalidad, Relaciones, Finanzas y Salud física son los ámbitos de Autoconocimiento.
          </p>
          <p className={styles.text}>
            IKIGAI es una exploración aparte. Tú decides si una idea te sirve al escribir tu dirección.
          </p>
        </div>
      </BottomSheet>
    </div>
  );
}
