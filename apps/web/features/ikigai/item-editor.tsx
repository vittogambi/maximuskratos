'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { TextAreaField } from '@/components/ui/Field';

export function IkigaiItemEditor({
  htmlId = 'ik-item-text',
  initial = '',
  maxLength = 140,
  placeholder,
  label = 'Escribe una actividad',
  submitLabel = 'Añadir',
  onSubmit,
  onCancel,
  onRemove,
}: {
  htmlId?: string;
  initial?: string;
  maxLength?: number;
  placeholder?: string;
  label?: string;
  submitLabel?: string;
  onSubmit: (text: string) => void;
  onCancel?: () => void;
  onRemove?: () => void;
}) {
  const [text, setText] = useState(initial);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  const ready = text.trim().length >= 3 && text.length <= maxLength;

  return (
    <div className="ik-editor">
      <TextAreaField
        id={htmlId}
        ref={ref}
        label={label}
        rows={3}
        maxLength={maxLength}
        placeholder={placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <p className={`ik-count${text.length >= maxLength ? ' is-over' : ''}`}>
        {text.length} / {maxLength}
      </p>
      {text.length > 0 && text.trim().length < 3 ? <p className="ik-hint">Escribe al menos 3 caracteres.</p> : null}
      <div className="ik-editor__actions">
        {onRemove || onCancel ? (
          <div className="ik-editor__aux">
            {onRemove ? (
              <Button variant="ghost" onClick={onRemove}>
                Quitar
              </Button>
            ) : null}
            {onCancel ? (
              <Button variant="ghost" onClick={onCancel}>
                Cancelar
              </Button>
            ) : null}
          </div>
        ) : null}
        <Button variant="primary" size="lg" disabled={!ready} onClick={() => onSubmit(text.trim())}>
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}
