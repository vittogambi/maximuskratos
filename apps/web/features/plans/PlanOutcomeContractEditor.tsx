'use client';

import { useEffect, useId, useState } from 'react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { JourneyApiError } from '@/lib/journey-api';
import { newCommandKey, patchOutcomeContract } from '@/lib/intervention-api';
import type { OutcomeContractMeta, PlanOutcomeContractView } from '@/lib/intervention-api';
import { Button } from '@/components/ui/Button';
import { CheckboxField } from '@/components/ui/Checkbox';
import { TextAreaField, TextField } from '@/components/ui/Field';

const PENDING_LABEL: Record<string, string> = {
  CRITERION: 'criterio de reconocimiento',
  CRITERION_CONFIRM: 'confirmar el criterio',
  EVIDENCE: 'evidencia que usarás',
  CHECK_AT: 'fecha de comprobación',
};

type Props = {
  territory: string;
  planId: string;
  contract: PlanOutcomeContractView | null;
  meta: OutcomeContractMeta;
  fallbackOutcome?: string;
  open: boolean;
  initialFocus?: 'evidence' | null;
  onClose: () => void;
  onSaved: () => void;
};

export function PlanOutcomeContractEditor({
  territory,
  planId,
  contract,
  meta,
  fallbackOutcome,
  open,
  initialFocus,
  onClose,
  onSaved,
}: Props) {
  const evidenceFieldId = useId();
  const [sought, setSought] = useState(contract?.soughtOutcome ?? fallbackOutcome ?? '');
  const [criterion, setCriterion] = useState(contract?.criterion ?? '');
  const [evidenceHint, setEvidenceHint] = useState(contract?.evidenceHint ?? '');
  const [checkAt, setCheckAt] = useState(contract?.checkAt ?? '');
  const [provisional, setProvisional] = useState(contract?.criterionStatus === 'PROVISIONAL');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!open || initialFocus !== 'evidence') return;
    const el = document.getElementById(evidenceFieldId);
    if (el instanceof HTMLElement) {
      el.focus();
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [open, initialFocus, evidenceFieldId]);

  if (!open) return null;

  return (
    <section className="mk-mx-surface mk-plans-editor" aria-labelledby="outcome-contract-edit">
      <h2 id="outcome-contract-edit" className="mk-plans-section-title">
        Editar resultado
      </h2>
      {meta.pendingFields.length ? (
        <p className="mk-mx-next__meta">
          Falta: {meta.pendingFields.map((field) => PENDING_LABEL[field] ?? 'completar un dato pendiente').join(', ')}.
        </p>
      ) : null}
      <TextAreaField label="Resultado que buscas" rows={2} value={sought} onChange={(e) => setSought(e.target.value)} />
      <TextAreaField label="Cómo lo reconocerás" rows={2} value={criterion} onChange={(e) => setCriterion(e.target.value)} />
      <CheckboxField
        checked={provisional}
        onCheckedChange={setProvisional}
        label="Todavía estoy concretando el criterio"
      />
      <TextAreaField
        id={evidenceFieldId}
        label="Qué evidencia te permitirá comprobarlo"
        rows={2}
        value={evidenceHint}
        onChange={(e) => setEvidenceHint(e.target.value)}
      />
      <TextField label="Cuándo lo comprobarás" type="date" value={checkAt} onChange={(e) => setCheckAt(e.target.value)} />
      {error ? <p className="mk-m-error" role="alert">{error}</p> : null}
      {!sought.trim() || !criterion.trim() ? (
        <p className="mk-mx-next__meta">Para guardar, escribe el resultado y cómo lo reconocerás.</p>
      ) : null}
      <div className="mk-week-task__actions mk-plans-editor__actions">
        <Button disabled={busy} onClick={onClose}>
          Cancelar
        </Button>
        <Button
          variant="primary"
          loading={busy}
          loadingLabel="Guardando…"
          disabled={!sought.trim() || !criterion.trim()}
          onClick={async () => {
            const token = getAccessToken();
            if (!token) return;
            setBusy(true);
            setError(null);
            try {
              await patchOutcomeContract(token, territory, planId, {
                soughtOutcome: sought.trim(),
                criterion: criterion.trim(),
                criterionStatus: provisional ? 'PROVISIONAL' : 'CONFIRMED',
                evidenceHint: evidenceHint.trim() || null,
                checkAt: checkAt.trim() || null,
                confirmed: confirming,
                commandKey: newCommandKey(`oc-edit-${planId}`),
              });
              onSaved();
              onClose();
            } catch (err) {
              if (err instanceof JourneyApiError && err.code === 'OUTCOME_CONTRACT_CONFIRM') {
                setConfirming(true);
                setError(err.message);
                return;
              }
              setError(err instanceof Error ? err.message : 'No pudimos guardar. Inténtalo nuevamente.');
            } finally {
              setBusy(false);
            }
          }}
        >
          {confirming ? 'Confirmar el cambio' : 'Guardar'}
        </Button>
      </div>
    </section>
  );
}
