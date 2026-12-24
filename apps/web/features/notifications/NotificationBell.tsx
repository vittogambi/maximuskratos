'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell, Check, X } from 'lucide-react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import {
  dismissNotification,
  fetchNotificationsInbox,
  fetchNotificationsUnreadCount,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItemView,
} from '@/features/notifications/notifications-api';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button, ButtonLink } from '@/components/ui/Button';
import styles from './NotificationBell.module.css';

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItemView[]>([]);
  const [unread, setUnread] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const load = useCallback(() => {
    const token = getAccessToken();
    if (!token) return;
    setLoadError(false);
    fetchNotificationsInbox(token)
      .then((res) => {
        setItems(res.items ?? []);
        setUnread(res.unreadCount ?? 0);
        setLoaded(true);
      })
      .catch(() => {
        setLoadError(true);
        setLoaded(true);
      });
  }, []);

  const refreshCount = useCallback(() => {
    const token = getAccessToken();
    if (!token) return;
    fetchNotificationsUnreadCount(token)
      .then((res) => setUnread(res.unreadCount ?? 0))
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshCount();
    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshCount();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === 'mk-notif-tick') refreshCount();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('storage', onStorage);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('storage', onStorage);
    };
  }, [refreshCount]);

  const handleOpen = () => {
    setOpen(true);
    load();
  };

  const handleRead = (id: string) => {
    const token = getAccessToken();
    if (!token) return;
    void markNotificationRead(token, id).then(() => {
      localStorage.setItem('mk-notif-tick', String(Date.now()));
      load();
    }).catch(() => {});
  };

  const handleDismiss = (id: string) => {
    const token = getAccessToken();
    if (!token) return;
    void dismissNotification(token, id).then(() => {
      localStorage.setItem('mk-notif-tick', String(Date.now()));
      load();
    }).catch(() => {});
  };

  const handleReadAll = () => {
    const token = getAccessToken();
    if (!token) return;
    void markAllNotificationsRead(token).then(() => load()).catch(() => {});
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={styles.bell}
        aria-label={unread > 0 ? `Notificaciones, ${unread} sin leer` : 'Notificaciones'}
        onClick={handleOpen}
      >
        <Bell size={19} aria-hidden="true" />
        {unread > 0 ? <span className={styles.dot} aria-hidden="true" /> : null}
      </button>

      <BottomSheet
        open={open}
        onOpenChange={setOpen}
        finalFocus={triggerRef}
        title="Notificaciones"
        description={
          unread > 0
            ? `${unread} aviso${unread > 1 ? 's' : ''} sin leer.`
            : 'No tienes avisos sin leer.'
        }
        actions={
          <div className={styles.sheetFoot}>
            {unread > 0 ? (
              <Button variant="ghost" onClick={handleReadAll}>
                Marcar todo como leído
              </Button>
            ) : null}
            <ButtonLink variant="secondary" href="/cuenta/notificaciones" onClick={() => setOpen(false)}>
              Preferencias
            </ButtonLink>
          </div>
        }
      >
        {!loaded ? (
          <p className={styles.empty}>Cargando avisos…</p>
        ) : loadError ? (
          <div style={{ display: 'grid', gap: 10, justifyItems: 'start' }}>
            <p className={styles.empty} role="alert">No pudimos cargar tus avisos. Revisa tu conexión e inténtalo de nuevo.</p>
            <Button variant="secondary" onClick={load}>
              Reintentar
            </Button>
          </div>
        ) : items.length === 0 ? (
          <p className={styles.empty}>No tienes notificaciones pendientes en este momento.</p>
        ) : (
          <ul className={styles.list}>
            {items.map((item) => {
              const isUnread = item.status === 'DELIVERED' && !item.readAt;
              return (
                <li key={item.id} className={`${styles.row} ${isUnread ? styles.rowUnread : ''}`}>
                  <Link
                    href={item.href}
                    className={styles.rowLink}
                    onClick={() => setOpen(false)}
                  >
                    <strong className={styles.rowTitle}>{item.title}</strong>
                    <span className={styles.rowBody}>{item.body}</span>
                    <span className={styles.rowState}>{isUnread ? 'Sin leer' : 'Leído. La revisión sigue aparte.'}</span>
                  </Link>
                  <div className={styles.rowActions}>
                    {isUnread ? (
                      <button
                        type="button"
                        className={styles.iconBtn}
                        aria-label={`Marcar «${item.title}» como leída`}
                        onClick={() => handleRead(item.id)}
                      >
                        <Check size={16} aria-hidden="true" />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className={styles.iconBtn}
                      aria-label={`Descartar «${item.title}»`}
                      onClick={() => handleDismiss(item.id)}
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </BottomSheet>
    </>
  );
}
