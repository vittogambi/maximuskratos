'use client';

import type { AreaSectionDto } from '@/lib/api';
import styles from './AreaSectionsRail.module.css';

type Props = {
  sections: AreaSectionDto[];
};

export function AreaSectionsRail({ sections }: Props) {
  if (!sections.length) return null;
  const current = sections.find((section) => section.current);
  return (
    <details className={styles.rail}>
      <summary>
        {current ? `${current.titleEs}: ${current.answered} de ${current.total} preguntas` : 'Avance por sección'}
      </summary>
      <ul>
        {sections.map((section) => (
          <li key={section.slug} aria-current={section.current ? 'true' : undefined}>
            <span>{section.titleEs}</span>
            <span>{section.answered} de {section.total}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
