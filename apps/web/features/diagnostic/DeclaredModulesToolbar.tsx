'use client';

import { Search, X } from 'lucide-react';
import { TextField } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import styles from './DeclaredModulesToolbar.module.css';

type Props = {
  query: string;
  onQueryChange: (value: string) => void;
  matchCount: number;
  totalCount: number;
  showBulkToggle?: boolean;
  onExpandAll?: () => void;
  onCollapseAll?: () => void;
  inputId?: string;
  variant?: 'default' | 'review';
};

export function DeclaredModulesToolbar({
  query,
  onQueryChange,
  matchCount,
  totalCount,
  showBulkToggle = false,
  onExpandAll,
  onCollapseAll,
  inputId = 'declared-modules-search',
  variant = 'default',
}: Props) {
  const filtering = query.trim().length > 0;
  const review = variant === 'review';

  return (
    <div className={review ? styles.reviewBar : styles.bar}>
      <div className={review ? styles.reviewField : undefined}>
        {review ? <Search size={16} className={styles.searchIcon} aria-hidden="true" /> : null}
        <TextField
          id={inputId}
          label="Buscar respuestas"
          hideLabel={review}
          placeholder={review ? 'Buscar en lo que respondiste' : 'Palabra en la pregunta o en lo que respondiste'}
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          hint={
            review
              ? undefined
              : filtering
                ? matchCount === 1
                  ? '1 coincidencia'
                  : `${matchCount} coincidencias de ${totalCount} respuestas`
                : `${totalCount === 1 ? '1 respuesta' : `${totalCount} respuestas`} en esta vista`
          }
        />
        {review && filtering ? (
          <Button
            type="button"
            variant="icon"
            aria-label="Limpiar búsqueda"
            className={styles.clear}
            onClick={() => onQueryChange('')}
          >
            <X size={16} aria-hidden="true" />
          </Button>
        ) : null}
      </div>
      {review && filtering ? (
        <p className={styles.matchCount} role="status">
          {matchCount === 1
            ? `1 coincidencia de ${totalCount} registros`
            : `${matchCount} coincidencias de ${totalCount} respuestas`}
        </p>
      ) : null}
      {!review && showBulkToggle ? (
        <div className={styles.bulk} role="group" aria-label="Expandir o contraer módulos">
          <Button type="button" variant="ghost" onClick={onExpandAll}>
            Expandir todo
          </Button>
          <Button type="button" variant="ghost" onClick={onCollapseAll}>
            Contraer todo
          </Button>
        </div>
      ) : null}
    </div>
  );
}
