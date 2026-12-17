'use client';

import { useCallback, useEffect, useState } from 'react';
import { getAccessToken, setAccessToken } from '@/lib/auth/auth-storage';
import { suggestionByKey } from '@/lib/life/catalog';
import styles from '@/components/time/Fundacion.module.css';
import { InventoryScreen } from '@/features/foundation/legacy/InventoryScreen';
import type { Incorporation } from '@/lib/life/model';
import { FoundationApp } from '@/features/foundation/legacy/FoundationApp';
import { HabitualWeek } from '@/features/week/routine/HabitualWeek';
import { LineSheet, type Draft } from '@/features/week/editor/LineSheet';
import type { OccurrenceView, SnapshotResponse, TemplateResponse } from '@/lib/life/life-types';
import { commandKey, defaultSchedule, toInventoryActivity } from '@/lib/life/present';
import { RealWeek } from './RealWeek';

const TOKEN_KEY = 'mk-life-slice-token';

type Surface = 'inventory' | 'habitual' | 'real';

async function api(path: string, token: string | null, init?: RequestInit) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`/api/v1${path}`, { ...init, headers });
  const body = await response.json().catch(() => ({}));
  return { status: response.status, body };
}

export function VidaApp({ variant = 'lab' }: { variant?: 'lab' | 'product' }) {
  const [token, setToken] = useState<string | null>(null);
  const [template, setTemplate] = useState<TemplateResponse | null>(null);
  const [snapshot, setSnapshot] = useState<SnapshotResponse | null>(null);
  const [surface, setSurface] = useState<Surface>('inventory');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState<boolean | null>(null);
  const [access, setAccess] = useState<'pending' | 'blocked' | 'allowed' | 'admin'>('pending');

  const refresh = useCallback(async (access: string) => {
    const habit = await api('/life/template', access, { method: 'GET' });
    const snap = await api('/life/snapshot', access, { method: 'GET' });
    if (habit.status === 404 || snap.status === 404) {
      setError('Este corte no está disponible.');
      return;
    }
    if (habit.status >= 400) {
      setError(habit.body.message ?? 'No se pudo leer la plantilla.');
      return;
    }
    if (snap.status >= 400) {
      setError(snap.body.message ?? 'No se pudo leer la semana.');
      return;
    }
    setTemplate(habit.body as TemplateResponse);
    setSnapshot(snap.body as SnapshotResponse);
    setError(null);
  }, []);

  useEffect(() => {
    const existing = getAccessToken() ?? sessionStorage.getItem(TOKEN_KEY);
    if (existing) {
      sessionStorage.setItem(TOKEN_KEY, existing);
      setAccessToken(existing);
      setToken(existing);
      const labHabitual = variant === 'lab' && new URLSearchParams(window.location.search).get('phase') === '2a';
      if (labHabitual) {
        setConfirmed(true);
        setAccess('allowed');
        void refresh(existing);
        return;
      }
      if (variant !== 'product') setConfirmed(false);
      setAccess('blocked');
      void api('/life/foundation/access', existing, { method: 'GET' }).then((result) => {
        if (result.body?.reason === 'admin') setAccess('admin');
        else if (result.body?.allowed) setAccess('allowed');
        else setAccess('blocked');
        if (result.body?.confirmed || result.body?.reason === 'admin') {
          setConfirmed(true);
          setSurface('habitual');
          void refresh(existing);
        }
      });
      return;
    }
    if (variant === 'product') {
      setError('Inicia sesión para ver tu semana.');
      return;
    }
    const email = `life.phase2b.${Date.now()}@fixtures.mk.invalid`;
    void api('/auth/register', null, {
      method: 'POST',
      body: JSON.stringify({ email, password: 'LifeSlice2026!' }),
    }).then((result) => {
      const accessToken = result.body.accessToken as string | undefined;
      if (!accessToken) {
        setError('No se pudo entrar.');
        return;
      }
      sessionStorage.setItem(TOKEN_KEY, accessToken);
      setAccessToken(accessToken);
      setToken(accessToken);
      const labHabitual = new URLSearchParams(window.location.search).get('phase') === '2a';
      setConfirmed(labHabitual);
      setAccess(labHabitual ? 'allowed' : 'blocked');
      if (labHabitual) void refresh(accessToken);
    });
  }, [refresh, variant]);

  async function mutate(path: string, body: Record<string, unknown>, opts?: { skipTemplate?: boolean }) {
    if (!token) return null;
    setBusy(true);
    const result = await api(path, token, { method: 'POST', body: JSON.stringify(body) });
    if (result.status >= 400) {
      setBusy(false);
      setError(result.body.message ?? 'No se pudo guardar.');
      return null;
    }
    if (result.body && typeof result.body === 'object' && 'mode' in result.body) {
      setSnapshot(result.body as SnapshotResponse);
    }
    if (!opts?.skipTemplate) {
      await refresh(token);
    }
    setBusy(false);
    setError(null);
    return result.body;
  }

  const activities = (template?.activities ?? []).filter((row) => !row.archivedAt);
  const editing = activities.find((row) => row.id === editingId) ?? null;
  const inventory = activities.map(toInventoryActivity);

  async function createActivity(title: string, typeKey: string, incorporation: Incorporation, catalogKey: string | null) {
    const created = await mutate('/life/activities', {
      commandKey: commandKey('create'),
      catalogKey,
      title,
      typeKey,
      commitment: typeKey === 'sleep' ? 'NON_NEGOTIABLE' : typeKey === 'work' ? 'REQUIRED' : 'DESIRED',
      tracking: catalogKey === 'gym' ? 'OPTIONAL' : 'NONE',
      incorporation,
      schedule: defaultSchedule(typeKey, catalogKey, incorporation),
    });
    const id = created?.activities?.find((row: { policy?: { title?: string } }) => row.policy?.title === title)?.id
      ?? created?.activities?.at(-1)?.id;
    if (id) setEditingId(id);
    setSurface('inventory');
  }

  if (variant === 'product' && confirmed !== true) {
    return (
      <div className={styles.shell} data-ready="0">
        <p className={styles.muted}>Cargando tu semana</p>
      </div>
    );
  }

  if (token && confirmed === false) {
    return (
      <FoundationApp
        token={token}
        onConfirmed={() => {
          setConfirmed(true);
          setAccess('allowed');
          void refresh(token);
        }}
      />
    );
  }

  return (
    <div className={styles.shell} data-mk-hm="true" data-busy={busy ? '1' : '0'} data-ready={template ? '1' : '0'} data-access={access}>
      <header className={styles.top}>
        <p className={styles.progressLabel}>MK · SEMANA HABITUAL</p>
      </header>
      <main className={styles.main}>
        <div className={styles.tabs} role="tablist" aria-label={variant === 'product' ? 'Semana persistida' : 'Superficie experimental'}>
          <button
            type="button"
            role="tab"
            aria-selected={surface === 'inventory'}
            className={surface === 'inventory' ? styles.tabOn : styles.tab}
            onClick={() => setSurface('inventory')}
          >
            Actividades
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={surface === 'habitual'}
            className={surface === 'habitual' ? styles.tabOn : styles.tab}
            onClick={() => setSurface('habitual')}
          >
            Rutina habitual
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={surface === 'real'}
            className={surface === 'real' ? styles.tabOn : styles.tab}
            onClick={() => setSurface('real')}
          >
            Semana real
          </button>
        </div>
        {surface === 'inventory' ? (
          <InventoryScreen
            activities={inventory}
            onIntent={(key, incorporation) => {
              const current = activities.find((row) => row.catalogKey === key);
              if (current) {
                setEditingId(current.id);
                return;
              }
              const suggestion = suggestionByKey(key);
              if (!suggestion || suggestion.type === 'metric') return;
              void createActivity(suggestion.name, suggestion.type, incorporation, suggestion.key);
            }}
            onCustom={(name, type, incorporation) => {
              void createActivity(name, type, incorporation ?? 'INCORPORATED', null);
            }}
            onEdit={(id) => setEditingId(id)}
            showIndicators={false}
            onRemove={(id) => {
              const row = activities.find((item) => item.id === id);
              if (!row) return;
              void mutate(`/life/activities/${id}/archive`, {
                commandKey: commandKey('archive'),
                expectedPolicyRevision: row.policyRevision,
              });
            }}
          />
        ) : null}
        {surface === 'habitual' && template ? <HabitualWeek template={template} onEdit={setEditingId} /> : null}
        {surface === 'real' && snapshot ? (
          <RealWeek
            snapshot={snapshot}
            templateActivities={activities}
            busy={busy}
            onOpenWeek={() =>
              mutate('/life/weeks/open', {
                commandKey: commandKey('open'),
                weekStart: snapshot.weekStart,
              })
            }
            onPlace={(occ, day, start) =>
              mutate(
                `/life/occurrences/${occ.id}/place`,
                {
                  commandKey: commandKey('place'),
                  expectedRevision: occ.revision,
                  day,
                  start,
                },
                { skipTemplate: true },
              )
            }
            onMove={(occ, day, start) =>
              mutate(
                `/life/occurrences/${occ.id}/move`,
                {
                  commandKey: commandKey('move'),
                  expectedRevision: occ.revision,
                  day,
                  start,
                },
                { skipTemplate: true },
              )
            }
            onUnanchor={(occ) =>
              mutate(
                `/life/occurrences/${occ.id}/unanchor`,
                {
                  commandKey: commandKey('unanchor'),
                  expectedRevision: occ.revision,
                },
                { skipTemplate: true },
              )
            }
            onCancel={(occ: OccurrenceView) =>
              mutate(
                `/life/occurrences/${occ.id}/cancel`,
                {
                  commandKey: commandKey('cancel'),
                  expectedRevision: occ.revision,
                },
                { skipTemplate: true },
              )
            }
          />
        ) : null}
        {error ? <p className={styles.muted} role="alert">{error}</p> : null}
        {template ? (
          <p
            data-testid="ids"
            hidden
            data-activity-ids={activities.map((row) => row.id).join(' ')}
            data-policy-ids={activities.map((row) => row.policy?.id ?? '').join(' ')}
            data-line-keys={activities.map((row) => row.lineKeys.join(',')).join('|')}
            data-realization-count={String(template.realizationCount)}
            data-week-mode={snapshot?.mode ?? ''}
          />
        ) : null}
      </main>
      <LineSheet
        activity={editing}
        busy={busy}
        onClose={() => setEditingId(null)}
        onSave={(draft: Draft) => {
          if (!editing) return;
          void mutate(`/life/activities/${editing.id}/policy`, {
            commandKey: commandKey('policy'),
            expectedPolicyRevision: editing.policyRevision,
            title: draft.title,
            commitment: draft.commitment,
            tracking: draft.tracking,
            incorporation: draft.incorporation,
            schedule: draft.schedule,
          }).then((result) => {
            if (result) setEditingId(null);
          });
        }}
        onArchive={() => {
          if (!editing) return;
          void mutate(`/life/activities/${editing.id}/archive`, {
            commandKey: commandKey('archive'),
            expectedPolicyRevision: editing.policyRevision,
          }).then(() => setEditingId(null));
        }}
        onIncorporate={() => {
          if (!editing) return;
          void mutate(`/life/activities/${editing.id}/policy`, {
            commandKey: commandKey('incorporate'),
            expectedPolicyRevision: editing.policyRevision,
            incorporation: 'INCORPORATED',
          });
        }}
      />
    </div>
  );
}
