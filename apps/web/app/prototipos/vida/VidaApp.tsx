'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import styles from './Vida.module.css';

type Occurrence = {
  id: string;
  slot: number;
  plannedDay: string | null;
  plannedStart: string | null;
  plannedEnd: string | null;
  origin: string;
  revision: number;
  status: string;
};

type Snapshot = {
  today: string;
  weekStart: string;
  activities: {
    id: string;
    policyRevision: number;
    policy: { title: string; id: string } | null;
    occurrences: Occurrence[];
    figures: { reservedMinutes: number; estimatedMinutes: number; totalMinutes: number };
  }[];
};

const TOKEN_KEY = 'mk-life-slice-token';

function minutesLabel(value: number): string {
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  if (minutes === 0) return hours === 1 ? '1 h' : `${hours} h`;
  if (hours === 0) return `${minutes} min`;
  return `${hours} h ${minutes} min`;
}

async function api(path: string, token: string | null, init?: RequestInit) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`/api/v1${path}`, { ...init, headers });
  const body = await response.json().catch(() => ({}));
  return { status: response.status, body };
}

export function VidaApp() {
  const [token, setToken] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (access: string) => {
    const result = await api('/life/snapshot', access, { method: 'GET' });
    if (result.status === 404) {
      setError('Este corte no está disponible.');
      return;
    }
    if (result.status >= 400) {
      setError(result.body.message ?? 'No se pudo leer.');
      return;
    }
    setSnapshot(result.body as Snapshot);
    setError(null);
  }, []);

  useEffect(() => {
    const existing = sessionStorage.getItem(TOKEN_KEY);
    if (existing) {
      setToken(existing);
      void load(existing);
      return;
    }
    const email = `life.slice.${Date.now()}@fixtures.mk.invalid`;
    void api('/auth/register', null, {
      method: 'POST',
      body: JSON.stringify({ email, password: 'LifeSlice2026!' }),
    }).then((result) => {
      const access = result.body.accessToken as string | undefined;
      if (!access) {
        setError('No se pudo entrar.');
        return;
      }
      sessionStorage.setItem(TOKEN_KEY, access);
      setToken(access);
      void load(access);
    });
  }, [load]);

  const activity = snapshot?.activities[0];
  const figures = activity?.figures;
  const live = activity?.occurrences ?? [];

  async function mutate(path: string, body: Record<string, unknown>) {
    if (!token) return;
    setBusy(true);
    const result = await api(path, token, { method: 'POST', body: JSON.stringify(body) });
    setBusy(false);
    if (result.status >= 400) {
      setError(result.body.message ?? 'No se pudo guardar.');
      return;
    }
    setSnapshot(result.body as Snapshot);
    setError(null);
  }

  const first = live[0];

  return (
    <main className={styles.shell} data-mk-hm="true">
      <div className={styles.frame}>
        <p className={styles.eyebrow}>MK · VIDA</p>
        <h1 className={styles.title}>Gimnasio, tres sesiones</h1>
        <p className={styles.lead}>
          Una actividad, una política y tres ocurrencias. Las cifras salen del servidor.
        </p>
        {figures ? (
          <dl className={styles.figures}>
            <div className={styles.figure}>
              <dt>Reservadas</dt>
              <dd data-testid="reserved" data-minutes={figures.reservedMinutes}>
                {minutesLabel(figures.reservedMinutes)}
              </dd>
            </div>
            <div className={styles.figure}>
              <dt>Estimadas</dt>
              <dd data-testid="estimated" data-minutes={figures.estimatedMinutes}>
                {minutesLabel(figures.estimatedMinutes)}
              </dd>
            </div>
            <div className={styles.figure}>
              <dt>Totales</dt>
              <dd data-testid="total" data-minutes={figures.totalMinutes}>
                {minutesLabel(figures.totalMinutes)}
              </dd>
            </div>
          </dl>
        ) : null}
        <ul className={styles.list}>
          {live.map((occ) => (
            <li key={occ.id} className={styles.row} data-testid={`occ-${occ.slot}`}>
              Sesión {occ.slot + 1}
              {occ.plannedDay ? `: ${occ.plannedDay} ${occ.plannedStart ?? ''}` : ': sin día'}
            </li>
          ))}
        </ul>
        <div className={styles.actions}>
          {!activity ? (
            <Button
              variant="primary"
              block
              loading={busy}
              onClick={() =>
                mutate('/life/activities', {
                  commandKey: 'gym-create',
                  title: 'Gimnasio',
                  typeKey: 'sport',
                  commitment: 'DESIRED',
                  tracking: 'OPTIONAL',
                  incorporation: 'INCORPORATED',
                  schedule: {
                    version: 1,
                    lines: [
                      {
                        key: 'gym',
                        kind: 'COUNT',
                        count: 3,
                        minutesEach: 60,
                        dayConstraint: 'ONLY',
                        days: [1, 2, 3, 4, 5],
                        moment: null,
                      },
                    ],
                  },
                })
              }
            >
              Crear gimnasio
            </Button>
          ) : null}
          {activity && live.length === 0 ? (
            <Button
              variant="primary"
              block
              loading={busy}
              onClick={() =>
                mutate('/life/weeks/open', {
                  commandKey: 'gym-open',
                  weekStart: snapshot?.weekStart,
                })
              }
            >
              Proyectar la semana
            </Button>
          ) : null}
          {first && !first.plannedStart ? (
            <Button
              variant="primary"
              block
              loading={busy}
              onClick={() =>
                mutate(`/life/occurrences/${first.id}/place`, {
                  commandKey: 'gym-place',
                  expectedRevision: first.revision,
                  day: snapshot?.weekStart,
                  start: '19:00',
                })
              }
            >
              Anclar el lunes a las 19:00
            </Button>
          ) : null}
          {first?.plannedStart && first.plannedDay === snapshot?.weekStart ? (
            <Button
              variant="secondary"
              block
              loading={busy}
              onClick={() =>
                mutate(`/life/occurrences/${first.id}/move`, {
                  commandKey: 'gym-move',
                  expectedRevision: first.revision,
                  day: snapshot ? nextDay(snapshot.weekStart) : '',
                  start: first.plannedStart,
                })
              }
            >
              Mover al martes
            </Button>
          ) : null}
          {first?.plannedStart ? (
            <Button
              variant="ghost"
              block
              loading={busy}
              onClick={() =>
                mutate(`/life/occurrences/${first.id}/unanchor`, {
                  commandKey: 'gym-unanchor',
                  expectedRevision: first.revision,
                })
              }
            >
              Desanclar
            </Button>
          ) : null}
        </div>
        {error ? <p className={styles.error}>{error}</p> : null}
        {activity ? (
          <p
            data-testid="ids"
            data-activity-id={activity.id}
            data-policy-id={activity.policy?.id ?? ''}
            data-occurrence-ids={live.map((occ) => occ.id).join(' ')}
            data-occurrence-count={live.length}
          >
            {activity.id} {live.map((occ) => occ.id).join(' ')}
          </p>
        ) : null}
      </div>
    </main>
  );
}

function nextDay(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
}
