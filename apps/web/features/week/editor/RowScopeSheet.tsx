'use client';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import type { RowScope } from './row-scope';

const COPY: Record<Exclude<RowScope['kind'], 'session'>, { text: string; routine: boolean; apply: boolean }> = {
  apply: {
    text: 'Para cambiar solo esta fecha, esta semana tiene que quedar guardada con tu rutina.',
    routine: true,
    apply: true,
  },
  'past-date': {
    text: 'Esta fecha ya pasó. No se puede cambiar.',
    routine: true,
    apply: false,
  },
  'past-week': {
    text: 'Esta semana es solo de consulta.',
    routine: true,
    apply: false,
  },
  'future-week': {
    text: 'Esta semana todavía no empieza. Por ahora solo puedes consultarla.',
    routine: true,
    apply: false,
  },
  'no-session': {
    text: 'Esta actividad no tiene sesiones con fecha esta semana.',
    routine: true,
    apply: false,
  },
};

export function RowScopeSheet({
  open,
  title,
  scope,
  busy,
  onClose,
  onApply,
  onEditRoutine,
}: {
  open: boolean;
  title: string;
  scope: Exclude<RowScope, { kind: 'session' }> | null;
  busy: boolean;
  onClose: () => void;
  onApply: () => void;
  onEditRoutine: () => void;
}) {
  const copy = scope ? COPY[scope.kind] : null;
  const allowRoutine = Boolean(copy?.routine && (scope?.kind !== 'no-session' || scope.allowRoutine));
  return (
    <BottomSheet
      open={open && Boolean(copy)}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={title || 'Esta actividad'}
      description={copy?.text}
      actions={
        copy ? (
          <>
            {copy.apply ? (
              <Button variant="primary" block loading={busy} onClick={onApply}>
                Guardar esta semana
              </Button>
            ) : null}
            {allowRoutine ? (
              <Button variant="secondary" block disabled={busy} onClick={onEditRoutine}>
                Editar rutina habitual
              </Button>
            ) : null}
            <Button variant="ghost" block disabled={busy} onClick={onClose}>
              {copy.apply ? 'Cancelar' : 'Cerrar'}
            </Button>
          </>
        ) : null
      }
    />
  );
}
