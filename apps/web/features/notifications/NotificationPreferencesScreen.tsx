'use client';

import { useCallback, useEffect, useState } from 'react';
import { refreshAccessOnce } from '@/lib/api';
import { getAccessToken } from '@/lib/auth/auth-storage';
import {
  fetchNotificationsInbox,
  updateNotificationPreferences,
  type NotificationPreferenceView,
} from '@/features/notifications/notifications-api';
import { MemberPage } from '@/components/member/MemberPage';
import { MemberError, MemberLoading } from '@/components/member/MemberState';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import styles from './NotificationPreferencesScreen.module.css';

function SwitchRow({
  label,
  hint,
  checked,
  disabled = false,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className={styles.row}>
      <div className={styles.rowText}>
        <span className={styles.rowLabel}>{label}</span>
        {hint ? <span className={styles.rowHint}>{hint}</span> : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        className={`${styles.switch} ${checked ? styles.switchOn : ''}`}
        onClick={() => onChange(!checked)}
      >
        <span className={styles.thumb} aria-hidden="true" />
      </button>
    </div>
  );
}

export function NotificationPreferencesScreen() {
  const [prefs, setPrefs] = useState<NotificationPreferenceView | null>(null);
  const [sandboxMode, setSandboxMode] = useState(true);
  const [permission, setPermission] = useState<string>('default');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    let token = getAccessToken();
    if (!token) token = await refreshAccessOnce();
    if (!token) {
      setError('Inicia sesión para gestionar tus notificaciones.');
      return;
    }
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPermission(window.Notification.permission);
    } else {
      setPermission('unsupported');
    }
    try {
      const res = await fetchNotificationsInbox(token);
      setPrefs(res.preferences);
      setSandboxMode(res.sandboxMode);
    } catch {
      setError('No pudimos cargar tus preferencias. Inténtalo nuevamente.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    const token = getAccessToken();
    if (!token || !prefs || saving) return;
    setSaving(true);
    setStatus(null);
    try {
      const next = await updateNotificationPreferences(token, {
        enabled: prefs.enabled,
        inAppEnabled: prefs.inAppEnabled,
        webPushEnabled: prefs.webPushEnabled,
        emailEnabled: prefs.emailEnabled,
        quietStart: prefs.quietStart,
        quietEnd: prefs.quietEnd,
        timezone: prefs.timezone,
        leadMinutes: Number(prefs.leadMinutes ?? 0),
        enabledKinds: prefs.enabledKinds,
      });
      setPrefs(next);
      setStatus('Preferencias guardadas.');
    } catch {
      setStatus('No pudimos guardar los cambios. Inténtalo nuevamente.');
    } finally {
      setSaving(false);
    }
  };

  if (error) return <MemberError title="Notificaciones" message={error} onRetry={load} />;
  if (!prefs) return <MemberLoading label="Cargando preferencias…" lines={3} />;

  return (
    <MemberPage title="Notificaciones">
      <div className={styles.stack}>
        <section className={styles.group} aria-label="Activación general">
          <p className={styles.groupTitle}>General</p>
          <div className={styles.surface}>
            <SwitchRow
              label="Avisarme si puedo revisar un ámbito"
              hint="Es una sugerencia. No se convierte en una tarea y viene apagada hasta que la actives."
              checked={prefs.enabledKinds.includes('REEVALUATION_ELIGIBLE')}
              onChange={(checked) => {
                const rest = prefs.enabledKinds.filter((kind) => kind !== 'REEVALUATION_ELIGIBLE');
                setPrefs({ ...prefs, enabledKinds: checked ? [...rest, 'REEVALUATION_ELIGIBLE'] : rest });
              }}
            />
            <SwitchRow
              label="Activar avisos en mi cuenta"
              hint="Pausa o reactiva todos los recordatorios con un toque."
              checked={prefs.enabled}
              onChange={(v) => setPrefs({ ...prefs, enabled: v })}
            />
          </div>
        </section>

        <section className={styles.group} aria-label="Canales de entrega">
          <p className={styles.groupTitle}>Canales</p>
          <div className={styles.surface}>
            <SwitchRow
              label="Centro interno de avisos"
              hint={!prefs.enabled
                ? 'Apagado porque los avisos de la cuenta están en pausa. Leer un aviso no completa una revisión.'
                : 'Muestra avisos en la campana. Marcar como leído no resuelve la obligación.'}
              checked={prefs.inAppEnabled}
              disabled={!prefs.enabled}
              onChange={(v) => setPrefs({ ...prefs, inAppEnabled: v })}
            />
            {sandboxMode ? (
              <>
                <div className={styles.row} aria-label="Avisos en el dispositivo: no disponible en acceso anticipado">
                  <div className={styles.rowText}>
                    <span className={styles.rowLabel}>Avisos en este dispositivo</span>
                    <span className={styles.rowHint}>No disponible en acceso anticipado.</span>
                  </div>
                  <span className={styles.rowHint}>Próximamente</span>
                </div>
                <div className={styles.row} aria-label="Recordatorios por correo: no disponible en acceso anticipado">
                  <div className={styles.rowText}>
                    <span className={styles.rowLabel}>Recordatorios por correo</span>
                    <span className={styles.rowHint}>No disponible en acceso anticipado.</span>
                  </div>
                  <span className={styles.rowHint}>Próximamente</span>
                </div>
              </>
            ) : (
              <>
                <SwitchRow
                  label="Avisos en este dispositivo"
                  hint={!prefs.enabled
                    ? 'Disponible cuando los avisos de la cuenta están activos.'
                    : `Permiso del navegador: ${permission}. Concederlo no envía datos personales.`}
                  checked={prefs.webPushEnabled}
                  disabled={!prefs.enabled}
                  onChange={(v) => setPrefs({ ...prefs, webPushEnabled: v })}
                />
                <SwitchRow
                  label="Recordatorios por correo"
                  hint={!prefs.enabled
                    ? 'Disponible cuando los avisos de la cuenta están activos.'
                    : 'Correos breves sin datos personales ni metas.'}
                  checked={prefs.emailEnabled}
                  disabled={!prefs.enabled}
                  onChange={(v) => setPrefs({ ...prefs, emailEnabled: v })}
                />
              </>
            )}
          </div>
        </section>

        <section className={styles.group} aria-label="Horario de silencio y zona horaria">
          <p className={styles.groupTitle}>Silencio y zona horaria</p>
          <div className={styles.surfacePad}>
            <div className={styles.quietGrid}>
              <TextField
                id="mk-pref-quiet-start"
                label="Silencio desde"
                type="time"
                value={prefs.quietStart}
                onChange={(e) => setPrefs({ ...prefs, quietStart: e.target.value })}
              />
              <TextField
                id="mk-pref-quiet-end"
                label="Silencio hasta"
                type="time"
                value={prefs.quietEnd}
                onChange={(e) => setPrefs({ ...prefs, quietEnd: e.target.value })}
              />
            </div>
            <TextField
              id="mk-pref-timezone"
              label="Zona horaria"
              value={prefs.timezone}
              onChange={(e) => setPrefs({ ...prefs, timezone: e.target.value })}
            />
            <TextField
              id="mk-pref-lead"
              label="Anticipación de avisos con hora, en minutos"
              type="number"
              value={String(prefs.leadMinutes ?? 0)}
              onChange={(e) => setPrefs({ ...prefs, leadMinutes: Number(e.target.value) })}
            />
            <p className={styles.meta}>
              {permission === 'unsupported'
                ? 'Este navegador no ofrece Web Push.'
                : permission === 'denied'
                  ? 'El permiso de avisos está denegado. El interruptor no lo reemplaza.'
                  : permission === 'granted'
                    ? 'Permiso concedido. El envío real todavía no está disponible.'
                    : 'El permiso del navegador sigue pendiente. En iPhone, Web Push pide la app instalada en la pantalla de inicio.'}
            </p>
            <p className={styles.meta}>
              Por privacidad, ningún aviso externo muestra metas, notas, salud ni datos financieros en la pantalla bloqueada.
            </p>
          </div>
        </section>

        {status ? <p className={styles.status} role="status">{status}</p> : null}

        <div className={styles.foot}>
          <Button variant="primary" loading={saving} onClick={() => void save()}>
            Guardar preferencias
          </Button>
        </div>
      </div>
    </MemberPage>
  );
}
