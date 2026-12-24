'use client';

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { AdminPageHeader } from '@/features/admin/admin-page-header';
import {
  fetchAdminSystem,
  type AdminSystemView,
  type SystemStateCode,
} from '@/features/admin/admin-ops-api';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { Badge, Button } from '@/components/ui';
import { formatAdminDateTime } from '@/lib/admin-format';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { isSuperAdminRole } from '@/lib/auth/roles';
import opsStyles from '@/features/admin/admin-dossier.module.css';

const STATE_LABEL: Record<SystemStateCode, string> = {
  OPERATIVO: 'Operativo',
  DEGRADADO: 'Degradado',
  NO_DISPONIBLE: 'No disponible',
  SIN_CONFIGURAR: 'Sin configurar',
  DESHABILITADO: 'Deshabilitado',
  SIN_INFORMACION: 'Sin información',
};

function badgeVariant(state: SystemStateCode): 'success' | 'admin' | 'muted' {
  if (state === 'OPERATIVO') return 'success';
  if (state === 'DEGRADADO' || state === 'NO_DISPONIBLE') return 'admin';
  return 'muted';
}

export default function AdminSistemaPage() {
  const { user } = useAuthSession();
  const isSuper = isSuperAdminRole(user?.role);

  const [data, setData] = useState<AdminSystemView | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false);

  const load = useCallback(
    (isManual = false) => {
      if (!isSuper) return;
      const token = getAccessToken();
      if (!token) return;
      if (isManual) setRefreshing(true);
      else setLoading(true);
      setError('');

      fetchAdminSystem(token)
        .then((res) => {
          setData(res);
          setStale(false);
          setLoading(false);
          setRefreshing(false);
        })
        .catch((e) => {
          const msg = e instanceof Error ? e.message : 'No pudimos consultar el estado del sistema.';
          setError(msg);
          if (data) setStale(true);
          setLoading(false);
          setRefreshing(false);
        });
    },
    [isSuper, data],
  );

  useEffect(() => {
    if (!isSuper) return;
    const token = getAccessToken();
    if (!token) return;
    let cancelled = false;
    setLoading(true);
    fetchAdminSystem(token)
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setStale(false);
          setLoading(false);
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'No pudimos consultar el estado del sistema.');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isSuper]);

  if (!isSuper) {
    return (
      <div>
        <AdminPageHeader title="Sistema" />
        <div className="admin-card" role="alert">
          <div className="admin-card__header">
            <div>
              <h2 className="admin-card__title">Acceso restringido</h2>
              <p className="admin-card__subtitle">
                El estado técnico del sistema está reservado a Superadministración.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={opsStyles.sectionStack}>
      <AdminPageHeader
        title="Sistema"
        description={
          data
            ? `Vista de solo lectura · Última actualización: ${formatAdminDateTime(data.checkedAt)}`
            : 'Estado técnico de solo lectura.'
        }
        actions={
          <Button
            variant="secondary"
            onClick={() => load(true)}
            loading={refreshing}
            loadingLabel="Actualizando…"
          >
            <RefreshCw size={15} aria-hidden="true" />
            Actualizar
          </Button>
        }
      />

      {stale && error ? (
        <div role="alert" className={`${opsStyles.statusBox} ${opsStyles.statusWarn}`}>
          Mostrando el último estado conocido (datos posiblemente desactualizados): {error}
        </div>
      ) : error && !data ? (
        <div className="admin-card" role="alert">
          <div className="admin-card__header">
            <div>
              <h2 className="admin-card__title">No pudimos consultar el sistema</h2>
              <p className="admin-card__subtitle">{error}</p>
            </div>
            <Button variant="secondary" onClick={() => load(true)}>
              Reintentar
            </Button>
          </div>
        </div>
      ) : null}

      {loading && !data ? (
        <div className={opsStyles.summaryGrid} aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className={opsStyles.skeletonCard} aria-hidden="true" />
          ))}
        </div>
      ) : data ? (
        <>
          <section className="admin-card">
            <div className="admin-card__header">
              <h2 className="admin-card__title">Servicios principales</h2>
            </div>
            <div style={{ padding: '0 20px 18px' }} className={opsStyles.summaryGrid}>
              {data.services.map((svc) => (
                <div key={svc.id} className={opsStyles.statBox}>
                  <div className={opsStyles.listItemTop}>
                    <p className={opsStyles.statLabel}>{svc.label}</p>
                    <Badge variant={badgeVariant(svc.state)}>{STATE_LABEL[svc.state]}</Badge>
                  </div>
                  <p className={opsStyles.statSub}>{svc.detail}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="admin-card">
            <div className="admin-card__header">
              <h2 className="admin-card__title">Colas y versión</h2>
            </div>
            <div style={{ padding: '0 20px 18px' }} className={opsStyles.summaryGrid}>
              <div className={opsStyles.statBox}>
                <p className={opsStyles.statLabel}>Avisos pendientes / fallidos</p>
                <p className={opsStyles.statValue}>
                  {data.queues.pendingNotifications} / {data.queues.failedNotifications}
                </p>
                <p className={opsStyles.statSub}>Webhooks pendientes: {data.queues.pendingWebhooks}</p>
              </div>
              <div className={opsStyles.statBox}>
                <p className={opsStyles.statLabel}>Versión y entorno</p>
                <p className={opsStyles.statValue}>{data.build.commit}</p>
                <p className={opsStyles.statSub}>
                  {data.build.environment} · {data.build.branch}
                </p>
              </div>
              <div className={opsStyles.statBox}>
                <p className={opsStyles.statLabel}>Reloj operativo</p>
                <p className={opsStyles.statValue}>{data.clock.civilToday}</p>
                <p className={opsStyles.statSub}>{data.clock.mode}</p>
              </div>
            </div>
          </section>

          <section className="admin-card">
            <div className="admin-card__header">
              <h2 className="admin-card__title">Configuración e integraciones (solo lectura)</h2>
            </div>
            <ul className={opsStyles.listClean} style={{ padding: '0 20px 18px' }}>
              {data.integrations.map((item) => (
                <li key={item.id} className={opsStyles.listItem}>
                  <div className={opsStyles.listItemTop}>
                    <strong>{item.label}</strong>
                    <Badge variant={badgeVariant(item.state)}>{STATE_LABEL[item.state]}</Badge>
                  </div>
                  <p className={opsStyles.noteMeta}>{item.detail}</p>
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : null}
    </div>
  );
}
