'use client';

import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import {
  addPlanEvidence,
  declarePlanAchievement,
  journeyPlans,
  JourneyApiError,
  planAllowsAchievement,
  type PlanRow,
} from '@/lib/journey-api';
import { MemberPage } from '@/components/member/MemberPage';
import { MemberLoading } from '@/components/member/MemberState';
import { Button, ButtonLink } from '@/components/ui/Button';
import { CheckboxField } from '@/components/ui/Checkbox';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';
import { TextAreaField } from '@/components/ui/Field';
import styles from '../plan-step.module.css';

const EVIDENCE_KINDS = [
  { id: 'DELIVERABLE', label: 'Algo que terminé' },
  { id: 'DECISION', label: 'Una decisión' },
  { id: 'OTHER_PERSON_RESPONSE', label: 'La respuesta de otra persona' },
  { id: 'MEASURE', label: 'Una medida' },
  { id: 'NOTE', label: 'Otro' },
] as const;

const EVIDENCE_MAX = 600;

export default function PlanLogroPage() {
  const params = useParams<{ planId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const paso = searchParams.get('paso') ?? 'evidencia';

  const [plan, setPlan] = useState<PlanRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [evidenceText, setEvidenceText] = useState('');
  const [evidenceKind, setEvidenceKind] = useState<(typeof EVIDENCE_KINDS)[number]['id']>('DELIVERABLE');
  const [criterionAffirmed, setCriterionAffirmed] = useState(false);
  const [achieved, setAchieved] = useState('');
  const [worked, setWorked] = useState('');
  const [learned, setLearned] = useState('');

  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      setLoading(false);
      setMessage('Inicia sesión para registrar un logro.');
      return;
    }
    journeyPlans(token)
      .then((rows) => {
        const match = rows.find((row) => row.id === params.planId) ?? null;
        setPlan(match);
        if (!match) setMessage('No encontramos este plan.');
        else if (!planAllowsAchievement(match)) {
          setMessage('Para registrar un logro, primero confirma en el plan cómo sabrás que lo lograste.');
        }
      })
      .catch(() => setMessage('No pudimos cargar tu plan. Inténtalo nuevamente.'))
      .finally(() => setLoading(false));
  }, [params.planId]);

  const allowed = plan ? planAllowsAchievement(plan) : false;
  const planHref = `/planes/${params.planId}`;
  const back = <Link href={planHref} className="mk-mx__textlink mk-plans-back">← Volver al plan</Link>;

  async function submitEvidence() {
    const token = getAccessToken();
    if (!token || !plan || !allowed) return;
    if (!evidenceText.trim()) {
      setMessage('Escribe qué te permite comprobarlo.');
      return;
    }
    if (!criterionAffirmed) {
      setMessage('Confirma que se cumplió el criterio acordado.');
      return;
    }
    setSubmitting(true);
    setMessage(null);
    try {
      await addPlanEvidence(token, plan.id, {
        kind: evidenceKind,
        status: 'OBSERVED',
        text: evidenceText.trim().slice(0, EVIDENCE_MAX),
        commandKey: `evidence:${plan.id}:${Date.now()}`,
      });
      router.replace(`/planes/${plan.id}/logro?paso=cierre`);
    } catch (err) {
      setMessage(err instanceof JourneyApiError ? err.message : 'No pudimos guardar la evidencia. Inténtalo nuevamente.');
    } finally {
      setSubmitting(false);
    }
  }

  async function submitAchievement() {
    const token = getAccessToken();
    if (!token || !plan || !allowed) return;
    const parts = [achieved.trim(), worked.trim(), learned.trim()].filter(Boolean);
    const learningNote = parts.length
      ? parts.map((text, index) => (index === 0 ? `Conseguí: ${text}` : index === 1 ? `Funcionó: ${text}` : `Aprendí: ${text}`)).join(' ')
      : null;
    setSubmitting(true);
    setMessage(null);
    try {
      await declarePlanAchievement(token, plan.id, {
        confirm: true,
        commandKey: `achievement:${plan.id}`,
        learningNote,
      });
      router.replace(`/planes/${plan.id}/logro?paso=sigue`);
    } catch (err) {
      if (err instanceof JourneyApiError && err.code === 'ACHIEVEMENT_EVIDENCE_REQUIRED') {
        router.replace(`/planes/${plan.id}/logro?paso=evidencia`);
        setMessage(err.message);
      } else if (err instanceof JourneyApiError) {
        setMessage(err.message);
      } else {
        setMessage('No pudimos registrar el logro. Inténtalo nuevamente.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  const errorLine = message ? <p className="mk-m-error" role="alert">{message}</p> : null;

  if (loading) {
    return <MemberLoading label="Cargando tu plan" lines={2} />;
  }

  if (!allowed) {
    return (
      <MemberPage back={back} title="Registrar un logro" intro="Este plan todavía no puede cerrarse con un logro.">
        <p className="mk-m-field-help">{message ?? 'Confirma en el plan cómo sabrás que lo lograste.'}</p>
        <ButtonLink variant="primary" href={planHref} className={styles.cta}>
          Ir al plan
        </ButtonLink>
      </MemberPage>
    );
  }

  if (paso === 'cierre') {
    return (
      <MemberPage
        back={back}
        eyebrow="Paso 2 de 2"
        title="Cierra el ciclo"
        intro="Si quieres, deja constancia de cómo te fue. Todo es opcional. Al registrar el logro, el plan se cierra."
      >
        <TextAreaField label="Qué conseguiste" value={achieved} onChange={(e) => setAchieved(e.target.value)} rows={2} />
        <TextAreaField label="Qué funcionó" value={worked} onChange={(e) => setWorked(e.target.value)} rows={2} />
        <TextAreaField label="Qué aprendiste" value={learned} onChange={(e) => setLearned(e.target.value)} rows={2} />
        {errorLine}
        <Button
          variant="primary"
          size="lg"
          className={styles.cta}
          loading={submitting}
          loadingLabel="Registrando…"
          onClick={() => void submitAchievement()}
        >
          Registrar el logro y cerrar el plan
        </Button>
      </MemberPage>
    );
  }

  if (paso === 'sigue') {
    const territory = plan?.territory ?? '';
    return (
      <MemberPage title="Logro registrado" intro="Este ciclo quedó cerrado. La evidencia y lo que aprendiste quedan guardados en el plan.">
        <ButtonLink variant="primary" size="lg" href={territory ? `/disenar?territorio=${territory}` : '/disenar'} className={styles.cta}>
          Elegir el siguiente cambio
        </ButtonLink>
        <nav className={styles.next} aria-label="Qué hacer ahora">
          <ButtonLink href={planHref} variant="secondary" block>Ver el plan cerrado</ButtonLink>
          <ButtonLink href="/memoria" variant="secondary" block>Ver el historial</ButtonLink>
          <ButtonLink href="/panel" variant="secondary" block>Terminar por ahora</ButtonLink>
        </nav>
      </MemberPage>
    );
  }

  return (
    <MemberPage
      back={back}
      eyebrow="Paso 1 de 2"
      title="Registrar un logro"
      intro="Cuenta qué te permite comprobar el resultado. Al confirmar el logro, el plan se cierra."
    >
      {plan?.criterionText?.trim() ? (
        <div className="mk-logro-criterion">
          <p className="mk-plans-meta-label">El criterio que acordaste</p>
          <p className="mk-plans-body">{plan.criterionText.trim()}</p>
        </div>
      ) : null}
      <div className={styles.group}>
        <p id="logro-evidence-kind" className={styles.groupLabel}>Qué tipo de evidencia tienes</p>
        <ChoiceGroup
          name="evidence-kind"
          aria-labelledby="logro-evidence-kind"
          value={evidenceKind}
          onValueChange={(value) => setEvidenceKind(value as (typeof EVIDENCE_KINDS)[number]['id'])}
        >
          {EVIDENCE_KINDS.map((kind) => (
            <ChoiceOption key={kind.id} value={kind.id} title={kind.label} />
          ))}
        </ChoiceGroup>
      </div>
      <div className={styles.group}>
        <TextAreaField
          label="¿Qué te permite comprobarlo?"
          maxLength={EVIDENCE_MAX}
          value={evidenceText}
          onChange={(e) => setEvidenceText(e.target.value)}
          rows={4}
        />
        <p className={styles.count}>{evidenceText.length} de {EVIDENCE_MAX}</p>
      </div>
      <CheckboxField
        checked={criterionAffirmed}
        onCheckedChange={setCriterionAffirmed}
        label="Se cumplió el criterio acordado"
      />
      {errorLine}
      <Button
        variant="primary"
        size="lg"
        className={styles.cta}
        loading={submitting}
        loadingLabel="Guardando…"
        onClick={() => void submitEvidence()}
      >
        Guardar y continuar
      </Button>
    </MemberPage>
  );
}
