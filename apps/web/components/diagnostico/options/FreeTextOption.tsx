'use client';

import { fieldControlClassName } from '@/components/ui/Field';
import styles from './options.module.css';

type Props = {
  value: string;
  onChange: (v: string) => void;
  maxLength?: number;
};

export function FreeTextOption({ value, onChange, maxLength = 500 }: Props) {
  return (
    <div className={styles.freeText}>
      <textarea
        className={fieldControlClassName}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={maxLength}
        rows={4}
        placeholder="Escribe tu respuesta."
        aria-labelledby="dk-question-title"
      />
      <p className={styles.count}>
        {value.length} de {maxLength}
      </p>
    </div>
  );
}
