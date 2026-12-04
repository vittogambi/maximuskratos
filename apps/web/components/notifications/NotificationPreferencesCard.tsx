'use client';

import { useEffect, useState } from 'react';
import { getAccessToken } from '@/lib/auth-storage';
import {
  fetchNotificationsInbox,
  updateNotificationPreferences,
  type NotificationPreferenceView,
} from '@/lib/notifications-api';
import { CheckboxField } from '@/components/ui/Checkbox';
import { TextField } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import styles from './NotificationPreferencesCard.module.css';

export function NotificationPreferencesCard() {
  const [prefs, setPrefs] = useState<NotificationPreferenceView | null>(null);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    fetchNotificationsInbox(token)
      .then((res) => setPrefs(res.preferences))
      .catch(() => setPrefs(null));
  }, []);

  if (!prefs) return null;

  const save = async () => {
    const token = getAccessToken();
    if (!token || saving) return;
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
      });
      setPrefs(next);
      setStatus('Preferencias guardadas.');
    } catch {
      setStatus('No pudimos guardar tus preferencias. Inténtalo nuevamente.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section id="notificaciones" className={styles.card} aria-labelledby="mk-notif-prefs-title">
      <p className={styles.eyebrow}>Notificaciones</p>
      <h2 id="mk-notif-prefs-title" className={styles.title}>
        Avisos y horario de silencio
      </h2>
      <p className={styles.body}>
        Los avisos externos nunca muestran textos personales, metas ni notas en la pantalla bloqueada. Los envíos externos permanecen en modo sandbox durante esta etapa.
      </p>

      <div className={styles.checks}>
        <CheckboxField
          label="Activar avisos en mi cuenta"
          checked={prefs.enabled}
          onCheckedChange={(checked) => setPrefs({ ...prefs, enabled: checked })}
        />
        <CheckboxField
          label="Centro interno de avisos"
          checked={prefs.inAppEnabled}
          onCheckedChange={(checked) => setPrefs({ ...prefs, inAppEnabled: checked })}
        />
        <CheckboxField
          label="Web Push (cuando se habilite en lanzamiento)"
          checked={prefs.webPushEnabled}
          onCheckedChange={(checked) => setPrefs({ ...prefs, webPushEnabled: checked })}
        />
        <CheckboxField
          label="Recordatorios por correo (modo sandbox)"
          checked={prefs.emailEnabled}
          onCheckedChange={(checked) => setPrefs({ ...prefs, emailEnabled: checked })}
        />
      </div>

      <div className={styles.quietRow}>
        <TextField
          id="mk-quiet-start"
          label="Silencio desde"
          type="time"
          value={prefs.quietStart}
          onChange={(e) => setPrefs({ ...prefs, quietStart: e.target.value })}
        />
        <TextField
          id="mk-quiet-end"
          label="Silencio hasta"
          type="time"
          value={prefs.quietEnd}
          onChange={(e) => setPrefs({ ...prefs, quietEnd: e.target.value })}
        />
      </div>

      {status ? <p className={styles.status} role="status">{status}</p> : null}

      <div className={styles.foot}>
        <Button variant="secondary" loading={saving} onClick={() => void save()}>
          Guardar preferencias
        </Button>
      </div>
    </section>
  );
}
