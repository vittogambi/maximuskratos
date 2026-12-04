'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { LabNav } from '@/components/admin/lab/lab-nav';
import { LabCard } from '@/components/admin/lab/primitives';
import { labApi } from '@/lib/lab-api';
import { humanError } from '@/lib/lab-ui/format';
import { POLICY } from '@/lib/lab-ui/labels';
import { Button, ButtonLink, SelectField, TextAreaField, TextField } from '@/components/ui';

export default function CreateCasePage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [context, setContext] = useState('');
  const [policy, setPolicy] = useState('FULL-v1');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="lab">
      <LabNav />
      <header className="lab-hero">
        <ButtonLink href="/admin/lab">
          Volver a casos
        </ButtonLink>
        <h1 className="admin-page-header__title">Crear un caso</h1>
      </header>
      <LabCard title="Información básica">
        <TextField
          label="Nombre o alias"
          hint="Puedes usar un alias. Solo tú lo verás en el Lab."
          value={name}
          placeholder="Carlos"
          onChange={(event) => setName(event.target.value)}
        />
        <TextAreaField
          label="Contexto breve"
          hint="Describe únicamente lo que necesitas recordar de esta persona. No intentes interpretar todavía el caso."
          value={context}
          onChange={(event) => setContext(event.target.value)}
        />
        <SelectField
          label="Preguntas que se presentan"
          hint="Evaluación completa presenta todas. Cambia esto solo para probar un recorte."
          value={policy}
          onChange={(event) => setPolicy(event.target.value)}
        >
          {Object.entries(POLICY).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </SelectField>
        {error ? <p className="lab-error">{error}</p> : null}
        <div className="lab-actions">
          <Button
            variant="primary"
            loading={busy}
            disabled={!name.trim()}
            onClick={() => {
              setBusy(true);
              labApi
                .createMethodologyCase({
                  name: name.trim(),
                  context: context.trim() || undefined,
                  kind: 'SELF',
                  policy_id: policy,
                })
                .then((created) => router.push(`/admin/lab/runs/${created.run.id}?step=responses`))
                .catch((err) => setError(humanError(err, 'No pudimos crear el caso.').message))
                .finally(() => setBusy(false));
            }}
          >
            Crear y empezar a responder
          </Button>
        </div>
      </LabCard>
    </div>
  );
}
