'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { MemberPage } from '@/components/member/MemberPage';
import { MemberLoading } from '@/components/member/MemberState';
import { Button, ButtonLink } from '@/components/ui/Button';
import { getAccessToken } from '@/lib/auth-storage';
import {
  WeekPlanStaleError,
  fetchWeekPlanWeek,
  normalizePayload,
  saveWeekOrganization,
  type WeekPlanPayload,
  type WeekPlanWeekView,
} from '@/lib/week-plan-api';
import { ActionsStep } from './ActionsStep';
import { CommitmentsEditor } from './CommitmentsEditor';
import { RestEditor } from './RestEditor';
import { WeekAgenda } from './WeekAgenda';
import styles from './WeekPlan.module.css';

export function ConfirmedWeekAdjustScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const weekStart = searchParams.get('semana') ?? '';
  const [view, setView] = useState<WeekPlanWeekView | null>(null);
  const [revision, setRevision] = useState(0);
  const [payload, setPayload] = useState<WeekPlanPayload | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [acknowledgeChanged, setAcknowledgeChanged] = useState<string[]>([]);
  const [openEditor, setOpenEditor] = useState<'commitments' | 'rest' | null>(null);
  const onCommitmentsEditing = useCallback((open: boolean) => {
    setOpenEditor((current) => (open ? 'commitments' : current === 'commitments' ? null : current));
  }, []);
  const onRestEditing = useCallback((open: boolean) => {
    setOpenEditor((current) => (open ? 'rest' : current === 'rest' ? null : current));
  }, []);

  const load = useCallback(async () => {
    const token = getAccessToken();
    if (!token || !weekStart) return;
    try {
      const data = await fetchWeekPlanWeek(token, weekStart);
      if (!data.organization) {
        setError('Esta semana no tiene una organización confirmada.');
        return;
      }
      setView(data);
      setRevision(data.organization.revision);
      setPayload(normalizePayload(data.organization.payload));
      setError('');
    } catch {
      setError('No pudimos abrir el ajuste de esta semana.');
    }
  }, [weekStart]);

  useEffect(() => {
    void load();
  }, [load]);

  const catalog = useMemo(
    () => (view ? { available: view.catalog.available, references: view.catalog.references } : null),
    [view],
  );

  const save = async () => {
    const token = getAccessToken();
    if (!token || !payload || !view?.organization) return;
    setSaving(true);
    setError('');
    try {
      const next = await saveWeekOrganization(token, weekStart, {
        expectedRevision: revision,
        commitments: payload.commitments,
        rest: payload.rest,
        actions: { references: payload.references },
        spaces: payload.spaces,
        obstacles: payload.obstacles,
        acknowledgeChanged,
      });
      setView(next);
      if (next.organization) {
        setRevision(next.organization.revision);
        setPayload(normalizePayload(next.organization.payload));
      }
      router.push('/semana');
    } catch (err) {
      if (err instanceof WeekPlanStaleError) {
        setError('Esta semana cambió en otra pestaña. Recargamos la vista.');
        void load();
      } else {
        setError(err instanceof Error ? err.message : 'No se guardó el ajuste.');
      }
    } finally {
      setSaving(false);
    }
  };

  if (!weekStart) {
    return (
      <MemberPage title="Ajustar semana">
        <p>Indica la semana desde Semana.</p>
        <ButtonLink href="/semana" className={styles.alignStart}>Volver a Semana</ButtonLink>
      </MemberPage>
    );
  }

  if (!view || !payload || !catalog) {
    return (
      <MemberPage eyebrow="Tu semana" title="Ajustar organización">
        {error ? <p className={styles.banner} role="alert">{error}</p> : <MemberLoading label="Cargando…" />}
      </MemberPage>
    );
  }

  return (
    <MemberPage eyebrow="Tu semana" title="Ajustar organización">
      {error ? <p className={styles.banner} role="alert">{error}</p> : null}
      <p className={styles.hint}>
        Puedes cambiar compromisos, descanso, ubicaciones previstas y espacios. Para cambiar el criterio o la frecuencia de una acción, ve a tu plan en Diseñar.
      </p>
      {view.planningBaseline ? (
        <p className={styles.hint}>Si ajustas algo, conservamos cómo estaba al confirmar para la revisión.</p>
      ) : null}
      <div className={styles.layout}>
        <div className={styles.main}>
          <CommitmentsEditor
            value={payload.commitments}
            locked={openEditor === 'rest'}
            onEditingChange={onCommitmentsEditing}
            onChange={(commitments) => setPayload((p) => (p ? { ...p, commitments } : p))}
          />
          <RestEditor
            value={payload.rest}
            locked={openEditor === 'commitments'}
            onEditingChange={onRestEditing}
            onChange={(rest) => setPayload((p) => (p ? { ...p, rest } : p))}
          />
          <ActionsStep
            payload={payload}
            available={catalog.available}
            draftReferences={catalog.references}
            today={view.today}
            weekStart={weekStart}
            onChange={(patch) => setPayload((p) => (p ? { ...p, ...patch } : p))}
            acknowledgeChanged={acknowledgeChanged}
            onAcknowledge={setAcknowledgeChanged}
            adjustMode
          />
          <div className={styles.foot}>
            {openEditor ? <p id="mk-wp-foot-blocked" className={styles.visuallyHidden}>Cierra el editor para guardar.</p> : null}
            <div className={styles.footActions}>
              <Button
                variant="primary"
                size="lg"
                disabled={Boolean(openEditor)}
                loading={saving}
                loadingLabel="Guardando…"
                aria-describedby={openEditor ? 'mk-wp-foot-blocked' : undefined}
                onClick={() => void save()}
              >
                Guardar ajustes
              </Button>
              <ButtonLink variant="ghost" href={`/semana?semana=${weekStart}`}>Volver sin guardar</ButtonLink>
            </div>
          </div>
        </div>
        <WeekAgenda payload={payload} weekStart={weekStart} today={view.today} catalog={catalog} />
      </div>
    </MemberPage>
  );
}
