'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import {
  fetchMaintenancePreview,
  fetchPlanSummary,
  JourneyApiError,
  transitionPlanStage,
  type MaintenancePreview,
} from '@/lib/journey-api';
import { MemberPage } from '@/components/member/MemberPage';
import { MemberLoading } from '@/components/member/MemberState';
import { Button, ButtonLink } from '@/components/ui/Button';
import { CheckboxField } from '@/components/ui/Checkbox';
import styles from '../plan-step.module.css';

const ISO_WEEKDAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

function weekdayText(weekday: number | null): string {
  if (weekday == null) return 'Sin día fijo';
  const name = ISO_WEEKDAYS[weekday - 1];
  return name ? `Los ${name}` : 'Sin día fijo';
}

export default function PlanMantenerPage() {
  const params = useParams<{ planId: string }>();
  const router = useRouter();
  const [preview, setPreview] = useState<MaintenancePreview | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [withoutOccasions, setWithoutOccasions] = useState(false);
  const [blocked, setBlocked] = useState<string | null>(null);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    void fetchPlanSummary(token, params.planId)
      .then((row) => {
        const stage = row.stage ?? 'PREPARING';
        if (stage === 'CLOSED') {
          setBlocked('Este plan ya está cerrado. El mantenimiento se elige antes del logro.');
        } else if (stage === 'MAINTENANCE') {
          setBlocked('Este plan ya está en mantenimiento.');
        } else if (stage === 'PAUSED' || stage === 'PREPARING') {
          setBlocked('Solo un plan activo puede pasar a mantenimiento.');
        }
      })
      .catch(() => setBlocked('No pudimos cargar este plan.'));
    void fetchMaintenancePreview(token, params.planId)
      .then(setPreview)
      .catch(() => setPreview(null))
      .finally(() => setLoaded(true));
  }, [params.planId]);

  async function saveMaintenance() {
    const token = getAccessToken();
    if (!token) return;
    setBusy(true);
    setMessage(null);
    try {
      await transitionPlanStage(token, params.planId, {
        toStage: 'MAINTENANCE',
        reason: withoutOccasions ? 'MAINTENANCE_NO_OCCASIONS' : 'MAINTENANCE_MINIMUM',
      });
      router.replace(`/planes/${params.planId}`);
    } catch (err) {
      setMessage(err instanceof JourneyApiError ? err.message : 'No pudimos guardar el mantenimiento. Inténtalo nuevamente.');
    } finally {
      setBusy(false);
    }
  }

  const back = <Link href={`/planes/${params.planId}`} className="mk-mx__textlink mk-plans-back">Volver al plan</Link>;

  if (blocked) {
    return (
      <MemberPage back={back} title="Pasar a mantenimiento" intro={blocked}>
        <ButtonLink variant="primary" href={`/planes/${params.planId}`} className={styles.cta}>
          Ir al plan
        </ButtonLink>
      </MemberPage>
    );
  }

  const minimum = preview?.minimumAction && !withoutOccasions ? preview.minimumAction : null;

  return (
    <MemberPage
      back={back}
      title="Pasar a mantenimiento"
      intro="Conserva lo que ya funciona con lo mínimo, y define cómo sabrás si necesitas retomarlo."
    >
      {!loaded ? (
        <MemberLoading label="Cargando lo que mantienes" lines={2} />
      ) : (
        <section className="mk-mx-surface mk-plans-block mk-mant-preview" aria-label="Lo que mantienes">
          {minimum ? (
            <>
              <p className="mk-plans-meta-label">Qué sigues haciendo</p>
              <p className="mk-plans-lead">{minimum.title}</p>
              {minimum.doneWhen ? <p className="mk-plans-body">{minimum.doneWhen}</p> : null}
              <p className="mk-plans-meta-label">Cuándo</p>
              <p className="mk-plans-body">{weekdayText(minimum.weekday)}</p>
            </>
          ) : (
            <p className="mk-plans-body">No se programan nuevas acciones. Tu logro y lo que aprendiste se conservan.</p>
          )}
          {preview?.reviewSignal ? (
            <>
              <p className="mk-plans-meta-label">Señal para retomarlo</p>
              <p className="mk-plans-body">{preview.reviewSignal}</p>
            </>
          ) : null}
        </section>
      )}
      <CheckboxField
        checked={withoutOccasions}
        onCheckedChange={setWithoutOccasions}
        label="Mantener sin acciones programadas"
      />
      {message ? <p className="mk-m-error" role="alert">{message}</p> : null}
      <Button
        variant="primary"
        size="lg"
        className={styles.cta}
        loading={busy}
        loadingLabel="Guardando…"
        disabled={!loaded}
        onClick={() => void saveMaintenance()}
      >
        Pasar a mantenimiento
      </Button>
    </MemberPage>
  );
}
